// Test für planner.js – Aufruf: node tools/planner.test.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const Planner = require(path.join(root, 'planner.js'));
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log('FAIL  ' + m); } };
const load = (f) => { const d = JSON.parse(readFileSync(path.join(root, 'data', f), 'utf8')); return Array.isArray(d) ? d : Object.values(d).find(Array.isArray); };
const dishes = [...load('mains.json'), ...load('desserts.json')];
let s = 12345; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const labels = ['24. Dez', '25. Dez', '26. Dez', '27. Dez', '28. Dez', '29. Dez', '30. Dez', '31. Dez', '1. Jan'];
const people = 6;
const stats = dishes.map((d) => {
  let total = 0, n = 0, loves = 0, vetos = 0; const days = {};
  for (let p = 0; p < people; p++) { if (rnd() < 0.15) continue; const v = Math.floor(rnd() * 6) - 2; total += v; n++; if (v === 3) loves++; if (v === -2) vetos++; if (rnd() < 0.2) { const l = labels[Math.floor(rnd() * labels.length)]; days[l] = (days[l] || 0) + 1; } }
  return { id: d.id, n, total, loves, vetos, days };
});
const ctx = { dishes, stats, days: labels, people, year: 2026 };
const M = Planner.buildModel(ctx);
const t0 = Date.now();
const menu = Planner.generate({ ...ctx, model: M }, { seed: 1 });
console.log('Zeit', Date.now() - t0, 'ms');
const D = labels.length;
ok(menu.days.length === D, '9 Tage');
const all = [];
for (const d of menu.days) for (const k of ['mittag', 'suppen', 'nachtisch']) if (d[k]) all.push(d[k]);
ok(new Set(all).size === all.length, 'keine Duplikate');
ok(menu.days.every((d) => d.mittag), 'jeder Tag hat Hauptgericht');
ok(menu.days.every((d) => d.nachtisch), 'jeder Tag hat Nachtisch');
const soups = menu.days.filter((d) => d.suppen).length;
ok(soups >= 4, 'mind. 4 Vorspeisen verteilt: ' + soups);
let adj = 0; for (let i = 0; i + 1 < D; i++) if (menu.days[i].suppen && menu.days[i + 1].suppen) adj++;
ok(adj <= 1, 'Suppen nicht ständig hintereinander: ' + adj);
ok(menu.days.filter((d) => d.salat).length >= 2, 'Salate vorhanden');
ok(menu.days.every((d) => d.reasons.length >= 1), 'Begründungen vorhanden');
ok(menu.quality.score > 40, 'Qualität: ' + JSON.stringify(menu.quality));
ok(menu.days[0].date === '2026-12-24' && menu.days[8].date === '2027-01-01', 'Datumsableitung über Jahreswechsel');
console.log(menu.days.map((d) => `${d.day}: ${Planner.dishName(M, d.mittag)} | ${d.suppen ? Planner.dishName(M, d.suppen) : '-'} | ${Planner.dishName(M, d.nachtisch)} | ${d.salat || '-'}`).join('\n'));
console.log(menu.notes.join('\n'));
// Fleisch hintereinander
let samePro = 0; for (let i = 0; i + 1 < D; i++) { const a = M.info[menu.days[i].mittag].tags, b = M.info[menu.days[i + 1].mittag].tags; if (a.protein === b.protein && !['vegi', 'ei', 'keins'].includes(a.protein)) samePro++; }
ok(samePro <= 1, 'gleiche Proteinsorte hintereinander: ' + samePro);
// Wunschtage
const wishDish = dishes.find((d) => d.category === 'mittag' && d.id !== menu.days[3].mittag);
// Varianten
const vars = Planner.generateVariants({ ...ctx, model: M }, 4, 100);
ok(vars.length >= 3, 'Varianten: ' + vars.length);
ok(new Set(vars.map((v) => v.days.map((d) => d.mittag).join())).size === vars.length, 'Varianten verschieden');
// Sperren
const locked = Planner.toggleLock(menu, 0, 'mittag');
const again = Planner.generate({ ...ctx, model: M }, { seed: 77, base: locked });
ok(again.days[0].mittag === menu.days[0].mittag, 'gesperrtes Gericht bleibt');
// Ausschluss
const ex = menu.days[2].mittag;
const exm = Planner.generate({ ...ctx, model: M }, { seed: 3, excluded: [ex] });
ok(!exm.days.some((d) => d.mittag === ex), 'ausgeschlossenes Gericht fehlt');
// Tausch: Gericht von Tag 5 auf Tag 0 verschieben
const src = menu.days[5].mittag, old = menu.days[0].mittag;
const r = Planner.place(menu, M, 'mittag', 0, src);
ok(r.menu.days[0].mittag === src && r.menu.days[5].mittag === old, 'Tausch: ' + r.messages.join(' / '));
const allR = []; for (const d of r.menu.days) for (const k of ['mittag', 'suppen', 'nachtisch']) if (d[k]) allR.push(d[k]);
ok(new Set(allR).size === allR.length, 'Tausch ohne Duplikate');
// nicht verplantes Gericht einsetzen
const un = Planner.unplaced(menu, M).find((x) => x.category === 'mittag');
if (un) {
  const r2 = Planner.place(menu, M, 'mittag', 2, un.id);
  ok(r2.menu.days[2].mittag === un.id && !r2.menu.days.some((d, i) => i !== 2 && d.mittag === un.id), 'Einsetzen');
  ok(Planner.unplaced(r2.menu, M).some((x) => x.id === menu.days[2].mittag), 'verdrängtes Gericht ist nun unverplant');
  const a = Planner.adapt(r2.menu, M, r2.affected);
  const allA = []; for (const d of a.menu.days) for (const k of ['mittag', 'suppen', 'nachtisch']) if (d[k]) allA.push(d[k]);
  ok(new Set(allA).size === allA.length, 'adapt ohne Duplikate');
  ok(a.menu.days[2].mittag === un.id, 'adapt lässt Hauptgericht');
}
// Alternativen und offene Punkte
const alts = Planner.alternatives(menu, M, 'mittag', 3);
ok(alts.length >= 3 && alts.every((a) => a.name && Array.isArray(a.pros) && typeof a.delta === 'number'), 'Alternativen Hauptgericht');
ok(alts[0].delta >= alts[alts.length - 1].delta, 'Alternativen sortiert');
ok(Planner.alternatives(menu, M, 'salat', 1).length >= 2, 'Alternativen Salat');
ok(Planner.alternatives(menu, M, 'suppen', 1).length >= 2, 'Alternativen Suppe');
ok(Array.isArray(Planner.issues(menu, M)), 'Offene Punkte');
// Unbeliebte Gerichte bleiben draußen
const badStats = stats.map((x) => ({ ...x }));
const mais = badStats.find((x) => x.id === 'maissuppe'); Object.assign(mais, { n: 6, total: -1, loves: 0, vetos: 1, neg: 4, pos: 2, days: {} });
const mm = Planner.generate({ dishes, stats: badStats, days: labels, people: 6, year: 2026 }, { seed: 5 });
ok(!mm.days.some((d) => d.suppen === 'maissuppe'), 'Maissuppe (Ø<0, 4 von 6 dagegen) bleibt draußen');
// Falsches Feld
const bad = Planner.place(menu, M, 'nachtisch', 0, menu.days[1].mittag);
ok(bad.error, 'Hauptgericht nicht in Nachtischfeld');
// Alte Stats leer
const empty = Planner.generate({ dishes, stats: [], days: labels.slice(0, 3), people: 6, year: 2026 }, { seed: 2 });
ok(empty.days.length === 3 && empty.days.every((d) => d.mittag), 'ohne Stimmen lauffähig');
console.log(`${passes} PASS, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
