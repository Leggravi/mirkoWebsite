// Test für plandata.js – Aufruf: node tools/plandata.test.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PlanData = require(path.join(root, 'plandata.js'));

let fails = 0, passes = 0;
function ok(cond, msg) {
  if (cond) passes++;
  else { fails++; console.log('FAIL  ' + msg); }
}
const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const isStr = (s) => typeof s === 'string' && s.trim().length > 0;

// ---------- Daten laden
const load = (f) => { const d = JSON.parse(readFileSync(path.join(root, 'data', f), 'utf8')); return Array.isArray(d) ? d : Object.values(d).find(Array.isArray); };
const dishes = [...load('mains.json'), ...load('desserts.json')];
const dishIds = dishes.map((d) => d.id);

// ---------- Global-Hygiene: genau ein Global
{
  const src = readFileSync(path.join(root, 'plandata.js'), 'utf8');
  const sandbox = {};
  vm.runInNewContext(src, sandbox);
  ok(JSON.stringify(Object.keys(sandbox)) === '["PlanData"]', 'plandata.js setzt genau ein Global (gefunden: ' + Object.keys(sandbox).join(',') + ')');
}

const ROLES = ['main', 'soup', 'starter', 'dessert', 'treat'];
const PROTEINS = ['schwein', 'rind', 'gefluegel', 'wild', 'wurst', 'fisch', 'ei', 'kaese', 'vegi', 'keins'];
const STARCHES = ['kartoffel', 'kloss', 'nudel', 'spaetzle', 'brot', 'teig', 'reis', 'keine'];
const DAYS = ['heiligabend', 'weihnachten', 'silvester', 'neujahr', 'werktag', 'egal'];
const STYLE = {
  main: ['deftig', 'leicht', 'italienisch', 'party', 'braten', 'vegetarisch', 'fingerfood'],
  soup: ['cremig', 'klar', 'deftig', 'frisch', 'fingerfood'],
  dessert: ['fruchtig', 'cremig', 'schokoladig', 'warm-suess', 'eis', 'gebaeck', 'leicht', 'getraenk']
};
const styleSet = (role) => STYLE[role === 'treat' ? 'dessert' : role === 'starter' ? 'soup' : role];
const FIELDS = ['role', 'asMain', 'protein', 'meat', 'starch', 'weight', 'effort', 'festive', 'interactive',
  'makeAheadDays', 'reheats', 'families', 'style', 'servedWarm', 'bestFor', 'note'];

// ---------- FAMILIES
const F = PlanData.FAMILIES;
ok(Array.isArray(F) && F.every(isStr), 'FAMILIES: Liste von Strings');
ok(new Set(F).size === F.length, 'FAMILIES: keine Duplikate');
for (const f of ['kartoffel', 'kaese', 'tomate', 'sahne', 'ei', 'apfel', 'birne', 'schoko', 'zimt', 'kohl', 'kuerbis', 'speck', 'pilz', 'mais', 'orange', 'beeren', 'nuss', 'wein', 'zwiebel', 'teig', 'vanille', 'schwein', 'rind', 'gefluegel', 'wild', 'wurst', 'fisch', 'pasta', 'brot', 'zitrus', 'kirsche', 'honig'])
  ok(F.includes(f), 'FAMILIES enthält ' + f);

// ---------- TAGS: Abdeckung
const tagIds = Object.keys(PlanData.TAGS);
for (const id of dishIds) ok(tagIds.includes(id), 'TAGS: fehlt ' + id);
for (const id of tagIds) ok(dishIds.includes(id), 'TAGS: fremde id ' + id);
ok(dishIds.length === 49, 'Daten: 49 Gerichte (gefunden ' + dishIds.length + ')');

// ---------- TAGS: Felder & Wertebereiche
for (const d of dishes) {
  const t = PlanData.TAGS[d.id];
  if (!t) continue;
  const id = d.id;
  for (const k of FIELDS) ok(k in t, `${id}: Feld ${k} fehlt`);
  ok(ROLES.includes(t.role), `${id}: role ${t.role}`);
  ok(typeof t.asMain === 'boolean' && typeof t.meat === 'boolean' && typeof t.interactive === 'boolean' && typeof t.reheats === 'boolean' && typeof t.servedWarm === 'boolean', `${id}: Boolean-Felder`);
  ok(PROTEINS.includes(t.protein), `${id}: protein ${t.protein}`);
  ok(STARCHES.includes(t.starch), `${id}: starch ${t.starch}`);
  ok(isInt(t.weight, 1, 5) && isInt(t.effort, 1, 5) && isInt(t.festive, 1, 5), `${id}: weight/effort/festive 1..5`);
  ok(isInt(t.makeAheadDays, 0, 3), `${id}: makeAheadDays 0..3`);
  ok(Array.isArray(t.families) && t.families.length >= 1 && t.families.length <= 5 && t.families.every((f) => F.includes(f)), `${id}: families 1-5 aus FAMILIES (${t.families})`);
  ok(new Set(t.families).size === t.families.length, `${id}: families ohne Duplikate`);
  ok(styleSet(t.role).includes(t.style), `${id}: style ${t.style} passt zu role ${t.role}`);
  ok(Array.isArray(t.bestFor) && t.bestFor.length >= 1 && t.bestFor.every((x) => DAYS.includes(x)), `${id}: bestFor gültig`);
  ok(isStr(t.note), `${id}: note`);
  // Rolle <-> category
  const expectRoles = { mittag: ['main'], suppen: ['soup', 'starter'], nachtisch: ['dessert', 'treat'] }[d.category];
  ok(expectRoles.includes(t.role) || (d.id === 'laugenstangen' && t.role === 'main'), `${id}: role ${t.role} passt zu category ${d.category}`);
  // Konsistenz
  if (['ei', 'kaese', 'vegi', 'keins'].includes(t.protein) && !(t.protein === 'kaese' && id === 'raclette'))
    ok(t.meat === false, `${id}: meat muss false sein bei protein ${t.protein}`);
  if (['schwein', 'rind', 'gefluegel', 'wild', 'wurst', 'fisch'].includes(t.protein)) ok(t.meat === true, `${id}: meat muss true sein bei protein ${t.protein}`);
  if (t.role === 'dessert' || t.role === 'treat') ok(t.protein === 'keins' && t.meat === false, `${id}: Dessert ohne Fleisch`);
  if (t.asMain) ok(t.role === 'soup' || t.role === 'starter', `${id}: asMain nur bei Suppen/Vorspeisen`);
}
// Familien müssen zu Proteinen passen
for (const [id, t] of Object.entries(PlanData.TAGS)) {
  for (const p of ['schwein', 'rind', 'gefluegel', 'wild', 'wurst', 'fisch'])
    if (t.protein === p && t.role === 'main') ok(t.families.includes(p) || (p === 'wurst' && t.families.includes('schinken')) || (p === 'schwein' && t.families.includes('speck')) || t.families.includes('wurst'), `${id}: families sollte ${p} enthalten`);
}
// Stichproben laut Vorgabe
const S = PlanData.TAGS;
ok(S['pommes-schnitzel'].protein === 'schwein' && S['pommes-schnitzel'].starch === 'kartoffel' && S['pommes-schnitzel'].weight === 4, 'Stichprobe Pommes-Schnitzel');
ok(S['kaesespaetzle'].protein === 'kaese' && !S['kaesespaetzle'].meat && S['kaesespaetzle'].starch === 'spaetzle' && S['kaesespaetzle'].weight === 5 && S['kaesespaetzle'].families.includes('kaese') && S['kaesespaetzle'].families.includes('zwiebel'), 'Stichprobe Käsespätzle');
ok(S['lasagne'].protein === 'rind' && S['lasagne'].starch === 'nudel' && S['lasagne'].weight === 5 && S['lasagne'].reheats && S['lasagne'].makeAheadDays === 1, 'Stichprobe Lasagne');
ok(S['burger'].protein === 'rind' && S['burger'].starch === 'brot' && S['burger'].interactive, 'Stichprobe Burger');
ok(S['raclette'].protein === 'kaese' && S['raclette'].meat && S['raclette'].starch === 'kartoffel' && S['raclette'].interactive && S['raclette'].festive === 4, 'Stichprobe Raclette');
ok(S['wildgulasch'].weight === 4 && S['wildgulasch'].makeAheadDays === 2 && S['wildgulasch'].reheats, 'Stichprobe Wildgulasch');
ok(S['ente-rotkohl-kloesse'].weight === 5 && S['ente-rotkohl-kloesse'].effort === 5 && S['ente-rotkohl-kloesse'].festive === 5, 'Stichprobe Ente');
ok(S['rinderrouladen'].weight === 5 && S['rinderrouladen'].effort === 5 && S['schweinebraten'].weight === 5, 'Stichprobe Rouladen/Schweinebraten');
ok(S['laugenstangen'].role === 'main' && S['laugenstangen'].light === true && S['laugenstangen'].effort === 1, 'Stichprobe Laugenstangen');
ok(S['spiegeleier'].effort === 1 && S['spiegeleier'].festive === 1 && S['spiegeleier'].makeAheadDays === 0, 'Stichprobe Spiegeleier');
ok(S['obstsalat'].weight === 1 && S['rote-gruetze'].makeAheadDays === 2, 'Stichprobe Obstsalat/Grütze');
ok(!S['kroketten-rotkohl'].meat && S['kartoffelsuppe'].meat && S['kartoffelsuppe'].asMain && S['carbonara'].meat && S['kartoffelsalat-wuerstchen'].meat, 'Stichprobe meat-Flags');
ok(['plaetzchen', 'bowle'].every((i) => S[i].role === 'treat'), 'Plätzchen/Bowle = treat');
ok(S['tomate-mozzarella'].role === 'starter' && S['blaetterteigschnecken'].role === 'starter' && S['kuerbissuppe'].role === 'soup' && S['maissuppe'].role === 'soup', 'Suppen/Starter-Rollen');

// ---------- vegetarian-Flag der Daten vs. !meat
const KNOWN_DEVIATIONS = {
  // id: Begründung (leer = keine bekannten Abweichungen)
};
const deviations = [];
for (const d of dishes) {
  const t = S[d.id];
  if (!t) continue;
  if (Boolean(d.vegetarian) !== !t.meat) deviations.push(d.id);
}
for (const id of deviations) ok(Object.prototype.hasOwnProperty.call(KNOWN_DEVIATIONS, id), `vegetarian-Flag der Daten widerspricht Tag meat bei ${id} (Daten: ${dishes.find((d) => d.id === id).vegetarian}, meat: ${S[id].meat})`);
console.log('vegetarian-Abweichungen Daten vs. !meat: ' + (deviations.length ? deviations.join(', ') : 'keine'));

// Hinweise: Dessert-Zutaten mit tierischer Gelatine (Flag "vegetarisch" fachlich fraglich)
const gel = dishes.filter((d) => d.vegetarian && d.ingredients.some((i) => /gelatine|götterspeise|goetterspeise|marshmallow/i.test(i.item)));
console.log('Hinweis – vegetarian=true, aber Zutat mit (meist tierischer) Gelatine: ' + (gel.map((d) => d.id).join(', ') || 'keine'));
// Hinweis: Fleischzutaten in Gerichten mit vegetarian=true
const meatRe = /schinken|speck|wurst|würst|salami|fleisch|hack|bacon|guanciale|pancetta|fisch|lachs/i;
const hints = dishes.filter((d) => d.vegetarian && d.ingredients.some((i) => meatRe.test(i.item)));
console.log('Hinweis – vegetarian=true mit Fleischzutat (z. B. optional): ' + (hints.map((d) => d.id + ' [' + d.ingredients.filter((i) => meatRe.test(i.item)).map((i) => i.item).join('; ') + ']').join(', ') || 'keine'));

// ---------- EXTRAS
const UNITS = ['g', 'ml', 'Stk', 'EL', 'TL', 'Prise', 'Pck', 'Bund'];
const AISLES = ['Obst & Gemüse', 'Fleisch & Fisch', 'Milch & Eier', 'Backwaren', 'Trockenwaren', 'Gewürze & Öle', 'Tiefkühl', 'Getränke', 'Sonstiges'];
const KINDS = ['salat', 'beilage', 'drink', 'snack', 'vorspeise'];
const E = PlanData.EXTRAS;
ok(Array.isArray(E) && E.length >= 16, 'EXTRAS: mindestens 16 (gefunden ' + (E && E.length) + ')');
const eIds = E.map((e) => e.id);
ok(new Set(eIds).size === eIds.length, 'EXTRAS: ids eindeutig');
ok(eIds.every((i) => !dishIds.includes(i)), 'EXTRAS: ids kollidieren nicht mit Gerichten');
for (const e of E) {
  const id = e.id;
  ok(/^x-[a-z0-9-]+$/.test(id), `${id}: id-Format x-...`);
  ok(isStr(e.name) && isStr(e.emoji) && isStr(e.blurb) && isStr(e.why), `${id}: name/emoji/blurb/why`);
  ok(e.category === 'extra', `${id}: category extra`);
  ok(KINDS.includes(e.kind), `${id}: kind`);
  ok(isInt(e.time_min, 1, 600), `${id}: time_min`);
  ok(isInt(e.difficulty, 1, 3), `${id}: difficulty 1-3`);
  ok(typeof e.vegetarian === 'boolean', `${id}: vegetarian boolean`);
  ok(Array.isArray(e.colors) && e.colors.length === 2 && e.colors.every((c) => /^#[0-9a-fA-F]{6}$/.test(c)), `${id}: colors`);
  ok(Array.isArray(e.ingredients) && e.ingredients.length >= 3, `${id}: ingredients`);
  for (const i of e.ingredients || []) {
    ok(isStr(i.item) && typeof i.amount === 'number' && i.amount > 0, `${id}: Zutat ${i.item} item/amount`);
    ok(UNITS.includes(i.unit), `${id}: Einheit ${i.unit} (${i.item})`);
    ok(AISLES.includes(i.aisle), `${id}: aisle ${i.aisle} (${i.item})`);
  }
  ok(Array.isArray(e.steps) && e.steps.length >= 3 && e.steps.length <= 6 && e.steps.every(isStr), `${id}: 3-6 Schritte`);
  const f = e.fit;
  ok(f && isInt(f.weightMin, 1, 5) && isInt(f.weightMax, 1, 5) && f.weightMin <= f.weightMax, `${id}: fit weightMin/Max`);
  if (f) {
    if (f.proteins) ok(f.proteins.every((p) => PROTEINS.includes(p)), `${id}: fit.proteins`);
    if (f.starches) ok(f.starches.every((p) => STARCHES.includes(p)), `${id}: fit.starches`);
    if (f.styles) ok(f.styles.every((p) => STYLE.main.includes(p)), `${id}: fit.styles`);
    if (f.needsNoFamilies) ok(f.needsNoFamilies.every((p) => F.includes(p)), `${id}: fit.needsNoFamilies in FAMILIES`);
    if (f.avoidWith) ok(f.avoidWith.every((p) => dishIds.includes(p)), `${id}: fit.avoidWith existiert`);
  }
  // vegetarisch-Flag vs. Fleischzutaten
  const hasMeat = (e.ingredients || []).some((i) => i.aisle === 'Fleisch & Fisch');
  ok(e.vegetarian === !hasMeat, `${id}: vegetarian-Flag passt zu Zutaten`);
}
for (const kind of KINDS) ok(E.some((e) => e.kind === kind), 'EXTRAS: kind ' + kind + ' vertreten');
for (const need of ['Feldsalat', 'Honig-Senf', 'Gurken-Dill', 'Waldorf', 'Karotten-Orangen', 'Rucola', 'Krautsalat', 'Chicor', 'Rotkohl-Rohkost', 'Antipasti', 'Käse- und Obst', 'Kräuterbutter', 'Kinderpunsch', 'Heiße Schokolade', 'Fenchel', 'Apfelpunsch'])
  ok(E.some((e) => e.name.includes(need)), 'EXTRAS enthält ' + need);

// ---------- guessTags
const samples = ['Fondue Chinoise', 'Gans mit Klößen', 'Tiramisu', 'Linsensuppe', '', undefined, null, 42, 'Gebratene Nudeln', 'Eisbergsalat', 'Milchreis', 'Vegane Pizza'];
const cats = ['mittag', 'suppen', 'nachtisch', undefined, 'unbekannt'];
function validTag(t, label) {
  ok(t && typeof t === 'object', `guessTags ${label}: Objekt`);
  if (!t) return;
  for (const k of FIELDS) ok(k in t, `guessTags ${label}: Feld ${k}`);
  ok(ROLES.includes(t.role) && PROTEINS.includes(t.protein) && STARCHES.includes(t.starch), `guessTags ${label}: Enums`);
  ok(isInt(t.weight, 1, 5) && isInt(t.effort, 1, 5) && isInt(t.festive, 1, 5) && isInt(t.makeAheadDays, 0, 3), `guessTags ${label}: Zahlen`);
  ok(typeof t.meat === 'boolean' && typeof t.asMain === 'boolean' && typeof t.interactive === 'boolean' && typeof t.reheats === 'boolean' && typeof t.servedWarm === 'boolean', `guessTags ${label}: Booleans`);
  ok(Array.isArray(t.families) && t.families.length <= 5 && t.families.every((f) => F.includes(f)), `guessTags ${label}: families`);
  ok(styleSet(t.role).includes(t.style), `guessTags ${label}: style ${t.style} / role ${t.role}`);
  ok(Array.isArray(t.bestFor) && t.bestFor.length >= 1 && t.bestFor.every((x) => DAYS.includes(x)) && isStr(t.note), `guessTags ${label}: bestFor/note`);
  if (['ei', 'kaese', 'vegi', 'keins'].includes(t.protein) && !t.meat) ok(true, '');
  if (t.meat) ok(['schwein', 'rind', 'gefluegel', 'wild', 'wurst', 'fisch', 'kaese'].includes(t.protein), `guessTags ${label}: meat ↔ protein`);
}
for (const s of samples) for (const c of cats) validTag(PlanData.guessTags(s, c), `(${JSON.stringify(s)}, ${c})`);
validTag(PlanData.guessTags(), '()');
const g = (n, c) => PlanData.guessTags(n, c);
ok(g('Fondue Chinoise', 'mittag').interactive && g('Fondue Chinoise', 'mittag').meat && g('Fondue Chinoise', 'mittag').style === 'party', 'guess: Fondue Chinoise');
ok(g('Gans mit Klößen', 'mittag').protein === 'gefluegel' && g('Gans mit Klößen', 'mittag').starch === 'kloss' && g('Gans mit Klößen', 'mittag').weight === 5 && g('Gans mit Klößen', 'mittag').festive === 5, 'guess: Gans mit Klößen');
ok(g('Tiramisu', 'nachtisch').role === 'dessert' && g('Tiramisu', 'nachtisch').style === 'cremig' && !g('Tiramisu', 'nachtisch').meat, 'guess: Tiramisu');
ok(g('Linsensuppe', 'suppen').role === 'soup' && g('Linsensuppe', 'suppen').asMain && !g('Linsensuppe', 'suppen').meat, 'guess: Linsensuppe');
ok(g('', undefined).weight === 3 && g('', undefined).protein === 'keins' && g('', undefined).starch === 'keine' && g('', undefined).families.length === 0, 'guess: leer = neutrale Defaults');
ok(g('Milchreis', 'nachtisch').starch === 'reis' && g('Eisbergsalat', 'mittag').style !== 'eis', 'guess: Reis/Eis-Abgrenzung');
ok(g('Vegane Pizza', 'mittag').meat === false && g('Vegane Pizza', 'mittag').interactive, 'guess: vegane Pizza');
ok(g('Plätzchen', 'nachtisch').role === 'treat', 'guess: Plätzchen = treat');
ok(g('Lachs mit Dill', 'mittag').protein === 'fisch' && g('Lachs mit Dill', 'mittag').meat, 'guess: Lachs');
ok(g('Rotkohl', 'mittag').meat === false, 'guess: Rotkohl kein Fleisch');
ok(g('Schweinebraten', 'mittag').protein === 'schwein' && g('Schweinebraten', 'mittag').style === 'braten', 'guess: Schweinebraten');

// ---------- tagsFor
for (const d of dishes) ok(PlanData.tagsFor(d) === PlanData.TAGS[d.id], 'tagsFor ' + d.id);
validTag(PlanData.tagsFor({ id: 'custom-1', name: 'Käsefondue', category: 'mittag' }), 'tagsFor(custom)');
validTag(PlanData.tagsFor({}), 'tagsFor({})');
validTag(PlanData.tagsFor(undefined), 'tagsFor(undefined)');

// ---------- Tabelle
console.log('\n' + ['id', 'role', 'protein', 'starch', 'wt', 'eff', 'fest'].map((h, i) => h.padEnd([28, 8, 10, 9, 3, 4, 4][i])).join(' | '));
for (const d of dishes) {
  const t = S[d.id];
  if (!t) continue;
  console.log([d.id.padEnd(28), t.role.padEnd(8), t.protein.padEnd(10), t.starch.padEnd(9), String(t.weight).padEnd(3), String(t.effort).padEnd(4), String(t.festive).padEnd(4)].join(' | '));
}

console.log(`\n${fails ? 'FAIL' : 'PASS'}: ${passes} Prüfungen bestanden, ${fails} fehlgeschlagen`);
process.exit(fails ? 1 : 0);
