// Überblick (Rangliste, Tage, Matrix, Geschmacksanalyse) und Einkauf/Kochplan
const fs1 = (x) => Fun.f1(x);
const sgn = (n) => (n > 0 ? '+' + n : String(n));

function recipeHTML(d, persons) {
  const f = (persons || 6) / 6;
  return `<p class="small muted">Mengen für ${persons || 6} Personen</p>
    <ul>${(d.ingredients || []).map((i) => `<li>${esc(Shop.fmtQty((Number(i.amount) || 0) * f, i.unit))} ${esc(i.item)}</li>`).join('')}</ul>
    <ol>${(d.steps || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`;
}

function voteChips(list) {
  return list.map((v) => `<span class="vc s${v.score}" title="${esc(v.name)}: ${sgn(v.score)}${v.day && v.day !== 'egal' ? ', Wunsch ' + esc(v.day) : ''}">${esc(v.name)} <b>${sgn(v.score)}</b></span>`).join('');
}

function ovStats(ov) {
  const sm = Object.fromEntries(ov.stats.map((s) => [s.id, s]));
  const vb = {}; for (const v of ov.votes || []) (vb[v.dish_id] ||= []).push(v);
  return { sm, vb };
}

function ovRank(ov) {
  const { sm, vb } = ovStats(ov);
  const q = (S.ovQ || '').toLowerCase().trim();
  const F = S.ovFilter || 'all';
  const me = S.me.name;
  const cats = S.ovCat === 'all' ? CAT_ORDER : [S.ovCat];
  const sorter = {
    total: (a, b) => (sm[b.id]?.total ?? 0) - (sm[a.id]?.total ?? 0) || (sm[b.id]?.avg ?? 0) - (sm[a.id]?.avg ?? 0),
    avg: (a, b) => (sm[b.id]?.avg ?? -9) - (sm[a.id]?.avg ?? -9),
    name: (a, b) => a.name.localeCompare(b.name, 'de'),
    spread: (a, b) => spread(vb[b.id]) - spread(vb[a.id]),
  }[S.ovSort || 'total'];
  function spread(l) { if (!l || l.length < 2) return 0; const m = l.reduce((x, v) => x + v.score, 0) / l.length; return Math.sqrt(l.reduce((x, v) => x + (v.score - m) ** 2, 0) / l.length); }
  const body = cats.map((c) => {
    let list = S.dishes.filter((d) => d.category === c);
    if (q) list = list.filter((d) => d.name.toLowerCase().includes(q));
    if (F === 'vegi') list = list.filter((d) => d.vegetarian);
    if (F === 'fight') list = list.filter((d) => (sm[d.id]?.pos ?? 0) >= 2 && (sm[d.id]?.neg ?? 0) >= 2);
    if (F === 'fav') list = list.filter((d) => (sm[d.id]?.loves ?? 0) >= 1);
    if (F === 'open') list = list.filter((d) => d.my_score == null);
    if (F === 'mineplus') list = list.filter((d) => (d.my_score ?? 0) >= 2);
    list.sort(sorter);
    if (!list.length) return '';
    return `<div class="group"><h3>${CAT_LABEL[c]}</h3><span class="muted small">${list.length}</span></div>` + list.map((d, i) => {
      const s = sm[d.id] || { n: 0, total: 0, avg: 0, loves: 0, vetos: 0, pos: 0, neg: 0, days: {} };
      const topDay = Object.entries(s.days || {}).filter(([k]) => k !== 'egal').sort((a, b) => b[1] - a[1])[0];
      const contested = s.pos >= 2 && s.neg >= 2;
      const names = (vb[d.id] || []).sort((a, b) => b.score - a.score);
      const hi = S.ovPerson ? names.find((v) => v.name === S.ovPerson) : null;
      return `<article class="rank">
        <div class="n">${i + 1}</div><div class="e">${esc(d.emoji)}</div>
        <div class="rb"><h4>${esc(d.name)} ${contested ? '<span class="chip berry">Streitfall</span>' : ''}${d.is_custom ? ' <span class="chip gold">Idee</span>' : ''}${d.vegetarian ? ' <span class="chip pine">vegetarisch</span>' : ''}</h4>
          <div class="bar"><i style="width:${s.n ? Math.max(3, (s.avg + 2) / 5 * 100) : 0}%"></i></div>
          <div class="stats"><span><b>${sgn(s.total)}</b> Punkte</span><span>Ø ${s.n ? fs1(s.avg) : '–'}</span><span>${s.n} Stimmen</span>
            ${s.loves ? `<span>${s.loves}× Unbedingt</span>` : ''}${s.vetos ? `<span>${s.vetos}× Bloß nicht</span>` : ''}${topDay ? `<span>meist ${esc(topDay[0])} (${topDay[1]}×)</span>` : ''}
            ${d.my_score != null ? `<span>deins: ${sgn(d.my_score)}</span>` : ''}</div>
          ${names.length ? `<div class="vchips ${hi ? 'hl' : ''}">${names.map((v) => `<span class="vc s${v.score} ${S.ovPerson === v.name ? 'me' : ''}" title="${esc(v.name)}">${esc(v.name)} <b>${sgn(v.score)}</b>${v.day && v.day !== 'egal' ? ` <i>${esc(v.day)}</i>` : ''}</span>`).join('')}</div>` : ''}
          <div class="rowbtns"><button class="btn ghost small" data-act="comments" data-id="${esc(d.id)}">Kommentare${d.comment_count ? ' (' + d.comment_count + ')' : ''}</button>
            ${d.ingredients?.length ? `<details class="recipe inl"><summary>Rezept</summary>${recipeHTML(d, S.persons || 6)}</details>` : ''}</div>
        </div></article>`;
    }).join('');
  }).join('');
  const sel = (act, val, opts) => `<select data-act="${act}" aria-label="${act}">${opts.map(([k, l]) => `<option value="${k}" ${String(val) === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const persons = ov.people.filter((p) => p.submitted).map((p) => [p.name, 'Hervorheben: ' + p.name]);
  return `<div class="filters"><input type="search" data-act="ovq" value="${esc(S.ovQ || '')}" placeholder="Gericht suchen" aria-label="Suchen">
      ${sel('ovfilter', F, [['all', 'Alle'], ['vegi', 'Vegetarisch'], ['fight', 'Streitfälle'], ['fav', 'Favoriten (Unbedingt)'], ['mineplus', 'Meine Favoriten'], ['open', 'Bei mir offen']])}
      ${sel('ovsort', S.ovSort || 'total', [['total', 'Nach Punkten'], ['avg', 'Nach Durchschnitt'], ['spread', 'Nach Uneinigkeit'], ['name', 'Nach Name']])}
      ${sel('ovperson', S.ovPerson || '', [['', 'Niemand hervorheben'], ...persons])}</div>
    <div class="catpills">${[['all', 'Alle'], ...CAT_ORDER.map((c) => [c, CAT_LABEL[c]])].map(([k, l]) => `<button data-act="ovcat" data-id="${k}" class="${S.ovCat === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${body || '<p class="muted center">Nichts gefunden.</p>'}`;
}

function ovDays(ov) {
  const { sm, vb } = ovStats(ov);
  return S.settings.days.map((day) => {
    const list = S.dishes.map((d) => ({ d, w: (vb[d.id] || []).filter((v) => v.day === day) })).filter((x) => x.w.length).sort((a, b) => b.w.length - a.w.length || (sm[b.d.id]?.total ?? 0) - (sm[a.d.id]?.total ?? 0));
    const n = list.reduce((s, x) => s + x.w.length, 0);
    return `<div class="group"><h3>${esc(day)}</h3><span class="muted small">${n ? n + ' Wünsche' : ''}</span></div>` + (list.length
      ? `<div class="list">${list.map((x) => `<div class="item" style="grid-template-columns:40px 1fr"><div class="e">${esc(x.d.emoji)}</div><div><div class="t">${esc(x.d.name)} <span class="chip gold">${x.w.length}×</span></div><div class="vchips">${voteChips(x.w)}</div></div></div>`).join('')}</div>`
      : '<p class="muted small">Für diesen Tag wünscht sich noch niemand etwas.</p>');
  }).join('') + '<p class="muted small" style="margin-top:18px">Wunschtage zählen immer, egal wie hoch die Punkte sind. „Egal“ zählt für keinen bestimmten Tag.</p>';
}

function ovMatrix(ov) {
  const { vb } = ovStats(ov);
  const ppl = ov.people.filter((p) => p.submitted).map((p) => p.name);
  const cell = (d, n) => { const v = (vb[d.id] || []).find((x) => x.name === n); return v ? `<td class="s${v.score}" title="${esc(n)}: ${sgn(v.score)}">${sgn(v.score)}</td>` : '<td class="s_">·</td>'; };
  return `<p class="muted small">Jede Zeile ein Gericht, jede Spalte eine Person. Grün ist Zustimmung, Rot Ablehnung.</p>
    <div class="matrix"><table><thead><tr><th>Gericht</th>${ppl.map((n) => `<th>${esc(n)}</th>`).join('')}</tr></thead><tbody>
    ${CAT_ORDER.map((c) => `<tr class="mcat"><th colspan="${ppl.length + 1}">${CAT_LABEL[c]}</th></tr>` + S.dishes.filter((d) => d.category === c).map((d) => `<tr><th>${esc(d.emoji)} ${esc(d.name)}</th>${ppl.map((n) => cell(d, n)).join('')}</tr>`).join('')).join('')}
    </tbody></table></div>`;
}

function profileCard(name, ov) {
  const dm = byId();
  const votes = (ov.votes || []).filter((v) => v.name === name);
  const p = Fun.profile(votes, dm, S.dishes.length);
  if (!p) return `<div class="panel muted">Für ${esc(name)} gibt es noch zu wenige Stimmen für ein Profil.</div>`;
  return `<div class="panel profile"><p class="muted small">Geschmacksprofil von ${esc(name)}</p><h2>${esc(p.title)}</h2><p>${esc(p.headline)}</p>
    ${p.extra.length ? `<ul>${p.extra.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <div class="facts">${p.facts.map(([k, v]) => `<div><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join('')}</div>
    ${p.best.length ? `<p><b>Lieblinge:</b> ${p.best.map(esc).join(', ')}</p>` : ''}${p.worst.length ? `<p><b>Eher nicht:</b> ${p.worst.map(esc).join(', ')}</p>` : ''}</div>`;
}

function ovFun(ov) {
  const ppl = ov.people.filter((p) => p.submitted).map((p) => p.name);
  const who = S.funPerson && ppl.includes(S.funPerson) ? S.funPerson : (ppl.includes(S.me.name) ? S.me.name : ppl[0]);
  const g = Fun.group(ov, byId());
  return `<div class="filters"><select data-act="funperson" aria-label="Profil von">${ppl.map((n) => `<option ${n === who ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
    ${who ? profileCard(who, ov) : ''}
    <div class="group"><h3>Die Runde im Vergleich</h3></div>
    ${g.people < 2 ? '<p class="muted">Sobald mindestens zwei Personen abgegeben haben, gibt es hier Vergleiche.</p>' : `
    <div class="awards">
      ${g.twins ? `<div class="award"><b>Geschmackszwillinge</b><p>${esc(g.twins.text)}</p></div>` : ''}
      ${g.opposites ? `<div class="award"><b>Gegensätze</b><p>${esc(g.opposites.text)}</p></div>` : ''}
      ${g.divisive ? `<div class="award"><b>Streitapfel</b><p>${esc(g.divisive.text)}</p></div>` : ''}
      ${g.agreed ? `<div class="award"><b>Einigkeit</b><p>${esc(g.agreed.text)}</p></div>` : ''}
      ${g.awards.map((a) => `<div class="award"><b>${a.icon} ${esc(a.title)}: ${esc(a.name)}</b><p>${esc(a.text)}</p></div>`).join('')}</div>`}`;
}

async function viewOverview() {
  const locked = !(S.me.submitted || S.me.admin || isClosed());
  if (locked) return `<div class="panel lock"><div class="big">🔒</div><h2>Noch zugedeckt</h2>
    <p class="muted" style="max-width:420px;margin:10px auto">Damit sich niemand beeinflussen lässt, siehst du die Ergebnisse erst, wenn du deine eigene Abstimmung abgegeben hast.</p>
    <button class="btn" data-act="submit" style="margin-top:12px">Jetzt abgeben</button></div>`;
  let ov; try { [ov] = await Promise.all([api('/api/overview'), loadState()]); } catch (e) { return `<p class="muted">${esc(e.message)}</p>`; }
  S.overview = ov; S.overviewAt = Date.now();
  const open = todo().length;
  const modes = [['rank', 'Rangliste'], ['days', 'Nach Tagen'], ['matrix', 'Wer hat wie gestimmt'], ['fun', 'Geschmacksanalyse']];
  const head = `${open ? `<div class="panel row"><div><b>${open} Gerichte warten auf deine Stimme.</b><p class="muted small">Neue Ideen sind dazugekommen.</p></div><button class="btn" data-act="tab" data-id="vote">Bewerten</button></div>` : ''}
    <div class="panel"><h3>${ov.people.filter((p) => p.submitted).length} von ${ov.people.length} haben abgegeben</h3>
      <div class="row" style="gap:6px;margin-top:8px">${ov.people.map((p) => `<span class="chip ${p.submitted ? 'pine' : ''}" style="flex:0 0 auto">${p.submitted ? '✓' : '…'} ${esc(p.name)}</span>`).join('')}</div></div>
    <div class="catpills">${modes.map(([k, l]) => `<button data-act="ovmode" data-id="${k}" class="${S.ovMode === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const body = { rank: ovRank, days: ovDays, matrix: ovMatrix, fun: ovFun }[S.ovMode] || ovRank;
  return head + body(ov);
}

// ---------- Einkauf ----------
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function menuSlots(menu) {
  const out = [];
  for (const d of menu.days) for (const k of ['suppen', 'mittag', 'nachtisch', 'salat']) if (d[k]) out.push({ id: d[k], date: d.date || null, day: d.day });
  for (const id of menu.extras || []) out.push({ id, date: menu.days[0]?.date || null, day: 'Extras' });
  return out;
}

function menuNeeds(menu, dm, persons, only) {
  const f = persons / 6, needs = [];
  for (const s of menuSlots(menu)) {
    if (only && s.day !== only) continue;
    const d = dm[s.id]; if (!d) continue;
    for (const i of d.ingredients || []) needs.push({ dishId: d.id, dishName: d.name, item: i.item, amount: (Number(i.amount) || 0) * f, unit: i.unit, aisle: i.aisle, needDate: s.date });
  }
  return needs;
}

function buildShoppingNew(menu, dm, persons, only) {
  const needs = menuNeeds(menu, dm, persons, only);
  const rows = Shop.merge(needs.map((n) => ({ dishId: n.dishId, dishName: n.dishName, item: n.item, amount: n.amount, unit: n.unit, aisle: n.aisle })), 1);
  const dated = needs.length && needs.every((n) => n.needDate);
  let trips = null;
  if (dated && !only) { try { trips = Shop.planTrips(needs, { today: todayIso() }); } catch (e) { trips = null; } }
  return { rows, trips };
}

function dishLink(from) { return from.map((f) => `<a href="#" class="dl" data-act="recipe" data-id="${esc(f.dishId)}">${esc(f.dishName)}</a>`).join(', '); }

function shopItem(i, key, chk) {
  const k = i.key;
  return `<label class="${chk[k] ? 'done' : ''}"><input type="checkbox" data-act="chk" data-id="${esc(key)}" data-k="${esc(k)}" ${chk[k] ? 'checked' : ''}>
    <span class="amt">${esc(Shop.fmtQty(i.amount, i.unit))}</span><span>${esc(i.name)}${i.note ? ` <small class="muted">(${esc(i.note)})</small>` : ''}${i.urgent ? ' <span class="chip berry">bald verbrauchen</span>' : ''}<span class="from">${dishLink(i.from)}</span></span></label>`;
}

function shopHTML(menu, dm, persons) {
  const only = S.shopDay === 'all' ? null : S.shopDay;
  const { rows, trips } = buildShoppingNew(menu, dm, persons, only);
  const mode = trips && S.shopMode !== 'all' ? 'trips' : 'all';
  const key = 'we_chk2_' + persons + '_' + (only || 'all') + '_' + menuKey();
  let chk = {}; try { chk = JSON.parse(store.get(key, '{}')); } catch {}
  const byAisle = (list) => { const m = {}; for (const r of list) (m[r.aisle] ||= []).push(r); return Object.keys(m).sort((a, b) => Shop.AISLE_ORDER.indexOf(a) - Shop.AISLE_ORDER.indexOf(b)).map((a) => ({ aisle: a, items: m[a] })); };
  const pantry = rows.filter((r) => r.pantry);
  let body;
  if (mode === 'trips') {
    body = trips.trips.map((t) => `<section class="trip"><h3>Einkauf ${esc(t.label)}${t.until ? ` <small class="muted">(Läden bis ${esc(t.until)})</small>` : ''}</h3>
      <p class="muted small">Für: ${t.forDates.map((d) => esc(Shop.labelDay(d))).join(', ')}</p>
      ${t.groups.map((g) => `<div class="aisle">${esc(g.aisle)}</div><div class="shop">${g.items.map((i) => shopItem(i, key, chk)).join('')}</div>`).join('')}</section>`).join('')
      + (trips.warnings.length ? `<div class="panel"><h3>Achtung Haltbarkeit</h3><ul>${trips.warnings.map((w) => `<li>${esc(w.text)}</li>`).join('')}</ul></div>` : '');
  } else {
    body = byAisle(rows.filter((r) => !r.pantry)).map((g) => `<div class="aisle">${esc(g.aisle)}</div><div class="shop">${g.items.map((i) => shopItem(i, key, chk)).join('')}</div>`).join('');
  }
  const total = rows.length;
  return `<div class="panel shopping-list"><header class="printshop-head"><h1>${esc(S.settings.title)}</h1><h2>Einkaufsliste</h2>
      <p>Für ${persons} Personen${only ? ` · nur ${esc(only)}` : ''}</p></header>
    <div class="row noprint"><div><h3>Einkaufsliste für ${persons} Personen</h3><p class="muted small">${total} Posten, gleiche Zutaten sind zusammengezählt. Tipp auf einen Gerichtsnamen öffnet das Rezept.</p></div>
      <select data-act="shopday" aria-label="Für" style="flex:0 1 150px"><option value="all">Alle Tage</option>${menu.days.map((d) => `<option value="${esc(d.day)}" ${S.shopDay === d.day ? 'selected' : ''}>nur ${esc(d.day)}</option>`).join('')}</select>
      ${trips && !only ? `<select data-act="shopmode" aria-label="Ansicht" style="flex:0 1 190px"><option value="trips" ${mode === 'trips' ? 'selected' : ''}>Nach Einkaufstouren</option><option value="all" ${mode === 'all' ? 'selected' : ''}>Alles auf einmal</option></select>` : ''}
      <button class="btn small ghost" data-act="copyshop">Kopieren</button><button class="btn small ghost" data-act="dlshop">.txt</button><button class="btn small ghost" onclick="print()">Drucken</button></div>
    ${body}
    ${pantry.length ? `<div class="aisle">Vorrat prüfen</div><p class="muted small">Das habt ihr vermutlich im Haus. Kurz nachsehen.</p><div class="shop">${pantry.map((i) => shopItem(i, key, chk)).join('')}</div>` : ''}</div>`;
}

function shoppingTextNew(menu, dm, persons, title, only) {
  const { rows, trips } = buildShoppingNew(menu, dm, persons, only);
  const line = (i) => `[ ] ${Shop.fmtQty(i.amount, i.unit)} ${i.name}${i.note ? ' (' + i.note + ')' : ''}`;
  let t = `${title}: Einkaufsliste für ${persons} Personen\n`;
  if (trips && !only) {
    for (const tr of trips.trips) { t += `\n=== Einkauf ${tr.label} ===\n`; for (const g of tr.groups) { t += `\n${g.aisle}\n` + g.items.map(line).join('\n') + '\n'; } }
  } else {
    const m = {}; for (const r of rows.filter((x) => !x.pantry)) (m[r.aisle] ||= []).push(r);
    for (const a of Object.keys(m)) t += `\n${a}\n` + m[a].map(line).join('\n') + '\n';
  }
  const p = rows.filter((r) => r.pantry); if (p.length) t += '\nVorrat prüfen\n' + p.map(line).join('\n') + '\n';
  return t;
}

function openRecipe(id) {
  const d = byId()[id]; if (!d) return;
  modal(`<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h3>${esc(d.emoji)} ${esc(d.name)}</h3><button class="btn small ghost" data-close style="flex:0 0 auto">Schließen</button></div>
    <p class="muted small">${d.time_min ? d.time_min + ' Min.' : ''}</p>${recipeHTML(d, S.persons || 6)}`);
}

function cookHTML(menu, dm, persons) {
  const meal = store.get('we_meal', '18:00');
  const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
  const fmtT = (m) => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const recipe = (d) => `<details class="panel" style="margin:8px 0"><summary style="cursor:pointer"><b>${esc(d.emoji)} ${esc(d.name)}</b> <span class="muted small">${d.time_min ? d.time_min + ' Min.' : ''}</span></summary>${recipeHTML(d, persons)}</details>`;
  return `<div class="panel row noprint"><div><h3>Wann soll gegessen werden?</h3><p class="muted small">Daraus rechne ich, wann du mit jedem Gericht anfangen solltest.</p></div>
      <input type="time" value="${esc(meal)}" data-act="meal" style="max-width:130px"></div>
    ${menu.days.map((d) => {
      const items = ['suppen', 'mittag', 'nachtisch', 'salat'].map((k) => dm[d[k]]).filter(Boolean);
      const plan = items.map((x) => ({ x, at: toMin(meal) - (x.time_min || 30) })).sort((a, b) => a.at - b.at);
      return `<div class="group"><h3>${esc(d.day)}</h3></div>
        ${plan.map((p) => `<div class="tl"><span class="at">ab ${fmtT(p.at)}</span> ${esc(p.x.emoji)} ${esc(p.x.name)}</div>`).join('') || '<p class="muted">Kein Gericht geplant.</p>'}
        ${items.map(recipe).join('')}`;
    }).join('')}
    ${menu.extras?.length ? `<div class="group"><h3>Extras</h3></div>${menu.extras.map((id) => dm[id]).filter(Boolean).map(recipe).join('')}` : ''}`;
}

// Druck-Layout: jeder Tag bleibt auf einer Seite zusammen
function printMenuHTML(menu, dm) {
  return `<div class="printmenu"><h1>${esc(S.settings.title)}</h1>${menu.days.map((d) => `<section class="pday"><h2>${esc(d.date ? Shop.labelDay(d.date) : d.day)}</h2>
    ${[['Zum Start', d.suppen], ['Hauptgang', d.mittag], ['Nachtisch', d.nachtisch], ['Dazu', d.salat]].filter(([, id]) => id && dm[id]).map(([l, id]) => `<p><small>${l}</small> ${esc(dm[id].emoji)} ${esc(dm[id].name)}</p>`).join('')}</section>`).join('')}
    ${menu.extras?.length ? `<footer class="pextras"><b>Extras:</b> ${menu.extras.map((id) => dm[id] ? esc(dm[id].name) : '').filter(Boolean).join(', ')}</footer>` : ''}</div>`;
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act="recipe"]'); if (!el) return;
  e.preventDefault(); openRecipe(el.dataset.id);
});
document.addEventListener('change', (e) => {
  const el = e.target, a = el.dataset?.act; if (!a) return;
  if (a === 'ovq') { S.ovQ = el.value; return renderView(); }
  if (a === 'ovfilter') { S.ovFilter = el.value; return renderView(); }
  if (a === 'ovsort') { S.ovSort = el.value; return renderView(); }
  if (a === 'ovperson') { S.ovPerson = el.value; return renderView(); }
  if (a === 'funperson') { S.funPerson = el.value; return renderView(); }
  if (a === 'shopmode') { S.shopMode = el.value; return renderView(); }
});
