// Anleitung, Personenwechsel (mehrere Leute an einem Gerät), Login, Kommentare

function modal(html) {
  const bg = document.createElement('div');
  bg.className = 'drawer-bg';
  bg.innerHTML = `<div class="drawer" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(bg);
  const close = () => bg.remove();
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
  return { bg, close };
}

// ---------- Personen auf diesem Gerät ----------
function knownPeople() {
  try { const l = JSON.parse(store.get('we_people', '[]')); return Array.isArray(l) ? l : []; } catch { return []; }
}
function rememberPerson(n) {
  const l = knownPeople().filter((x) => x.toLowerCase() !== n.toLowerCase());
  l.push(n);
  store.set('we_people', JSON.stringify(l.slice(-24)));
}
function startIndex() {
  const i = order().findIndex((d) => !d.locked && d.my_score == null);
  return i >= 0 ? i : 0;
}

// ---------- Anleitung ----------
function openHelp() {
  modal(`<h2>So funktioniert's</h2>
    <ol class="howto">
      <li><b>Punkte vergeben.</b> Jedes Gericht bekommt von −2 (bloß nicht) bis +3 (unbedingt) Punkte. Was du auslässt, zählt als egal.</li>
      <li><b>Wunschtag wählen.</b> Optional: Tipp den Tag an, an dem du das Gericht am liebsten essen würdest.</li>
      <li><b>Ideen einbringen.</b> Fehlt etwas? Unter „Ideen“ kannst du eigene Gerichte vorschlagen. Alle können dafür abstimmen.</li>
      <li><b>Abgeben.</b> Danach siehst du den Überblick. Deine Bewertungen sind dann final. Kommentare kannst du jederzeit schreiben, ändern und löschen.</li>
      <li><b>Gemeinsames Handy.</b> Mit „Wechseln“ oben stimmt die nächste Person unter ihrem eigenen Namen ab.</li>
    </ol>
    <button class="btn" data-close style="width:100%;margin-top:6px">Verstanden</button>`);
}

// ---------- Anmelden / Wechseln ----------
async function doLogin(name) {
  const n = String(name || '').trim();
  if (n.length < 2) return toast('Name bitte mit mindestens 2 Zeichen', true);
  const prevAdmin = AUTH.admin;
  AUTH.admin = ''; // Admin-Rechte gelten nie für die nächste Person am selben Gerät
  try {
    const r = await api('/api/login', { method: 'POST', body: { name: n } });
    const known = knownPeople().some((x) => x.toLowerCase() === r.name.toLowerCase());
    if (r.existed && !known && !confirm(`„${r.name}“ gibt es schon. Bist du das?`)) { AUTH.admin = prevAdmin; return; }
    AUTH.name = r.name; store.set('we_name', r.name); store.del('we_admin');
    rememberPerson(r.name);
    Object.assign(S, { pending: {}, filter: 'all', draft: null, overview: null, ovCat: 'all' });
    await loadState();
    S.tab = homeTab();
    S.i = startIndex();
    renderShell();
    scrollTo({ top: 0 });
    if (!store.get('we_help')) { store.set('we_help', '1'); openHelp(); }
  } catch (e) { AUTH.admin = prevAdmin; toast(e.message, true); }
}

function renderLogin() {
  const known = knownPeople();
  const lead = window.LocalPreview?.active
    ? 'Gib den Namen einer Person aus der Sicherungsdatei ein. Diese lokale Vorschau ist schreibgeschützt.'
    : 'Gib jedem Gericht Punkte und such dir einen Wunschtag aus. Fehlt etwas, bring eine eigene Idee mit. Wie die anderen gestimmt haben, siehst du nach deiner Abgabe.';
  $('#app').innerHTML = `<div class="hero">
    <div class="pot">🍲</div>
    <h1>Was kommt an Weihnachten auf den Tisch?</h1>
    <p class="lead">${lead}</p>
    ${known.length ? `<div><p class="muted small" style="margin:0 0 6px">Auf diesem Gerät dabei:</p><div class="catpills">${known.map((n) => `<button type="button" data-name="${esc(n)}">${esc(n)}</button>`).join('')}</div></div>` : ''}
    <form id="loginForm">
      <label for="nm">${known.length ? 'Oder neuer Name' : 'Dein Name'}</label>
      <input id="nm" type="text" maxlength="30" autocomplete="off" placeholder="z. B. Annika" required>
      <p class="muted small">Mit demselben Namen kommst du später wieder an deine Antworten.</p>
      <button class="btn" style="margin-top:10px;width:100%" type="submit">Los geht's</button>
    </form>
    <button class="btn ghost small" type="button" id="helpBtn" style="align-self:flex-start">So funktioniert's</button></div>`;
  $('#loginForm').onsubmit = (e) => { e.preventDefault(); doLogin($('#nm').value); };
  $$('.catpills [data-name]').forEach((b) => (b.onclick = () => doLogin(b.dataset.name)));
  $('#helpBtn').onclick = openHelp;
}

async function openSwitcher() {
  const { bg, close } = modal(`<h2>Wer stimmt jetzt ab?</h2>
    <p class="muted small">Mehrere Personen können nacheinander dasselbe Gerät benutzen. Tippe auf einen Namen oder gib einen neuen ein.</p>
    <div id="swList" class="list" style="margin:12px 0"><span class="muted small">Lade …</span></div>
    <form id="swForm"><label for="swName">Neue Person</label>
      <div class="row" style="flex-wrap:nowrap"><input id="swName" type="text" maxlength="30" placeholder="Name" autocomplete="off" required><button class="btn" style="flex:0 0 auto">Los</button></div></form>
    <button class="btn ghost small" data-close style="margin-top:14px">Abbrechen</button>`);
  const status = {};
  try { const r = await api('/api/people'); for (const p of r.people) status[p.name.toLowerCase()] = p.submitted; } catch { /* Status ist nur Zusatzinfo */ }
  const names = [...new Set([S.me?.name, ...knownPeople()].filter(Boolean))];
  $('#swList', bg).innerHTML = names.map((n) => {
    const done = status[n.toLowerCase()];
    const me = S.me && n.toLowerCase() === S.me.name.toLowerCase();
    return `<button type="button" class="item" data-name="${esc(n)}"><div class="e">${done ? '✅' : '🗳️'}</div>
      <div class="t">${esc(n)}${me ? ' <span class="muted small">(gerade aktiv)</span>' : ''}</div>
      <span class="muted small">${done === undefined ? '' : done ? 'abgegeben' : 'offen'}</span></button>`;
  }).join('');
  bg.addEventListener('click', (e) => { const b = e.target.closest('[data-name]'); if (b) { close(); doLogin(b.dataset.name); } });
  $('#swForm', bg).onsubmit = (e) => { e.preventDefault(); const v = $('#swName', bg).value; close(); doLogin(v); };
  $('#swName', bg).focus();
}

function openDone() {
  const { bg, close } = modal(`<div class="center"><div style="font-size:3.5rem">🎉</div>
    <h2>Danke, ${esc(S.me.name)}!</h2>
    <p class="muted">Deine Bewertungen sind jetzt final. Kommentare kannst du weiterhin schreiben, ändern und löschen.</p>
    <div class="row" style="justify-content:center;margin-top:16px">
      <button class="btn" data-next>Nächste Person</button>
      <button class="btn ghost" data-close>Zum Überblick</button></div></div>`);
  $('[data-next]', bg).onclick = () => { close(); openSwitcher(); };
}

// ---------- Kommentare (hinzufügen, ändern, löschen) ----------
async function openComments(id) {
  const d = byId()[id]; if (!d) return;
  const { bg } = modal(`<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h3>${esc(d.emoji)} ${esc(d.name)}</h3><button class="btn small ghost" data-close style="flex:0 0 auto">Schließen</button></div>
    <div id="cmList" class="muted" style="margin-top:8px">Lade …</div>
    <form id="cmForm" style="margin-top:12px"><label for="cmText">Dein Kommentar</label>
      <input type="text" id="cmText" maxlength="500" placeholder="z. B. Bitte ohne Rosinen" autocomplete="off" required>
      <button class="btn" style="margin-top:8px">Senden</button></form>`);
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) renderView(); });

  const list = $('#cmList', bg);
  let comments = [], editing = null;
  const mine = (c) => c.name.toLowerCase() === S.me.name.toLowerCase() || S.me.admin;
  const paint = () => {
    d.comment_count = comments.length;
    list.innerHTML = comments.map((c) => {
      if (editing === c.id) {
        return `<div class="cm"><b>${esc(c.name)}</b>
          <form data-editform="${c.id}" style="margin-top:6px"><input type="text" maxlength="500" value="${esc(c.text)}" aria-label="Kommentar ändern" required>
            <div class="row" style="margin-top:6px"><button class="btn small">Speichern</button><button type="button" class="btn small ghost" data-cancel>Abbrechen</button></div></form></div>`;
      }
      return `<div class="cm"><b>${esc(c.name)}</b> <span class="small muted">${esc(c.created_at.slice(0, 10))}${c.edited_at ? ' · bearbeitet' : ''}</span><br>${esc(c.text)}
        ${mine(c) ? `<div style="margin-top:4px;display:flex;gap:6px"><button class="btn small ghost" data-edit="${c.id}">Ändern</button><button class="btn small ghost" data-del="${c.id}">Löschen</button></div>` : ''}</div>`;
    }).join('') || 'Noch keine Kommentare. Schreib den ersten.';
  };
  const load = async () => {
    try { comments = (await api('/api/comments?dish_id=' + encodeURIComponent(id))).comments; paint(); }
    catch (err) { list.textContent = err.message; }
  };

  bg.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.dataset?.edit) { editing = Number(t.dataset.edit); paint(); const i = $('[data-editform] input', bg); i?.focus(); return; }
    if (t.hasAttribute?.('data-cancel')) { editing = null; paint(); return; }
    if (t.dataset?.del) {
      if (!confirm('Diesen Kommentar löschen?')) return;
      try { await api('/api/comments/' + t.dataset.del, { method: 'DELETE' }); await load(); } catch (err) { toast(err.message, true); }
    }
  });
  bg.addEventListener('submit', async (e) => {
    const f = e.target;
    if (!f.dataset.editform) return;
    e.preventDefault();
    try {
      await api('/api/comments/' + f.dataset.editform, { method: 'PUT', body: { text: f.querySelector('input').value } });
      editing = null; await load(); toast('Kommentar geändert');
    } catch (err) { toast(err.message, true); }
  });
  $('#cmForm', bg).onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/api/comments', { method: 'POST', body: { dish_id: id, text: $('#cmText', bg).value } }); $('#cmText', bg).value = ''; await load(); }
    catch (err) { toast(err.message, true); }
  };
  load();
}
