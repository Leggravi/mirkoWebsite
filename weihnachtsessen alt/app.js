// Weihnachtsessen: Hauptlogik und Ansichten
const S = {
  me: null, settings: null, dishes: [], progress: null,
  tab: 'vote', i: 0, pending: {}, overview: null, filter: 'all', ovCat: 'all', ovMode: 'rank',
  draft: null, rtab: 'menu', persons: null, shopDay: 'all',
};
let viewToken = 0;

const byId = () => Object.fromEntries(S.dishes.map((d) => [d.id, d]));
const order = () => [...S.dishes].sort((a, b) => CAT_ORDER.indexOf(a.category) - CAT_ORDER.indexOf(b.category) || (a.is_custom - b.is_custom));
const rated = () => S.dishes.filter((d) => d.my_score !== null && d.my_score !== undefined);
const unrated = () => S.dishes.filter((d) => d.my_score === null || d.my_score === undefined);
const isClosed = () => S.settings?.phase === 'closed';
const hasMenu = () => !!(S.settings?.final_menu && isClosed());
// Startseite je nach Stand: Auflösung > Überblick (nach Abgabe oder Ende) > Abstimmen
const homeTab = () => (hasMenu() ? 'result' : isClosed() || S.me?.submitted ? 'overview' : 'vote');

// ---------- Start ----------
async function init() {
  if (!API) return renderSetupHint();
  if (AUTH.name) {
    try { await loadState(); S.i = startIndex(); S.tab = homeTab(); return renderShell(); }
    catch (e) { if (e.status !== 401) toast(e.message, true); }
  }
  renderLogin();
}

function renderSetupHint() {
  $('#app').innerHTML = `<div class="hero"><div class="pot">🛠️</div><h1>Fast fertig</h1>
  <p class="lead">Die Seite kennt ihren Server noch nicht. Trag in <b>config.js</b> die Adresse deines Cloudflare Workers ein (Schritt 5 in SETUP.md) und lade die Seite neu.</p></div>`;
}

async function loadState() {
  const st = await api('/api/state');
  S.me = st.me; S.settings = st.settings; S.dishes = st.dishes; S.progress = st.progress;
  S.persons ??= Number(store.get('we_persons')) || st.settings.persons;
}

// ---------- Gerüst ----------
function tabs() {
  const t = [];
  if (hasMenu()) t.push(['result', '🎄 Auflösung']);
  if (!isClosed()) t.push(['vote', '🗳️ Abstimmen'], ['mine', '📝 Meine Antworten'], ['ideas', '💡 Ideen']);
  t.push(['overview', '📊 Überblick'], ['archive', '📚 Archiv']);
  if (S.me.admin) t.push(['admin', '🔧 Admin']);
  return t;
}

function countdown() {
  const d = S.settings.deadline; if (!d) return '';
  const ms = new Date(d) - Date.now();
  if (isNaN(ms)) return '';
  if (ms <= 0) return 'Die Abstimmungszeit ist um. Gleich wird aufgelöst.';
  const days = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5);
  return `Abstimmung endet in ${days > 0 ? days + ' Tg. ' : ''}${h} Std.`;
}

function renderShell() {
  if (hasMenu() && !['result', 'overview', 'archive', 'admin'].includes(S.tab)) S.tab = 'result';
  if (isClosed() && !hasMenu() && !['overview', 'archive', 'admin'].includes(S.tab)) S.tab = 'overview';
  const fresh = todo().length;
  $('#app').innerHTML = `
    <header class="top">
      <div class="brand">🍲 <span>${esc(S.settings.title)}</span></div>
      <div class="who"><span>${esc(S.me.name)}</span><button data-act="switch">👥 Wechseln</button><button data-act="help" aria-label="Anleitung">?</button></div>
    </header>
    <div class="countdown">${esc(countdown())}</div>
    <nav class="tabs" aria-label="Bereiche">${tabs().map(([k, l]) =>
      `<button class="tab" data-act="tab" data-id="${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${l}${k === 'vote' && fresh ? `<span class="dot">${fresh}</span>` : ''}</button>`).join('')}</nav>
    <main id="view"></main>
    ${S.me.admin ? '' : '<footer class="foot noprint"><button data-act="tab" data-id="admin">Admin-Bereich</button></footer>'}`;
  renderView();
}

function setTab(t) { S.tab = t; renderShell(); scrollTo({ top: 0 }); }

async function renderView() {
  const token = ++viewToken; const v = $('#view'); if (!v) return;
  const views = { vote: viewVote, mine: viewMine, ideas: viewIdeas, overview: viewOverview, archive: viewArchive, admin: viewAdmin, result: viewResult };
  const html = await (views[S.tab] || viewVote)();
  if (token !== viewToken) return;
  v.innerHTML = html;
  if (S.tab === 'result') afterResult();
}

// ---------- Abstimmen ----------
function dayChip(d, val) {
  return `<button data-act="day" data-id="${esc(d.id)}" data-v="${esc(val)}" class="${(d.my_day ?? S.pending[d.id]) === val ? 'on' : ''}" ${d.locked ? 'disabled' : ''}>${esc(val === 'egal' ? 'Egal' : val)}</button>`;
}

function cardHTML(d, idx, total) {
  const [c1, c2] = d.colors || ['#b4452f', '#e0a458'];
  const days = S.settings.days;
  const sc = d.my_score;
  const done = rated().length;
  return `<div class="card" id="card">
    <div class="pic" style="background:linear-gradient(135deg,${esc(c1)},${esc(c2)})">
      <span class="emoji" aria-hidden="true">${esc(d.emoji)}</span>
      ${d.image_url ? `<img src="${esc(d.image_url)}" alt="${esc(d.name)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}
      <span class="tag">${esc(CAT_LABEL[d.category])}</span>
      ${d.is_custom ? `<span class="new">Idee von ${esc(d.added_by || '?')}</span>` : ''}
      ${d.image_url && d.image_credit ? `<span class="credit">${esc(d.image_credit)}</span>` : ''}
    </div>
    <div class="body">
      <h2>${esc(d.name)}</h2>
      <p class="blurb">${esc(d.blurb)}</p>
      <div class="meta">
        ${d.time_min ? `<span class="chip">⏱ ${d.time_min} Min.</span>` : ''}
        ${d.difficulty ? `<span class="chip">${['', 'leicht', 'mittel', 'aufwendig'][d.difficulty]}</span>` : ''}
        ${d.vegetarian ? `<span class="chip pine">vegetarisch</span>` : ''}
        ${sc !== null && sc !== undefined ? `<span class="chip berry" style="background:#e4e9f6;color:#2a3a6d;border-color:#cfd7ee">deine Wahl: ${sc > 0 ? '+' : ''}${sc}</span>` : ''}
      </div>
      ${d.locked ? `<p class="locknote">${sc == null ? 'Abgegeben: Dieses Gericht zählt bei dir als „egal“.' : 'Abgegeben: Deine Bewertung ist final.'} Kommentieren geht weiter.</p>` : ''}
      <div class="scores" role="group" aria-label="Punkte vergeben">
        ${SCORES.map((s) => `<button data-act="score" data-id="${esc(d.id)}" data-v="${s.v}" class="${sc === s.v ? 'on' : ''}" aria-pressed="${sc === s.v}" ${d.locked ? 'disabled' : ''}><b>${s.v > 0 ? '+' + s.v : s.v}</b><span>${s.l}</span></button>`).join('')}
      </div>
      <div class="days"><small>Wunschtag</small>${days.map((x) => dayChip(d, x)).join('')}${dayChip(d, 'egal')}</div>
      ${d.ingredients?.length ? `<details class="recipe"><summary>Zutaten und Zubereitung ansehen</summary>
        <p class="small" style="color:#5a6791">Mengen für 6 Personen</p>
        <ul>${d.ingredients.map((i) => `<li>${esc(fmtAmt(i.amount, i.unit))} ${esc(i.item)}</li>`).join('')}</ul>
        <ol>${(d.steps || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>` : ''}
      <div class="cardfoot">
        <button class="btn ghost small" data-act="comments" data-id="${esc(d.id)}">💬 Kommentare${d.comment_count ? ` (${d.comment_count})` : ''}</button>
        ${sc !== null && sc !== undefined && !d.locked ? `<button class="btn ghost small" data-act="unvote" data-id="${esc(d.id)}">Bewertung zurücknehmen</button>` : ''}
      </div>
    </div></div>`;
}

function viewVote() {
  const list = order(); if (!list.length) return '<p class="muted">Noch keine Gerichte.</p>';
  S.i = Math.min(Math.max(0, S.i), list.length - 1);
  const d = list[S.i]; const done = rated().length; const total = list.length;
  const pills = CAT_ORDER.map((c) => {
    const l = list.filter((x) => x.category === c); if (!l.length) return '';
    const r = l.filter((x) => x.my_score != null).length;
    return `<button data-act="jumpcat" data-id="${c}" class="${d.category === c ? 'on' : ''}">${CAT_EMOJI[c]} ${CAT_LABEL[c]} ${r}/${l.length}</button>`;
  }).join('');
  const pct = Math.round(done / total * 100);
  const doneBanner = done === total || (S.i === list.length - 1) ? `
    <div class="panel center"><h3>${S.me.submitted ? 'Abgegeben' : done === total ? 'Alles bewertet!' : 'Fast geschafft'}</h3>
      <p class="muted">${S.me.submitted ? 'Deine Bewertungen sind final. Kommentare kannst du weiter ändern.' : 'Mit der Abgabe schaltest du den Überblick frei. Danach sind deine Bewertungen final, Kommentare bleiben änderbar.'}</p>
      ${S.me.submitted ? `<button class="btn" data-act="tab" data-id="overview">Zum Überblick</button>` : `<button class="btn" data-act="submit">Abstimmung abgeben</button>`}
    </div>` : '';
  return `
    ${S.me.submitted ? '<div class="panel small" style="margin-top:0">✅ Du hast abgegeben. Deine Bewertungen sind final, Kommentare kannst du weiter ändern. Neue Ideen kannst du noch bewerten.</div>' : ''}
    <div class="catpills">${pills}</div>
    <div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
    <p class="muted small" style="margin:0 0 10px">Gericht ${S.i + 1} von ${total}. ${done} bewertet.</p>
    ${cardHTML(d)}
    <div class="nav2"><button class="btn ghost" data-act="prev" ${S.i === 0 ? 'disabled' : ''}>‹ Zurück</button>
      <button class="btn ghost" data-act="next" ${S.i >= total - 1 ? 'disabled' : ''}>${d.my_score == null ? 'Überspringen' : 'Weiter'} ›</button></div>
    ${doneBanner}`;
}

async function vote(id, score) {
  const d = byId()[id]; if (!d) return;
  const day = d.my_day ?? S.pending[id] ?? null;
  const before = { s: d.my_score, d: d.my_day };
  d.my_score = score; d.my_day = day; delete S.pending[id];
  try { await api('/api/vote', { method: 'PUT', body: { dish_id: id, score, day } }); }
  catch (e) { d.my_score = before.s; d.my_day = before.d; toast(e.message, true); }
}

// ---------- Meine Antworten ----------
function viewMine() {
  const days = S.settings.days;
  const f = S.filter;
  const list = order().filter((d) => f === 'all' || (f === 'open' ? d.my_score == null : d.my_score != null));
  const grp = CAT_ORDER.map((c) => {
    const l = list.filter((d) => d.category === c); if (!l.length) return '';
    return `<div class="group"><h3>${CAT_EMOJI[c]} ${CAT_LABEL[c]}</h3></div><div class="list">${l.map((d) => `
      <div class="item"><div class="e">${esc(d.emoji)}</div>
        <div><div class="t">${esc(d.name)}${d.is_custom ? ' <span class="chip gold">Idee</span>' : ''}</div>
          <button class="btn ghost small" style="margin-top:4px" data-act="comments" data-id="${esc(d.id)}">💬 ${d.comment_count || 0}</button></div>
        <div class="sel">
          <select data-act="mscore" data-id="${esc(d.id)}" aria-label="Punkte für ${esc(d.name)}" ${d.locked ? 'disabled' : ''}>
            <option value="" ${d.my_score == null ? 'selected' : ''}>nicht bewertet</option>
            ${SCORES.map((s) => `<option value="${s.v}" ${d.my_score === s.v ? 'selected' : ''}>${s.v > 0 ? '+' : ''}${s.v} ${s.l}</option>`).join('')}
          </select>
          <select data-act="mday" data-id="${esc(d.id)}" aria-label="Wunschtag für ${esc(d.name)}" ${d.my_score == null || d.locked ? 'disabled' : ''}>
            <option value="">Tag offen</option>
            ${[...days, 'egal'].map((x) => `<option value="${esc(x)}" ${d.my_day === x ? 'selected' : ''}>${x === 'egal' ? 'Egal' : esc(x)}</option>`).join('')}
          </select></div></div>`).join('')}</div>`;
  }).join('');
  return `<div class="panel row"><div style="flex:2 1 220px"><h3>${rated().length} von ${S.dishes.length} bewertet</h3>
      <p class="muted small">Bis zur Abgabe kannst du alles ändern. Danach sind die Bewertungen final, nur Kommentare bleiben änderbar.</p></div>
    <select data-act="filter" aria-label="Filter"><option value="all" ${f === 'all' ? 'selected' : ''}>Alle</option><option value="open" ${f === 'open' ? 'selected' : ''}>Noch offen</option><option value="done" ${f === 'done' ? 'selected' : ''}>Bewertet</option></select>
    ${S.me.submitted ? '' : '<button class="btn" data-act="submit">Abgeben</button>'}</div>
    ${grp || '<p class="muted center">Nichts in dieser Ansicht.</p>'}`;
}

// ---------- Ideen ----------
function viewIdeas() {
  const mine = S.dishes.filter((d) => d.is_custom);
  return `<div class="panel"><h3>Eigene Idee einbringen</h3>
    <form id="ideaForm">
      <div class="row"><div><label for="in">Name des Gerichts</label><input id="in" type="text" maxlength="80" required placeholder="z. B. Fondue Chinoise"></div>
        <div><label for="ic">Kategorie</label><select id="ic">${CAT_ORDER.map((c) => `<option value="${c}">${CAT_LABEL[c]}</option>`).join('')}</select></div>
        <div style="flex:0 1 90px"><label for="ie">Emoji</label><input id="ie" type="text" maxlength="4" placeholder="🍲"></div></div>
      <label for="ib">Kurzbeschreibung (optional)</label><input id="ib" type="text" maxlength="300" placeholder="Warum wäre das etwas für uns?">
      <label for="ii">Bild-Link (optional, https://…)</label><input id="ii" type="url" placeholder="https://…">
      <button class="btn" style="margin-top:14px" type="submit">Idee hinzufügen</button>
    </form></div>
    <div class="group"><h3>Ideen aus der Runde</h3></div>
    <div class="list">${mine.map((d) => `<div class="item"><div class="e">${esc(d.emoji)}</div>
      <div><div class="t">${esc(d.name)}</div><div class="muted small">von ${esc(d.added_by || '?')} · ${esc(CAT_LABEL[d.category])}</div></div>
      <div>${d.my_score == null ? `<button class="btn small" data-act="goto" data-id="${esc(d.id)}">Bewerten</button>` : `<span class="chip gold">${d.my_score > 0 ? '+' : ''}${d.my_score}</span>`}</div></div>`).join('') || '<p class="muted">Noch keine eigenen Ideen. Sei die Erste oder der Erste.</p>'}</div>`;
}

// ---------- Überblick ----------
const todo = () => S.dishes.filter((d) => !d.locked && d.my_score == null);

function daysBody(sm) {
  const rows = S.settings.days.map((day) => {
    const list = S.dishes
      .map((d) => ({ d, n: sm[d.id]?.days?.[day] || 0, tot: sm[d.id]?.total ?? 0 }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n || b.tot - a.tot);
    const wishes = list.reduce((s, x) => s + x.n, 0);
    return `<div class="group"><h3>${esc(day)}</h3><span class="muted small">${wishes ? wishes + ' Wünsche' : ''}</span></div>` +
      (list.length
        ? `<div class="list">${list.slice(0, 6).map((x) => `<div class="item" style="grid-template-columns:40px 1fr auto"><div class="e">${esc(x.d.emoji)}</div>
            <div><div class="t">${esc(x.d.name)}</div><div class="muted small">${esc(CAT_LABEL[x.d.category])}, ${x.tot > 0 ? '+' : ''}${x.tot} Punkte</div></div>
            <span class="chip gold">${x.n}× gewünscht</span></div>`).join('')}${list.length > 6 ? `<p class="muted small">und ${list.length - 6} weitere</p>` : ''}</div>`
        : '<p class="muted small">Für diesen Tag hat noch niemand etwas gewünscht.</p>');
  }).join('');
  return rows + '<p class="muted small" style="margin-top:18px">Gezählt werden Wunschtage bei positiv bewerteten Gerichten. „Egal“ zählt für keinen bestimmten Tag.</p>';
}

async function viewOverview() {
  const locked = !(S.me.submitted || S.me.admin || isClosed());
  if (locked) return `<div class="panel lock"><div class="big">🔒</div><h2>Noch zugedeckt</h2>
    <p class="muted" style="max-width:420px;margin:10px auto">Damit sich niemand beeinflussen lässt, siehst du die Ergebnisse erst, wenn du deine eigene Abstimmung abgegeben hast.</p>
    <button class="btn" data-act="submit" style="margin-top:12px">Jetzt abgeben</button></div>`;
  let ov;
  try { [ov] = await Promise.all([api('/api/overview'), loadState()]); } catch (e) { return `<p class="muted">${esc(e.message)}</p>`; }
  S.overview = ov;
  const sm = Object.fromEntries(ov.stats.map((s) => [s.id, s]));
  const showNames = !!ov.votes;
  const open = todo().length;
  const head = `
    ${open ? `<div class="panel row"><div><b>${open} Gerichte warten auf deine Stimme.</b><p class="muted small">Neue Ideen sind dazugekommen. Gib auch dafür Punkte ab.</p></div><button class="btn" data-act="tab" data-id="vote">Bewerten</button></div>` : ''}
    <div class="panel"><h3>${ov.people.filter((p) => p.submitted).length} von ${ov.people.length} haben abgegeben</h3>
      <div class="row" style="gap:6px;margin-top:8px">${ov.people.map((p) => `<span class="chip ${p.submitted ? 'pine' : ''}" style="flex:0 0 auto">${p.submitted ? '✓' : '…'} ${esc(p.name)}</span>`).join('')}</div></div>
    <div class="catpills">${[['rank', 'Rangliste'], ['days', 'Nach Tagen']].map(([k, l]) => `<button data-act="ovmode" data-id="${k}" class="${S.ovMode === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (S.ovMode === 'days') return head + daysBody(sm);

  const cats = S.ovCat === 'all' ? CAT_ORDER : [S.ovCat];
  const body = cats.map((c) => {
    const list = S.dishes.filter((d) => d.category === c).sort((a, b) => (sm[b.id]?.total ?? 0) - (sm[a.id]?.total ?? 0) || (sm[b.id]?.avg ?? 0) - (sm[a.id]?.avg ?? 0));
    return `<div class="group"><h3>${CAT_EMOJI[c]} ${CAT_LABEL[c]}</h3></div>` + list.map((d, i) => {
      const s = sm[d.id] || { n: 0, total: 0, avg: 0, loves: 0, vetos: 0, pos: 0, neg: 0, days: {} };
      const topDay = Object.entries(s.days).filter(([k]) => k !== 'egal').sort((a, b) => b[1] - a[1])[0];
      const contested = s.pos >= 2 && s.neg >= 2;
      const names = showNames ? ov.votes.filter((v) => v.dish_id === d.id).sort((a, b) => b.score - a.score) : [];
      const mineTxt = d.my_score != null ? `deins: ${d.my_score > 0 ? '+' : ''}${d.my_score}` : d.locked ? 'von dir nicht bewertet' : '<span style="color:var(--gold)">von dir noch offen</span>';
      return `<div class="rank"><div class="n">${i + 1}</div><div class="e">${esc(d.emoji)}</div>
        <div><div class="t" style="font-weight:600">${esc(d.name)} ${contested ? '<span class="chip berry">Streitfall</span>' : ''}${d.is_custom ? ' <span class="chip gold">Idee</span>' : ''}</div>
          <div class="bar" title="Durchschnitt ${s.avg.toFixed(1)}"><i style="width:${s.n ? Math.max(3, (s.avg + 2) / 5 * 100) : 0}%"></i></div>
          <div class="stats"><span><b style="color:var(--snow)">${s.total > 0 ? '+' : ''}${s.total}</b> Punkte</span><span>Ø ${s.n ? s.avg.toFixed(1).replace('.', ',') : '-'}</span><span>${s.n} Stimmen</span>
            ${s.loves ? `<span>🔥 ${s.loves}× Unbedingt</span>` : ''}${s.vetos ? `<span>🚫 ${s.vetos}× Bloß nicht</span>` : ''}
            ${topDay ? `<span>📅 meist ${esc(topDay[0])} (${topDay[1]})</span>` : ''}
            <span>${mineTxt}</span>
            <button class="btn ghost small" style="padding:1px 9px" data-act="comments" data-id="${esc(d.id)}">💬 ${d.comment_count || 0}</button></div>
          ${names.length ? `<details class="small" style="margin-top:4px"><summary class="muted">Wer hat wie gestimmt</summary>${names.map((v) => `${esc(v.name)} <b>${v.score > 0 ? '+' : ''}${v.score}</b>${v.day ? ' (' + esc(v.day) + ')' : ''}`).join(' · ')}</details>` : ''}
        </div></div>`;
    }).join('');
  }).join('');
  return head + `<div class="catpills">${[['all', 'Alle'], ...CAT_ORDER.map((c) => [c, CAT_LABEL[c]])].map(([k, l]) => `<button data-act="ovcat" data-id="${k}" class="${S.ovCat === k ? 'on' : ''}">${l}</button>`).join('')}</div>` + body;
}

// ---------- Archiv ----------
async function viewArchive() {
  let r; try { r = await api('/api/archive'); } catch (e) { return `<p class="muted">${esc(e.message)}</p>`; }
  if (!r.archive.length) return `<div class="panel lock"><div class="big">📚</div><h3>Noch nichts archiviert</h3><p class="muted">Nach der Auflösung speichert der Admin das Menü und die Listen hier, damit ihr nächstes Jahr nachschauen könnt.</p></div>`;
  S.archive = r.archive;
  return r.archive.map((a) => {
    const dd = a.data || {}; const dm = dd.dishes || {};
    const menu = dd.menu || { days: [] };
    const groups = buildShopping(menu, dm, dd.persons || 6);
    return `<details class="panel"><summary style="cursor:pointer"><h3 style="display:inline">${esc(a.title)}</h3> <span class="muted small">${esc(a.year)} · ${dd.persons || 6} Personen</span></summary>
      ${(menu.days || []).map((d) => `<p><b>${esc(d.day)}</b>: ${['suppen', 'mittag', 'nachtisch'].map((k) => d[k] && dm[d[k]] ? `${esc(dm[d[k]].emoji)} ${esc(dm[d[k]].name)}` : '').filter(Boolean).join(' · ')}</p>`).join('')}
      ${menu.extras?.length ? `<p class="muted">Extras: ${menu.extras.map((id) => dm[id] ? esc(dm[id].emoji + ' ' + dm[id].name) : '').join(', ')}</p>` : ''}
      ${dd.top?.length ? `<p class="muted small">Beliebteste: ${dd.top.map((t) => esc(t.emoji + ' ' + t.name)).join(', ')}</p>` : ''}
      <div class="row noprint"><button class="btn small ghost" data-act="arch-dl" data-id="${a.id}">Einkaufsliste speichern (.txt)</button>
        ${S.me.admin ? `<button class="btn small ghost" data-act="arch-del" data-id="${a.id}">Löschen</button>` : ''}</div>
      <details style="margin-top:8px"><summary class="muted small">Einkaufsliste ansehen</summary>${groups.map((g) => `<div class="aisle">${esc(g.aisle)}</div><ul>${g.items.map((i) => `<li>${esc(fmtAmt(i.amount, i.unit))} ${esc(i.item)}</li>`).join('')}</ul>`).join('')}</details>
    </details>`;
  }).join('');
}

// ---------- Auflösung ----------
const menuKey = () => 'we_rev_' + btoa(unescape(encodeURIComponent(JSON.stringify(S.settings.final_menu)))).slice(0, 40);

function slotHTML(label, d) { return d ? `<div class="slot"><span class="e">${esc(d.emoji)}</span><div><small>${label}</small>${esc(d.name)}</div></div>` : ''; }

function doorsHTML(menu, dm, open) {
  return `<div class="doors">${menu.days.map((d, i) => `
    <div class="door ${open ? 'open' : ''}" data-i="${i}"><div class="in">
      <div class="face front"><b>${esc(String(parseInt(d.day) || d.day.slice(0, 2)))}</b><span>${esc(d.day)}</span></div>
      <div class="face back"><h3>${esc(d.day)}</h3>
        ${slotHTML('Zum Start', dm[d.suppen])}${slotHTML('Hauptgang', dm[d.mittag])}${slotHTML('Nachtisch', dm[d.nachtisch])}
        ${!d.suppen && !d.mittag && !d.nachtisch ? '<p class="muted">Frei</p>' : ''}</div></div></div>`).join('')}</div>
    ${menu.extras?.length ? `<p class="center muted">Zum Naschen zwischendurch: ${menu.extras.map((id) => dm[id] ? esc(dm[id].emoji + ' ' + dm[id].name) : '').filter(Boolean).join(', ')}</p>` : ''}`;
}

function viewResult() {
  const menu = S.settings.final_menu; const dm = byId();
  if (!menu) return '<p class="muted">Das Menü ist noch nicht veröffentlicht.</p>';
  const seen = store.get(menuKey()) === '1';
  if (!seen) return `<div class="reveal-intro" id="intro"><div class="big">🎁</div><h2>Das Menü steht</h2>
    <p class="muted" style="max-width:420px;margin:10px auto 20px">${S.progress.submitted} Stimmen sind ausgewertet. Mach die Türchen auf.</p>
    <button class="btn" data-act="reveal">Türchen öffnen</button></div><div id="doorsHere"></div>`;
  return resultBody(menu, dm, S.persons, true);
}

function resultBody(menu, dm, persons, open) {
  const sub = [['menu', 'Menü'], ['shop', 'Einkaufsliste'], ['cook', 'Kochplan & Rezepte']];
  return `<div class="subtabs noprint">${sub.map(([k, l]) => `<button class="tab" data-act="rtab" data-id="${k}" ${S.rtab === k ? 'aria-current="page"' : ''}>${l}</button>`).join('')}
    <span style="flex:1"></span><label class="small" style="margin:0;display:flex;align-items:center;gap:6px">Personen <input type="number" min="1" max="50" value="${persons}" data-act="persons" style="width:70px"></label></div>
    ${S.rtab === 'menu' ? doorsHTML(menu, dm, open) + `<p class="center noprint"><button class="btn ghost" onclick="print()">Menü drucken</button></p>` : ''}
    ${S.rtab === 'shop' ? shopHTML(menu, dm, persons) : ''}
    ${S.rtab === 'cook' ? cookHTML(menu, dm, persons) : ''}`;
}

function shopMenu(menu) {
  if (S.shopDay === 'all') return menu;
  const day = menu.days.find((d) => d.day === S.shopDay);
  return { days: day ? [day] : [], extras: [] };
}
const shopTitle = () => S.settings.title + (S.shopDay === 'all' ? '' : ' (' + S.shopDay + ')');

function shopHTML(menu, dm, persons) {
  const groups = buildShopping(shopMenu(menu), dm, persons);
  const key = 'we_chk_' + persons + '_' + S.shopDay + '_' + menuKey();
  let chk = {}; try { chk = JSON.parse(store.get(key, '{}')); } catch {}
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  return `<div class="panel"><div class="row noprint"><div><h3>Einkaufsliste für ${persons} Personen</h3><p class="muted small">${total} Posten, nach Abteilung sortiert. Häkchen bleiben auf diesem Gerät gespeichert.</p></div>
      <select data-act="shopday" aria-label="Einkaufsliste für" style="flex:0 1 150px"><option value="all">Alle Tage</option>${menu.days.map((d) => `<option value="${esc(d.day)}" ${S.shopDay === d.day ? 'selected' : ''}>nur ${esc(d.day)}</option>`).join('')}</select>
      <button class="btn small ghost" data-act="copyshop">Kopieren</button><button class="btn small ghost" data-act="dlshop">.txt</button><button class="btn small ghost" onclick="print()">Drucken</button></div>
    ${groups.map((g) => `<div class="aisle">${esc(g.aisle)}</div><div class="shop">${g.items.map((i) => `
      <label class="${chk[i.key] ? 'done' : ''}"><input type="checkbox" data-act="chk" data-id="${esc(key)}" data-k="${esc(i.key)}" ${chk[i.key] ? 'checked' : ''}>
        <span class="amt">${esc(fmtAmt(i.amount, i.unit))}</span><span>${esc(i.item)}<span class="from">${esc(i.from.join(', '))}</span></span></label>`).join('')}</div>`).join('')}</div>`;
}

function cookHTML(menu, dm, persons) {
  const meal = store.get('we_meal', '18:00'); const f = persons / 6;
  const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
  const fmtT = (m) => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const recipe = (d) => `<details class="panel" style="margin:8px 0"><summary style="cursor:pointer"><b>${esc(d.emoji)} ${esc(d.name)}</b> <span class="muted small">${d.time_min ? d.time_min + ' Min.' : ''}</span></summary>
      <ul>${(d.ingredients || []).map((i) => `<li>${esc(fmtAmt(i.amount * f, i.unit))} ${esc(i.item)}</li>`).join('')}</ul>
      <ol>${(d.steps || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>`;
  return `<div class="panel row noprint"><div><h3>Wann soll gegessen werden?</h3><p class="muted small">Daraus rechne ich, wann du mit jedem Gericht anfangen solltest.</p></div>
      <input type="time" value="${esc(meal)}" data-act="meal" style="max-width:130px"></div>
    ${menu.days.map((d) => {
      const items = ['suppen', 'mittag', 'nachtisch'].map((k) => dm[d[k]]).filter(Boolean);
      const plan = items.map((x) => ({ x, at: toMin(meal) - (x.time_min || 30) })).sort((a, b) => a.at - b.at);
      return `<div class="group"><h3>${esc(d.day)}</h3></div>
        ${plan.map((p) => `<div class="tl"><span class="at">ab ${fmtT(p.at)}</span> ${esc(p.x.emoji)} ${esc(p.x.name)}</div>`).join('') || '<p class="muted">Kein Gericht geplant.</p>'}
        ${items.map(recipe).join('')}`;
    }).join('')}
    ${menu.extras?.length ? `<div class="group"><h3>Extras</h3></div>${menu.extras.map((id) => dm[id]).filter(Boolean).map(recipe).join('')}` : ''}`;
}

function afterResult() { /* Platzhalter für spätere Hooks */ }

async function doReveal() {
  const menu = S.settings.final_menu; const dm = byId();
  $('#intro').classList.add('hidden');
  $('#doorsHere').innerHTML = doorsHTML(menu, dm, false);
  const doors = $$('.door');
  for (let i = 0; i < doors.length; i++) {
    await new Promise((r) => setTimeout(r, i === 0 ? 400 : 1300));
    doors[i].classList.add('open');
    const b = doors[i].getBoundingClientRect();
    confetti(40, { x: b.left + b.width / 2, y: b.top + b.height / 2 });
  }
  await new Promise((r) => setTimeout(r, 1000));
  confetti(220);
  store.set(menuKey(), '1');
  await new Promise((r) => setTimeout(r, 1800));
  renderView();
}

// ---------- Admin ----------
async function viewAdmin() {
  if (!S.me.admin) {
    return `<div class="panel"><h3>Admin-Zugang</h3><form id="adminForm"><label for="at">Admin-Passwort</label><input id="at" type="password" autocomplete="off" required>
      <button class="btn" style="margin-top:12px" type="submit">Freischalten</button></form></div>`;
  }
  let ov; try { ov = await api('/api/overview'); } catch (e) { return `<p class="muted">${esc(e.message)}</p>`; }
  S.overview = ov;
  const st = S.settings; const sm = Object.fromEntries(ov.stats.map((s) => [s.id, s]));
  if (!S.draft) S.draft = st.final_menu ? JSON.parse(JSON.stringify(st.final_menu)) : autoMenu(S.dishes, ov.stats, st.days, ov.people.filter((p) => p.submitted).length || ov.people.length);
  const opts = (cat, sel) => `<option value="">(nichts)</option>` + S.dishes.filter((d) => d.category === cat).sort((a, b) => (sm[b.id]?.total ?? 0) - (sm[a.id]?.total ?? 0))
    .map((d) => `<option value="${esc(d.id)}" ${d.id === sel ? 'selected' : ''}>${esc(d.emoji)} ${esc(d.name)} (${sm[d.id]?.total ?? 0})</option>`).join('');
  const dl = st.deadline ? st.deadline.slice(0, 16) : '';
  return `
  <div class="panel"><h3>Status: ${isClosed() ? 'Abstimmung beendet' : 'Abstimmung läuft'}</h3>
    <p class="muted small">${ov.people.filter((p) => p.submitted).length} von ${ov.people.length} haben abgegeben. Die Zahl in Klammern bei den Gerichten sind die Gesamtpunkte.</p>
    <div class="row" style="margin-top:8px">${isClosed()
      ? `<button class="btn ghost" data-act="phase" data-id="voting">Abstimmung wieder öffnen</button>`
      : `<button class="btn berry" data-act="phase" data-id="closed">Abstimmung beenden</button>`}</div></div>

  <div class="panel"><h3>Menü zusammenstellen</h3>
    <p class="muted small">Der Vorschlag nimmt die beliebtesten Gerichte und verteilt sie nach den Wunschtagen. Du kannst alles ändern.</p>
    <div class="row"><button class="btn small" data-act="automenu">Neu vorschlagen</button></div>
    ${S.draft.days.map((d, i) => `<div class="group"><h3>${esc(d.day)}</h3></div><div class="row">
      <div><label>Zum Start</label><select data-act="dslot" data-i="${i}" data-k="suppen">${opts('suppen', d.suppen)}</select></div>
      <div><label>Hauptgang</label><select data-act="dslot" data-i="${i}" data-k="mittag">${opts('mittag', d.mittag)}</select></div>
      <div><label>Nachtisch</label><select data-act="dslot" data-i="${i}" data-k="nachtisch">${opts('nachtisch', d.nachtisch)}</select></div></div>`).join('')}
    <div class="group"><h3>Extras zum Naschen</h3></div>
    <div class="row">${[0, 1, 2].map((i) => `<select data-act="dextra" data-i="${i}">${opts('nachtisch', S.draft.extras?.[i])}</select>`).join('')}</div>
    <div class="row" style="margin-top:16px"><button class="btn ghost" data-act="savedraft">Entwurf speichern</button>
      <button class="btn" data-act="publish">Veröffentlichen & Abstimmung beenden</button>
      <button class="btn ghost" data-act="archive">Ins Archiv legen</button></div></div>

  <div class="panel"><h3>Einstellungen</h3><form id="setForm">
    <label for="stt">Titel</label><input id="stt" type="text" value="${esc(st.title)}">
    <div class="row"><div><label for="stp">Personen</label><input id="stp" type="number" min="1" max="50" value="${st.persons}"></div>
      <div><label for="std">Tage (mit Komma trennen)</label><input id="std" type="text" value="${esc(st.days.join(', '))}"></div>
      <div><label for="stl">Ende der Abstimmung</label><input id="stl" type="datetime-local" value="${esc(dl)}"></div></div>
    <button class="btn" style="margin-top:12px" type="submit">Speichern</button></form>
    <p class="muted small">Tage ändern lohnt sich nur vor der Abstimmung: Bereits abgegebene Wunschtage bleiben sonst bei den alten Namen hängen.</p></div>

  <div class="panel"><h3>Gerichte & Bilder</h3>
    <p class="muted small">Trag bei einem Gericht einen Bild-Link (https://…) ein, damit statt des Emojis ein Foto erscheint. Gut geeignet: Bilder von Unsplash oder Wikimedia Commons. Die Quellenangabe erscheint auf dem Bild.</p>
    ${CAT_ORDER.map((c) => `<div class="group"><h3>${CAT_EMOJI[c]} ${CAT_LABEL[c]}</h3></div>` + S.dishes.filter((d) => d.category === c).map((d) => `
      <details style="border-bottom:1px solid var(--line);padding:6px 0"><summary style="cursor:pointer">${esc(d.emoji)} ${esc(d.name)} ${d.image_url ? '📷' : ''}</summary>
        <div class="row"><div><label>Bild-Link</label><input type="url" id="img_${esc(d.id)}" value="${esc(d.image_url || '')}" placeholder="https://…"></div>
          <div><label>Quelle / Credit</label><input type="text" id="cr_${esc(d.id)}" value="${esc(d.image_credit || '')}" placeholder="Foto: …, CC BY-SA"></div></div>
        <div class="row" style="margin-top:8px"><button class="btn small" data-act="saveimg" data-id="${esc(d.id)}">Speichern</button>
          <button class="btn small ghost" data-act="hidedish" data-id="${esc(d.id)}">Gericht entfernen</button></div></details>`).join('')).join('')}</div>

  <div class="panel"><h3>Teilnehmende</h3>
    ${ov.people.map((p) => `<div class="row" style="padding:4px 0"><span>${p.submitted ? '✓' : '…'} ${esc(p.name)}</span>
      <span style="flex:0 0 auto"><button class="btn small ghost" data-act="preopen" data-id="${esc(p.name)}">Abgabe zurücksetzen</button>
      <button class="btn small ghost" data-act="pdel" data-id="${esc(p.name)}">Löschen</button></span></div>`).join('') || '<p class="muted">Noch niemand.</p>'}</div>

  <div class="panel"><h3>Neue Runde starten</h3><p class="muted small">Löscht alle Stimmen, Kommentare, Personen und eigenen Ideen. Archiv und Rezepte bleiben. Vorher unbedingt ins Archiv legen.</p>
    <button class="btn berry" data-act="reset">Alles zurücksetzen</button>
    <button class="btn ghost" data-act="adminout" style="margin-left:8px">Admin abmelden</button></div>`;
}

// ---------- Ereignisse ----------
async function submitVote() {
  const open = unrated().length;
  const msg = 'Abgeben ist endgültig: Danach kannst du deine Bewertungen nicht mehr ändern. Kommentare kannst du weiter schreiben und ändern.'
    + (open ? `\n\n${open} Gerichte hast du nicht bewertet. Sie zählen als „egal“.` : '');
  if (!confirm(msg)) return;
  try {
    await api('/api/submit', { method: 'POST', body: {} });
    await loadState(); confetti(160); S.tab = 'overview'; renderShell(); openDone();
  } catch (e) { toast(e.message, true); }
}

async function adminCall(path, body, okMsg) {
  try { await api(path, { method: 'POST', body }); if (okMsg) toast(okMsg); return true; }
  catch (e) { toast(e.message, true); return false; }
}

async function refreshAll(keepTab = true) { await loadState(); renderShell(); }

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]'); if (!el || el.tagName === 'SELECT' || (el.tagName === 'INPUT')) return;
  const act = el.dataset.act, id = el.dataset.id;
  const list = order();
  switch (act) {
    case 'tab': return setTab(id);
    case 'switch': return openSwitcher();
    case 'help': return openHelp();
    case 'ovmode': S.ovMode = id; return renderView();
    case 'score': { await vote(id, Number(el.dataset.v)); const next = S.i < list.length - 1; renderView(); if (next) setTimeout(() => { if (list[S.i]?.id === id) { S.i++; renderView(); scrollTo({ top: 0, behavior: 'smooth' }); } }, 380); return; }
    case 'day': {
      const d = byId()[id]; const v = el.dataset.v; const cur = d.my_day ?? S.pending[id];
      if (d.my_score == null) { S.pending[id] = cur === v ? undefined : v; return renderView(); }
      d.my_day = cur === v ? null : v;
      try { await api('/api/vote', { method: 'PUT', body: { dish_id: id, score: d.my_score, day: d.my_day } }); } catch (err) { toast(err.message, true); }
      return renderView();
    }
    case 'unvote': { const d = byId()[id]; try { await api('/api/vote?dish_id=' + encodeURIComponent(id), { method: 'DELETE' }); d.my_score = null; d.my_day = null; renderShell(); } catch (err) { toast(err.message, true); } return; }
    case 'prev': S.i--; renderView(); return scrollTo({ top: 0 });
    case 'next': S.i++; renderView(); return scrollTo({ top: 0 });
    case 'jumpcat': S.i = Math.max(0, list.findIndex((d) => d.category === id)); return renderView();
    case 'goto': S.i = list.findIndex((d) => d.id === id); return setTab('vote');
    case 'comments': return openComments(id);
    case 'submit': return submitVote();
    case 'ovcat': S.ovCat = id; return renderView();
    case 'reveal': return doReveal();
    case 'rtab': S.rtab = id; return renderView();
    case 'copyshop': { const g = buildShopping(shopMenu(S.settings.final_menu), byId(), S.persons); try { await navigator.clipboard.writeText(shoppingText(g, shopTitle())); toast('Liste kopiert'); } catch { toast('Kopieren nicht möglich', true); } return; }
    case 'dlshop': { const g = buildShopping(shopMenu(S.settings.final_menu), byId(), S.persons); return download('einkaufsliste.txt', shoppingText(g, shopTitle())); }
    case 'arch-dl': { const a = S.archive.find((x) => x.id == id); const dd = a.data; return download(`einkaufsliste-${a.year}.txt`, shoppingText(buildShopping(dd.menu, dd.dishes, dd.persons || 6), a.title)); }
    case 'arch-del': if (confirm('Diesen Archiv-Eintrag wirklich löschen?')) { try { await api('/api/admin/archive/' + id, { method: 'DELETE' }); renderView(); } catch (err) { toast(err.message, true); } } return;
    // Admin
    case 'phase': if (await adminCall('/api/admin/settings', { phase: id }, id === 'closed' ? 'Abstimmung beendet' : 'Abstimmung wieder offen')) await refreshAll(); return;
    case 'automenu': { const ov = S.overview; S.draft = autoMenu(S.dishes, ov.stats, S.settings.days, ov.people.filter((p) => p.submitted).length || ov.people.length); return renderView(); }
    case 'savedraft': if (await adminCall('/api/admin/menu', { menu: S.draft }, 'Entwurf gespeichert')) await refreshAll(); return;
    case 'publish': if (confirm('Menü veröffentlichen und die Abstimmung beenden? Alle sehen dann die Auflösung.')) { if (await adminCall('/api/admin/menu', { menu: { ...S.draft, persons: S.settings.persons }, close: true }, 'Veröffentlicht')) { S.persons = S.settings.persons; S.tab = 'result'; await refreshAll(); } } return;
    case 'archive': {
      const menu = S.draft; const dm = {}; for (const i of menuDishIds(menu)) { const d = byId()[i]; if (d) dm[i] = { id: d.id, name: d.name, emoji: d.emoji, ingredients: d.ingredients, steps: d.steps, time_min: d.time_min, category: d.category }; }
      const sm = Object.fromEntries(S.overview.stats.map((s) => [s.id, s]));
      const top = S.dishes.map((d) => ({ name: d.name, emoji: d.emoji, total: sm[d.id]?.total ?? 0 })).sort((a, b) => b.total - a.total).slice(0, 8);
      const year = new Date().getFullYear();
      if (await adminCall('/api/admin/archive', { title: S.settings.title, year, data: { menu, dishes: dm, persons: S.persons || S.settings.persons, top, participants: S.overview.people.length } }, 'Im Archiv gespeichert')) setTab('archive'); return;
    }
    case 'saveimg': if (await adminCall('/api/admin/dish', { id, image_url: $('#img_' + id).value.trim(), image_credit: $('#cr_' + id).value.trim() }, 'Gespeichert')) await loadState(); return;
    case 'hidedish': if (confirm('Dieses Gericht aus der Liste entfernen?') && await adminCall('/api/admin/dish', { id, delete: true }, 'Entfernt')) { await loadState(); renderView(); } return;
    case 'preopen': if (await adminCall('/api/admin/participant', { name: id, action: 'reopen' }, 'Zurückgesetzt')) renderView(); return;
    case 'pdel': if (confirm(`${id} samt allen Stimmen löschen?`) && await adminCall('/api/admin/participant', { name: id, action: 'delete' }, 'Gelöscht')) renderView(); return;
    case 'reset': { const t = prompt('Das löscht alle Stimmen. Zur Bestätigung RESET eintippen:'); if (t === 'RESET' && await adminCall('/api/admin/reset', { confirm: 'RESET' }, 'Neue Runde gestartet')) { S.draft = null; await refreshAll(); } return; }
    case 'adminout': AUTH.admin = ''; store.del('we_admin'); S.me.admin = false; S.draft = null; return setTab('vote');
  }
});

document.addEventListener('change', async (e) => {
  const el = e.target; const act = el.dataset?.act; if (!act) return; const id = el.dataset.id;
  if (act === 'mscore') {
    const d = byId()[id];
    if (el.value === '') { try { await api('/api/vote?dish_id=' + encodeURIComponent(id), { method: 'DELETE' }); d.my_score = null; d.my_day = null; } catch (err) { toast(err.message, true); } }
    else await vote(id, Number(el.value));
    return renderShell();
  }
  if (act === 'mday') {
    const d = byId()[id]; const prev = d.my_day; d.my_day = el.value || null;
    try { await api('/api/vote', { method: 'PUT', body: { dish_id: id, score: d.my_score, day: d.my_day } }); toast('Gespeichert'); } catch (err) { d.my_day = prev; toast(err.message, true); }
    return;
  }
  if (act === 'filter') { S.filter = el.value; return renderView(); }
  if (act === 'shopday') { S.shopDay = el.value; return renderView(); }
  if (act === 'persons') { S.persons = Math.min(50, Math.max(1, Number(el.value) || 6)); store.set('we_persons', S.persons); return renderView(); }
  if (act === 'meal') { store.set('we_meal', el.value || '18:00'); return renderView(); }
  if (act === 'chk') {
    let chk = {}; try { chk = JSON.parse(store.get(el.dataset.id, '{}')); } catch {}
    chk[el.dataset.k] = el.checked; store.set(el.dataset.id, JSON.stringify(chk));
    el.closest('label').classList.toggle('done', el.checked); return;
  }
  if (act === 'dslot') { S.draft.days[Number(el.dataset.i)][el.dataset.k] = el.value || null; return; }
  if (act === 'dextra') { const ex = S.draft.extras || []; ex[Number(el.dataset.i)] = el.value || null; S.draft.extras = ex.filter(Boolean); return; }
});

document.addEventListener('submit', async (e) => {
  const f = e.target;
  if (f.id === 'ideaForm') {
    e.preventDefault();
    try {
      await api('/api/dishes', { method: 'POST', body: { name: $('#in').value, category: $('#ic').value, emoji: $('#ie').value, blurb: $('#ib').value, image_url: $('#ii').value } });
      toast('Idee ist drin. Alle können jetzt dafür abstimmen.'); confetti(60); await loadState(); renderShell();
    } catch (err) { toast(err.message, true); }
  }
  if (f.id === 'adminForm') {
    e.preventDefault(); AUTH.admin = $('#at').value;
    try { const r = await api('/api/admin/check'); if (!r.admin) throw new Error('Passwort stimmt nicht'); store.set('we_admin', AUTH.admin); S.me.admin = true; renderShell(); }
    catch (err) { AUTH.admin = ''; toast(err.message, true); }
  }
  if (f.id === 'setForm') {
    e.preventDefault();
    const dl = $('#stl').value;
    if (await adminCall('/api/admin/settings', { title: $('#stt').value, persons: Number($('#stp').value), days: $('#std').value.split(',').map((x) => x.trim()).filter(Boolean), deadline: dl ? new Date(dl).toISOString() : '' }, 'Gespeichert')) { S.draft = null; await refreshAll(); }
  }
});

document.addEventListener('keydown', (e) => {
  if (S.tab !== 'vote' || !S.me || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.key === 'ArrowRight' && S.i < S.dishes.length - 1) { S.i++; renderView(); }
  if (e.key === 'ArrowLeft' && S.i > 0) { S.i--; renderView(); }
});

init();
