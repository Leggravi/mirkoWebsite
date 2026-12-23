/* Menüplaner: baut aus den Abstimmungsergebnissen einen abwechslungsreichen Plan.
 *
 * Kriterien (alle gewichtet, siehe evaluate): Beliebtheit, Wunschtage, Abwechslung bei Fleisch und Beilagen,
 * Festliches an den Feiertagen, Mitmach-Essen an Heiligabend und Silvester, leichte Vorspeise vor schwerem
 * Hauptgang, passender Nachtisch, Verteilung der Highlights über den ganzen Zeitraum, Frische der Zutaten
 * bei geschlossenen Läden.
 *
 * Menü-Format (kompatibel zum Server):
 *   { days: [{ day, date, mittag, suppen, nachtisch, salat, locks: [slot], reasons: [text] }],
 *     extras: [id], persons, notes: [text], quality: {score, appeal, wish, variety, meatless, days} }
 */
(function () {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const PD = isNode ? require('./plandata.js') : window.PlanData;
  const SH = isNode ? require('./shop.js') : window.Shop;

  const SLOTS = ['mittag', 'suppen', 'nachtisch', 'salat'];
  const MONTHS = { jan: 1, feb: 2, 'mär': 3, mar: 3, apr: 4, mai: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, nov: 11, dez: 12 };
  const PROTEIN_NAME = { schwein: 'Schwein', rind: 'Rind', gefluegel: 'Geflügel', wild: 'Wild', wurst: 'Wurst', fisch: 'Fisch', ei: 'Ei', kaese: 'Käse', vegi: 'Gemüse', keins: '' };
  const OCCASION_NAME = { heiligabend: 'Heiligabend', weihnachten: 'Weihnachten', silvester: 'Silvester', neujahr: 'Neujahr', werktag: 'einem normalen Tag' };

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const pad = (n) => String(n).padStart(2, '0');
  const isoOf = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  function addDays(iso, k) { const [y, m, d] = iso.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + k)); return isoOf(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); }
  function rngFrom(seed) { let a = (Number(seed) || 1) >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- Tage ----------
  function parseLabel(label) {
    const m = /^\s*(\d{1,2})\.\s*([A-Za-zÄäÖöÜü]{3})/.exec(String(label || ''));
    if (!m) return null;
    const mo = MONTHS[m[2].toLowerCase()];
    return mo ? { d: Number(m[1]), m: mo } : null;
  }

  function shopAge(iso) {
    const o = SH.isOpen(iso);
    if (o.open && !o.until) return 0;
    for (let k = 1; k <= 6; k++) if (SH.isOpen(addDays(iso, -k)).open) return k;
    return 6;
  }

  function normalizeDays(raw, year) {
    let y = year || new Date().getFullYear(), prevM = null;
    return (raw || []).map((r) => {
      const label = typeof r === 'string' ? r : r.label;
      let iso = typeof r === 'object' ? r.date : null;
      const p = parseLabel(label);
      if (!iso && p) {
        if (prevM !== null && p.m < prevM) y++;
        iso = isoOf(y, p.m, p.d);
      }
      if (iso) { const [yy] = iso.split('-').map(Number); y = yy; prevM = Number(iso.split('-')[1]); }
      const [, mm, dd] = iso ? iso.split('-').map(Number) : [0, p ? p.m : 0, p ? p.d : 0];
      let occasion = 'werktag', importance = 1;
      if (mm === 12 && dd === 24) { occasion = 'heiligabend'; importance = 1.3; }
      else if (mm === 12 && (dd === 25 || dd === 26)) { occasion = 'weihnachten'; importance = 1.25; }
      else if (mm === 12 && dd === 31) { occasion = 'silvester'; importance = 1.25; }
      else if (mm === 1 && dd === 1) { occasion = 'neujahr'; importance = 1.1; }
      return { label, date: iso || null, occasion, importance, age: iso ? shopAge(iso) : 0 };
    });
  }

  // ---------- Modell ----------
  function buildModel(ctx) {
    const days = normalizeDays(ctx.days, ctx.year);
    const N = Math.max(1, ctx.people || 1);
    const statMap = {};
    for (const s of ctx.stats || []) statMap[s.id] = s;
    const info = {};
    for (const d of ctx.dishes || []) {
      const tags = PD.tagsFor(d);
      const s = statMap[d.id] || { n: 0, total: 0, loves: 0, vetos: 0, days: {} };
      const mean = s.n ? s.total / N : 0;
      let appeal = s.n ? clamp((mean + 2) / 5, 0, 1) : 0.3;
      appeal = clamp(appeal - 0.10 * Math.min(s.vetos || 0, 3) + 0.03 * Math.min(s.loves || 0, 4), 0, 1);
      const wish = days.map((day) => (s.days && s.days[day.label]) || 0);
      let minShelf = 14;
      for (const ing of d.ingredients || []) {
        for (const p of SH.canon(ing.item, ing.amount, ing.unit, ing.aisle)) {
          if (!p.pantry && (p.storage === 'frisch' || p.storage === 'kuehl') && p.shelfDays <= 7) minShelf = Math.min(minShelf, p.shelfDays);
        }
      }
      info[d.id] = {
        id: d.id, name: d.name, category: d.category, emoji: d.emoji, tags, appeal, mean, total: s.total || 0, n: s.n || 0,
        against: s.n ? (s.neg || 0) / N : 0, vetos: s.vetos || 0, loves: s.loves || 0, wish, wishTotal: wish.reduce((a, b) => a + b, 0), minShelf, custom: !!d.is_custom,
      };
    }
    const ids = Object.keys(info);
    const poolMain = ids.filter((id) => info[id].category === 'mittag' || (info[id].category === 'suppen' && info[id].tags.asMain));
    const poolSoup = ids.filter((id) => info[id].category === 'suppen');
    const poolDessert = ids.filter((id) => info[id].category === 'nachtisch' && info[id].tags.role !== 'treat');
    const treats = ids.filter((id) => info[id].category === 'nachtisch' && info[id].tags.role === 'treat');
    const rank = {};
    for (const cat of ['mittag', 'suppen', 'nachtisch']) {
      ids.filter((id) => info[id].category === cat).sort((a, b) => info[b].total - info[a].total || info[b].appeal - info[a].appeal).forEach((id, i) => { rank[id] = i + 1; });
    }
    const extras = {};
    for (const e of PD.EXTRAS) extras[e.id] = e;
    return { days, info, N, poolMain, poolSoup, poolDessert, treats, rank, extras, dishes: ctx.dishes || [], wishNames: ctx.wishNames || null };
  }

  const STRONG_FAM = new Set(['kartoffel', 'kaese', 'tomate', 'sahne', 'kohl', 'kuerbis', 'mais', 'speck', 'teig', 'pasta', 'zwiebel', 'ei', 'apfel']);
  const sharedFam = (a, b, only) => (a || []).filter((f) => (b || []).includes(f) && (!only || only.has(f))).length;

  // ---------- Bewertungsfunktion ----------
  function wishTerm(inf, i) {
    if (!inf.wishTotal) return 0;
    const strength = Math.min(1, inf.wishTotal / 2);
    return inf.wish[i] > 0 ? (1.6 * (inf.wish[i] / inf.wishTotal) + 0.2) * strength : -0.25 * strength;
  }

  function evaluate(plan, M, noise) {
    const D = M.days.length;
    const P = { appeal: 0, wish: 0, variety: 0, occasion: 0, soup: 0, dessert: 0, spread: 0, shelf: 0 };
    const ap = (inf) => inf.appeal + (noise ? noise[inf.id] || 0 : 0);
    // Unbeliebtes (Ø unter 0 oder viele Gegenstimmen) soll nur im Notfall in den Plan
    const disliked = (inf) => (inf.mean < 0 ? 2.2 : 0) + 7 * Math.max(0, inf.against - 0.25) + (inf.vetos >= 2 ? 1 : 0);
    const I = (id) => (id ? M.info[id] : null);
    const mains = plan.main.map(I), soups = plan.soup.map(I), des = plan.dessert.map(I);
    const protCount = {};
    let meatless = 0, mainN = 0, soupN = 0;
    const mainAppeals = [];

    for (let i = 0; i < D; i++) {
      const day = M.days[i], m = mains[i], s = soups[i], de = des[i];
      if (m) {
        mainN++;
        const a = ap(m); mainAppeals.push(a); P.appeal -= disliked(m);
        P.appeal += day.importance * a * 3;
        if (m.mean < -0.3) P.appeal -= 2;
        P.wish += wishTerm(m, i);
        const t = m.tags;
        if (!t.meat) meatless++;
        if (t.protein !== 'keins') protCount[t.protein] = (protCount[t.protein] || 0) + 1;
        const bf = t.bestFor || [];
        if (bf.includes(day.occasion)) P.occasion += 0.55; else if (!bf.includes('egal') && bf.length && day.occasion !== 'werktag') P.occasion -= 0.15;
        if (day.occasion !== 'werktag') P.occasion += 0.18 * (t.festive - 3); else if (t.festive >= 5) P.occasion -= 0.2;
        if (t.interactive) {
          if (day.occasion === 'heiligabend' || day.occasion === 'silvester') P.occasion += 0.7;
          else if (day.occasion === 'weihnachten') P.occasion -= 0.2;
        }
        if (day.occasion === 'heiligabend') P.occasion += t.effort <= 2 ? 0.4 : t.effort >= 5 ? -0.5 : 0;
        const over = day.age - m.minShelf;
        if (over > 0) P.shelf -= Math.min(1.2, 0.45 * over) * (t.makeAheadDays >= 1 ? 0.5 : 1);
      } else P.appeal -= 1.5;

      if (s) {
        soupN++;
        P.appeal += ap(s) * 1.2 + (s.mean >= 0 ? 0.35 : 0) - disliked(s);
        P.wish += 0.8 * wishTerm(s, i);
        if (m) {
          const wsum = s.tags.weight + m.tags.weight;
          if (wsum > 7) P.soup -= 0.5 * (wsum - 7);
          if (m.tags.weight <= 2 && s.tags.weight >= 3) P.soup -= 0.4;
          P.soup -= 0.7 * sharedFam(s.tags.families, m.tags.families, STRONG_FAM);
          if (s.tags.style === 'cremig' && (m.tags.families || []).includes('sahne')) P.soup -= 0.4;
          if (m.tags.interactive) P.soup -= 0.5;
          if ((s.tags.style === 'klar' || s.tags.style === 'frisch') && m.tags.weight >= 4) P.soup += 0.4;
          if (s.tags.style === 'fingerfood' && (m.tags.interactive || day.occasion === 'silvester')) P.soup += 0.35;
          if (m.category === 'suppen') P.soup -= 1.0;
        }
        if (i + 1 < D && soups[i + 1]) P.soup -= 0.3;
      }

      if (de) {
        P.appeal += ap(de) * 1.8 - disliked(de);
        if (de.mean < -0.3) P.appeal -= 1;
        P.wish += 0.8 * wishTerm(de, i);
        if (m) {
          const mw = m.tags.weight, dw = de.tags.weight;
          if (mw >= 4) { if (dw <= 2) P.dessert += 0.6; if (dw >= 4) P.dessert -= 0.7; if (['fruchtig', 'leicht', 'eis'].includes(de.tags.style)) P.dessert += 0.3; }
          if (mw <= 2 && dw >= 3) P.dessert += 0.35;
          if (s && s.tags.weight + mw >= 7 && dw >= 3) P.dessert -= 0.3;
          P.dessert -= 0.4 * sharedFam(de.tags.families, [...(m.tags.families || []), ...(s ? s.tags.families || [] : [])], new Set(['apfel', 'sahne', 'ei', 'schoko', 'kaese']));
          if (m.tags.interactive && de.tags.interactive) P.dessert -= 0.8;
          if (m.tags.effort >= 4 && de.tags.effort >= 4) P.dessert -= 0.6;
        }
      } else P.appeal -= 1;
    }

    // Abwechslung (Hauptgerichte)
    for (let i = 0; i < D; i++) {
      const a = mains[i]; if (!a) continue;
      for (const k of [1, 2]) {
        const b = mains[i + k]; if (!b) continue;
        const near = k === 1;
        if (a.tags.protein === b.tags.protein && a.tags.protein !== 'keins') P.variety -= (near ? 0.9 : 0.35) * (['vegi', 'ei'].includes(a.tags.protein) ? 0.55 : 1);
        if (a.tags.starch === b.tags.starch && a.tags.starch !== 'keine') P.variety -= near ? (a.tags.starch === 'teig' ? 0.8 : 0.6) : 0.25;
        if (near) {
          if (a.tags.style === b.tags.style && ['party', 'italienisch'].includes(a.tags.style)) P.variety -= 0.4;
          if (a.tags.weight + b.tags.weight >= 9) P.variety -= 0.7;
          if (a.tags.effort >= 4 && b.tags.effort >= 4) P.variety -= 0.8;
        }
      }
      if (mains[i + 2] && a.tags.meat && mains[i + 1] && mains[i + 1].tags.meat && mains[i + 2].tags.meat) P.variety -= 0.6;
      if (mains[i + 2] && a.tags.weight >= 4 && mains[i + 1] && mains[i + 1].tags.weight >= 4 && mains[i + 2].tags.weight >= 4) P.variety -= 1.0;
    }
    const target = Math.max(1, Math.round(D * 0.3));
    if (meatless < target) P.variety -= 0.8 * (target - meatless);
    for (const k of Object.keys(protCount)) if (!['vegi', 'ei', 'kaese'].includes(k)) P.variety -= 0.5 * Math.max(0, protCount[k] - 2);

    // Nachtisch-Abwechslung
    for (let i = 0; i + 1 < D; i++) {
      const a = des[i], b = des[i + 1]; if (!a || !b) continue;
      if (a.tags.style === b.tags.style) P.dessert -= 0.4;
      if ((a.tags.families || []).includes('schoko') && (b.tags.families || []).includes('schoko')) P.dessert -= 0.5;
    }

    // Highlights über den ganzen Zeitraum verteilen
    if (mainAppeals.length >= 3 && D >= 3) {
      const thirds = [0, 0, 0], cnt = [0, 0, 0];
      for (let i = 0; i < D; i++) { const m = mains[i]; if (!m) continue; const g = Math.min(2, Math.floor(i * 3 / D)); thirds[g] += ap(m); cnt[g]++; }
      const means = thirds.map((t, g) => (cnt[g] ? t / cnt[g] : 0));
      const avg = means.reduce((a, b) => a + b, 0) / 3;
      const variance = means.reduce((a, b) => a + (b - avg) ** 2, 0) / 3;
      P.spread -= 40 * variance;
      const sorted = [...mainAppeals].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      const last = [...mains].reverse().find(Boolean);
      if (last && ap(last) >= median) P.spread += 0.5;
    }
    const total = P.appeal + P.wish + P.variety + P.occasion + P.soup + P.dessert + P.spread + P.shelf;
    return { total, parts: P, meatless, mainN, soupN };
  }

  // ---------- Suche (Simulated Annealing) ----------
  function emptyPlan(D) { return { main: Array(D).fill(null), soup: Array(D).fill(null), dessert: Array(D).fill(null) }; }
  const SLOT_OF = { main: 'mittag', soup: 'suppen', dessert: 'nachtisch' };

  function menuToPlan(menu, M) {
    const D = M.days.length, plan = emptyPlan(D);
    (menu.days || []).slice(0, D).forEach((d, i) => {
      if (d.mittag && M.info[d.mittag]) plan.main[i] = d.mittag;
      if (d.suppen && M.info[d.suppen]) plan.soup[i] = d.suppen;
      if (d.nachtisch && M.info[d.nachtisch]) plan.dessert[i] = d.nachtisch;
    });
    return plan;
  }

  function search(M, opts, rng) {
    const D = M.days.length;
    const locked = { main: new Set(), soup: new Set(), dessert: new Set() };
    const plan = emptyPlan(D);
    const used = new Set();
    const excluded = new Set(opts.excluded || []);
    const noise = {};
    for (const id of Object.keys(M.info)) noise[id] = (rng() * 2 - 1) * (opts.explore ?? 0.07);

    // Gesperrte Felder übernehmen
    const base = opts.base;
    if (base) {
      const bp = menuToPlan(base, M);
      (base.days || []).slice(0, D).forEach((d, i) => {
        for (const [k, slot] of [['main', 'mittag'], ['soup', 'suppen'], ['dessert', 'nachtisch']]) {
          if ((d.locks || []).includes(slot) && bp[k][i]) { plan[k][i] = bp[k][i]; locked[k].add(i); used.add(bp[k][i]); }
        }
      });
    }
    const avail = (pool) => pool.filter((id) => !used.has(id) && !excluded.has(id));
    const dayOrder = M.days.map((d, i) => i).sort((a, b) => M.days[b].importance - M.days[a].importance || rng() - 0.5);

    // Startlösung: beste Hauptgerichte auf wichtigste Tage, Rest zufällig
    const mains = avail(M.poolMain).sort((a, b) => M.info[b].appeal + noise[b] - M.info[a].appeal - noise[a]);
    for (const i of dayOrder) if (!plan.main[i] && mains.length) { const id = mains.shift(); plan.main[i] = id; used.add(id); }
    const soups = avail(M.poolSoup).filter((id) => M.info[id].mean >= 0).sort((a, b) => M.info[b].appeal + noise[b] - M.info[a].appeal - noise[a]);
    const heavy = [...Array(D).keys()].sort((a, b) => (M.info[plan.main[b]]?.tags.weight || 0) - (M.info[plan.main[a]]?.tags.weight || 0) || rng() - 0.5);
    for (const i of heavy) { if (plan.soup[i] || !soups.length || (i > 0 && plan.soup[i - 1])) continue; const id = soups.shift(); plan.soup[i] = id; used.add(id); }
    const des = avail(M.poolDessert).sort((a, b) => M.info[b].appeal + noise[b] - M.info[a].appeal - noise[a]);
    for (const i of dayOrder) if (!plan.dessert[i] && des.length) { const id = des.shift(); plan.dessert[i] = id; used.add(id); }

    let cur = evaluate(plan, M, noise).total, best = cur, bestPlan = JSON.parse(JSON.stringify(plan));
    const iters = opts.iters || 7000;
    const pools = { main: M.poolMain, soup: M.poolSoup, dessert: M.poolDessert };
    for (let it = 0; it < iters; it++) {
      const T = 0.9 * (1 - it / iters) + 0.01;
      const r = rng();
      const kind = r < 0.4 ? 'main' : r < 0.65 ? 'soup' : 'dessert';
      const arr = plan[kind];
      const i = Math.floor(rng() * D);
      if (locked[kind].has(i)) continue;
      let undo;
      if (rng() < 0.5) {
        const j = Math.floor(rng() * D);
        if (j === i || locked[kind].has(j)) continue;
        if (arr[i] === arr[j]) continue;
        [arr[i], arr[j]] = [arr[j], arr[i]];
        undo = () => { [arr[i], arr[j]] = [arr[j], arr[i]]; };
      } else {
        const free = pools[kind].filter((id) => !used.has(id) && !excluded.has(id));
        const old = arr[i];
        const pickNull = kind === 'soup' && old && rng() < 0.2;
        if (!free.length && !pickNull) continue;
        const nw = pickNull ? null : free[Math.floor(rng() * free.length)];
        arr[i] = nw; if (old) used.delete(old); if (nw) used.add(nw);
        undo = () => { arr[i] = old; if (nw) used.delete(nw); if (old) used.add(old); };
      }
      const sc = evaluate(plan, M, noise).total;
      if (sc >= cur || rng() < Math.exp((sc - cur) / T)) {
        cur = sc;
        if (cur > best) { best = cur; bestPlan = JSON.parse(JSON.stringify(plan)); }
      } else undo();
    }
    return { plan: bestPlan, score: best, locked };
  }

  // ---------- Salate, Beilagen, Getränke ----------
  function fitExtra(e, main, soup, des, day) {
    const f = e.fit || {};
    if (!main) return -99;
    const w = main.tags.weight;
    if (f.weightMin && w < f.weightMin) return -99;
    if (f.weightMax && w > f.weightMax) return -99;
    const fam = [...(main.tags.families || []), ...(soup ? soup.tags.families || [] : []), ...(des ? des.tags.families || [] : [])];
    if ((f.needsNoFamilies || []).some((x) => fam.includes(x))) return -99;
    if ((f.avoidWith || []).some((x) => x === main.id || (soup && x === soup.id) || (des && x === des.id))) return -99;
    let sc = 1;
    if ((f.proteins || []).includes(main.tags.protein)) sc += 0.5;
    if ((f.starches || []).includes(main.tags.starch)) sc += 0.3;
    if ((f.styles || []).includes(main.tags.style)) sc += 0.5;
    if (e.kind === 'salat' && w >= 4) sc += 0.4;
    if (['beilage', 'snack'].includes(e.kind) && (main.tags.interactive || day.occasion === 'silvester')) sc += 0.4;
    if (e.kind === 'drink') sc -= 2;
    if (e.kind === 'vorspeise' && w >= 4) sc += 0.4;
    return sc;
  }

  function assignSalads(plan, M, existing, lockedSlots) {
    const D = M.days.length;
    const out = Array(D).fill(null);
    const usedX = new Map();
    for (let i = 0; i < D; i++) if ((lockedSlots[i] || []).includes('salat') && existing[i]) { out[i] = existing[i]; usedX.set(existing[i], 1); }
    const order = [...Array(D).keys()].sort((a, b) => (M.info[plan.main[b]]?.tags.weight || 0) - (M.info[plan.main[a]]?.tags.weight || 0));
    const cap = Math.ceil(D * 0.6);
    let n = out.filter(Boolean).length;
    for (const i of order) {
      if (out[i] || n >= cap) continue;
      const main = M.info[plan.main[i]], soup = M.info[plan.soup[i]], des = M.info[plan.dessert[i]];
      let best = null, bs = 1.2;
      for (const e of PD.EXTRAS) {
        if (e.kind === 'drink' || e.kind === 'vorspeise') continue;
        let sc = fitExtra(e, main, soup, des, M.days[i]);
        sc -= 1.5 * (usedX.get(e.id) || 0);
        const prev = out[i - 1] && M.extras[out[i - 1]];
        if (prev && prev.kind === e.kind) sc -= 0.4;
        if (sc > bs) { bs = sc; best = e.id; }
      }
      if (best) { out[i] = best; usedX.set(best, (usedX.get(best) || 0) + 1); n++; }
    }
    return out;
  }

  // Vorspeisen-Alternativen für Tage ohne Suppe (nur wo es passt)
  function assignStarters(plan, M, current, lockedSlots, onlyDays) {
    const D = M.days.length, out = current.map((x) => (x && M.extras[x] && M.extras[x].kind === 'vorspeise' ? x : null));
    const used = new Map(); out.forEach((x) => x && used.set(x, 1));
    const cap = Math.ceil(D * 0.75);
    let have = plan.soup.filter(Boolean).length + out.filter(Boolean).length;
    const order = [...Array(D).keys()].sort((a, b) => (M.info[plan.main[b]]?.tags.weight || 0) - (M.info[plan.main[a]]?.tags.weight || 0));
    for (const i of order) {
      if (onlyDays && !onlyDays.includes(i)) continue;
      if (plan.soup[i] || out[i] || (lockedSlots[i] || []).includes('suppen') || have >= cap) continue;
      const main = M.info[plan.main[i]], des = M.info[plan.dessert[i]];
      if (!main || main.tags.interactive || main.category === 'suppen') continue;
      let best = null, bs = 0.9;
      for (const e of PD.EXTRAS) {
        if (e.kind !== 'vorspeise') continue;
        let sc = fitExtra(e, main, null, des, M.days[i]) - 1.5 * (used.get(e.id) || 0);
        if (out[i - 1] && out[i - 1] === e.id) sc -= 1; if (plan.soup[i - 1] || out[i - 1]) sc -= 0.8; if (plan.soup[i + 1] || out[i + 1]) sc -= 0.8;
        if (sc > bs) { bs = sc; best = e.id; }
      }
      if (best) { out[i] = best; used.set(best, (used.get(best) || 0) + 1); have++; }
    }
    return out;
  }

  function pickExtras(plan, M, current) {
    const placed = new Set([...plan.main, ...plan.soup, ...plan.dessert].filter(Boolean));
    const ex = [];
    for (const id of [...M.treats].sort((a, b) => M.info[b].appeal - M.info[a].appeal)) {
      if (M.info[id].appeal >= 0.45 && !placed.has(id) && ex.length < 2) ex.push(id);
    }
    const d = M.days;
    const winter = d.some((x) => x.occasion === 'heiligabend' || x.occasion === 'weihnachten');
    if (winter) ex.push('x-kinderpunsch');
    if (d.length >= 5) ex.push('x-heisse-schokolade');
    return ex;
  }

  // ---------- Menü bauen und erklären ----------
  function toMenu(plan, M, salads, extras, locks, persons, starters) {
    return {
      days: M.days.map((day, i) => ({
        day: day.label, date: day.date, mittag: plan.main[i], suppen: plan.soup[i] || (starters && starters[i]) || null, nachtisch: plan.dessert[i], salat: salads[i],
        locks: locks[i] || [], reasons: [],
      })),
      extras, persons: persons || 6, notes: [], quality: {},
    };
  }

  function weekdayName(iso) { return iso ? SH.labelDay(iso).split(' ')[0] : ''; }

  function finalize(menu, M) {
    const plan = menuToPlan(menu, M);
    const ev = evaluate(plan, M, null);
    const D = M.days.length;
    const infoOf = (id) => (id ? M.info[id] : null);
    const dishName = (id) => (M.info[id] ? M.info[id].name : (M.extras[id] ? M.extras[id].name : id));

    menu.days.forEach((dayRec, i) => {
      const day = M.days[i];
      const m = infoOf(dayRec.mittag), s = infoOf(dayRec.suppen), de = infoOf(dayRec.nachtisch);
      const prevM = infoOf(menu.days[i - 1]?.mittag);
      const r = [];
      if (m) {
        if (m.wish[i] > 0) r.push(`${m.wish[i]} von ${m.wishTotal} Wünschen für ${m.name} fielen auf diesen Tag.`);
        else if (m.wishTotal >= 2) {
          const bi = m.wish.indexOf(Math.max(...m.wish));
          r.push(`Wunschtag wäre ${M.days[bi].label} gewesen (${m.wish[bi]}×), dort ist aber schon etwas Wichtigeres.`);
        }
        if (M.rank[m.id] <= 3 && m.n) r.push(`Platz ${M.rank[m.id]} der Hauptgerichte (${m.total > 0 ? '+' : ''}${m.total} Punkte).`);
        else if (m.appeal < 0.4 && m.n) r.push('Nur mäßig beliebt, bringt aber Abwechslung in den Plan.');
        const bf = m.tags.bestFor || [];
        if (day.occasion !== 'werktag' && bf.includes(day.occasion)) r.push(`${m.tags.note || 'Passt gut'} (${OCCASION_NAME[day.occasion]}).`);
        else if (m.tags.interactive && ['heiligabend', 'silvester'].includes(day.occasion)) r.push(`Mitmach-Essen: wenig Küchenstress an ${OCCASION_NAME[day.occasion]}.`);
        else if (m.tags.note) r.push(m.tags.note + '.');
        if (prevM) {
          if (!m.tags.meat && prevM.tags.meat) r.push(`Fleischfrei nach ${prevM.name}: sorgt für Ausgleich.`);
          else if (m.tags.protein !== prevM.tags.protein && m.tags.starch !== prevM.tags.starch && m.tags.meat && prevM.tags.meat) r.push(`Abwechslung: ${PROTEIN_NAME[m.tags.protein] || m.tags.protein} statt ${PROTEIN_NAME[prevM.tags.protein] || prevM.tags.protein}, andere Beilage als gestern.`);
        }
        if (m.tags.effort >= 4) r.push(m.tags.makeAheadDays ? `Aufwendig, aber ${m.tags.makeAheadDays} Tag${m.tags.makeAheadDays > 1 ? 'e' : ''} vorher gut vorzubereiten.` : 'Aufwendig: plant genug Zeit ein.');
        if (day.age >= 2) r.push(m.minShelf >= day.age ? `Läden sind zu (letzter Einkauf ${day.age} Tage vorher): Zutaten halten bis dahin.` : `Läden sind zu: frische Zutaten halten nur ${m.minShelf} Tag${m.minShelf > 1 ? 'e' : ''}, bitte einplanen oder einfrieren.`);
      }
      const xst = dayRec.suppen && M.extras[dayRec.suppen];
      if (xst) r.push(`${xst.name} als Vorspeise: ${xst.why || 'passt zum Hauptgang'}`.replace(/\.?$/, '.'));
      if (s && m) {
        if (s.tags.weight + m.tags.weight <= 6 && m.tags.weight >= 4) r.push(`${s.name} ist eine leichte Vorspeise vor dem schweren Hauptgang.`);
        else if (s.tags.style === 'fingerfood') r.push(`${s.name} als Fingerfood zum Start.`);
        else r.push(`${s.name} passt als Vorspeise zu ${m.name}.`);
      }
      if (de && m) {
        if (m.tags.weight >= 4 && de.tags.weight <= 2) r.push(`${de.name} ist leicht und frisch nach einem schweren Hauptgang.`);
        else if (m.tags.weight <= 2 && de.tags.weight >= 3) r.push(`Das Hauptgericht ist leicht, daher darf der Nachtisch (${de.name}) üppiger sein.`);
        if (de.wish[i] > 0) r.push(`Nachtisch ${de.name} war an diesem Tag gewünscht.`);
      }
      const sal = dayRec.salat && M.extras[dayRec.salat];
      if (sal) r.push(`${sal.name}: ${sal.why || 'frische Ergänzung'}.`);
      dayRec.reasons = r.slice(0, 6);
    });

    // Plan-Kennzahlen
    const placedAll = [];
    menu.days.forEach((d, i) => { for (const k of ['mittag', 'suppen', 'nachtisch']) if (d[k] && M.info[d[k]]) placedAll.push([M.info[d[k]], i]); });
    const wishers = placedAll.filter(([inf]) => inf.wishTotal > 0);
    const wishHit = wishers.length ? Math.round(100 * wishers.filter(([inf, i]) => inf.wish[i] > 0).length / wishers.length) : null;
    const mainApp = menu.days.map((d) => (d.mittag && M.info[d.mittag] ? M.info[d.mittag].appeal : null)).filter((x) => x !== null);
    const appealPct = mainApp.length ? Math.round(100 * mainApp.reduce((a, b) => a + b, 0) / mainApp.length) : 0;
    const variety = Math.round(clamp(100 + 12 * ev.parts.variety, 0, 100));
    const score = Math.round(0.5 * appealPct + 0.2 * (wishHit ?? 80) + 0.3 * variety);
    menu.quality = { score, appeal: appealPct, wish: wishHit ?? 0, variety, meatless: ev.meatless, days: D };

    // Hinweise für den ganzen Plan
    const notes = [];
    const soupDays = menu.days.filter((d) => d.suppen).length;
    if (soupDays < D) notes.push(`${soupDays} von ${D} Tagen haben eine Vorspeise. Es gibt nur ${M.poolSoup.length} Suppen zur Auswahl. Unbeliebte Suppen bleiben draußen, passende Vorspeisen füllen Lücken, schwere Hauptgerichte bekommen zuerst eine.`);
    notes.push(`${ev.meatless} von ${ev.mainN} Hauptgerichten sind fleischfrei, keine zwei gleichen Fleischsorten hintereinander, wo es sich vermeiden ließ.`);
    const unmet = wishers.filter(([inf, i]) => inf.wishTotal >= 2 && inf.wish[i] === 0 && inf.id && menu.days[i].mittag === inf.id);
    if (unmet.length) notes.push('Wunschtag nicht erfüllt: ' + unmet.map(([inf]) => `${inf.name} (gewünscht: ${M.days[inf.wish.indexOf(Math.max(...inf.wish))].label})`).join(', ') + '.');
    const un = unplaced(menu, M).filter((x) => x.category !== 'nachtisch' || x.appeal >= 0.55).filter((x) => x.appeal >= 0.55);
    if (un.length) notes.push(`Gut bewertet, aber nicht im Plan: ${un.slice(0, 4).map((x) => x.name).join(', ')}.`);
    const closed = M.days.filter((d) => d.date && d.age >= 2).map((d) => d.label);
    if (closed.length) notes.push(`An ${closed.join(', ')} sind die Läden länger zu. Die Einkaufsliste plant dafür eigene Einkaufstage ein.`);
    menu.notes = notes;
    return menu;
  }

  function unplaced(menu, M) {
    const placed = new Set();
    for (const d of menu.days || []) for (const k of ['mittag', 'suppen', 'nachtisch']) if (d[k]) placed.add(d[k]);
    for (const id of menu.extras || []) placed.add(id);
    return Object.values(M.info).filter((x) => !placed.has(x.id)).sort((a, b) => b.appeal - a.appeal);
  }

  // ---------- Öffentliche Funktionen ----------
  function generate(ctx, opts) {
    opts = opts || {};
    const M = ctx.model || buildModel(ctx);
    const rng = rngFrom(opts.seed ?? 1);
    const runs = opts.runs || 4;
    let best = null;
    for (let r = 0; r < runs; r++) {
      const res = search(M, opts, rng);
      if (!best || res.score > best.score) best = res;
    }
    const D = M.days.length;
    const lockSlots = M.days.map((_, i) => (opts.base?.days?.[i]?.locks || []).filter((x) => SLOTS.includes(x)));
    const existingSalad = M.days.map((_, i) => opts.base?.days?.[i]?.salat || null);
    const salads = assignSalads(best.plan, M, existingSalad, lockSlots);
    const extras = pickExtras(best.plan, M);
    const baseSt = M.days.map((_, i) => (lockSlots[i].includes('suppen') ? opts.base?.days?.[i]?.suppen : null));
    const starters = assignStarters(best.plan, M, baseSt, lockSlots, null);
    const menu = toMenu(best.plan, M, salads, extras, lockSlots, opts.persons, starters);
    return finalize(menu, M);
  }

  function generateVariants(ctx, n, seed0, opts) {
    const M = ctx.model || buildModel(ctx);
    const out = [], seen = new Set();
    for (let k = 0; k < n * 3 && out.length < n; k++) {
      const m = generate({ ...ctx, model: M }, { ...(opts || {}), seed: (seed0 || 1) + k * 7919, explore: 0.07 + 0.02 * k });
      const sig = m.days.map((d) => d.mittag).join('|');
      if (seen.has(sig)) continue;
      seen.add(sig); out.push(m);
    }
    return out.sort((a, b) => b.quality.score - a.quality.score);
  }

  function slotFor(id, M) {
    if (M.extras[id]) return M.extras[id].kind === 'vorspeise' ? 'suppen' : 'salat';
    const inf = M.info[id]; if (!inf) return null;
    return inf.category === 'mittag' ? 'mittag' : inf.category === 'suppen' ? 'suppen' : 'nachtisch';
  }

  function findPos(menu, id) {
    for (let i = 0; i < menu.days.length; i++) for (const k of SLOTS) if (menu.days[i][k] === id) return { day: i, slot: k };
    return null;
  }

  // Manuell setzen: tauscht bei Doppelungen, verschiebt das verdrängte Gericht auf den frei gewordenen Platz.
  function place(menu, M, slot, dayIdx, dishId, opts) {
    const out = JSON.parse(JSON.stringify(menu));
    const msgs = [];
    const target = out.days[dayIdx];
    const cur = target[slot] || null;
    const from = dishId ? findPos(out, dishId) : null;
    const nm = (id) => dishName(M, id);
    if (from && from.day === dayIdx && from.slot === slot) return { menu: out, messages: [], affected: [] };
    if (dishId) {
      const mainOk = slot === 'mittag' && M.info[dishId] && (M.info[dishId].category === 'mittag' || M.info[dishId].tags.asMain);
      const natural = slotFor(dishId, M);
      if (natural !== slot && !mainOk && !(slot === 'nachtisch' && natural === 'nachtisch')) {
        return { menu: out, messages: [`${nm(dishId)} gehört nicht in dieses Feld.`], affected: [], error: true };
      }
    }
    const affected = new Set([dayIdx]);
    if (from) {
      const fd = out.days[from.day];
      // Das verdrängte Gericht geht auf den Platz des verschobenen, wenn es dort hinpasst.
      const curFits = cur && (from.slot === slot ? true : slotFor(cur, M) === from.slot);
      fd[from.slot] = curFits ? cur : null;
      fd.locks = (fd.locks || []).filter((x) => x !== from.slot);
      affected.add(from.day);
      if (curFits) msgs.push(`${nm(cur)} rutscht auf ${out.days[from.day].day} (dort war ${nm(dishId)}).`);
      else if (cur) msgs.push(`${nm(cur)} ist jetzt nicht mehr im Plan.`);
    } else if (cur) msgs.push(`${nm(cur)} ist jetzt nicht mehr im Plan.`);
    target[slot] = dishId || null;
    target.locks = (target.locks || []).filter((x) => x !== slot);
    if (dishId) target.locks.push(slot);
    return { menu: out, messages: msgs, affected: [...affected] };
  }

  function dishName(M, id) { return M.info[id] ? M.info[id].name : (M.extras[id] ? M.extras[id].name : String(id)); }

  // Nach einer manuellen Änderung: Vorspeise, Nachtisch und Salat der betroffenen Tage neu abstimmen.
  function adapt(menu, M, dayIdxs) {
    const out = JSON.parse(JSON.stringify(menu));
    const msgs = [];
    const D = M.days.length;
    const plan = menuToPlan(out, M);
    const lockedOf = (i, slot) => (out.days[i].locks || []).includes(slot);
    const usedAll = () => new Set([...plan.main, ...plan.soup, ...plan.dessert, ...(out.extras || [])].filter(Boolean));
    const base = () => evaluate(plan, M, null).total;
    for (let pass = 0; pass < 2; pass++) {
      for (const i of dayIdxs) {
        for (const [kind, slot, pool] of [['soup', 'suppen', M.poolSoup], ['dessert', 'nachtisch', M.poolDessert]]) {
          if (lockedOf(i, slot)) continue;
          let cur = base(), bestMove = null;
          const old = plan[kind][i];
          const used = usedAll();
          const candidates = pool.filter((id) => !used.has(id) && M.info[id].mean >= 0);
          if (kind === 'soup') candidates.push(null);
          for (const id of candidates) {
            if (id === old) continue;
            plan[kind][i] = id; const sc = base(); plan[kind][i] = old;
            if (sc > cur + 0.25) { cur = sc; bestMove = { type: 'set', id }; }
          }
          for (let j = 0; j < D; j++) {
            if (j === i || lockedOf(j, slot) || plan[kind][j] === old) continue;
            [plan[kind][i], plan[kind][j]] = [plan[kind][j], plan[kind][i]];
            const sc = base();
            [plan[kind][i], plan[kind][j]] = [plan[kind][j], plan[kind][i]];
            if (sc > cur + 0.25) { cur = sc; bestMove = { type: 'swap', j }; }
          }
          if (bestMove) {
            if (bestMove.type === 'set') plan[kind][i] = bestMove.id;
            else { const j = bestMove.j; [plan[kind][i], plan[kind][j]] = [plan[kind][j], plan[kind][i]]; }
            if (pass === 0) {
              const nw = plan[kind][i];
              msgs.push(nw ? `${slot === 'suppen' ? 'Vorspeise' : 'Nachtisch'} am ${M.days[i].label} angepasst: ${old ? dishName(M, old) : 'keine'} → ${dishName(M, nw)}.` : `Vorspeise am ${M.days[i].label} entfällt, passt nicht zum Hauptgericht.`);
            }
          }
        }
      }
    }
    const xs = menu.days.map((d) => (d.suppen && M.extras[d.suppen] ? d.suppen : null));
    out.days.forEach((d, i) => { d.suppen = plan.soup[i] || (xs[i] && (lockedOf(i, 'suppen') || !dayIdxs.includes(i)) ? xs[i] : null); d.nachtisch = plan.dessert[i]; });
    {
      const keep = out.days.map((d) => (d.suppen && M.extras[d.suppen] ? d.suppen : null));
      const st = assignStarters(plan, M, keep, out.days.map((d) => d.locks || []), dayIdxs);
      out.days.forEach((d, i) => { if (!plan.soup[i] && st[i]) d.suppen = st[i]; });
    }
    const lockSlots = out.days.map((d) => d.locks || []);
    const sal = assignSalads(plan, M, out.days.map((d) => d.salat), lockSlots);
    out.days.forEach((d, i) => { if (!lockedOf(i, 'salat') && dayIdxs.includes(i)) d.salat = sal[i]; });
    return { menu: finalize(out, M), messages: msgs };
  }

  function toggleLock(menu, dayIdx, slot) {
    const out = JSON.parse(JSON.stringify(menu));
    const l = out.days[dayIdx].locks || [];
    out.days[dayIdx].locks = l.includes(slot) ? l.filter((x) => x !== slot) : [...l, slot];
    return out;
  }


  // ---------- Alternativen mit Begründung ----------
  const PART_TEXT = {
    appeal: ['ist bei der Runde beliebter', 'ist bei der Runde weniger beliebt'],
    wish: ['passt zu den Wunschtagen', 'passt weniger zu den Wunschtagen'],
    variety: ['bringt mehr Abwechslung (Fleischsorte, Beilage, Aufwand)', 'wiederholt Fleischsorte oder Beilage in der Nähe'],
    occasion: ['passt besser zum Anlass dieses Tages', 'passt weniger zum Anlass dieses Tages'],
    soup: ['harmoniert besser mit Suppe und Hauptgang', 'Suppe und Hauptgang passen schlechter zusammen'],
    dessert: ['der Nachtisch passt besser dazu', 'der Nachtisch passt schlechter dazu'],
    spread: ['verteilt die guten Gerichte besser über den Zeitraum', 'ballt die guten Gerichte zusammen'],
    shelf: ['Zutaten halten bis zum Einkauf', 'Zutaten halten bis dahin nicht (Läden zu)'],
  };

  function describeDelta(p1, p2) {
    const pros = [], cons = [];
    for (const k of Object.keys(PART_TEXT)) {
      const d = p2[k] - p1[k];
      if (d >= 0.15) pros.push(PART_TEXT[k][0]); else if (d <= -0.15) cons.push(PART_TEXT[k][1]);
    }
    return { pros, cons };
  }

  function candidatesFor(slot, M, excluded) {
    const ex = new Set(excluded || []);
    if (slot === 'mittag') return M.poolMain.filter((id) => !ex.has(id));
    if (slot === 'suppen') return [...M.poolSoup.filter((id) => !ex.has(id)), ...PD.EXTRAS.filter((e) => e.kind === 'vorspeise').map((e) => e.id)];
    if (slot === 'nachtisch') return M.poolDessert.filter((id) => !ex.has(id));
    return PD.EXTRAS.filter((e) => e.kind !== 'drink' && e.kind !== 'vorspeise').map((e) => e.id);
  }

  function alternatives(menu, M, slot, dayIdx, opts) {
    opts = opts || {};
    const base = evaluate(menuToPlan(menu, M), M, null);
    const cur = menu.days[dayIdx][slot] || null;
    const out = [];
    for (const id of candidatesFor(slot, M, opts.excluded)) {
      if (id === cur) continue;
      const day = M.days[dayIdx];
      const inf = M.info[id], ext = M.extras[id];
      const name = inf ? inf.name : ext.name;
      let delta = 0, pros = [], cons = [], extraNote = '';
      const pos = findPos(menu, id);
      if (inf) {
        const r = place(menu, M, slot, dayIdx, id);
        if (r.error) continue;
        const ev = evaluate(menuToPlan(r.menu, M), M, null);
        delta = ev.total - base.total;
        ({ pros, cons } = describeDelta(base.parts, ev.parts));
        if (pos) extraNote = cur && M.info[cur] ? `${M.info[cur].name} rutscht dafür auf ${M.days[pos.day].label}.` : `${M.days[pos.day].label} bleibt dafür leer.`;
        else if (cur) extraNote = `${dishName(M, cur)} ist dann nicht mehr im Plan.`;
        if (inf.n) pros.unshift(`Gruppe: ${inf.total > 0 ? '+' : ''}${inf.total} Punkte, ${inf.vetos ? inf.vetos + '× Bloß nicht' : 'kein Veto'}`);
        if (inf.wish[dayIdx] > 0) pros.push(`${inf.wish[dayIdx]}× für ${day.label} gewünscht`);
      } else {
        const main = M.info[menu.days[dayIdx].mittag], soup = M.info[menu.days[dayIdx].suppen], des = M.info[menu.days[dayIdx].nachtisch];
        const f = fitExtra(ext, main, soup, des, day), fc = cur ? fitExtra(M.extras[cur] || ext, main, soup, des, day) : 0;
        if (f <= -50) continue;
        delta = (f - (cur ? fc : 0.5)) * 0.6;
        if (ext.why) pros.push(ext.why.replace(/\.$/, ''));
        const used = menu.days.findIndex((d, j) => j !== dayIdx && (d.salat === id || d.suppen === id));
        if (used >= 0) { cons.push(`kommt schon am ${M.days[used].label} vor`); delta -= 0.6; }
        if (ext.vegetarian) pros.push('vegetarisch');
      }
      out.push({ id, name, emoji: inf ? inf.emoji : ext.emoji, delta: Math.round(delta * 10) / 10, pros: pros.slice(0, 4), cons: cons.slice(0, 3), note: extraNote, extra: !inf });
    }
    out.sort((a, b) => b.delta - a.delta);
    return out.slice(0, opts.n || 5);
  }

  // ---------- Offene Punkte: was ist (noch) nicht berücksichtigt? ----------
  function issues(menu, M) {
    const list = [];
    const D = M.days.length;
    const mains = menu.days.map((d) => M.info[d.mittag] || null);
    menu.days.forEach((d, i) => {
      const L = M.days[i].label;
      for (const [slot, nm] of [['mittag', 'Hauptgericht'], ['suppen', 'Suppe'], ['nachtisch', 'Nachtisch']]) {
        const inf = M.info[d[slot]]; if (!inf) continue;
        if (inf.mean < 0 || inf.against > 0.4) list.push({ level: 'warn', day: i, slot, text: `${L}: ${nm} „${inf.name}“ ist unbeliebt (Ø ${Math.round(inf.mean * 10) / 10}, ${Math.round(inf.against * M.N)} von ${M.N} dagegen).` });
        if (inf.wishTotal && inf.wish[i] === 0) { const bi = inf.wish.indexOf(Math.max(...inf.wish)); list.push({ level: 'info', day: i, slot, text: `${L}: „${inf.name}“ wurde für ${M.days[bi].label} gewünscht (${inf.wish[bi]}×), steht aber hier.` }); }
      }
      const m = mains[i], n = mains[i + 1];
      if (m && n) {
        if (m.tags.protein === n.tags.protein && !['vegi', 'ei', 'keins'].includes(m.tags.protein)) list.push({ level: 'warn', day: i, slot: 'mittag', text: `${L} und ${M.days[i + 1].label}: zweimal ${PROTEIN_NAME[m.tags.protein] || m.tags.protein} hintereinander.` });
        if (m.tags.weight + n.tags.weight >= 9) list.push({ level: 'info', day: i, slot: 'mittag', text: `${L} und ${M.days[i + 1].label}: zwei sehr schwere Tage hintereinander.` });
        if (m.tags.starch === n.tags.starch && m.tags.starch !== 'keine') list.push({ level: 'info', day: i, slot: 'mittag', text: `${L} und ${M.days[i + 1].label}: gleiche Beilage (${m.tags.starch}).` });
      }
      const s = M.info[d.suppen];
      if (s && m && s.tags.weight + m.tags.weight > 7) list.push({ level: 'info', day: i, slot: 'suppen', text: `${L}: ${s.name} plus ${m.name} wird sehr üppig.` });
      if (m && M.days[i].age - m.minShelf > 0) list.push({ level: 'warn', day: i, slot: 'mittag', text: `${L}: frische Zutaten für ${m.name} halten nach dem letzten Einkauf nur ${m.minShelf} Tag(e), die Läden sind ${M.days[i].age} Tage zu.` });
      if (!d.suppen && m && m.tags.weight >= 4) list.push({ level: 'info', day: i, slot: 'suppen', text: `${L}: schweres Hauptgericht ohne Vorspeise.` });
      if (!d.mittag) list.push({ level: 'warn', day: i, slot: 'mittag', text: `${L}: kein Hauptgericht gewählt.` });
    });
    for (const u of unplaced(menu, M)) {
      if (u.wishTotal >= 2 && u.category !== 'nachtisch') list.push({ level: 'info', slot: u.category, text: `„${u.name}“ wurde ${u.wishTotal}× für einen Tag gewünscht, ist aber nicht im Plan.` });
      else if (u.appeal >= 0.7 && u.category === 'mittag') list.push({ level: 'info', slot: u.category, text: `Beliebt, aber nicht im Plan: „${u.name}“ (${u.total > 0 ? '+' : ''}${u.total} Punkte).` });
    }
    const target = Math.max(1, Math.round(D * 0.3)); const ml = mains.filter((x) => x && !x.tags.meat).length;
    if (ml < target) list.push({ level: 'info', text: `Nur ${ml} fleischfreie Tage (Ziel etwa ${target}).` });
    return list;
  }

  const Planner = { alternatives, issues, buildModel, generate, generateVariants, evaluate: (menu, M) => evaluate(menuToPlan(menu, M), M, null), finalize, place, adapt, toggleLock, unplaced, slotFor, normalizeDays, SLOTS, dishName };
  if (isNode) module.exports = Planner; else window.Planner = Planner;
})();
