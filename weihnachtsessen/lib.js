// Hilfsfunktionen: Escape, API, Schnee, Konfetti, Einkaufsliste
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CAT_ORDER = ['mittag', 'suppen', 'nachtisch'];
const CAT_LABEL = { mittag: 'Mittag & Abend', suppen: 'Suppen & Beilagen', nachtisch: 'Nachtisch' };
const CAT_EMOJI = { mittag: '🍽️', suppen: '🥣', nachtisch: '🍰' };
const SCORES = [
  { v: -2, l: 'Bloß nicht' }, { v: -1, l: 'Eher nicht' }, { v: 0, l: 'Egal' },
  { v: 1, l: 'Gern' }, { v: 2, l: 'Sehr gern' }, { v: 3, l: 'Unbedingt!' },
];
const AISLES = ['Obst & Gemüse', 'Fleisch & Fisch', 'Milch & Eier', 'Backwaren', 'Trockenwaren', 'Gewürze & Öle', 'Tiefkühl', 'Getränke', 'Sonstiges'];

const API = (window.APP_CONFIG?.API_BASE || '').replace(/\/$/, '');
const store = {
  get: (k, d = '') => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};

let AUTH = { name: store.get('we_name'), admin: store.get('we_admin') };

async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (AUTH.name) headers['X-Name'] = encodeURIComponent(AUTH.name);
  if (AUTH.admin) headers['X-Admin'] = AUTH.admin;
  if (window.LocalPreview?.active) return window.LocalPreview.api(path, { method, body, headers });
  let res;
  try {
    res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    if (location.protocol === 'file:') {
      throw new Error('Die Seite wurde als lokale Datei geöffnet. Öffne stattdessen https://leggravi.github.io/mirkoWebsite/weihnachtsessen/; der Server erlaubt keine Verbindung von file://.');
    }
    throw new Error('Keine Verbindung zum Server. Bitte Internetverbindung und Server prüfen.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || 'Fehler ' + res.status); e.status = res.status; throw e; }
  return data;
}

function toast(msg, err = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), err ? 4500 : 2200);
}

// ---------- Schnee ----------
// Läuft auch bei "Bewegung reduzieren" (auf Handys oft aktiv), lässt sich aber mit dem Schalter oben ausschalten.
const SNOW = { on: store.get('we_snow', '1') !== '0' };
(function snow() {
  const c = $('#snow'); if (!c) return;
  const ctx = c.getContext('2d'); let w, h, flakes = [], dpr = 1;
  const mobile = matchMedia('(max-width: 640px)').matches;
  const size = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    w = innerWidth; h = innerHeight; c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(mobile ? 60 : 120, Math.round(w / (mobile ? 7 : 12)));
    flakes = Array.from({ length: n }, () => {
      const z = Math.random();               // Tiefe: 0 fern, 1 nah
      return { x: Math.random() * w, y: Math.random() * h, z, r: 0.8 + z * 2.6, v: 0.3 + z * 0.9, d: Math.random() * 6.28, sw: 0.2 + Math.random() * 0.5, big: z > 0.9 && Math.random() < 0.5 };
    });
  };
  size(); addEventListener('resize', size);
  let t = 0;
  (function tick() {
    requestAnimationFrame(tick);
    ctx.clearRect(0, 0, w, h);
    if (!SNOW.on || document.hidden) return;
    t += 0.004; const gust = Math.sin(t) * 0.5 + Math.sin(t * 2.3) * 0.25;
    for (const f of flakes) {
      f.y += f.v; f.d += 0.012; f.x += Math.sin(f.d) * f.sw + gust * (0.3 + f.z);
      if (f.y > h + 8) { f.y = -8; f.x = Math.random() * w; }
      if (f.x > w + 8) f.x = -8; if (f.x < -8) f.x = w + 8;
      ctx.globalAlpha = 0.35 + f.z * 0.55;
      if (f.big) { ctx.fillStyle = '#fff'; ctx.font = (10 + f.z * 8) + 'px sans-serif'; ctx.fillText('❄', f.x, f.y); }
      else { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  })();
})();
function toggleSnow() { SNOW.on = !SNOW.on; store.set('we_snow', SNOW.on ? '1' : '0'); const b = $('[data-act=snow]'); if (b) { b.setAttribute('aria-pressed', SNOW.on); b.classList.toggle('off', !SNOW.on); } }

// ---------- Konfetti ----------
function confetti(n = 120, origin) {
  const c = $('#confetti'); if (!c || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
  const cols = ['#f4c95d', '#c8324d', '#2e7d5b', '#9db7e8', '#f2f5fb'];
  const ox = origin?.x ?? innerWidth / 2, oy = origin?.y ?? innerHeight * .35;
  const ps = Array.from({ length: n }, () => ({ x: ox, y: oy, vx: (Math.random() - .5) * 14, vy: Math.random() * -12 - 3, s: Math.random() * 7 + 4, c: cols[Math.random() * cols.length | 0], r: Math.random() * 6, vr: (Math.random() - .5) * .4, life: 0 }));
  (function tick() {
    ctx.clearRect(0, 0, c.width, c.height); let alive = false;
    for (const p of ps) {
      p.vy += .32; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.life++;
      if (p.y < c.height + 20 && p.life < 220) { alive = true; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .6); ctx.restore(); }
    }
    if (alive) requestAnimationFrame(tick); else ctx.clearRect(0, 0, c.width, c.height);
  })();
}

// ---------- Mengen & Einkaufsliste ----------
function fmtNum(n) {
  const r = Math.round(n * 100) / 100;
  return String(r).replace('.', ',');
}
function fmtAmt(amount, unit) {
  let a = amount, u = unit;
  if (u === 'g' && a >= 1000) { a /= 1000; u = 'kg'; a = a >= 2 ? Math.round(a * 10) / 10 : Math.round(a * 20) / 20; }
  else if (u === 'ml' && a >= 1000) { a /= 1000; u = 'l'; a = a >= 2 ? Math.round(a * 10) / 10 : Math.round(a * 20) / 20; }
  else if (u === 'Stk' || u === 'EL' || u === 'TL' || u === 'Bund' || u === 'Pck') { a = Math.max(.5, Math.ceil(a * 2 - 1e-9) / 2); }
  else if (u === 'g' || u === 'ml') { a = a < 50 ? Math.round(a) : Math.round(a / 5) * 5; }
  else if (u === 'Prise') { a = Math.max(1, Math.round(a)); }
  const s = a === .5 ? '½' : fmtNum(a);
  return `${s} ${u === 'Stk' ? '' : u}`.trim();
}

// menu = { days:[{day, suppen, mittag, nachtisch}], extras:[ids] }
function menuDishIds(menu) {
  const ids = [];
  for (const d of menu?.days || []) for (const k of ['suppen', 'mittag', 'nachtisch', 'salat']) if (d[k]) ids.push(d[k]);
  for (const id of menu?.extras || []) ids.push(id);
  return [...new Set(ids)];
}

function buildShopping(menu, dishMap, persons) {
  const f = persons / 6;
  const map = new Map();
  for (const id of menuDishIds(menu)) {
    const dish = dishMap[id]; if (!dish) continue;
    for (const ing of dish.ingredients || []) {
      const key = `${String(ing.item).trim().toLowerCase()}|${ing.unit}`;
      if (!map.has(key)) map.set(key, { key, item: ing.item, unit: ing.unit, amount: 0, aisle: ing.aisle || 'Sonstiges', from: [] });
      const e = map.get(key); e.amount += (Number(ing.amount) || 0) * f;
      if (!e.from.includes(dish.name)) e.from.push(dish.name);
    }
  }
  const groups = {};
  for (const e of map.values()) (groups[AISLES.includes(e.aisle) ? e.aisle : 'Sonstiges'] ||= []).push(e);
  for (const g of Object.values(groups)) g.sort((a, b) => a.item.localeCompare(b.item, 'de'));
  return AISLES.filter((a) => groups[a]).map((a) => ({ aisle: a, items: groups[a] }));
}

function shoppingText(groups, title) {
  let t = `${title}: Einkaufsliste\n`;
  for (const g of groups) {
    t += `\n${g.aisle}\n`;
    for (const i of g.items) t += `[ ] ${fmtAmt(i.amount, i.unit)} ${i.item}\n`;
  }
  return t;
}

function download(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- Menü-Vorschlag aus Ergebnissen ----------
function autoMenu(dishes, stats, days, nPeople) {
  const sm = Object.fromEntries(stats.map((s) => [s.id, s]));
  const rankScore = (id) => {
    const s = sm[id]; if (!s || !s.n) return -9;
    return s.avg * (.4 + .6 * Math.min(1, s.n / Math.max(1, nPeople))) - 1.2 * s.vetos;
  };
  const pick = (cat) => {
    const pool = dishes.filter((d) => d.category === cat).map((d) => d.id).sort((a, b) => rankScore(b) - rankScore(a));
    const k = Math.min(days.length, pool.length);
    const assign = Array(days.length).fill(null);
    const free = new Set(days.map((_, i) => i));
    const left = pool.slice(0, k);
    const wish = (id) => {
      const dv = sm[id]?.days || {}; let best = -1, bv = 0;
      for (const i of free) { const v = dv[days[i]] || 0; if (v > bv) { bv = v; best = i; } }
      return { best, bv };
    };
    // Erst die Gerichte mit dem klarsten Tageswunsch, dann der Rest in Rangfolge auf freie Tage
    for (;;) {
      let li = -1, w = { best: -1, bv: 0 };
      left.forEach((id, i) => { const c = wish(id); if (c.bv > w.bv) { w = c; li = i; } });
      if (li < 0) break;
      assign[w.best] = left[li]; free.delete(w.best); left.splice(li, 1);
    }
    for (const id of left) { const i = Math.min(...free); if (!isFinite(i)) break; assign[i] = id; free.delete(i); }
    return { assign, rest: pool.slice(k) };
  };
  const m = pick('mittag'), s = pick('suppen'), n = pick('nachtisch');
  return {
    days: days.map((day, i) => ({ day, mittag: m.assign[i] || null, suppen: s.assign[i] || null, nachtisch: n.assign[i] || null })),
    extras: n.rest.slice(0, 2),
  };
}
