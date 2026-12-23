// Cloudflare Worker + D1: API für die Weihnachtsessen-Abstimmung
// Auth-Modell: Teilnehmer melden sich nur mit Namen an (Header X-Name).
// Admin: Header X-Admin muss dem Secret ADMIN_TOKEN entsprechen.

import { generateVapid, sendPush, berlinNow } from './push.js';

const CATEGORIES = ['nachtisch', 'mittag', 'suppen'];

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    try {
      const res = await route(request, env);
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status, cors);
      console.error(err);
      return json({ error: 'Interner Fehler' }, 500, cors);
    }
  },

  // Läuft alle 30 Minuten (Cron-Trigger): Erinnerungen und Push-Nachrichten
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runScheduled(env).catch((e) => console.error('scheduled', e)));
  },
};

// ---------- Push-Benachrichtigungen ----------
let pushReady = false;
async function ensurePush(env) {
  if (pushReady) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, participant_id INTEGER NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS push_reminders (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', sent INTEGER NOT NULL DEFAULT 0)`),
  ]);
  pushReady = true;
}

async function rawSetting(env, key) { const r = await env.DB.prepare('SELECT value FROM settings WHERE key = ?1').bind(key).first(); return r ? r.value : null; }

async function getVapid(env) {
  const v = safeParse(await rawSetting(env, 'vapid'), null);
  if (v?.publicKey && v?.privateJwk) return v;
  const nv = await generateVapid();
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('vapid', ?1) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(nv)).run();
  return nv;
}

// to: 'all' oder Liste von Teilnehmer-IDs
async function pushTo(env, to, payload) {
  await ensurePush(env);
  const q = to === 'all'
    ? 'SELECT endpoint, p256dh, auth FROM push_subs'
    : `SELECT endpoint, p256dh, auth FROM push_subs WHERE participant_id IN (${to.map(() => '?').join(',') || 'NULL'})`;
  const { results } = await (to === 'all' ? env.DB.prepare(q) : env.DB.prepare(q).bind(...to)).all();
  const vapid = await getVapid(env);
  let ok = 0, dead = 0;
  for (const sub of results) {
    try {
      const st = await sendPush(sub, payload, vapid, 'mailto:noreply@example.com');
      if (st === 404 || st === 410) { dead++; await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?1').bind(sub.endpoint).run(); } else if (st < 300) ok++;
    } catch (e) { console.error('push', e); }
  }
  return { sent: ok, removed: dead, total: results.length };
}

async function runScheduled(env) {
  await ensurePush(env);
  const now = berlinNow(), today = now.slice(0, 10), hm = now.slice(11, 16);
  const nowMs = Date.parse(now + ':00Z');
  const sent = safeParse(await rawSetting(env, 'push_sent'), {});
  let changed = false;
  const mark = (k) => { sent[k] = today; changed = true; };

  // 1) Eigene Erinnerungen des Admins
  const { results: rem } = await env.DB.prepare('SELECT id, at, title, body FROM push_reminders WHERE sent = 0 AND at <= ?1').bind(now.slice(0, 16)).all();
  for (const r of rem) {
    await env.DB.prepare('UPDATE push_reminders SET sent = 1 WHERE id = ?1').bind(r.id).run();
    if (nowMs - Date.parse(r.at + ':00Z') < 12 * 3600 * 1000) await pushTo(env, 'all', { title: r.title, body: r.body, url: './' });
  }

  const settings = await getSettings(env);
  // 2) Morgens: Was gibt es heute?
  const menu = settings.final_menu;
  if (menu && settings.phase === 'closed' && hm >= '08:00' && hm < '12:00' && !sent['morning-' + today]) {
    const day = (menu.days || []).find((d) => d.date === today);
    if (day) {
      const ids = ['suppen', 'mittag', 'nachtisch', 'salat'].map((k) => day[k]).filter(Boolean);
      const { results: ds } = ids.length ? await env.DB.prepare(`SELECT id, name, emoji, time_min FROM dishes WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all() : { results: [] };
      const nm = Object.fromEntries(ds.map((d) => [d.id, d]));
      const main = nm[day.mittag];
      const label = (id) => (nm[id] ? `${nm[id].emoji} ${nm[id].name}` : '');
      const body = ['suppen', 'mittag', 'nachtisch'].map((k) => label(day[k])).filter(Boolean).join(' · ') + (main?.time_min ? `. Kochzeit etwa ${main.time_min} Min.` : '');
      mark('morning-' + today);
      await pushTo(env, 'all', { title: `Heute: ${day.day}`, body: body || 'Heute wird gekocht.', url: './' });
    }
  }
  // 3) Abstimmung endet bald: nur an alle, die noch nicht abgegeben haben
  if (settings.phase === 'voting' && settings.deadline && !sent['deadline']) {
    const ms = Date.parse(settings.deadline) - Date.now();
    if (ms > 0 && ms < 24 * 3600 * 1000) {
      const { results } = await env.DB.prepare('SELECT id FROM participants WHERE submitted = 0').all();
      sent['deadline'] = today; changed = true;
      await pushTo(env, results.map((r) => r.id), { title: 'Die Abstimmung endet bald', body: 'Du hast noch nicht abgegeben. Bitte bis morgen fertig bewerten.', url: './' });
    }
  }
  if (changed) {
    for (const k of Object.keys(sent)) if (k.startsWith('morning-') && sent[k] < today) delete sent[k];
    await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('push_sent', ?1) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(sent)).run();
  }
}

// Neue Tabellen (gemeinsamer Planer) legt der Worker beim ersten Zugriff selbst an.
// CREATE TABLE IF NOT EXISTS ist rein additiv: bestehende Stimmen und Kommentare bleiben unberührt.
let schemaReady = false;
async function ensureSchema(env) {
  if (schemaReady) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS proposals (
      id INTEGER PRIMARY KEY AUTOINCREMENT, author_id INTEGER NOT NULL, title TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '', menu TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS proposal_likes (
      proposal_id INTEGER NOT NULL, participant_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (proposal_id, participant_id))`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS proposal_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT, proposal_id INTEGER NOT NULL, participant_id INTEGER NOT NULL,
      text TEXT NOT NULL, edited_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))`),
  ]);
  schemaReady = true;
}

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function corsHeaders(request, env) {
  const origin = env.ALLOWED_ORIGIN || '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,X-Name,X-Admin',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

async function body(request) {
  try { return await request.json(); } catch { throw new HttpError(400, 'Ungültiger JSON-Body'); }
}

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);

// Prüft und bereinigt einen Menüplan (Vorschlag oder veröffentlichtes Menü). Alte Formate bleiben lesbar.
function sanitizeMenu(m) {
  if (!m || typeof m !== 'object' || !Array.isArray(m.days)) throw new HttpError(400, 'Plan ungültig');
  const id = (v) => (v ? clean(v, 80) : null);
  const SLOTS = ['suppen', 'mittag', 'nachtisch', 'salat'];
  const out = {
    days: m.days.slice(0, 21).map((d) => ({
      day: clean(d?.day, 20),
      date: /^\d{4}-\d{2}-\d{2}$/.test(d?.date || '') ? d.date : null,
      suppen: id(d?.suppen), mittag: id(d?.mittag), nachtisch: id(d?.nachtisch), salat: id(d?.salat),
      locks: Array.isArray(d?.locks) ? d.locks.filter((x) => SLOTS.includes(x)) : [],
      reasons: Array.isArray(d?.reasons) ? d.reasons.slice(0, 8).map((r) => clean(r, 220)) : [],
    })),
    extras: Array.isArray(m.extras) ? m.extras.slice(0, 12).map(id).filter(Boolean) : [],
    persons: Math.min(50, Math.max(1, Number(m.persons) || 6)),
    notes: Array.isArray(m.notes) ? m.notes.slice(0, 14).map((r) => clean(r, 260)) : [],
    origin: clean(m.origin, 80),
  };
  if (m.quality && typeof m.quality === 'object') {
    out.quality = {};
    for (const k of ['score', 'appeal', 'wish', 'variety', 'meatless', 'days']) if (Number.isFinite(Number(m.quality[k]))) out.quality[k] = Number(m.quality[k]);
  }
  if (JSON.stringify(out).length > 60000) throw new HttpError(400, 'Plan zu groß');
  return out;
}

function isAdmin(request, env) {
  const t = request.headers.get('X-Admin');
  return !!(t && env.ADMIN_TOKEN && timingSafeEqual(t, env.ADMIN_TOKEN));
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function getUser(request, env) {
  let raw = request.headers.get('X-Name') || '';
  try { raw = decodeURIComponent(raw); } catch { /* unverändert lassen */ }
  const name = clean(raw, 30);
  if (!name) return null;
  return await env.DB.prepare('SELECT id, name, submitted, submitted_at FROM participants WHERE name = ?1').bind(name).first();
}

async function requireUser(request, env) {
  const u = await getUser(request, env);
  if (!u) throw new HttpError(401, 'Bitte zuerst mit Namen anmelden');
  return u;
}

function requireAdmin(request, env) {
  if (!isAdmin(request, env)) throw new HttpError(403, 'Nur für Admin');
}

async function getSettings(env) {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  const s = Object.fromEntries(results.map(r => [r.key, r.value]));
  return {
    phase: s.phase || 'voting',
    title: s.title || 'Weihnachtsessen',
    persons: Number(s.persons) || 6,
    days: safeParse(s.days, ['24. Dez', '25. Dez', '26. Dez', '27. Dez', '28. Dez', '29. Dez', '30. Dez', '31. Dez', '1. Jan']),
    // Optional: ISO-Datum je Tag (gleiche Reihenfolge wie days). Fehlt bei älteren Ständen.
    day_dates: s.day_dates ? safeParse(s.day_dates, null) : null,
    deadline: s.deadline || '',
    final_menu: s.final_menu ? safeParse(s.final_menu, null) : null,
  };
}

async function setSetting(env, key, value) {
  await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2')
    .bind(key, typeof value === 'string' ? value : JSON.stringify(value)).run();
}

function safeParse(str, fallback) {
  try { return JSON.parse(str); } catch { return fallback; }
}

function dishRow(r) {
  return {
    id: r.id, name: r.name, category: r.category, emoji: r.emoji,
    colors: safeParse(r.colors, ['#b4452f', '#e0a458']),
    blurb: r.blurb, time_min: r.time_min, difficulty: r.difficulty,
    vegetarian: !!r.vegetarian, image_url: r.image_url, image_credit: r.image_credit,
    ingredients: safeParse(r.ingredients, []), steps: safeParse(r.steps, []),
    is_custom: !!r.is_custom, added_by: r.added_by_name || null, created_at: r.created_at,
  };
}

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = request.method;
  const admin = isAdmin(request, env);

  if (path === '/api/ping') return json({ ok: true });

  // ---------- Login ----------
  if (path === '/api/login' && method === 'POST') {
    const { name } = await body(request);
    const n = clean(name, 30);
    if (n.length < 2) throw new HttpError(400, 'Name bitte mit mindestens 2 Zeichen');
    const before = await env.DB.prepare('SELECT id FROM participants WHERE name = ?1').bind(n).first();
    if (!before) await env.DB.prepare('INSERT OR IGNORE INTO participants (name) VALUES (?1)').bind(n).run();
    const u = await env.DB.prepare('SELECT id, name, submitted FROM participants WHERE name = ?1').bind(n).first();
    return json({ id: u.id, name: u.name, submitted: !!u.submitted, existed: !!before, admin });
  }

  if (path === '/api/admin/check' && method === 'GET') {
    return json({ admin });
  }

  // ---------- Status + Gerichte (mit meiner Stimme) ----------
  if (path === '/api/state' && method === 'GET') {
    const user = await requireUser(request, env);
    const settings = await getSettings(env);
    // Menü-Entwurf bleibt geheim, bis die Abstimmung beendet ist (Admin sieht ihn immer)
    if (!admin && settings.phase !== 'closed') settings.final_menu = null;
    const { results } = await env.DB.prepare(
      `SELECT d.*, p.name AS added_by_name, v.score AS my_score, v.day AS my_day,
              (SELECT COUNT(*) FROM comments c WHERE c.dish_id = d.id) AS comment_count
       FROM dishes d
       LEFT JOIN participants p ON p.id = d.added_by
       LEFT JOIN votes v ON v.dish_id = d.id AND v.participant_id = ?1
       WHERE d.hidden = 0
       ORDER BY d.is_custom, d.rowid`
    ).bind(user.id).all();
    const dishes = results.map(r => ({
      ...dishRow(r),
      my_score: r.my_score, my_day: r.my_day, comment_count: r.comment_count,
      // Nach der Abgabe sind Bewertungen final. Nur Ideen, die danach entstanden sind, bleiben offen.
      locked: !!user.submitted && (r.my_score !== null || r.created_at < user.submitted_at),
    }));
    const done = await env.DB.prepare('SELECT COUNT(*) AS n FROM participants WHERE submitted = 1').first();
    const total = await env.DB.prepare('SELECT COUNT(*) AS n FROM participants').first();
    return json({
      me: { id: user.id, name: user.name, submitted: !!user.submitted, admin },
      settings, dishes,
      progress: { submitted: done.n, participants: total.n },
    });
  }

  // ---------- Abstimmen ----------
  if (path === '/api/vote' && method === 'PUT') {
    const user = await requireUser(request, env);
    const settings = await getSettings(env);
    if (settings.phase !== 'voting') throw new HttpError(409, 'Die Abstimmung ist beendet');
    const { dish_id, score, day } = await body(request);
    const sc = Number(score);
    if (!Number.isInteger(sc) || sc < -2 || sc > 3) throw new HttpError(400, 'Punkte müssen zwischen -2 und 3 liegen');
    const d = day ? clean(day, 20) : null;
    if (d && d !== 'egal' && !settings.days.includes(d)) throw new HttpError(400, 'Unbekannter Tag');
    const dish = await env.DB.prepare('SELECT id, created_at FROM dishes WHERE id = ?1 AND hidden = 0').bind(clean(dish_id, 80)).first();
    if (!dish) throw new HttpError(404, 'Gericht nicht gefunden');
    if (user.submitted) {
      const existing = await env.DB.prepare('SELECT 1 AS x FROM votes WHERE participant_id = ?1 AND dish_id = ?2').bind(user.id, dish.id).first();
      if (existing || dish.created_at < user.submitted_at) {
        throw new HttpError(403, 'Du hast schon abgegeben. Deine Bewertung ist final. Kommentare kannst du weiter ändern.');
      }
    }
    await env.DB.prepare(
      `INSERT INTO votes (participant_id, dish_id, score, day, updated_at) VALUES (?1, ?2, ?3, ?4, datetime('now'))
       ON CONFLICT(participant_id, dish_id) DO UPDATE SET score = ?3, day = ?4, updated_at = datetime('now')`
    ).bind(user.id, dish.id, sc, d).run();
    return json({ ok: true });
  }

  if (path === '/api/vote' && method === 'DELETE') {
    const user = await requireUser(request, env);
    const settings = await getSettings(env);
    if (settings.phase !== 'voting') throw new HttpError(409, 'Die Abstimmung ist beendet');
    if (user.submitted) throw new HttpError(403, 'Du hast schon abgegeben. Deine Bewertung ist final.');
    const dish_id = clean(url.searchParams.get('dish_id'), 80);
    await env.DB.prepare('DELETE FROM votes WHERE participant_id = ?1 AND dish_id = ?2').bind(user.id, dish_id).run();
    return json({ ok: true });
  }

  // Abgabe: schaltet die Übersicht frei. Danach kann man weiter ändern.
  if (path === '/api/submit' && method === 'POST') {
    const user = await requireUser(request, env);
    // Abgabe ist endgültig. Zurücksetzen kann nur der Admin.
    if (!user.submitted) {
      await env.DB.prepare("UPDATE participants SET submitted = 1, submitted_at = datetime('now') WHERE id = ?1").bind(user.id).run();
    }
    return json({ ok: true, submitted: true });
  }

  // ---------- Personen (für den Wechsel auf gemeinsamen Geräten) ----------
  if (path === '/api/people' && method === 'GET') {
    await requireUser(request, env);
    const { results } = await env.DB.prepare('SELECT name, submitted FROM participants ORDER BY name').all();
    return json({ people: results.map(p => ({ name: p.name, submitted: !!p.submitted })) });
  }

  // ---------- Eigene Ideen ----------
  if (path === '/api/dishes' && method === 'POST') {
    const user = await requireUser(request, env);
    const settings = await getSettings(env);
    if (settings.phase !== 'voting') throw new HttpError(409, 'Die Abstimmung ist beendet');
    const b = await body(request);
    const name = clean(b.name, 80);
    if (name.length < 2) throw new HttpError(400, 'Bitte einen Namen für die Idee eingeben');
    const category = CATEGORIES.includes(b.category) ? b.category : 'mittag';
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM dishes WHERE added_by = ?1').bind(user.id).first();
    if (count.n >= 10) throw new HttpError(429, 'Maximal 10 eigene Ideen pro Person');
    const id = 'idee-' + crypto.randomUUID().slice(0, 8);
    const imageUrl = /^https:\/\//i.test(b.image_url || '') ? clean(b.image_url, 500) : null;
    await env.DB.prepare(
      `INSERT INTO dishes (id, name, category, emoji, colors, blurb, image_url, added_by, is_custom)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 1)`
    ).bind(id, name, category, clean(b.emoji, 8) || '💡', '["#6b7f5a","#d6b656"]', clean(b.blurb, 300), imageUrl, user.id).run();
    // Neue Idee macht die Übersicht für alle wieder "unvollständig": Abgabe bleibt, aber Frontend zeigt "neu".
    return json({ ok: true, id });
  }

  // ---------- Kommentare ----------
  if (path === '/api/comments' && method === 'GET') {
    await requireUser(request, env);
    const dish_id = clean(url.searchParams.get('dish_id'), 80);
    const { results } = await env.DB.prepare(
      `SELECT c.id, c.text, c.created_at, c.edited_at, p.name FROM comments c JOIN participants p ON p.id = c.participant_id
       WHERE c.dish_id = ?1 ORDER BY c.id`
    ).bind(dish_id).all();
    return json({ comments: results });
  }

  if (path === '/api/comments' && method === 'POST') {
    const user = await requireUser(request, env);
    const { dish_id, text } = await body(request);
    const t = clean(text, 500);
    if (!t) throw new HttpError(400, 'Kommentar ist leer');
    const dish = await env.DB.prepare('SELECT id FROM dishes WHERE id = ?1').bind(clean(dish_id, 80)).first();
    if (!dish) throw new HttpError(404, 'Gericht nicht gefunden');
    await env.DB.prepare('INSERT INTO comments (dish_id, participant_id, text) VALUES (?1, ?2, ?3)').bind(dish.id, user.id, t).run();
    return json({ ok: true });
  }

  if (path.startsWith('/api/comments/') && method === 'PUT') {
    const user = await requireUser(request, env);
    const id = Number(path.split('/').pop());
    const { text } = await body(request);
    const t = clean(text, 500);
    if (!t) throw new HttpError(400, 'Kommentar ist leer');
    const c = await env.DB.prepare('SELECT participant_id FROM comments WHERE id = ?1').bind(id).first();
    if (!c) throw new HttpError(404, 'Nicht gefunden');
    if (c.participant_id !== user.id && !admin) throw new HttpError(403, 'Nicht erlaubt');
    await env.DB.prepare("UPDATE comments SET text = ?1, edited_at = datetime('now') WHERE id = ?2").bind(t, id).run();
    return json({ ok: true });
  }

  if (path.startsWith('/api/comments/') && method === 'DELETE') {
    const user = await requireUser(request, env);
    const id = Number(path.split('/').pop());
    const c = await env.DB.prepare('SELECT participant_id FROM comments WHERE id = ?1').bind(id).first();
    if (!c) throw new HttpError(404, 'Nicht gefunden');
    if (c.participant_id !== user.id && !admin) throw new HttpError(403, 'Nicht erlaubt');
    await env.DB.prepare('DELETE FROM comments WHERE id = ?1').bind(id).run();
    return json({ ok: true });
  }

  // ---------- Gemeinsamer Planer: Vorschläge, Favoriten, Kommentare ----------
  // ---------- Push ----------
  if (path === '/api/push/key' && method === 'GET') { await ensurePush(env); return json({ key: (await getVapid(env)).publicKey }); }
  if (path === '/api/push/subscribe' && method === 'POST') {
    await ensurePush(env);
    const user = await requireUser(request, env);
    const b = await body(request); const sub = b.subscription || {};
    const ep = String(sub.endpoint || ''), p = String(sub.keys?.p256dh || ''), a = String(sub.keys?.auth || '');
    if (!/^https:\/\//.test(ep) || ep.length > 600 || !p || !a) throw new HttpError(400, 'Abo ungültig');
    await env.DB.prepare('INSERT INTO push_subs (endpoint, participant_id, p256dh, auth) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(endpoint) DO UPDATE SET participant_id = excluded.participant_id, p256dh = excluded.p256dh, auth = excluded.auth')
      .bind(ep, user.id, p, a).run();
    return json({ ok: true });
  }
  if (path === '/api/push/unsubscribe' && method === 'POST') {
    await ensurePush(env);
    await requireUser(request, env);
    const b = await body(request);
    await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?1').bind(String(b.endpoint || '')).run();
    return json({ ok: true });
  }
  if (path === '/api/admin/push' && method === 'GET') {
    requireAdmin(request, env); await ensurePush(env);
    const { results: subs } = await env.DB.prepare('SELECT p.name AS name, COUNT(*) AS n FROM push_subs s JOIN participants p ON p.id = s.participant_id GROUP BY p.name ORDER BY p.name').all();
    const { results: reminders } = await env.DB.prepare('SELECT id, at, title, body, sent FROM push_reminders ORDER BY at').all();
    return json({ subs, reminders });
  }
  if (path === '/api/admin/push' && method === 'POST') {
    requireAdmin(request, env);
    const b = await body(request);
    const title = clean(b.title, 80), text = clean(b.body, 300);
    if (!title) throw new HttpError(400, 'Titel fehlt');
    let to = 'all';
    if (b.only_open) { const { results } = await env.DB.prepare('SELECT id FROM participants WHERE submitted = 0').all(); to = results.map((r) => r.id); }
    return json({ ok: true, ...(await pushTo(env, to, { title, body: text, url: './' })) });
  }
  if (path === '/api/admin/reminders' && method === 'POST') {
    requireAdmin(request, env); await ensurePush(env);
    const b = await body(request);
    const items = (Array.isArray(b.items) ? b.items : [b]).slice(0, 40);
    for (const it of items) {
      const at = String(it.at || '');
      if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(at)) throw new HttpError(400, 'Zeitpunkt ungültig');
      const title = clean(it.title, 80); if (!title) throw new HttpError(400, 'Titel fehlt');
      await env.DB.prepare('INSERT INTO push_reminders (at, title, body) VALUES (?1, ?2, ?3)').bind(at, title, clean(it.body, 300)).run();
    }
    return json({ ok: true, count: items.length });
  }
  if (path.startsWith('/api/admin/reminders/') && method === 'DELETE') {
    requireAdmin(request, env); await ensurePush(env);
    await env.DB.prepare('DELETE FROM push_reminders WHERE id = ?1').bind(Number(path.split('/').pop())).run();
    return json({ ok: true });
  }

  if (path === '/api/proposals' || path.startsWith('/api/proposals/') || path.startsWith('/api/proposal-comments')) {
    const user = await requireUser(request, env);
    const settings = await getSettings(env);
    if (!(admin || user.submitted || settings.phase === 'closed')) throw new HttpError(403, 'Der Planer ist erst nach deiner Abgabe offen');
    await ensureSchema(env);
    const locked = settings.phase === 'closed' && !!settings.final_menu;
    const parts = path.split('/'); // ['', 'api', 'proposals', id, 'like']

    if (parts[2] === 'proposals') {
      if (parts.length === 3 && method === 'GET') {
        const { results } = await env.DB.prepare(
          `SELECT p.id, p.title, p.note, p.menu, p.created_at, p.updated_at, p.author_id, a.name AS author,
                  (SELECT COUNT(*) FROM proposal_comments c WHERE c.proposal_id = p.id) AS comment_count
           FROM proposals p LEFT JOIN participants a ON a.id = p.author_id ORDER BY p.id`
        ).all();
        const likes = (await env.DB.prepare(
          'SELECT l.proposal_id AS pid, pa.name FROM proposal_likes l JOIN participants pa ON pa.id = l.participant_id ORDER BY l.created_at'
        ).all()).results;
        const likedBy = {};
        for (const l of likes) (likedBy[l.pid] ||= []).push(l.name);
        return json({
          locked,
          proposals: results.map((r) => ({
            id: r.id, title: r.title, note: r.note, author: r.author || '(gelöscht)', mine: r.author_id === user.id,
            created_at: r.created_at, updated_at: r.updated_at, menu: safeParse(r.menu, null),
            liked_by: likedBy[r.id] || [], liked: (likedBy[r.id] || []).includes(user.name), comment_count: r.comment_count,
          })),
        });
      }

      if (parts.length === 3 && method === 'POST') {
        if (locked) throw new HttpError(409, 'Das Menü ist schon veröffentlicht');
        const b = await body(request);
        const menu = sanitizeMenu(b.menu);
        const cnt = await env.DB.prepare('SELECT COUNT(*) AS n FROM proposals WHERE author_id = ?1').bind(user.id).first();
        if (cnt.n >= 8 && !admin) throw new HttpError(429, 'Maximal 8 Vorschläge pro Person. Ändere oder lösche einen alten.');
        const title = clean(b.title, 60) || `Vorschlag von ${user.name}`;
        const r = await env.DB.prepare('INSERT INTO proposals (author_id, title, note, menu) VALUES (?1, ?2, ?3, ?4)')
          .bind(user.id, title, clean(b.note, 400), JSON.stringify(menu)).run();
        return json({ ok: true, id: r.meta?.last_row_id });
      }

      const pid = Number(parts[3]);
      const prop = Number.isInteger(pid) ? await env.DB.prepare('SELECT id, author_id FROM proposals WHERE id = ?1').bind(pid).first() : null;
      if (!prop) throw new HttpError(404, 'Vorschlag nicht gefunden');

      if (parts[4] === 'like' && method === 'POST') {
        if (locked) throw new HttpError(409, 'Das Menü ist schon veröffentlicht');
        const ex = await env.DB.prepare('SELECT 1 AS x FROM proposal_likes WHERE proposal_id = ?1 AND participant_id = ?2').bind(pid, user.id).first();
        if (ex) await env.DB.prepare('DELETE FROM proposal_likes WHERE proposal_id = ?1 AND participant_id = ?2').bind(pid, user.id).run();
        else await env.DB.prepare('INSERT OR IGNORE INTO proposal_likes (proposal_id, participant_id) VALUES (?1, ?2)').bind(pid, user.id).run();
        return json({ ok: true, liked: !ex });
      }

      if (parts.length === 4 && (method === 'PUT' || method === 'DELETE')) {
        if (prop.author_id !== user.id && !admin) throw new HttpError(403, 'Nur die Autorin oder der Autor darf das ändern');
        if (method === 'DELETE') {
          await env.DB.batch([
            env.DB.prepare('DELETE FROM proposal_likes WHERE proposal_id = ?1').bind(pid),
            env.DB.prepare('DELETE FROM proposal_comments WHERE proposal_id = ?1').bind(pid),
            env.DB.prepare('DELETE FROM proposals WHERE id = ?1').bind(pid),
          ]);
          return json({ ok: true });
        }
        if (locked) throw new HttpError(409, 'Das Menü ist schon veröffentlicht');
        const b = await body(request);
        const menu = sanitizeMenu(b.menu);
        await env.DB.prepare("UPDATE proposals SET title = ?1, note = ?2, menu = ?3, updated_at = datetime('now') WHERE id = ?4")
          .bind(clean(b.title, 60) || 'Vorschlag', clean(b.note, 400), JSON.stringify(menu), pid).run();
        return json({ ok: true });
      }
    }

    if (parts[2] === 'proposal-comments') {
      if (parts.length === 3 && method === 'GET') {
        const pid = Number(url.searchParams.get('proposal_id'));
        const { results } = await env.DB.prepare(
          `SELECT c.id, c.text, c.created_at, c.edited_at, p.name FROM proposal_comments c
           JOIN participants p ON p.id = c.participant_id WHERE c.proposal_id = ?1 ORDER BY c.id`
        ).bind(pid).all();
        return json({ comments: results });
      }
      if (parts.length === 3 && method === 'POST') {
        const { proposal_id, text } = await body(request);
        const t = clean(text, 500);
        if (!t) throw new HttpError(400, 'Kommentar ist leer');
        const ex = await env.DB.prepare('SELECT id FROM proposals WHERE id = ?1').bind(Number(proposal_id)).first();
        if (!ex) throw new HttpError(404, 'Vorschlag nicht gefunden');
        await env.DB.prepare('INSERT INTO proposal_comments (proposal_id, participant_id, text) VALUES (?1, ?2, ?3)').bind(ex.id, user.id, t).run();
        return json({ ok: true });
      }
      if (parts.length === 4 && (method === 'PUT' || method === 'DELETE')) {
        const cid = Number(parts[3]);
        const c = await env.DB.prepare('SELECT participant_id FROM proposal_comments WHERE id = ?1').bind(cid).first();
        if (!c) throw new HttpError(404, 'Nicht gefunden');
        if (c.participant_id !== user.id && !admin) throw new HttpError(403, 'Nicht erlaubt');
        if (method === 'DELETE') {
          await env.DB.prepare('DELETE FROM proposal_comments WHERE id = ?1').bind(cid).run();
        } else {
          const t = clean((await body(request)).text, 500);
          if (!t) throw new HttpError(400, 'Kommentar ist leer');
          await env.DB.prepare("UPDATE proposal_comments SET text = ?1, edited_at = datetime('now') WHERE id = ?2").bind(t, cid).run();
        }
        return json({ ok: true });
      }
    }
  }

  // ---------- Überblick (erst nach Abgabe, Admin immer) ----------
  if (path === '/api/overview' && method === 'GET') {
    const user = await getUser(request, env);
    const settings = await getSettings(env);
    const allowed = admin || settings.phase === 'closed' || (user && user.submitted);
    if (!allowed) throw new HttpError(403, 'Die Übersicht wird erst nach deiner Abgabe freigeschaltet');

    const { results: agg } = await env.DB.prepare(
      `SELECT d.id, COUNT(v.score) AS n, COALESCE(SUM(v.score),0) AS total,
              COALESCE(SUM(v.score = 3),0) AS loves, COALESCE(SUM(v.score = -2),0) AS vetos,
              COALESCE(SUM(v.score > 0),0) AS pos, COALESCE(SUM(v.score < 0),0) AS neg
       FROM dishes d LEFT JOIN votes v ON v.dish_id = d.id
       WHERE d.hidden = 0 GROUP BY d.id`
    ).all();
    const { results: dayRows } = await env.DB.prepare(
      // Wunschtage zählen immer, unabhängig vom Punktwert
      `SELECT dish_id, day, COUNT(*) AS n FROM votes WHERE day IS NOT NULL GROUP BY dish_id, day`
    ).all();
    const days = {};
    for (const r of dayRows) (days[r.dish_id] ||= {})[r.day] = r.n;
    const { results: people } = await env.DB.prepare('SELECT id, name, submitted FROM participants ORDER BY name').all();

    // Wer den Überblick sehen darf (nach eigener Abgabe), sieht auch, wer wie abgestimmt hat.
    const { results: votesByName } = await env.DB.prepare(
      `SELECT p.name, v.dish_id, v.score, v.day FROM votes v JOIN participants p ON p.id = v.participant_id`
    ).all();
    return json({
      stats: agg.map(a => ({ ...a, avg: a.n ? a.total / a.n : 0, days: days[a.id] || {} })),
      people: people.map(p => ({ name: p.name, submitted: !!p.submitted })),
      votes: votesByName,
    });
  }

  // Wunschliste: Gerichte, die ich noch nicht bewertet habe (für nachträgliche Ideen)
  if (path === '/api/unrated' && method === 'GET') {
    const user = await requireUser(request, env);
    const { results } = await env.DB.prepare(
      `SELECT d.id FROM dishes d WHERE d.hidden = 0 AND d.id NOT IN (SELECT dish_id FROM votes WHERE participant_id = ?1)`
    ).bind(user.id).all();
    return json({ ids: results.map(r => r.id) });
  }

  // ---------- Ergebnis / Archiv ----------
  if (path === '/api/archive' && method === 'GET') {
    await requireUser(request, env).catch(() => { if (!admin) throw new HttpError(401, 'Bitte anmelden'); });
    const { results } = await env.DB.prepare('SELECT id, title, year, data, created_at FROM archive ORDER BY year DESC, id DESC').all();
    return json({ archive: results.map(r => ({ ...r, data: safeParse(r.data, null) })) });
  }

  // ---------- Admin ----------
  if (path.startsWith('/api/admin/')) {
    requireAdmin(request, env);

    if (path === '/api/admin/settings' && method === 'POST') {
      const b = await body(request);
      if (b.phase !== undefined) {
        if (!['voting', 'closed'].includes(b.phase)) throw new HttpError(400, 'Ungültige Phase');
        await setSetting(env, 'phase', b.phase);
      }
      if (b.title !== undefined) await setSetting(env, 'title', clean(b.title, 80));
      if (b.persons !== undefined) await setSetting(env, 'persons', String(Math.min(50, Math.max(1, Number(b.persons) || 6))));
      if (b.days !== undefined && Array.isArray(b.days)) {
        // Früher wurde bei 7 Tagen abgeschnitten (daher "nur bis 30. Dez"). Jetzt bis zu 21 Tage.
        const labels = b.days.map(d => clean(d, 20)).filter(Boolean).slice(0, 21);
        if (labels.length < 1) throw new HttpError(400, 'Mindestens ein Tag nötig');
        await setSetting(env, 'days', labels);
        if (Array.isArray(b.day_dates)) {
          const iso = b.day_dates.map(x => clean(x, 10));
          if (iso.length === labels.length && iso.every(x => /^\d{4}-\d{2}-\d{2}$/.test(x))) await setSetting(env, 'day_dates', iso);
        }
      }
      if (b.deadline !== undefined) await setSetting(env, 'deadline', clean(b.deadline, 40));
      return json({ ok: true, settings: await getSettings(env) });
    }

    if (path === '/api/admin/menu' && method === 'POST') {
      const b = await body(request);
      if (!b.menu || typeof b.menu !== 'object') throw new HttpError(400, 'Menü fehlt');
      await setSetting(env, 'final_menu', sanitizeMenu(b.menu));
      if (b.close) {
        await setSetting(env, 'phase', 'closed');
        try { await pushTo(env, 'all', { title: 'Das Menü steht!', body: 'Mach die Türchen auf und schau, was es gibt.', url: './' }); } catch (e) { console.error(e); }
      }
      return json({ ok: true });
    }

    if (path === '/api/admin/dish' && method === 'POST') {
      const b = await body(request);
      const id = clean(b.id, 80);
      const dish = await env.DB.prepare('SELECT id FROM dishes WHERE id = ?1').bind(id).first();
      if (!dish) throw new HttpError(404, 'Gericht nicht gefunden');
      if (b.delete) {
        await env.DB.prepare('UPDATE dishes SET hidden = 1 WHERE id = ?1').bind(id).run();
        return json({ ok: true });
      }
      const fields = [];
      const vals = [];
      const add = (col, val) => { fields.push(`${col} = ?${vals.length + 1}`); vals.push(val); };
      if (b.name !== undefined) add('name', clean(b.name, 80));
      if (b.emoji !== undefined) add('emoji', clean(b.emoji, 8));
      if (b.blurb !== undefined) add('blurb', clean(b.blurb, 300));
      if (b.category !== undefined && CATEGORIES.includes(b.category)) add('category', b.category);
      if (b.image_url !== undefined) {
        const u = clean(b.image_url, 500);
        if (u && !/^https:\/\//i.test(u)) throw new HttpError(400, 'Bild-Link muss mit https:// beginnen');
        add('image_url', u || null);
      }
      if (b.image_credit !== undefined) add('image_credit', clean(b.image_credit, 200) || null);
      if (b.ingredients !== undefined && Array.isArray(b.ingredients)) add('ingredients', JSON.stringify(b.ingredients).slice(0, 8000));
      if (b.steps !== undefined && Array.isArray(b.steps)) add('steps', JSON.stringify(b.steps).slice(0, 8000));
      if (!fields.length) throw new HttpError(400, 'Nichts zu ändern');
      vals.push(id);
      await env.DB.prepare(`UPDATE dishes SET ${fields.join(', ')} WHERE id = ?${vals.length}`).bind(...vals).run();
      return json({ ok: true });
    }

    if (path === '/api/admin/archive' && method === 'POST') {
      const b = await body(request);
      const title = clean(b.title, 80) || 'Weihnachtsessen';
      const year = Number(b.year) || new Date().getFullYear();
      await env.DB.prepare('INSERT INTO archive (title, year, data) VALUES (?1, ?2, ?3)')
        .bind(title, year, JSON.stringify(b.data ?? {}).slice(0, 900000)).run();
      return json({ ok: true });
    }

    if (path.startsWith('/api/admin/archive/') && method === 'DELETE') {
      const id = Number(path.split('/').pop());
      await env.DB.prepare('DELETE FROM archive WHERE id = ?1').bind(id).run();
      return json({ ok: true });
    }

    if (path === '/api/admin/participant' && method === 'POST') {
      const b = await body(request);
      const name = clean(b.name, 30);
      if (b.action === 'delete') {
        await env.DB.prepare('DELETE FROM participants WHERE name = ?1').bind(name).run();
      } else if (b.action === 'reopen') {
        await env.DB.prepare('UPDATE participants SET submitted = 0, submitted_at = NULL WHERE name = ?1').bind(name).run();
      } else throw new HttpError(400, 'Unbekannte Aktion');
      return json({ ok: true });
    }

    // Komplette Sicherung aller Daten als JSON (für den Admin-Button "Daten sichern")
    if (path === '/api/admin/export' && method === 'GET') {
      await ensureSchema(env);
      const q = async (sql) => (await env.DB.prepare(sql).all()).results;
      return json({
        exported_at: new Date().toISOString(),
        participants: await q('SELECT * FROM participants'),
        votes: await q('SELECT * FROM votes'),
        comments: await q('SELECT * FROM comments'),
        custom_dishes: await q('SELECT * FROM dishes WHERE is_custom = 1'),
        settings: await q('SELECT * FROM settings'),
        archive: await q('SELECT * FROM archive'),
        proposals: await q('SELECT * FROM proposals'),
        proposal_likes: await q('SELECT * FROM proposal_likes'),
        proposal_comments: await q('SELECT * FROM proposal_comments'),
      });
    }

    if (path === '/api/admin/reset' && method === 'POST') {
      // Neue Runde (z. B. nächstes Jahr): Stimmen, Kommentare, Personen und eigene Ideen löschen.
      const b = await body(request);
      if (b.confirm !== 'RESET') throw new HttpError(400, 'Bestätigung fehlt');
      await ensureSchema(env);
      await env.DB.batch([
        env.DB.prepare('DELETE FROM proposal_likes'),
        env.DB.prepare('DELETE FROM proposal_comments'),
        env.DB.prepare('DELETE FROM proposals'),
        env.DB.prepare('DELETE FROM votes'),
        env.DB.prepare('DELETE FROM comments'),
        env.DB.prepare('DELETE FROM dishes WHERE is_custom = 1'),
        env.DB.prepare('DELETE FROM participants'),
        env.DB.prepare("INSERT INTO settings (key, value) VALUES ('phase','voting') ON CONFLICT(key) DO UPDATE SET value='voting'"),
        env.DB.prepare("INSERT INTO settings (key, value) VALUES ('final_menu','') ON CONFLICT(key) DO UPDATE SET value=''"),
      ]);
      return json({ ok: true });
    }
  }

  throw new HttpError(404, 'Nicht gefunden');
}
