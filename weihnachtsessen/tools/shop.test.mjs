// node tools/shop.test.mjs
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const Shop = require(path.join(root, 'shop.js'));
const mains = JSON.parse(readFileSync(path.join(root, 'data/mains.json'), 'utf8'));
const desserts = JSON.parse(readFileSync(path.join(root, 'data/desserts.json'), 'utf8'));
const dishes = [...mains, ...desserts];

let fails = 0;
function check(name, cond, info) {
  if (cond) console.log('PASS ' + name);
  else { fails++; console.log('FAIL ' + name + (info !== undefined ? ' -> ' + (typeof info === 'string' ? info : JSON.stringify(info)) : '')); }
}
const UNITS = ['g', 'ml', 'Stk', 'EL', 'TL', 'Prise', 'Pck', 'Bund', 'Dose', 'Glas'];
const raw = (item, amount = 1, unit = 'Stk', aisle = 'Sonstiges') => ({ dishId: 'x', dishName: 'X', item, amount, unit, aisle });
const rawEntries = [];
for (const d of dishes) for (const i of d.ingredients) rawEntries.push({ dishId: d.id, dishName: d.name, ...i });

// ---- 1) canon über alle echten Zutaten
console.log('\n== canon() über echte Daten ==');
{
  const names = new Set(), keys = new Set(); let bad = [];
  for (const e of rawEntries) {
    names.add(e.item);
    let parts;
    try { parts = Shop.canon(e.item, e.amount, e.unit, e.aisle); } catch (err) { bad.push(e.item + ': ' + err.message); continue; }
    if (!Array.isArray(parts) || !parts.length) { bad.push(e.item + ': leer'); continue; }
    for (const p of parts) {
      keys.add(p.key);
      if (!Shop.AISLE_ORDER.includes(p.aisle)) bad.push(e.item + ': aisle ' + p.aisle);
      if (!UNITS.includes(p.unit)) bad.push(e.item + ': unit ' + p.unit);
      if (!(Number.isFinite(p.amount) && p.amount >= 0)) bad.push(e.item + ': amount ' + p.amount);
      if (!p.key || !p.name || !Number.isFinite(p.shelfDays) || !['frisch', 'kuehl', 'tk', 'vorrat'].includes(p.storage) || typeof p.pantry !== 'boolean' || typeof p.note !== 'string') bad.push(e.item + ': Felder');
      if (/\(/.test(p.name) && !/^Gurkenwasser/.test(p.name) && !/^Kartoffelkloßteig|^Semmelknödel|^Bratensoße/.test(p.name)) bad.push(e.item + ': Klammer im Namen ' + p.name);
    }
  }
  check('alle Zutaten gültig', bad.length === 0, bad.slice(0, 10));
  console.log(`   ${names.size} verschiedene Roh-Namen -> ${keys.size} kanonische keys`);
  // Fallback: nie crashen
  let ok = true;
  for (const [i, a, u, ai] of [['Zimtschneckenfüllung (selbstgemacht)', 3, 'Stk', 'Backwaren'], ['', 1, 'g', 'x'], [null, undefined, undefined, undefined], ['  äpfelchen ', '5', 'g', 'Obst & Gemüse'], ['(nur Klammer)', NaN, 'Pck', 'Getränke']]) {
    try { const r = Shop.canon(i, a, u, ai); if (!r.length || !Number.isFinite(r[0].amount) || !Shop.AISLE_ORDER.includes(r[0].aisle)) ok = false; } catch (e) { ok = false; }
  }
  check('canon Fallback crasht nie', ok);
  const fb = Shop.canon('zauberpilze (frisch)', 2, 'Bund', 'Obst & Gemüse')[0];
  check('Fallback-Name/Einheit/aisle', fb.name === 'Zauberpilze' && fb.unit === 'Bund' && fb.aisle === 'Obst & Gemüse' && fb.shelfDays > 0, fb);
}

// ---- 2) merge über alle 49 Gerichte
console.log('\n== merge() über alle Gerichte ==');
const all = Shop.merge(rawEntries);
{
  check('49 Gerichte', dishes.length === 49, dishes.length);
  const per = {};
  for (const r of all) per[r.aisle] = (per[r.aisle] || 0) + 1;
  for (const a of Shop.AISLE_ORDER) console.log(`   ${a}: ${per[a] || 0} Zeilen`);
  console.log(`   gesamt: ${all.length} Zeilen (roh: ${new Set(rawEntries.map(e => e.item + '|' + e.unit)).size})`);
  const byName = {};
  for (const r of all) (byName[r.name] ||= []).push(r);
  const dup = Object.entries(byName).filter(([, v]) => v.length > 1);
  for (const [n, v] of dup) console.log(`   mehrere Einheiten: ${n}: ${v.map(r => r.unit).join(', ')}`);
  check('keine doppelten Namen mit gleicher Einheit', dup.every(([, v]) => new Set(v.map(r => r.unit)).size === v.length));
  const sorted = all.every((r, i) => i === 0 || Shop.AISLE_ORDER.indexOf(all[i - 1].aisle) <= Shop.AISLE_ORDER.indexOf(r.aisle));
  check('nach Abteilung sortiert', sorted);
  check('from: ein Eintrag pro Gericht', all.every(r => new Set(r.from.map(f => f.dishId)).size === r.from.length));
  check('merge factor', Math.abs(Shop.merge([raw('Mehl', 100, 'g')], 2)[0].amount - 200) < 1e-9);
}

// ---- 3) konkrete Fälle
console.log('\n== konkrete Fälle ==');
const m1 = (items, filter) => Shop.merge(items.map(([i, a, u]) => raw(i, a, u)));
{
  let r = m1([['Apfel', 1, 'Stk'], ['Äpfel', 2, 'Stk'], ['Äpfel (Boskop)', 360, 'g'], ['Äpfel', 180, 'g']]);
  check('Äpfel: eine Zeile in Stk', r.length === 1 && r[0].name === 'Äpfel' && r[0].unit === 'Stk' && Math.abs(r[0].amount - 6) < 1e-9 && /Boskop/.test(r[0].note), r);
  r = m1([['Ei', 1, 'Stk'], ['Eier', 2, 'Stk'], ['Eigelb', 3, 'Stk'], ['Eier, hartgekocht', 4, 'Stk']]);
  check('Eier: eine Zeile', r.length === 1 && r[0].name === 'Eier' && r[0].amount === 10, r);
  r = m1([['Wiener Würstchen', 4, 'Stk'], ['Wiener oder Frankfurter Würstchen', 6, 'Stk']]);
  check('Wiener Würstchen: eine Zeile', r.length === 1 && r[0].amount === 10, r);
  r = m1([['Frischkäse', 100, 'g'], ['Frischkäse natur', 200, 'g']]);
  check('Frischkäse: eine Zeile', r.length === 1 && r[0].amount === 300, r);
  r = m1([['Zwiebel, rot', 1, 'Stk'], ['Rote Zwiebeln', 2, 'Stk']]);
  check('Rote Zwiebeln: eine Zeile', r.length === 1 && r[0].amount === 3, r);
  r = m1([['Zwiebel', 1, 'Stk'], ['Zwiebeln', 2, 'Stk'], ['Zwiebeln', 160, 'g']]);
  check('Zwiebeln: eine Zeile', r.length === 1 && r[0].amount === 5, r);
  const sp = Shop.canon('Salz und Pfeffer', 1, 'Prise', 'Gewürze & Öle');
  check('Salz und Pfeffer -> 2 pantry-Teile', sp.length === 2 && sp.every(p => p.pantry) && sp.map(p => p.name).sort().join() === 'Pfeffer,Salz', sp);
  r = m1([['Salz', 1, 'TL'], ['Prise Salz', 2, 'Prise'], ['Salz für das Nudelwasser', 1, 'EL'], ['Salz, grober Pfeffer, Paprika edelsüß', 1, 'Prise'], ['Salz und Pfeffer', 1, 'TL']]);
  check('Salz: eine Zeile', r.filter(x => x.name === 'Salz').length === 1, r.map(x => x.name));
  r = m1([['Mehl', 2, 'EL'], ['Mehl', 100, 'g'], ['Zucker', 1, 'EL'], ['Zucker', 1, 'TL'], ['Zucker', 50, 'g']]);
  check('Mehl/Zucker EL/TL -> g', r.length === 2 && r.every(x => x.unit === 'g'), r);
  r = m1([['Möhre', 1, 'Stk'], ['Möhren', 2, 'Stk'], ['Möhren', 160, 'g']]);
  check('Möhren Stk+g', r.length === 1 && r[0].amount === 5, r);
  r = m1([['Mais (Dose)', 1, 'Stk'], ['Mais (Dose)', 570, 'g']]);
  check('Mais Dose', r.length === 1 && r[0].unit === 'Dose' && Math.abs(r[0].amount - 3) < 1e-9, r);
  r = m1([['Gekochter Schinken', 6, 'Stk'], ['Gekochter Schinken', 200, 'g'], ['Kochschinken', 100, 'g']]);
  check('Schinken Stk+g', r.length === 1 && r[0].amount === 480, r);
  r = m1([['Blaukraut (Rotkohl, Glas oder frisch)', 800, 'g'], ['Rotkohl (Glas)', 700, 'g'], ['Rotkohl', 1, 'Stk']]);
  check('Rotkohl/Blaukraut: eine Zeile', r.length === 1 && r[0].name === 'Rotkohl', r);
  r = m1([['Lorbeerblatt', 1, 'Stk'], ['Lorbeerblätter', 2, 'Stk']]);
  check('Lorbeer: eine Zeile', r.length === 1, r);
  r = m1([['Speck (optional)', 50, 'g'], ['Speckwürfel', 100, 'g'], ['Speckscheiben', 100, 'g']]);
  check('Speck: eine Zeile', r.length === 1 && r[0].amount === 250, r);
  r = m1([['Paprika', 1, 'Stk'], ['Paprika, bunt', 1, 'Stk'], ['Paprika, rot', 1, 'Stk'], ['Paprika edelsüß', 1, 'EL'], ['Paprikapulver edelsüß', 1, 'TL']]);
  check('Paprika: Gemüse Stk + Pulver getrennt', r.length === 2, r.map(x => x.name + x.unit));
  r = m1([['Kirschen aus dem Glas', 1, 'Stk']]);
  check('Kirschen -> Glas', r[0].unit === 'Glas', r);
  r = m1([['Unbekanntes Zeug', 1, 'Stk'], ['Mehl', 1, 'Pck']]);
  check('Mehl in unbekannter Einheit bleibt eigene Zeile', r.filter(x => x.name === 'Mehl').length === 1 && r.find(x => x.name === 'Mehl').unit === 'Pck');
  const ka = Shop.canon('Knoblauch', 4, 'Stk', 'Obst & Gemüse')[0];
  check('Knoblauch: 4 Zehen = 0,4 Knolle', Math.abs(ka.amount - 0.4) < 1e-9, ka);
  check('Schelf: Hackfleisch 1, Ente 2, Eier 14', Shop.canon('Rinderhackfleisch', 1, 'g', '')[0].shelfDays === 1 && Shop.canon('Ente, küchenfertig (ca. 2,5 kg)', 1, 'Stk', '')[0].shelfDays === 2 && Shop.canon('Eier', 1, 'Stk', '')[0].shelfDays === 14);
}

// ---- 4) fmtQty
console.log('\n== fmtQty ==');
for (const [a, u, exp] of [[1333, 'g', '1,35 kg'], [2.4, 'Stk', '2½'], [0.4, 'Stk', '½'], [1, 'Stk', '1'], [2, 'Pck', '2 Pck'], [1, 'Bund', '1 Bund'], [2, 'EL', '2 EL'],
  [2.1, 'EL', '2½ EL'], [1.5, 'Stk', '1½'], [3.2, 'Stk', '4'], [2.6, 'Stk', '3'], [999, 'g', '1 kg'], [2340, 'g', '2,3 kg'], [1500, 'ml', '1,5 l'], [30.4, 'g', '30 g'], [253, 'g', '255 g'],
  [0.3, 'Prise', '1 Prise'], [0.4, 'Glas', '½ Glas'], [2.4, 'Dose', '2½ Dose'], [0.1, 'TL', '½ TL']]) {
  const got = Shop.fmtQty(a, u);
  check(`fmtQty(${a}, ${u}) = "${exp}"`, got === exp, got);
}

// ---- 5) isOpen
console.log('\n== isOpen ==');
{
  const t = (d, open, until) => { const r = Shop.isOpen(d); check(`isOpen ${d} (${r.reason})`, r.open === open && r.until === until && typeof r.reason === 'string' && r.reason.length > 0, r); };
  t('2026-12-24', true, '14:00'); t('2026-12-25', false, null); t('2026-12-26', false, null); t('2026-12-27', false, null);
  t('2026-12-28', true, null); t('2026-12-31', true, '14:00'); t('2027-01-01', false, null);
  t('2026-04-03', false, null); t('2026-04-06', false, null); t('2027-03-26', false, null); t('2026-05-14', false, null); t('2026-05-25', false, null);
  t('2026-10-03', false, null); t('2026-05-01', false, null); t('2026-12-23', true, null); t('2026-12-20', false, null);
  check('labelDay', Shop.labelDay('2026-12-24') === 'Do 24. Dez' && Shop.labelDay('2027-03-01') === 'Mo 1. Mär', [Shop.labelDay('2026-12-24'), Shop.labelDay('2027-03-01')]);
}

// ---- 6) planTrips
console.log('\n== planTrips Szenario 24.12.2026 – 01.01.2027 ==');
{
  const plan = ['ente-rotkohl-kloesse', 'wildgulasch', 'lasagne', 'raclette', 'rinderrouladen', 'kartoffelsalat-wuerstchen', 'carbonara', 'kuerbissuppe', 'schweinebraten'];
  const dates = ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'];
  const byId = Object.fromEntries(dishes.map(d => [d.id, d]));
  const needs = [];
  plan.forEach((id, i) => { for (const ing of byId[id].ingredients) needs.push({ dishId: id, dishName: byId[id].name, ...ing, needDate: dates[i] }); });
  const res = Shop.planTrips(needs, { today: '2026-12-19' });

  const shelfByKey = {};
  for (const n of needs) for (const p of Shop.canon(n.item, n.amount, n.unit, n.aisle)) shelfByKey[p.key] = p.shelfDays;
  const warnKey = new Set(res.warnings.map(w => w.name + '|' + w.needDate));

  console.log(`   ${res.trips.length} Touren, ${res.warnings.length} Warnungen, ${res.pantry.length} Vorratsartikel`);
  for (const t of res.trips) {
    const n = t.groups.reduce((s, g) => s + g.items.length, 0);
    const urgent = t.groups.flatMap(g => g.items).filter(i => i.urgent).map(i => i.name);
    console.log(`   ${t.label}${t.until ? ' (bis ' + t.until + ')' : ''}: ${n} Posten für ${t.forDates.map(Shop.labelDay).join(', ')}${urgent.length ? ' | frisch: ' + urgent.join(', ') : ''}`);
  }
  for (const w of res.warnings) console.log('   ⚠ ' + w.text);
  console.log('   Vorrat: ' + res.pantry.map(p => p.name).join(', '));

  check('Touren nur an offenen Tagen', res.trips.every(t => Shop.isOpen(t.date).open));
  check('keine Tour am 25./26./27.12. oder 1.1.', res.trips.every(t => !['2026-12-25', '2026-12-26', '2026-12-27', '2027-01-01'].includes(t.date)));
  check('keine Tour vor today', res.trips.every(t => t.date >= '2026-12-19'));
  check('Touren chronologisch + until stimmt', res.trips.every((t, i) => (i === 0 || res.trips[i - 1].date < t.date) && t.until === Shop.isOpen(t.date).until));
  check('Anzahl Touren 2-4', res.trips.length >= 2 && res.trips.length <= 4, res.trips.length);
  check('Warnungen vorhanden', res.warnings.length > 0);
  check('Warnungen deutsch & konkret', res.warnings.every(w => w.name && w.needDate && /\d/.test(w.text)));
  const d = (a, b) => Math.round((Date.UTC(...a.split('-').map((x, i) => i === 1 ? x - 1 : +x)) - Date.UTC(...b.split('-').map((x, i) => i === 1 ? x - 1 : +x))) / 864e5);
  let viol = [];
  for (const t of res.trips) for (const g of t.groups) for (const it of g.items) for (const f of it.from) {
    const lead = d(f.needDate, t.date);
    if (lead < 0) viol.push(`${it.name}: Einkauf nach Gebrauch`);
    else if (lead === 0 && t.until) viol.push(`${it.name}: am Kochtag nur halbtags offen`);
    else if (lead > shelfByKey[it.key] && !warnKey.has(it.name + '|' + f.needDate)) viol.push(`${it.name} ${f.needDate}: ${lead} Tage > ${shelfByKey[it.key]} ohne Warnung`);
  }
  check('jeder Bedarf innerhalb Haltbarkeit (oder gewarnt)', viol.length === 0, viol.slice(0, 8));
  const total = res.trips.reduce((s, t) => s + t.groups.reduce((q, g) => q + g.items.length, 0), 0);
  check('alle Nicht-Vorrat-Bedarfe zugeordnet', total > 40, total);
  check('Gruppen in AISLE_ORDER', res.trips.every(t => t.groups.every((g, i) => i === 0 || Shop.AISLE_ORDER.indexOf(t.groups[i - 1].aisle) < Shop.AISLE_ORDER.indexOf(g.aisle))));
  check('Salz/Pfeffer in pantry, nicht in Touren', res.pantry.some(p => p.name === 'Salz') && !res.trips.some(t => t.groups.some(g => g.items.some(i => i.name === 'Salz'))));
  check('Ente/Hackfleisch urgent', res.trips.flatMap(t => t.groups.flatMap(g => g.items)).filter(i => i.urgent).some(i => i.name === 'Ente') && res.trips.flatMap(t => t.groups.flatMap(g => g.items)).some(i => i.name === 'Rinderhackfleisch' && i.urgent));
  // ohne today, mit extraClosed, preferFreshness=false: Plausibilität
  const r2 = Shop.planTrips(needs, { extraClosed: ['2026-12-23'], preferFreshness: false });
  check('extraClosed respektiert', r2.trips.every(t => t.date !== '2026-12-23'));
  check('leere Eingabe', (() => { const e = Shop.planTrips([], {}); return e.trips.length === 0 && e.warnings.length === 0; })());
  check('Fallback-Zutat in planTrips', Shop.planTrips([{ dishId: 'a', dishName: 'A', item: 'Seltsames', amount: 1, unit: 'Stk', aisle: 'Obst & Gemüse', needDate: '2026-12-23' }], { today: '2026-12-19' }).trips.length === 1);
}

console.log(fails ? `\n${fails} FEHLER` : '\nAlle Tests bestanden');
process.exit(fails ? 1 : 0);
