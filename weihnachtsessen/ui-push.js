// Push-Benachrichtigungen: Anmelden pro Gerät und Admin-Bereich für Nachrichten und Erinnerungen
const PUSH_OK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function b64uToBytes(s) { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); }

async function pushSub() {
  if (!PUSH_OK) return null;
  try { const reg = await navigator.serviceWorker.getRegistration(); return reg ? await reg.pushManager.getSubscription() : null; } catch { return null; }
}

async function enablePush() {
  if (!PUSH_OK) {
    return modal(`<h2>Benachrichtigungen</h2><p>${isIOS && !standalone()
      ? 'Auf dem iPhone oder iPad geht das nur, wenn die Seite als App auf dem Home-Bildschirm liegt: In Safari auf Teilen tippen, „Zum Home-Bildschirm“ wählen und die Seite danach von dort öffnen. Dann den Schalter 🔔 noch einmal antippen.'
      : 'Dieser Browser unterstützt keine Benachrichtigungen. Mit Chrome, Edge, Firefox oder Safari (als App auf dem Home-Bildschirm) klappt es.'}</p><button class="btn" data-close style="width:100%">Verstanden</button>`);
  }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return toast('Benachrichtigungen sind blockiert. Erlaube sie in den Browser-Einstellungen.', true);
    await navigator.serviceWorker.register('sw.js');
    const reg = await navigator.serviceWorker.ready;
    const { key } = await api('/api/push/key');
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) });
    await api('/api/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
    toast('Benachrichtigungen sind an'); renderShell();
  } catch (e) { toast(e.message || 'Anmeldung fehlgeschlagen', true); }
}

async function disablePush() {
  const sub = await pushSub(); if (!sub) return;
  try { await api('/api/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }); } catch {}
  await sub.unsubscribe(); toast('Benachrichtigungen sind aus'); renderShell();
}

async function pushButtonState() {
  const b = $('[data-act=push]'); if (!b) return;
  const on = !!(await pushSub()) && Notification.permission === 'granted';
  b.classList.toggle('off', !on); b.setAttribute('aria-pressed', on); b.title = on ? 'Benachrichtigungen an (tippen zum Ausschalten)' : 'Benachrichtigungen einschalten';
}

function adminPushPanel() {
  const info = S.pushInfo || { subs: [], reminders: [] };
  const hasMenu = !!S.settings.final_menu;
  return `<div class="panel"><h3>Benachrichtigungen</h3>
    <p class="muted small">Angemeldet: ${info.subs.length ? info.subs.map((x) => esc(x.name) + (x.n > 1 ? ' (' + x.n + ' Geräte)' : '')).join(', ') : 'noch niemand. Jede Person schaltet das selbst mit dem 🔔 oben ein.'}</p>
    <p class="muted small">Automatisch: „Das Menü steht“ beim Veröffentlichen, morgens um 8 Uhr „Heute gibt es …“ an jedem Menütag, und einen Tag vor Ende der Abstimmung eine Erinnerung an alle, die noch nicht abgegeben haben.</p>
    <h4 style="margin-top:12px">Jetzt eine Nachricht senden</h4>
    <div class="row"><div><label for="pn_t">Titel</label><input id="pn_t" type="text" maxlength="80" placeholder="z. B. Bitte abstimmen"></div><div><label for="pn_b">Text</label><input id="pn_b" type="text" maxlength="300"></div></div>
    <label style="display:flex;gap:8px;align-items:center;font-weight:500"><input type="checkbox" id="pn_open" style="width:auto"> nur an alle, die noch nicht abgegeben haben</label>
    <button class="btn" style="margin-top:8px" data-act="push-send">Senden</button>
    <h4 style="margin-top:16px">Erinnerungen zu einer bestimmten Zeit</h4>
    <div class="row"><div style="flex:1 1 170px"><label for="rm_at">Zeitpunkt</label><input id="rm_at" type="datetime-local"></div><div><label for="rm_t">Titel</label><input id="rm_t" type="text" maxlength="80" placeholder="z. B. Einkaufen gehen"></div><div><label for="rm_b">Text</label><input id="rm_b" type="text" maxlength="300"></div></div>
    <div class="row" style="margin-top:8px"><button class="btn ghost" data-act="rem-add">Erinnerung anlegen</button>${hasMenu ? '<button class="btn ghost" data-act="rem-shop">Einkaufs-Erinnerungen aus dem Plan anlegen</button>' : ''}</div>
    ${info.reminders.length ? `<ul class="rem">${info.reminders.map((r) => `<li>${r.sent ? '✓' : '⏰'} ${esc(r.at.replace('T', ' '))}: ${esc(r.title)} ${r.body ? '<span class="muted">' + esc(r.body) + '</span>' : ''} <button class="btn small ghost" data-act="rem-del" data-id="${r.id}">Löschen</button></li>`).join('')}</ul>` : ''}</div>`;
}

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act;
  if (a === 'push') { if (await pushSub()) { if (confirm('Benachrichtigungen auf diesem Gerät ausschalten?')) await disablePush(); } else await enablePush(); return; }
  if (a === 'push-send') {
    const t = $('#pn_t').value.trim(); if (!t) return toast('Titel fehlt', true);
    try { const r = await api('/api/admin/push', { method: 'POST', body: { title: t, body: $('#pn_b').value, only_open: $('#pn_open').checked } }); toast(`Gesendet an ${r.sent} von ${r.total} Geräten`); } catch (err) { toast(err.message, true); }
    return;
  }
  if (a === 'rem-add') {
    const at = $('#rm_at').value, t = $('#rm_t').value.trim(); if (!at || !t) return toast('Zeitpunkt und Titel eintragen', true);
    if (await adminCall('/api/admin/reminders', { at, title: t, body: $('#rm_b').value }, 'Erinnerung angelegt')) renderView(); return;
  }
  if (a === 'rem-del') { try { await api('/api/admin/reminders/' + el.dataset.id, { method: 'DELETE' }); renderView(); } catch (err) { toast(err.message, true); } return; }
  if (a === 'rem-shop') {
    const menu = S.settings.final_menu; const persons = S.persons || S.settings.persons;
    const { trips } = buildShoppingNew(menu, byId(), persons, null);
    if (!trips || !trips.trips.length) return toast('Für diesen Plan gibt es keine Einkaufstouren (Tage ohne Datum?)', true);
    const items = trips.trips.map((t) => ({ at: t.date + 'T09:00', title: 'Heute einkaufen', body: `Läden${t.until ? ' bis ' + t.until + ' Uhr' : ''} offen. Einkauf ${t.label}: Liste in der App öffnen.` }));
    if (await adminCall('/api/admin/reminders', { items }, items.length + ' Erinnerungen angelegt')) renderView(); return;
  }
});
if (PUSH_OK && !standalone() === false) { /* läuft als App */ }
document.addEventListener('DOMContentLoaded', () => { if (PUSH_OK && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {}); });
