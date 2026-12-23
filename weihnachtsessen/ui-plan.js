// Planer-Oberfläche: Editor (Admin und Vorschläge), Vorschlagsliste mit Likes und Kommentaren.
// Benötigt: app.js (S, byId, api, esc, toast), planner.js, plandata.js, shop.js

const OCC_LABEL = { heiligabend: 'Heiligabend', weihnachten: 'Feiertag', silvester: 'Silvester', neujahr: 'Neujahr', werktag: '' };

function planCtx() {
  const st = S.settings, ov = S.overview;
  const y = Number((/20\d\d/.exec(st.title) || [])[0]) || new Date().getFullYear();
  const submitted = ov.people.filter((p) => p.submitted).length;
  return {
    dishes: S.dishes, stats: ov.stats, year: y,
    days: st.days.map((label, i) => ({ label, date: (st.day_dates || [])[i] || null })),
    people: submitted || ov.people.length || 1,
  };
}

async function ensureOverview() {
  if (!S.overview || S.overviewAt === undefined || Date.now() - S.overviewAt > 20000) {
    const [ov] = await Promise.all([api('/api/overview'), loadState()]);
    S.overview = ov; S.overviewAt = Date.now();
  }
  return S.overview;
}

function lookup(id) { return byId()[id] || null; }
const dn = (id) => lookup(id)?.name || id || '';
const de = (id) => lookup(id)?.emoji || '';

// ---------- Editor-Zustand ----------
function edStart({ menu, title, note, propId, target, origin }) {
  const ctx = planCtx(); const M = Planner.buildModel(ctx);
  let m = menu;
  if (m && m.days) {
    // alte Menüs auf die aktuellen Tage abbilden
    const byDay = Object.fromEntries(m.days.map((d) => [d.day, d]));
    m = { ...m, days: M.days.map((day, i) => ({ day: day.label, date: day.date, mittag: null, suppen: null, nachtisch: null, salat: null, locks: [], reasons: [], ...(byDay[day.label] || {}) })) };
    m.extras = (m.extras || []).filter(Boolean);
    m = Planner.finalize(m, M);
  } else m = Planner.generate({ ...ctx, model: M }, { seed: 1, persons: S.settings.persons });
  S.ed = { ctx, M, menu: m, title: title || '', note: note || '', propId: propId || null, target, seed: 1, excluded: [], msgs: [], variants: null, origin: origin || '' };
}

function edCommit(menu, msgs) { S.ed.menu = Planner.finalize(menu, S.ed.M); S.ed.msgs = msgs || []; S.ed.variants = null; }

function dishOpts(slot, day, sel) {
  const M = S.ed.M, menu = S.ed.menu;
  const placed = {};
  menu.days.forEach((d, i) => { for (const k of Planner.SLOTS) if (d[k]) placed[d[k]] = i; });
  let list;
  if (slot === 'salat') {
    list = PlanData.EXTRAS.filter((e) => e.kind !== 'drink' && e.kind !== 'vorspeise');
    return `<option value="">(kein Salat)</option>` + list.map((e) => `<option value="${esc(e.id)}" ${e.id === sel ? 'selected' : ''}>${esc(e.emoji)} ${esc(e.name)}${placed[e.id] !== undefined && e.id !== sel ? ' (am ' + esc(menu.days[placed[e.id]].day) + ')' : ''}</option>`).join('');
  }
  const cat = slot === 'mittag' ? 'mittag' : slot === 'suppen' ? 'suppen' : 'nachtisch';
  list = S.dishes.filter((d) => d.category === cat || (slot === 'mittag' && PlanData.tagsFor(d).asMain && d.category === 'suppen'));
  list = [...new Map(list.map((d) => [d.id, d])).values()].sort((a, b) => (M.info[b.id]?.total ?? 0) - (M.info[a.id]?.total ?? 0));
  const vs = slot === 'suppen' ? `<optgroup label="Vorspeisen statt Suppe">${PlanData.EXTRAS.filter((e) => e.kind === 'vorspeise').map((e) => `<option value="${esc(e.id)}" ${e.id === sel ? 'selected' : ''}>${esc(e.emoji)} ${esc(e.name)}${placed[e.id] !== undefined && e.id !== sel ? ' (am ' + esc(menu.days[placed[e.id]].day) + ')' : ''}</option>`).join('')}</optgroup>` : '';
  return `<option value="">(nichts)</option>` + vs + list.map((d) => {
    const t = M.info[d.id]?.total ?? 0;
    const at = placed[d.id] !== undefined && d.id !== sel ? ` – am ${menu.days[placed[d.id]].day}` : '';
    return `<option value="${esc(d.id)}" ${d.id === sel ? 'selected' : ''}>${esc(d.emoji)} ${esc(d.name)} (${t > 0 ? '+' : ''}${t})${esc(at)}</option>`;
  }).join('');
}

function qualityHTML(q) {
  if (!q || q.score === undefined) return '';
  const bar = (l, v) => `<div class="qbar" title="${esc(l)}: ${v} von 100"><span>${esc(l)}</span><i style="--w:${Math.max(2, Math.min(100, v))}%"></i><b>${v}</b></div>`;
  return `<div class="quality"><div class="qscore"><b>${q.score}</b><span>von 100</span></div><div class="qbars">${bar('Beliebtheit', q.appeal)}${bar('Abwechslung', q.variety)}${q.wish ? bar('Wunschtage', q.wish) : ''}</div></div>`;
}

function altHTML(i, slot) {
  const E = S.ed; const cur = E.menu.days[i][slot];
  const list = Planner.alternatives(E.menu, E.M, slot, i, { n: 5, excluded: E.excluded });
  if (!list.length) return '<div class="alts"><p class="muted small">Keine Alternativen gefunden.</p></div>';
  return `<div class="alts"><p class="small muted">Aktuell: ${cur ? esc(de(cur)) + ' ' + esc(dn(cur)) : 'nichts'}. Die Zahl zeigt, wie viel besser oder schlechter der Gesamtplan damit wird.</p>${list.map((a) => `<div class="alt">
    <div class="ah"><b>${esc(a.emoji)} ${esc(a.name)}</b> <span class="chip ${a.delta >= 0 ? 'pine' : 'berry'}">${a.delta > 0 ? '+' : ''}${a.delta}</span><button class="btn small" data-act="ed-take" data-i="${i}" data-k="${slot}" data-id="${esc(a.id)}">Nehmen</button></div>
    ${a.pros.length ? `<ul class="pro">${a.pros.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${a.cons.length ? `<ul class="con">${a.cons.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${a.note ? `<p class="small muted">${esc(a.note)}</p>` : ''}</div>`).join('')}</div>`;
}

function issuesHTML() {
  const list = Planner.issues(S.ed.menu, S.ed.M);
  if (!list.length) return '<div class="notes"><h4>Offene Punkte</h4><p class="small">Nichts Auffälliges. Alle Wünsche, Abwechslung und Einkaufszeiten sind berücksichtigt.</p></div>';
  return `<details class="notes" open><summary><h4 style="display:inline">Noch nicht berücksichtigt (${list.length})</h4></summary><ul>${list.map((x) => `<li class="${x.level}">${esc(x.text)}</li>`).join('')}</ul></details>`;
}

function slotRow(label, slot, i, d) {
  const lk = (d.locks || []).includes(slot);
  const id = d[slot];
  return `<div class="edslot"><label>${label}</label><div class="edsel">
    <select data-act="ed-slot" data-i="${i}" data-k="${slot}" aria-label="${esc(label)} am ${esc(d.day)}">${dishOpts(slot, i, id)}</select>
    <button class="lockb ${lk ? 'on' : ''}" data-act="ed-lock" data-i="${i}" data-k="${slot}" aria-pressed="${lk}" title="${lk ? 'Fest: bleibt beim Würfeln' : 'Frei: darf sich ändern'}">${lk ? '🔒' : '🔓'}</button></div>
    <button class="altb noprint" data-act="ed-alt" data-i="${i}" data-k="${slot}" aria-expanded="${S.ed.alt && S.ed.alt.i === i && S.ed.alt.k === slot}">Alternativen</button>
    ${S.ed.alt && S.ed.alt.i === i && S.ed.alt.k === slot ? altHTML(i, slot) : ''}</div>`;
}

function editorHTML() {
  const E = S.ed, M = E.M, menu = E.menu;
  const un = Planner.unplaced(menu, M);
  const catName = { mittag: 'Hauptgerichte', suppen: 'Suppen & Vorspeisen', nachtisch: 'Nachtische' };
  const unHTML = ['mittag', 'suppen', 'nachtisch'].map((c) => {
    const l = un.filter((x) => x.category === c); if (!l.length) return '';
    return `<div class="unp"><h4>${catName[c]} <span class="muted small">(${l.length})</span></h4>${l.map((x) => `
      <div class="unpi ${E.excluded.includes(x.id) ? 'ex' : ''}"><span class="e">${esc(x.emoji)}</span><span class="n">${esc(x.name)} <small>${x.total > 0 ? '+' : ''}${x.total}</small></span>
        <select data-act="ed-insert" data-id="${esc(x.id)}" aria-label="${esc(x.name)} einsetzen"><option value="">Einsetzen an …</option>${menu.days.map((d, i) => `<option value="${i}">${esc(d.day)}</option>`).join('')}</select>
        <button class="btn small ghost" data-act="ed-excl" data-id="${esc(x.id)}" title="Beim Würfeln nie verwenden">${E.excluded.includes(x.id) ? 'wieder zulassen' : 'ausschließen'}</button></div>`).join('')}</div>`;
  }).join('');
  const extraNames = (menu.extras || []).map((id) => `<span class="chip">${esc(de(id))} ${esc(dn(id))} <button class="x" data-act="ed-xrm" data-id="${esc(id)}" aria-label="entfernen">×</button></span>`).join('');
  const extraCands = [...PlanData.EXTRAS.filter((e) => e.kind === 'drink' || e.kind === 'snack'), ...S.dishes.filter((d) => PlanData.tagsFor(d).role === 'treat')].filter((e) => !(menu.extras || []).includes(e.id));
  return `<div class="editor">
    ${E.msgs.length ? `<div class="edmsg" role="status">${E.msgs.map((m) => `<p>${esc(m)}</p>`).join('')}</div>` : ''}
    <div class="edtools noprint">
      <button class="btn" data-act="ed-roll">🎲 Neu würfeln</button>
      <button class="btn ghost" data-act="ed-variants">Varianten vergleichen</button>
      <button class="btn ghost" data-act="ed-unlock">Alle Sperren lösen</button>
      <p class="muted small">Gesperrte Felder (🔒) bleiben beim Würfeln stehen. Was du von Hand änderst, wird gesperrt, der Rest passt sich an.</p></div>
    ${qualityHTML(menu.quality)}
    ${E.variants ? `<div class="variants">${E.variants.map((v, k) => `<div class="variant"><div class="vh"><b>Variante ${k + 1}</b> <span class="chip gold">${v.quality.score}/100</span> <button class="btn small" data-act="ed-takevar" data-i="${k}">Übernehmen</button></div>
      ${v.days.map((d) => `<div class="vr"><span>${esc(d.day)}</span><span>${esc(de(d.mittag))} ${esc(dn(d.mittag))}</span></div>`).join('')}</div>`).join('')}</div>` : ''}
    ${issuesHTML()}
    ${menu.notes?.length ? `<div class="notes"><h4>Was der Plan beachtet</h4><ul>${menu.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}
    <div class="eddays">${menu.days.map((d, i) => {
      const day = M.days[i]; const occ = OCC_LABEL[day.occasion];
      const wd = d.date ? Shop.labelDay(d.date) : d.day;
      return `<section class="edday ${day.occasion}"><header><h3>${esc(wd)}</h3>${occ ? `<span class="occ">${occ}</span>` : ''}</header>
        ${slotRow('Zum Start', 'suppen', i, d)}${slotRow('Hauptgang', 'mittag', i, d)}${slotRow('Nachtisch', 'nachtisch', i, d)}${slotRow('Salat / Beilage', 'salat', i, d)}
        ${d.reasons?.length ? `<ul class="why">${d.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}</section>`;
    }).join('')}</div>
    <div class="panel"><h3>Zum Naschen und Trinken</h3><div class="chips">${extraNames || '<span class="muted small">Nichts ausgewählt.</span>'}</div>
      <select data-act="ed-xadd" aria-label="Extra hinzufügen" style="margin-top:8px"><option value="">Extra hinzufügen …</option>${extraCands.map((e) => `<option value="${esc(e.id)}">${esc(e.emoji)} ${esc(e.name)}</option>`).join('')}</select></div>
    <div class="panel"><h3>Noch nicht verplant</h3>
      <p class="muted small">Diese Gerichte stehen zur Wahl, sind aber noch nicht im Plan. Mit „Einsetzen“ verdrängen sie das Gericht an dem Tag.</p>${unHTML || '<p class="muted">Alles verplant.</p>'}</div>
  </div>`;
}

// ---------- Aktionen im Editor ----------
function edRoll() {
  const E = S.ed; E.seed++;
  const m = Planner.generate({ ...E.ctx, model: E.M }, { seed: E.seed * 7919, base: E.menu, excluded: E.excluded, persons: S.settings.persons, explore: 0.09 });
  edCommit(m, ['Neuer Wurf. Gesperrte Felder sind geblieben.']);
}

function edSetSlot(slot, i, id) {
  const E = S.ed; const r = Planner.place(E.menu, E.M, slot, i, id || null);
  if (r.error) { toast(r.messages[0], true); return; }
  const a = Planner.adapt(r.menu, E.M, r.affected);
  edCommit(a.menu, [...r.messages, ...a.messages]);
}

function edInsert(id, i) {
  const E = S.ed; const slot = Planner.slotFor(id, E.M);
  edSetSlot(slot, i, id);
}

// ---------- Vorschlagsliste ----------
function menuTable(menu) {
  return `<div class="mini">${menu.days.map((d) => `<div class="mr"><b>${esc(d.day)}</b><span>${[d.suppen, d.mittag, d.nachtisch].filter(Boolean).map((id) => `${esc(de(id))} ${esc(dn(id))}`).join(' · ') || '–'}${d.salat ? ` <small class="muted">+ ${esc(dn(d.salat))}</small>` : ''}</span></div>`).join('')}</div>`;
}

async function viewPlaner() {
  const open = S.me.submitted || S.me.admin || isClosed();
  if (!open) return `<div class="panel lock"><div class="big">🔒</div><h2>Erst abgeben, dann planen</h2>
    <p class="muted" style="max-width:440px;margin:10px auto">Sobald du deine Abstimmung abgegeben hast, kannst du Vorschläge für den Plan sehen und selbst einen machen.</p>
    <button class="btn" data-act="submit" style="margin-top:12px">Jetzt abgeben</button></div>`;
  try { await ensureOverview(); } catch (e) { return `<p class="muted">${esc(e.message)}</p>`; }
  if (S.ed && S.ed.target === 'proposal') return propEditorPanel();
  let r; try { r = await api('/api/proposals'); } catch (e) { return `<p class="muted">${esc(e.message)}</p>`; }
  S.props = r.proposals;
  const sorted = [...r.proposals].sort((a, b) => b.liked_by.length - a.liked_by.length || (b.menu.quality?.score || 0) - (a.menu.quality?.score || 0) || b.id - a.id);
  const lockedNote = r.locked ? '<div class="panel small">Das Menü ist veröffentlicht. Vorschläge sind jetzt nur noch zum Ansehen und Kommentieren da.</div>' : '';
  return `<div class="panel"><h3>Gemeinsam planen</h3>
      <p class="muted">Jede Person kann einen eigenen Menüplan vorschlagen. Alle sehen die Vorschläge, können sie mit einem Herz unterstützen und kommentieren. Am Ende veröffentlicht der Admin den Favoriten oder baut ihn noch um.</p>
      ${r.locked ? '' : `<div class="row" style="margin-top:10px"><button class="btn" data-act="prop-new">Eigenen Vorschlag erstellen</button></div>`}</div>
    ${lockedNote}
    ${sorted.map((p) => `<article class="panel prop" id="prop${p.id}">
      <header><div><h3>${esc(p.title)}</h3><p class="muted small">von ${esc(p.author || '?')}${p.mine ? ' (du)' : ''}, ${esc((p.updated_at || p.created_at || '').slice(0, 10))}</p></div>
        ${p.menu.quality?.score !== undefined ? `<div class="qscore sm"><b>${p.menu.quality.score}</b><span>Qualität</span></div>` : ''}</header>
      ${p.note ? `<p class="pnote">${esc(p.note)}</p>` : ''}
      ${menuTable(p.menu)}
      ${p.menu.quality ? `<p class="muted small">Beliebtheit ${p.menu.quality.appeal}, Abwechslung ${p.menu.quality.variety}${p.menu.quality.wish ? ', Wunschtage ' + p.menu.quality.wish : ''}. ${p.menu.quality.meatless ?? '?'} fleischfreie Tage.</p>` : ''}
      <div class="row propbar noprint">
        <button class="btn small ${p.liked ? '' : 'ghost'}" data-act="prop-like" data-id="${p.id}" ${r.locked ? 'disabled' : ''} aria-pressed="${p.liked}">${p.liked ? '♥' : '♡'} ${p.liked_by.length}</button>
        <button class="btn small ghost" data-act="prop-comments" data-id="${p.id}">Kommentare${p.comment_count ? ' (' + p.comment_count + ')' : ''}</button>
        ${r.locked ? '' : `<button class="btn small ghost" data-act="prop-fork" data-id="${p.id}">Als Grundlage nehmen</button>`}
        ${!r.locked && (p.mine || S.me.admin) ? `<button class="btn small ghost" data-act="prop-edit" data-id="${p.id}">Bearbeiten</button><button class="btn small ghost" data-act="prop-del" data-id="${p.id}">Löschen</button>` : ''}
        ${S.me.admin && !r.locked ? `<button class="btn small berry" data-act="prop-publish" data-id="${p.id}">Veröffentlichen</button>` : ''}</div>
      ${p.liked_by.length ? `<p class="small muted">Gefällt: ${p.liked_by.map(esc).join(', ')}</p>` : ''}
    </article>`).join('') || '<div class="panel muted center">Noch kein Vorschlag. Mach den ersten.</div>'}`;
}

function propEditorPanel() {
  const E = S.ed;
  return `<div class="panel"><h3>${E.propId ? 'Vorschlag bearbeiten' : 'Neuer Vorschlag'}</h3>
    <div class="row"><div><label for="edTitle">Titel</label><input id="edTitle" data-act="ed-title" type="text" maxlength="60" value="${esc(E.title)}" placeholder="z. B. Der Gemütliche"></div></div>
    <label for="edNote">Idee dahinter (optional)</label><input id="edNote" data-act="ed-note" type="text" maxlength="400" value="${esc(E.note)}" placeholder="z. B. Viel Vorbereiten, damit wir am 24. Zeit haben">
    <div class="row" style="margin-top:12px"><button class="btn" data-act="ed-saveprop">Vorschlag speichern</button><button class="btn ghost" data-act="ed-cancel">Abbrechen</button></div></div>
    ${editorHTML()}`;
}

async function propSave() {
  const E = S.ed;
  const body = { title: E.title || `Vorschlag von ${S.me.name}`, note: E.note, menu: { ...E.menu, persons: S.settings.persons, origin: E.origin || '' } };
  try {
    if (E.propId) await api('/api/proposals/' + E.propId, { method: 'PUT', body });
    else await api('/api/proposals', { method: 'POST', body });
    toast('Vorschlag gespeichert'); S.ed = null; renderView();
  } catch (e) { toast(e.message, true); }
}

async function propComments(id) {
  const p = (S.props || []).find((x) => x.id === id); if (!p) return;
  const { bg } = modal(`<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h3>${esc(p.title)}</h3><button class="btn small ghost" data-close style="flex:0 0 auto">Schließen</button></div>
    <div id="pcList" class="muted" style="margin-top:8px">Lade …</div>
    <form id="pcForm" style="margin-top:12px"><label for="pcText">Dein Kommentar</label><input type="text" id="pcText" maxlength="500" autocomplete="off" required placeholder="z. B. Am 26. lieber etwas Leichtes">
      <button class="btn" style="margin-top:8px">Senden</button></form>`);
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) renderView(); });
  const list = $('#pcList', bg); let comments = [], editing = null;
  const mine = (c) => c.name.toLowerCase() === S.me.name.toLowerCase() || S.me.admin;
  const paint = () => {
    list.innerHTML = comments.map((c) => editing === c.id
      ? `<div class="cm"><b>${esc(c.name)}</b><form data-editform="${c.id}" style="margin-top:6px"><input type="text" maxlength="500" value="${esc(c.text)}" required aria-label="Kommentar ändern"><div class="row" style="margin-top:6px"><button class="btn small">Speichern</button><button type="button" class="btn small ghost" data-cancel>Abbrechen</button></div></form></div>`
      : `<div class="cm"><b>${esc(c.name)}</b> <span class="small muted">${esc(c.created_at.slice(0, 10))}${c.edited_at ? ' · bearbeitet' : ''}</span><br>${esc(c.text)}
        ${mine(c) ? `<div style="margin-top:4px;display:flex;gap:6px"><button class="btn small ghost" data-edit="${c.id}">Ändern</button><button class="btn small ghost" data-del="${c.id}">Löschen</button></div>` : ''}</div>`).join('') || 'Noch keine Kommentare.';
  };
  const load = async () => { try { comments = (await api('/api/proposal-comments?proposal_id=' + id)).comments; paint(); } catch (err) { list.textContent = err.message; } };
  bg.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.dataset?.edit) { editing = Number(t.dataset.edit); paint(); return; }
    if (t.hasAttribute?.('data-cancel')) { editing = null; paint(); return; }
    if (t.dataset?.del && confirm('Diesen Kommentar löschen?')) { try { await api('/api/proposal-comments/' + t.dataset.del, { method: 'DELETE' }); await load(); } catch (err) { toast(err.message, true); } }
  });
  bg.addEventListener('submit', async (e) => {
    const f = e.target; e.preventDefault();
    try {
      if (f.dataset.editform) { await api('/api/proposal-comments/' + f.dataset.editform, { method: 'PUT', body: { text: f.querySelector('input').value } }); editing = null; }
      else if (f.id === 'pcForm') { await api('/api/proposal-comments', { method: 'POST', body: { proposal_id: id, text: $('#pcText', bg).value } }); $('#pcText', bg).value = ''; }
      await load();
    } catch (err) { toast(err.message, true); }
  });
  load();
}

// ---------- Admin: Menü ----------
function adminMenuPanel(proposals) {
  const E = S.ed;
  const props = (proposals || []).sort((a, b) => b.liked_by.length - a.liked_by.length);
  return `<div class="panel"><h3>Menü zusammenstellen</h3>
    <p class="muted small">Der Planer schlägt aus den Stimmen einen Plan vor, mit Begründung pro Tag. Würfle, sperre, tausche. Oder nimm einen Vorschlag aus der Runde als Grundlage.</p>
    ${props.length ? `<details class="noprint"><summary>${props.length} Vorschläge aus der Runde</summary>${props.map((p) => `<div class="row" style="padding:6px 0;align-items:center"><div style="flex:2 1 200px"><b>${esc(p.title)}</b> <span class="muted small">von ${esc(p.author)}, ♥ ${p.liked_by.length}${p.menu.quality?.score !== undefined ? ', ' + p.menu.quality.score + '/100' : ''}</span></div>
      <button class="btn small ghost" data-act="adm-load" data-id="${p.id}">In den Editor</button><button class="btn small berry" data-act="prop-publish" data-id="${p.id}">Veröffentlichen</button></div>`).join('')}</details>` : ''}
    </div>
    ${editorHTML()}
    <div class="panel"><div class="row"><button class="btn ghost" data-act="savedraft">Entwurf speichern</button>
      <button class="btn" data-act="publish">Veröffentlichen & Abstimmung beenden</button>
      <button class="btn ghost" data-act="archive">Ins Archiv legen</button></div></div>`;
}

// ---------- Ereignisse ----------
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]'); if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
  const a = el.dataset.act; const id = el.dataset.id;
  if (!a.startsWith('ed-') && !a.startsWith('prop-') && !a.startsWith('adm-')) return;
  const E = S.ed;
  switch (a) {
    case 'ed-alt': { const i = Number(el.dataset.i), k = el.dataset.k; E.alt = E.alt && E.alt.i === i && E.alt.k === k ? null : { i, k }; return renderView(); }
    case 'ed-take': { E.alt = null; edSetSlot(el.dataset.k, Number(el.dataset.i), id); return renderView(); }
    case 'ed-roll': E.alt = null; edRoll(); return renderView();
    case 'ed-variants': E.variants = Planner.generateVariants({ ...E.ctx, model: E.M }, 4, Date.now() % 100000, { base: E.menu, excluded: E.excluded, persons: S.settings.persons }); E.msgs = []; return renderView();
    case 'ed-takevar': edCommit(E.variants[Number(el.dataset.i)], ['Variante übernommen.']); return renderView();
    case 'ed-unlock': E.menu = { ...E.menu, days: E.menu.days.map((d) => ({ ...d, locks: [] })) }; E.msgs = ['Alle Sperren gelöst.']; return renderView();
    case 'ed-lock': E.menu = Planner.toggleLock(E.menu, Number(el.dataset.i), el.dataset.k); E.msgs = []; return renderView();
    case 'ed-excl': E.excluded = E.excluded.includes(id) ? E.excluded.filter((x) => x !== id) : [...E.excluded, id]; return renderView();
    case 'ed-xrm': E.menu = { ...E.menu, extras: E.menu.extras.filter((x) => x !== id) }; return renderView();
    case 'ed-cancel': S.ed = null; return renderView();
    case 'ed-saveprop': return propSave();
    case 'prop-new': edStart({ target: 'proposal', title: '', origin: 'auto' }); return renderView();
    case 'prop-fork': { const p = S.props.find((x) => x.id == id); edStart({ menu: p.menu, title: `${p.title} (Variante)`, note: '', target: 'proposal', origin: 'fork:' + p.id }); return renderView(); }
    case 'prop-edit': { const p = S.props.find((x) => x.id == id); edStart({ menu: p.menu, title: p.title, note: p.note, propId: p.id, target: 'proposal' }); return renderView(); }
    case 'prop-del': if (confirm('Diesen Vorschlag löschen?')) { try { await api('/api/proposals/' + id, { method: 'DELETE' }); renderView(); } catch (err) { toast(err.message, true); } } return;
    case 'prop-like': try { await api(`/api/proposals/${id}/like`, { method: 'POST', body: {} }); renderView(); } catch (err) { toast(err.message, true); } return;
    case 'prop-comments': return propComments(Number(id));
    case 'prop-publish': {
      const p = (S.props || []).find((x) => x.id == id); if (!p) return;
      if (!confirm(`„${p.title}“ veröffentlichen und die Abstimmung beenden? Alle sehen dann die Auflösung.`)) return;
      if (await adminCall('/api/admin/menu', { menu: { ...p.menu, persons: S.settings.persons }, close: true }, 'Veröffentlicht')) { S.persons = S.settings.persons; S.ed = null; S.tab = 'result'; await refreshAll(); }
      return;
    }
    case 'adm-load': { const p = (S.adminProps || []).find((x) => x.id == id); if (!p) return; edStart({ menu: p.menu, target: 'admin', origin: 'prop:' + p.id }); toast('Vorschlag geladen'); return renderView(); }
  }
});

document.addEventListener('change', (e) => {
  const el = e.target; const a = el.dataset?.act; if (!a || !a.startsWith('ed-')) return;
  const E = S.ed; if (!E) return;
  if (a === 'ed-title') { E.title = el.value; return; }
  if (a === 'ed-note') { E.note = el.value; return; }
  if (a === 'ed-slot') { edSetSlot(el.dataset.k, Number(el.dataset.i), el.value); return renderView(); }
  if (a === 'ed-insert') { if (el.value === '') return; edInsert(el.dataset.id, Number(el.value)); return renderView(); }
  if (a === 'ed-xadd') { if (!el.value) return; E.menu = { ...E.menu, extras: [...(E.menu.extras || []), el.value] }; return renderView(); }
});
