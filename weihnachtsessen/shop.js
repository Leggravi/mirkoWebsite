/* shop.js – Einkaufslogik: Zutaten zusammenführen, Mengen anzeigen, Einkaufstouren planen.
 * Klassisches Browser-Skript (ES2019, keine Abhängigkeiten), setzt genau EIN Global: `Shop`.
 *
 * Umrechnungs-Annahmen (alles "pro Stück" ca.):
 *   Apfel 180 g · Zwiebel/Möhre 80 g · Kartoffel 100 g · Rotkohl-Kopf 1000 g · Zitrone 3 EL Saft (45 ml)
 *   Knoblauch: in den Daten bedeutet "Stk" eine ZEHE -> 10 Zehen = 1 Knolle (kanonisch: Stk = Knolle)
 *   Mais: kanonisch 'Dose' (1 Dose = 285 g Abtropfgewicht); Silberzwiebeln/Apfelmus/Kirschen: kanonisch 'Glas'
 *   Gewürzgurken: "(Glas)" = 1 Glas; ohne "(Glas)" ist Stk = einzelne Gurke = 1/10 Glas
 *   Schinken-Scheibe 30 g · Speck/Bacon-Scheibe 20 g
 *   EL/TL -> g/ml: Zucker 12/4 · Mehl 10 · Butter 15 · Puderzucker 8 · Stärke 8 · Honig 20 · Öl/Essig 15 ml · Schmalz 12
 * Was NICHT umgerechnet wird (kein Raten): alles, was nicht in der jeweiligen `conv`-Tabelle steht
 * bleibt in seiner Einheit und ergibt eine eigene Zeile (z. B. Senf EL, Sesam EL, Preiselbeeren EL).
 */
var Shop = (function () {
  'use strict';

  var AISLE_ORDER = ['Obst & Gemüse', 'Fleisch & Fisch', 'Milch & Eier', 'Backwaren', 'Trockenwaren', 'Tiefkühl', 'Gewürze & Öle', 'Getränke', 'Sonstiges'];
  var UNITS = ['g', 'ml', 'Stk', 'EL', 'TL', 'Prise', 'Pck', 'Bund', 'Dose', 'Glas'];
  var L = '(?![a-zäöüß])'; // "Wortende" (\b kennt keine Umlaute)

  // ---------------------------------------------------------------- Regeln
  var RULES = [];
  var STORAGE_BY_AISLE = { 'Obst & Gemüse': 'frisch', 'Fleisch & Fisch': 'frisch', 'Milch & Eier': 'kuehl', 'Backwaren': 'frisch', 'Trockenwaren': 'vorrat', 'Tiefkühl': 'tk', 'Gewürze & Öle': 'vorrat', 'Getränke': 'vorrat', 'Sonstiges': 'vorrat' };
  var SHELF_BY_AISLE = { 'Obst & Gemüse': 5, 'Fleisch & Fisch': 2, 'Milch & Eier': 7, 'Backwaren': 2, 'Trockenwaren': 180, 'Tiefkühl': 90, 'Gewürze & Öle': 365, 'Getränke': 180, 'Sonstiges': 180 };

  // R(regex auf bereinigten Namen, key, Anzeigename, Abteilung, kanonische Einheit, Haltbarkeit, Optionen)
  // Optionen: conv {Einheit: Faktor | undefined}, convFn(unit, amount, ctx), pantry, storage, note (String|Fn), commaNote
  function R(re, key, name, aisle, unit, shelf, o) {
    var r = { re: re, key: key, name: name, aisle: aisle, unit: unit, shelf: shelf };
    if (o) for (var k in o) r[k] = o[k];
    RULES.push(r);
  }
  var OG = 'Obst & Gemüse', FF = 'Fleisch & Fisch', ME = 'Milch & Eier', BW = 'Backwaren', TW = 'Trockenwaren', TK = 'Tiefkühl', GO = 'Gewürze & Öle', GT = 'Getränke', SO = 'Sonstiges';

  // --- Obst & Gemüse
  R(new RegExp('^(äpfel|apfel)' + L), 'aepfel', 'Äpfel', OG, 'Stk', 21, { conv: { g: 1 / 180 } });
  R(/^bananen?/, 'bananen', 'Bananen', OG, 'Stk', 4);
  R(/^birnen?/, 'birnen', 'Birnen', OG, 'Stk', 7);
  R(new RegExp('^orangen?' + L), 'orangen', 'Orangen', OG, 'Stk', 14, { conv: { g: 1 / 200 } });
  R(/^mandarinen?/, 'mandarinen', 'Mandarinen', OG, 'Stk', 10);
  R(/^zitronensaft/, 'zitronen', 'Zitronen', OG, 'Stk', 14, { conv: { EL: 1 / 3, ml: 1 / 45 }, note: '' });
  R(new RegExp('^zitronen?' + L), 'zitronen', 'Zitronen', OG, 'Stk', 14);
  R(/^(rote zwiebeln?|zwiebeln?, rot)/, 'rote-zwiebeln', 'Rote Zwiebeln', OG, 'Stk', 21, { conv: { g: 1 / 80 }, note: '' });
  R(new RegExp('^zwiebeln?' + L), 'zwiebeln', 'Zwiebeln', OG, 'Stk', 21, { conv: { g: 1 / 80 } });
  R(/^möhren?/, 'moehren', 'Möhren', OG, 'Stk', 10, { conv: { g: 1 / 80 } });
  R(new RegExp('^(kleine )?kartoffeln?' + L), 'kartoffeln', 'Kartoffeln', OG, 'g', 21, {
    conv: { Stk: 100 },
    note: function (sb, paren) { return [/^kleine/.test(sb) ? 'klein' : '', paren].filter(Boolean).join(', '); }
  });
  R(/^hokkaido/, 'hokkaido', 'Hokkaido-Kürbis', OG, 'g', 30, { note: '' });
  R(/^paprikapulver|^paprika edelsüß/, 'paprikapulver', 'Paprikapulver', GO, 'TL', 365, { pantry: true, conv: { EL: 3, Prise: 0.25 }, note: 'edelsüß' });
  R(/^paprika(,|$)/, 'paprika', 'Paprika', OG, 'Stk', 7, { commaNote: true });
  R(/^knoblauch/, 'knoblauch', 'Knoblauch', OG, 'Stk', 30, { conv: { Stk: 0.1 } });
  R(/^basilikum$/, 'basilikum', 'Basilikum', OG, 'Bund', 4);
  R(/^petersilie/, 'petersilie', 'Petersilie', OG, 'Bund', 4);
  R(/^schnittlauch/, 'schnittlauch', 'Schnittlauch', OG, 'Bund', 4);
  R(/^minze/, 'minze', 'Minze', OG, 'Bund', 4);
  R(/^lauchzwiebeln/, 'lauchzwiebeln', 'Lauchzwiebeln', OG, 'Bund', 5);
  R(/^radieschen/, 'radieschen', 'Radieschen', OG, 'Bund', 5);
  R(/^eisbergsalat/, 'eisbergsalat', 'Eisbergsalat', OG, 'Stk', 5);
  R(/^(grüner salat|gurkensalat oder beilagensalat)/, 'gruener-salat', 'Grüner Salat', OG, 'Stk', 3, { note: 'Beilage' });
  R(/^gurke$/, 'gurke', 'Gurke', OG, 'Stk', 7);
  R(/^gurkenwasser/, 'gurkenwasser', 'Gurkenwasser (aus dem Glas)', SO, 'EL', 180, { pantry: true, note: '' });
  R(/^gewürzgurken/, 'gewuerzgurken', 'Gewürzgurken', TW, 'Glas', 180, {
    note: '',
    convFn: function (unit, amount, ctx) { return unit === 'Stk' ? { amount: amount * (/glas/i.test(ctx.paren) ? 1 : 0.1), unit: 'Glas' } : null; }
  });
  R(/^silberzwiebeln/, 'silberzwiebeln', 'Silberzwiebeln', TW, 'Glas', 180, { conv: { Stk: 1 }, note: '' });
  R(/^tomaten$/, 'tomaten', 'Tomaten', OG, 'Stk', 5);
  R(/^cherrytomaten/, 'cherrytomaten', 'Cherrytomaten', OG, 'g', 5);
  R(/^(gehackte tomaten|tomaten, passiert|passierte tomaten)/, 'dosentomaten', 'Dosentomaten', TW, 'g', 365, { note: 'gehackt oder passiert' });
  R(/^brokkoli/, 'brokkoli', 'Brokkoli', OG, 'g', 5);
  R(/^blumenkohl/, 'blumenkohl', 'Blumenkohl', OG, 'Stk', 5);
  R(/^champignons/, 'champignons', 'Champignons', OG, 'g', 4);
  R(/^lauch$/, 'lauch', 'Lauch', OG, 'Stk', 7);
  R(/^sellerie/, 'sellerie', 'Sellerie', OG, 'g', 10);
  R(/^ingwer/, 'ingwer', 'Ingwer', OG, 'g', 14);
  R(/^granatapfel/, 'granatapfel', 'Granatapfel', OG, 'Stk', 14);
  R(/^erdbeeren/, 'erdbeeren', 'Erdbeeren', OG, 'g', 2);
  R(/^himbeeren$/, 'himbeeren', 'Himbeeren', OG, 'g', 2);
  R(/^weintrauben/, 'weintrauben', 'Weintrauben', OG, 'g', 5);
  R(/^sauerkraut/, 'sauerkraut', 'Sauerkraut', OG, 'g', 14, { storage: 'kuehl' });
  // Rotkohl/Blaukraut (frisch oder Glas) -> eine Zeile; konservativ mit der Haltbarkeit von frischem Kohl
  R(/^(rotkohl|blaukraut)/, 'rotkohl', 'Rotkohl', OG, 'g', 10, {
    conv: { Stk: 1000 },
    note: function (sb, paren) { return paren.replace(/^rotkohl,\s*/i, ''); }
  });

  // --- Milch & Eier
  R(/^(eier|ei|eigelb)(,|$)/, 'eier', 'Eier', ME, 'Stk', 14, { commaNote: true });
  R(new RegExp('^milch' + L), 'milch', 'Milch', ME, 'ml', 7, { note: '' });
  R(/^sahne$/, 'sahne', 'Sahne', ME, 'ml', 7);
  R(/^(crème fraîche|saure sahne)/, 'creme-fraiche', 'Crème fraîche', ME, 'g', 7, { note: '' });
  R(/^schmand/, 'schmand', 'Schmand', ME, 'g', 7);
  R(/^quark$/, 'quark', 'Quark', ME, 'g', 7);
  R(/^kräuterquark/, 'kraeuterquark', 'Kräuterquark', ME, 'g', 7);
  R(/^joghurt$/, 'joghurt', 'Joghurt', ME, 'g', 7);
  R(/^griechischer joghurt/, 'griechischer-joghurt', 'Griechischer Joghurt', ME, 'g', 7);
  R(/^mascarpone/, 'mascarpone', 'Mascarpone', ME, 'g', 7);
  R(/^frischkäse/, 'frischkaese', 'Frischkäse', ME, 'g', 5, { note: '' });
  R(/^feta/, 'feta', 'Feta', ME, 'g', 10);
  R(/^mozzarella$/, 'mozzarella', 'Mozzarella', ME, 'g', 5);
  R(/^(parmesan|pecorino)/, 'parmesan', 'Parmesan', ME, 'g', 21, { note: function (sb) { return /pecorino/.test(sb) ? 'oder Pecorino' : ''; } });
  R(/^(geriebener (gouda|mozzarella)|bergkäse oder emmentaler, gerieben)/, 'reibekaese', 'Geriebener Käse', ME, 'g', 14, { note: 'z. B. Gouda, Emmentaler' });
  R(/^raclettekäse/, 'raclettekaese', 'Raclettekäse', ME, 'g', 10, { note: 'in Scheiben' });
  R(/^cheddar/, 'cheddar', 'Cheddar in Scheiben', ME, 'Stk', 14);
  R(/^emmentaler oder gouda in scheiben/, 'kaesescheiben', 'Emmentaler oder Gouda in Scheiben', ME, 'Stk', 14);
  R(/^obatzda/, 'camembert', 'Obatzda oder Camembert', ME, 'g', 7);
  R(/^ziegenkäse/, 'ziegenkaese', 'Ziegenkäse', ME, 'g', 10);
  R(/^(butter|buttergemüse: butter)$/, 'butter', 'Butter', ME, 'g', 30, { conv: { EL: 15 } });

  // --- Fleisch & Fisch
  R(/^ente/, 'ente', 'Ente', FF, 'Stk', 2, { note: 'küchenfertig, ca. 2,5 kg' });
  R(/^rinderrouladen/, 'rinderrouladen', 'Rinderrouladen', FF, 'Stk', 2);
  R(/^schweineschnitzel/, 'schweineschnitzel', 'Schweineschnitzel', FF, 'Stk', 2, {
    note: function (sb, paren) { return [paren, /dick geschnitten/.test(sb) ? 'dick geschnitten' : ''].filter(Boolean).join(', '); }
  });
  R(/^rinderhackfleisch/, 'rinderhack', 'Rinderhackfleisch', FF, 'g', 1);
  R(/^wildgulasch/, 'wildgulasch', 'Wildgulasch', FF, 'g', 2);
  R(/^schweinebraten/, 'schweinebraten', 'Schweinebraten', FF, 'g', 3, { note: 'mit Schwarte (Schulter)' });
  R(/^bratwürste/, 'bratwuerste', 'Bratwürste', FF, 'Stk', 3);
  R(/^wiener( oder frankfurter)? würstchen/, 'wiener-wuerstchen', 'Wiener Würstchen', FF, 'Stk', 7, { note: function (sb) { return /frankfurter/.test(sb) ? 'oder Frankfurter' : ''; } });
  R(/^(gekochter schinken|kochschinken)/, 'kochschinken', 'Gekochter Schinken', FF, 'g', 6, {
    conv: { Stk: 30 },
    note: function (sb) { return /fleischwurst/.test(sb) ? 'oder Fleischwurst' : ''; }
  });
  R(/^(speck|bacon)/, 'speck', 'Speck', FF, 'g', 7, {
    conv: { Stk: 20 },
    note: function (sb, paren) { return [/bacon/.test(sb) ? 'Bacon' : '', /würfel/.test(sb) ? 'Würfel' : '', /scheiben/.test(sb) ? 'Scheiben' : '', paren].filter(Boolean).join(', '); }
  });
  R(/^guanciale/, 'guanciale', 'Guanciale oder Pancetta', FF, 'g', 7);
  R(/^salami/, 'salami', 'Salami', FF, 'g', 7);

  // --- Backwaren
  R(/^baguette/, 'baguette', 'Baguette', BW, 'Stk', 2);
  R(/^ciabatta/, 'ciabatta', 'Ciabatta', BW, 'Stk', 2);
  R(/^brötchen$/, 'broetchen', 'Brötchen', BW, 'Stk', 2);
  R(/^burgerbrötchen/, 'burgerbroetchen', 'Burgerbrötchen', BW, 'Stk', 2);
  R(/^brot oder toast/, 'brot-toast', 'Brot oder Toast', BW, 'Stk', 2, { note: 'Scheiben' });
  R(/^blätterteig/, 'blaetterteig', 'Blätterteig', BW, 'Stk', 7, { storage: 'kuehl', note: '' });
  R(/^flammkuchenteig/, 'flammkuchenteig', 'Flammkuchenteig', BW, 'Stk', 7, { storage: 'kuehl', note: '' });
  R(/^lebkuchen/, 'lebkuchen', 'Lebkuchen', BW, 'g', 60, { storage: 'vorrat' });
  R(/^spekulatius/, 'spekulatius', 'Spekulatius', BW, 'g', 90, { storage: 'vorrat' });
  R(/^butterkekse/, 'butterkekse', 'Butterkekse', BW, 'g', 180, { storage: 'vorrat' });

  // --- Trockenwaren & Vorrat
  R(/^mehl/, 'mehl', 'Mehl', TW, 'g', 180, { conv: { EL: 10 } });
  R(/^zucker$/, 'zucker', 'Zucker', TW, 'g', 365, { conv: { EL: 12, TL: 4 } });
  R(/^puderzucker/, 'puderzucker', 'Puderzucker', TW, 'g', 365, { conv: { EL: 8, TL: 3 } });
  R(/^rohrzucker/, 'rohrzucker', 'Rohrzucker', TW, 'g', 365, { conv: { EL: 12, TL: 4 }, note: '' });
  R(/^vanillezucker/, 'vanillezucker', 'Vanillezucker', TW, 'Pck', 365);
  R(/^speisestärke/, 'speisestaerke', 'Speisestärke', TW, 'g', 365, { conv: { EL: 8, TL: 3 } });
  R(/^honig-senf/, 'honig-senf', 'Honig-Senf', TW, 'EL', 180);
  R(/^honig$/, 'honig', 'Honig', TW, 'g', 365, { conv: { EL: 20, TL: 7 } });
  R(/^senf/, 'senf', 'Senf', TW, 'EL', 180, { note: '' });
  R(/^ketchup und mayo/, 'ketchup', 'Ketchup', TW, 'ml', 180); // (wird in SPLITS behandelt; Fallback)
  R(/^ketchup/, 'ketchup', 'Ketchup', TW, 'ml', 180, { conv: { g: 1 } });
  R(/^mayonnaise/, 'mayonnaise', 'Mayonnaise', TW, 'g', 180, { conv: { ml: 1 } });
  R(/^preiselbeeren/, 'preiselbeeren', 'Preiselbeeren', TW, 'EL', 180, { note: '' });
  R(/^tomatenmark/, 'tomatenmark', 'Tomatenmark', TW, 'EL', 180);
  R(/^backpulver/, 'backpulver', 'Backpulver', TW, 'TL', 365, { pantry: true });
  R(/^trockenhefe/, 'trockenhefe', 'Trockenhefe', TW, 'Pck', 180);
  R(/^gelatine/, 'gelatine', 'Gelatineblätter', TW, 'Stk', 365);
  R(/^kakao/, 'kakao', 'Kakao', TW, 'g', 365, { conv: { EL: 8 } });
  R(/^vanillepuddingpulver/, 'vanillepuddingpulver', 'Vanillepuddingpulver', TW, 'Pck', 365);
  R(/^götterspeise/, 'goetterspeise', 'Götterspeise-Pulver', TW, 'Pck', 365, { note: 'Kirsch oder Waldmeister' });
  R(/^nudeln \(fusilli\)|^nudeln, fusilli|^fusilli/, 'fusilli', 'Fusilli', TW, 'g', 365, { note: '' });
  R(/^spaghetti/, 'spaghetti', 'Spaghetti', TW, 'g', 365);
  R(/^spätzle oder nudeln/, 'spaetzle', 'Spätzle oder Nudeln', TW, 'g', 365, { note: 'Beilage' });
  R(/^lasagneblätter/, 'lasagneblaetter', 'Lasagneblätter', TW, 'g', 365);
  R(/^haferflocken/, 'haferflocken', 'Haferflocken', TW, 'g', 365);
  R(/^milchreis/, 'milchreis', 'Milchreis', TW, 'g', 365);
  R(/^paniermehl/, 'paniermehl', 'Paniermehl', TW, 'g', 365);
  R(/^rosinen/, 'rosinen', 'Rosinen', TW, 'g', 365);
  R(/^mandeln$/, 'mandeln', 'Mandeln', TW, 'g', 365);
  R(/^gemahlene mandeln/, 'mandeln-gemahlen', 'Gemahlene Mandeln', TW, 'g', 365);
  R(/^walnüsse/, 'walnuesse', 'Walnüsse', TW, 'g', 180);
  R(/^kürbiskerne/, 'kuerbiskerne', 'Kürbiskerne', TW, 'g', 180);
  R(/^sesam/, 'sesam', 'Sesam', TW, 'EL', 365);
  R(/^marzipan/, 'marzipan', 'Marzipan', TW, 'g', 90);
  R(/^marshmallows/, 'marshmallows', 'Marshmallows', TW, 'g', 180);
  R(/^schokoraspeln/, 'schokoraspeln', 'Schokoraspeln', TW, 'g', 365);
  R(/^vollmilchschokolade/, 'schoko-vollmilch', 'Vollmilchschokolade', TW, 'g', 365);
  R(/^zartbitterschokolade/, 'schoko-zartbitter', 'Zartbitterschokolade', TW, 'g', 365);
  R(/^weiße schokolade/, 'schoko-weiss', 'Weiße Schokolade', TW, 'g', 365);
  R(/^schokoladensoße/, 'schokososse', 'Schokoladensoße', TW, 'ml', 180);
  R(/^kartoffelkloßteig/, 'kloßteig', 'Kartoffelkloßteig (Fertigmischung)', TW, 'Pck', 365, { note: 'halb und halb' });
  R(/^semmelknödel/, 'semmelknoedel', 'Semmelknödel (Fertigprodukt)', TW, 'Pck', 365, { note: '' });
  R(/^röstzwiebeln/, 'roestzwiebeln', 'Röstzwiebeln', TW, 'g', 180);
  R(/^bratensoße/, 'bratensosse', 'Bratensoße (Fertigprodukt)', TW, 'ml', 180, { note: 'vegetarisch' });
  R(/^kokosmilch/, 'kokosmilch', 'Kokosmilch', TW, 'ml', 365);
  R(/^gemüsebrühe/, 'gemuesebruehe', 'Gemüsebrühe', TW, 'ml', 180, { note: '' });
  R(/^fleischbrühe/, 'fleischbruehe', 'Fleischbrühe', TW, 'ml', 180);
  R(/^rinderfond/, 'rinderfond', 'Rinderfond', TW, 'ml', 180);
  R(/^geflügelfond/, 'gefluegelfond', 'Geflügelfond', TW, 'ml', 180);
  R(/^wildfond/, 'wildfond', 'Wildfond oder Rinderfond', TW, 'ml', 180);
  R(/^mais/, 'mais', 'Mais', TW, 'Dose', 365, { conv: { Stk: 1, g: 1 / 285 }, note: '' });
  R(/^ananas/, 'ananas', 'Ananas', TW, 'Dose', 365, { conv: { Stk: 1 }, note: '' });
  R(/^apfelmus/, 'apfelmus', 'Apfelmus', TW, 'Glas', 365, { conv: { Stk: 1 } });
  R(/^kirschen aus dem glas/, 'kirschen', 'Kirschen', TW, 'Glas', 365, { conv: { Stk: 1 }, note: '' });

  // --- Tiefkühl
  R(/^blattspinat/, 'tk-spinat', 'TK-Blattspinat', TK, 'g', 90, { note: '' });
  R(/^erbsen/, 'tk-erbsen', 'TK-Erbsen', TK, 'g', 90, { note: '' });
  R(/^himbeeren, tk/, 'tk-himbeeren', 'TK-Himbeeren', TK, 'g', 90, { note: '' });
  R(/^rote beerenmischung/, 'tk-beeren', 'TK-Beerenmischung', TK, 'g', 90, { note: '' });
  R(/^kroketten/, 'tk-kroketten', 'TK-Kroketten', TK, 'g', 90, { note: '' });
  R(/^pommes/, 'tk-pommes', 'TK-Pommes frites', TK, 'g', 90, { note: '' });
  R(/^tk-laugenstangen/, 'tk-laugenstangen', 'TK-Laugenstangen', TK, 'Stk', 90);
  R(/^vanilleeis/, 'vanilleeis', 'Vanilleeis', TK, 'ml', 90);

  // --- Gewürze & Öle (pantry = meist zuhause)
  R(new RegExp('^(prise )?salz' + L), 'salz', 'Salz', GO, 'TL', 365, { pantry: true, conv: { EL: 3, Prise: 0.25 }, note: '' });
  R(/^(schwarzer )?pfeffer/, 'pfeffer', 'Pfeffer', GO, 'TL', 365, { pantry: true, conv: { EL: 3, Prise: 0.25 }, note: '' });
  R(/^muskat/, 'muskat', 'Muskat', GO, 'Prise', 365, { pantry: true });
  R(/^zimt$/, 'zimt', 'Zimt', GO, 'TL', 365, { pantry: true, conv: { EL: 3 } });
  R(/^lorbeerbl/, 'lorbeer', 'Lorbeerblätter', GO, 'Stk', 365, { pantry: true });
  R(/^(majoran|beifuß oder majoran)/, 'majoran', 'Majoran', GO, 'TL', 365, { pantry: true, note: function (sb) { return /beifuß/.test(sb) ? 'oder Beifuß' : ''; } });
  R(/^thymian/, 'thymian', 'Thymian', GO, 'TL', 365, { pantry: true });
  R(/^oregano/, 'oregano', 'Oregano', GO, 'TL', 365, { pantry: true });
  R(/^basilikum getrocknet/, 'basilikum-getrocknet', 'Getrocknetes Basilikum', GO, 'TL', 365, { pantry: true });
  R(/^kümmel/, 'kuemmel', 'Kümmel', GO, 'TL', 365, { pantry: true });
  R(/^currypulver/, 'curry', 'Currypulver', GO, 'TL', 365, { pantry: true });
  R(/^chiliflocken/, 'chili', 'Chiliflocken', GO, 'Prise', 365, { pantry: true });
  R(/^(öl|schmalz oder öl)$/, 'oel', 'Öl', GO, 'ml', 365, { pantry: true, conv: { EL: 15 }, note: function (sb) { return /schmalz/.test(sb) ? 'oder Schmalz' : ''; } });
  R(/^olivenöl/, 'olivenoel', 'Olivenöl', GO, 'ml', 365, { pantry: true, conv: { EL: 15 } });
  R(/^essig/, 'essig', 'Essig', GO, 'ml', 365, { pantry: true, conv: { EL: 15 } });
  R(/^kürbiskernöl/, 'kuerbiskernoel', 'Kürbiskernöl', GO, 'ml', 180, { conv: { EL: 15 } });
  R(/^butterschmalz/, 'butterschmalz', 'Butterschmalz', GO, 'g', 90, { conv: { EL: 12 }, storage: 'kuehl' });
  R(/^schmalz$/, 'schmalz', 'Schmalz', GO, 'g', 60, { conv: { EL: 12 }, storage: 'kuehl' });
  R(/^nelken/, 'nelken', 'Nelken', GO, 'Stk', 365);
  R(/^piment/, 'piment', 'Piment', GO, 'Stk', 365);
  R(/^sternanis/, 'sternanis', 'Sternanis', GO, 'Stk', 365);
  R(/^zimtstange/, 'zimtstange', 'Zimtstangen', GO, 'Stk', 365);
  R(/^wacholderbeeren/, 'wacholder', 'Wacholderbeeren', GO, 'Stk', 365);
  R(/^vanilleschote/, 'vanilleschote', 'Vanilleschoten', GO, 'Stk', 180);

  // --- Getränke
  R(/^dunkles bier/, 'bier', 'Dunkles Bier', GT, 'ml', 365);
  R(/^kirschsaft/, 'kirschsaft', 'Kirschsaft', GT, 'ml', 180);
  R(/^orangensaft/, 'orangensaft', 'Orangensaft', GT, 'ml', 30);
  R(/^mineralwasser/, 'mineralwasser', 'Mineralwasser', GT, 'ml', 365);
  R(/^orangenlikör/, 'orangenlikoer', 'Orangenlikör', GT, 'ml', 365, { conv: { EL: 15 } });
  R(/^rotwein/, 'rotwein', 'Rotwein', GT, 'ml', 365);
  R(/^weißwein/, 'weisswein', 'Weißwein', GT, 'ml', 365);
  R(/^sekt/, 'sekt', 'Sekt', GT, 'ml', 365);
  R(/^wasser/, 'wasser', 'Wasser', GT, 'ml', 365, { pantry: true, note: '' });

  // --- Sonstiges
  R(/^küchengarn/, 'kuechengarn', 'Küchengarn oder Rouladennadeln', SO, 'Pck', 365);
  R(/^zahnstocher/, 'zahnstocher', 'Zahnstocher', SO, 'Pck', 365);

  // Zusammengesetzte Namen -> mehrere Teile. mode 'full': jeder Teil bekommt die volle Menge.
  var SPLITS = [
    { re: /^salz und pfeffer$/, parts: [{ item: 'Salz' }, { item: 'Pfeffer' }] },
    { re: /^salz, grober pfeffer, paprika edelsüß$/, parts: [{ item: 'Salz' }, { item: 'Pfeffer' }, { item: 'Paprika edelsüß' }] },
    { re: /^oregano und basilikum$/, parts: [{ item: 'Oregano' }, { item: 'Basilikum getrocknet' }] },
    { re: /^ketchup und mayo$/, parts: [{ item: 'Ketchup', mult: 0.5 }, { item: 'Mayonnaise', mult: 0.5 }] },
    { re: /^butter und zucker für die förmchen$/, parts: [{ item: 'Butter', amount: 20, unit: 'g' }, { item: 'Zucker', amount: 15, unit: 'g' }] }
  ];

  // ---------------------------------------------------------------- canon
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function slug(s) {
    return s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }
  function clean(x) { return Math.round(x * 1e6) / 1e6; }

  function canonOne(item, amount, unit, aisle) {
    var raw = String(item == null ? '' : item).trim();
    var amt = Number(amount); if (!isFinite(amt)) amt = 0;
    var parens = [], pm, pre = /\(([^)]*)\)/g;
    while ((pm = pre.exec(raw))) if (pm[1].trim()) parens.push(pm[1].trim());
    var paren = parens.join(', ');
    var base = raw.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim();
    var sb = base.toLowerCase();
    var ctx = { paren: paren, base: base };

    var rule = null;
    for (var i = 0; i < RULES.length; i++) if (RULES[i].re.test(sb)) { rule = RULES[i]; break; }

    if (!rule) { // Fallback: unbekannter Name
      var ai = AISLE_ORDER.indexOf(aisle) >= 0 ? aisle : SO;
      var nm = cap(base) || cap(raw) || 'Unbekannt';
      return {
        key: 'x-' + (slug(nm) || 'unbekannt'), name: nm, amount: clean(amt), unit: unit, aisle: ai, pantry: false,
        shelfDays: SHELF_BY_AISLE[ai], storage: STORAGE_BY_AISLE[ai], note: paren
      };
    }

    var a = amt, u = unit;
    if (rule.convFn) {
      var r = rule.convFn(unit, amt, ctx);
      if (r) { a = r.amount; u = r.unit; }
      else if (unit !== rule.unit) { u = unit; }
    } else if (rule.conv && rule.conv[unit] !== undefined) {
      a = amt * rule.conv[unit]; u = rule.unit;
    } // sonst: gleiche Einheit unverändert, fremde Einheit bleibt (kein Raten)

    var note;
    if (typeof rule.note === 'function') note = rule.note(sb, paren) || '';
    else if (typeof rule.note === 'string') note = rule.note;
    else if (rule.commaNote) { var ci = base.indexOf(','); note = (ci >= 0 ? base.slice(ci + 1).trim() : '') + (paren ? (ci >= 0 ? ', ' : '') + paren : ''); }
    else note = paren;

    return {
      key: rule.key, name: rule.name, amount: clean(a), unit: u, aisle: rule.aisle, pantry: !!rule.pantry,
      shelfDays: rule.shelf, storage: rule.storage || STORAGE_BY_AISLE[rule.aisle], note: note
    };
  }

  function canon(item, amount, unit, aisle) {
    var sb = String(item == null ? '' : item).replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    for (var i = 0; i < SPLITS.length; i++) {
      if (SPLITS[i].re.test(sb)) {
        var out = [];
        SPLITS[i].parts.forEach(function (p) {
          var am = p.amount !== undefined ? p.amount * (Number(amount) || 0) : (Number(amount) || 0) * (p.mult || 1);
          out.push(canonOne(p.item, am, p.unit || unit, aisle));
        });
        return out;
      }
    }
    return [canonOne(item, amount, unit, aisle)];
  }

  // ---------------------------------------------------------------- merge
  function aisleIdx(a) { var i = AISLE_ORDER.indexOf(a); return i < 0 ? AISLE_ORDER.length : i; }
  function sortRows(rows) {
    rows.sort(function (x, y) {
      return aisleIdx(x.aisle) - aisleIdx(y.aisle) || x.name.localeCompare(y.name, 'de') || x.unit.localeCompare(y.unit, 'de');
    });
    return rows;
  }
  function joinNotes(set) { return Array.from(set).join(', '); }
  function addFrom(list, dishId, dishName, amount, unit, extra) {
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (f.dishId === dishId && f.unit === unit && (!extra || f.needDate === extra.needDate)) { f.amount = clean(f.amount + amount); return; }
    }
    var e = { dishId: dishId, dishName: dishName };
    if (extra) e.needDate = extra.needDate;
    e.amount = clean(amount); e.unit = unit;
    list.push(e);
  }

  function merge(entries, factor) {
    var f = factor === undefined ? 1 : factor;
    var map = new Map();
    (entries || []).forEach(function (en) {
      var parts = canon(en.item, (Number(en.amount) || 0) * f, en.unit, en.aisle);
      parts.forEach(function (p) {
        var k = p.key + '|' + p.unit;
        var row = map.get(k);
        if (!row) {
          row = { key: p.key, name: p.name, amount: 0, unit: p.unit, aisle: p.aisle, pantry: p.pantry, shelfDays: p.shelfDays, storage: p.storage, note: '', from: [], _notes: new Set() };
          map.set(k, row);
        }
        row.amount = clean(row.amount + p.amount);
        if (p.note) row._notes.add(p.note);
        row.shelfDays = Math.min(row.shelfDays, p.shelfDays);
        addFrom(row.from, en.dishId, en.dishName, p.amount, p.unit);
      });
    });
    var rows = Array.from(map.values());
    rows.forEach(function (r) { r.note = joinNotes(r._notes); delete r._notes; });
    return sortRows(rows);
  }

  // ---------------------------------------------------------------- fmtQty
  function fmtNum(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }
  function halves(x) { // x ist Vielfaches von 0,5
    var w = Math.floor(x + 1e-9), h = x - w > 0.25;
    return (w > 0 || !h ? String(w) : '') + (h ? '½' : '');
  }
  function fmtQty(amount, unit) {
    var a = Number(amount); if (!isFinite(a)) a = 0;
    var EPS = 1e-6, v;
    if (unit === 'g' || unit === 'ml') {
      var big = unit === 'g' ? 'kg' : 'l';
      if (a < 1000) {
        v = a <= 0 ? 0 : (a < 50 ? Math.max(1, Math.round(a)) : Math.round(a / 5) * 5);
        if (v < 1000) return fmtNum(v) + ' ' + unit;
        a = v; // aufgerundet auf 1000 -> kg/l
      }
      var k = a / 1000;
      v = k < 2 ? Math.round(k / 0.05) * 0.05 : Math.round(k / 0.1) * 0.1;
      return fmtNum(v) + ' ' + big;
    }
    if (unit === 'Stk' || unit === 'Pck' || unit === 'Bund' || unit === 'Dose' || unit === 'Glas') {
      if (a <= 0) v = 0;
      else if (a < 3 - EPS) v = Math.max(0.5, Math.ceil(a * 2 - EPS) / 2);
      else v = Math.ceil(a - EPS);
      var s = halves(v);
      return unit === 'Stk' ? s : s + ' ' + unit;
    }
    if (unit === 'EL' || unit === 'TL') {
      v = a <= 0 ? 0 : Math.max(0.5, Math.ceil(a * 2 - EPS) / 2);
      return halves(v) + ' ' + unit;
    }
    if (unit === 'Prise') return String(a <= 0 ? 0 : Math.max(1, Math.round(a))) + ' Prise';
    return (fmtNum(a) + ' ' + (unit || '')).trim();
  }

  // ---------------------------------------------------------------- Datum / Öffnungszeiten
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function parseIso(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
    if (!m) throw new Error('Ungültiges Datum: ' + iso);
    return { y: +m[1], m: +m[2], d: +m[3] };
  }
  function utcMs(iso) { var p = parseIso(iso); return Date.UTC(p.y, p.m - 1, p.d); }
  function toIso(ms) { var d = new Date(ms); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function addDays(iso, n) { return toIso(utcMs(iso) + n * 86400000); }
  function diffDays(a, b) { return Math.round((utcMs(a) - utcMs(b)) / 86400000); } // a - b

  function easterMs(y) { // Gauß'sche Osterformel
    var a = y % 19, b = y % 4, c = y % 7, k = Math.floor(y / 100);
    var p = Math.floor((8 * k + 13) / 25), q = Math.floor(k / 4);
    var M = (15 - p + k - q) % 30, N = (4 + k - q) % 7;
    var d = (19 * a + M) % 30, e = (2 * b + 4 * c + 6 * d + N) % 7;
    if (d === 29 && e === 6) return Date.UTC(y, 3, 19);
    if (d === 28 && e === 6 && (11 * M + 11) % 30 < 19) return Date.UTC(y, 3, 18);
    return Date.UTC(y, 2, 22 + d + e);
  }
  var holidayCache = {};
  function holidays(y) {
    if (holidayCache[y]) return holidayCache[y];
    var e = easterMs(y), h = {};
    h[y + '-01-01'] = 'Neujahr';
    h[toIso(e - 2 * 86400000)] = 'Karfreitag';
    h[toIso(e + 1 * 86400000)] = 'Ostermontag';
    h[y + '-05-01'] = 'Tag der Arbeit';
    h[toIso(e + 39 * 86400000)] = 'Christi Himmelfahrt';
    h[toIso(e + 50 * 86400000)] = 'Pfingstmontag';
    h[y + '-10-03'] = 'Tag der Deutschen Einheit';
    h[y + '-12-25'] = '1. Weihnachtstag';
    h[y + '-12-26'] = '2. Weihnachtstag';
    return (holidayCache[y] = h);
  }
  var openCache = {};
  function isOpen(iso) {
    if (openCache[iso]) return openCache[iso];
    var p = parseIso(iso), r;
    var hol = holidays(p.y)[iso];
    var wd = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
    if (hol) r = { open: false, until: null, reason: hol };
    else if (wd === 0) r = { open: false, until: null, reason: 'Sonntag' };
    else if (p.m === 12 && p.d === 24) r = { open: true, until: '14:00', reason: 'Heiligabend, nur bis 14 Uhr' };
    else if (p.m === 12 && p.d === 31) r = { open: true, until: '14:00', reason: 'Silvester, nur bis 14 Uhr' };
    else r = { open: true, until: null, reason: 'geöffnet' };
    openCache[iso] = r;
    return { open: r.open, until: r.until, reason: r.reason };
  }
  var WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  var MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  function labelDay(iso) {
    var p = parseIso(iso);
    return WD[new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()] + ' ' + p.d + '. ' + MON[p.m - 1];
  }

  // ---------------------------------------------------------------- planTrips
  function planTrips(needs, opts) {
    opts = opts || {};
    var today = opts.today || null;
    var extra = {}; (opts.extraClosed || []).forEach(function (d) { extra[d] = true; });
    var preferFresh = opts.preferFreshness !== false;

    function dayInfo(d) { var o = isOpen(d); if (extra[d]) return { open: false, until: null, reason: 'geschlossen' }; return o; }

    // 1) Bedarfe kanonisieren; je (key, unit, Gericht, Tag) zusammenfassen
    var pantry = new Map();
    var reqMap = new Map();
    (needs || []).forEach(function (n) {
      canon(n.item, n.amount, n.unit, n.aisle).forEach(function (p) {
        if (p.pantry) {
          var pe = pantry.get(p.key);
          if (!pe) { pe = { name: p.name, from: [] }; pantry.set(p.key, pe); }
          if (!pe.from.some(function (f) { return f.dishId === n.dishId; })) pe.from.push({ dishId: n.dishId, dishName: n.dishName });
          return;
        }
        var k = [p.key, p.unit, n.dishId, n.needDate].join('|');
        var r = reqMap.get(k);
        if (!r) { r = { p: p, dishId: n.dishId, dishName: n.dishName, needDate: n.needDate, amount: 0, notes: new Set() }; reqMap.set(k, r); }
        r.amount = clean(r.amount + p.amount);
        if (p.note) r.notes.add(p.note);
      });
    });
    var reqs = Array.from(reqMap.values());

    // 2) Zeitfenster
    reqs.forEach(function (r) {
      var shelf = r.p.shelfDays;
      var unlimited = shelf >= 60 || r.p.storage === 'tk';
      var lo = addDays(r.needDate, -(unlimited ? 400 : shelf));
      if (today && lo < today) lo = today;
      var days = [];
      for (var d = lo; d <= r.needDate; d = addDays(d, 1)) {
        var o = dayInfo(d);
        if (!o.open) continue;
        if (d === r.needDate && o.until) continue; // am Kochtag nur bei ganztägig geöffnetem Laden
        days.push(d);
      }
      r.days = days;
      r.daySet = new Set(days);
    });

    // 3) Greedy Intervall-Stabbing
    var chosen = [];
    var withWin = reqs.filter(function (r) { return r.days.length; })
      .sort(function (a, b) { return a.days[a.days.length - 1] < b.days[b.days.length - 1] ? -1 : a.days[a.days.length - 1] > b.days[b.days.length - 1] ? 1 : 0; });
    withWin.forEach(function (r) {
      if (!chosen.some(function (c) { return r.daySet.has(c); })) chosen.push(r.days[r.days.length - 1]);
    });
    chosen.sort();

    // 4) Zuordnung
    var warnings = [], warnSeen = {};
    function warn(name, needDate, text) {
      var k = name + '|' + needDate + '|' + text; if (warnSeen[k]) return; warnSeen[k] = 1;
      warnings.push({ name: name, needDate: needDate, text: text });
    }
    reqs.forEach(function (r) {
      var name = r.p.name, shelf = r.p.shelfDays;
      if (r.days.length) {
        var cand = chosen.filter(function (c) { return r.daySet.has(c); });
        r.trip = preferFresh ? cand[cand.length - 1] : cand[0];
        var lead = diffDays(r.needDate, r.trip);
        if (shelf <= 3 && lead >= shelf && lead > 0) {
          warn(name, r.needDate, name + ': Einkauf am ' + labelDay(r.trip).replace(/^\S+ /, '') + ' wäre ' + lead + ' Tag' + (lead === 1 ? '' : 'e') + ' vor Gebrauch (' + labelDay(r.needDate).replace(/^\S+ /, '') + '), Haltbarkeit nur ca. ' + shelf + ' Tag' + (shelf === 1 ? '' : 'e') + ' – bitte bei Bedarf einfrieren oder vorbestellen.');
        }
        return;
      }
      // kein offenes Fenster -> früher einkaufen
      var t = null;
      for (var i = chosen.length - 1; i >= 0; i--) if (chosen[i] < r.needDate) { t = chosen[i]; break; }
      if (!t) {
        for (var d = addDays(r.needDate, -1), n = 0; n < 60; d = addDays(d, -1), n++) {
          if (today && d < today) break;
          if (dayInfo(d).open) { t = d; break; }
        }
        if (t) { chosen.push(t); chosen.sort(); }
      }
      if (!t && today) { // gar nichts davor möglich: erster offener Tag ab heute
        for (var d2 = today, m = 0; m < 60; d2 = addDays(d2, 1), m++) if (dayInfo(d2).open) { t = d2; break; }
        if (t) { chosen.push(t); chosen.sort(); }
      }
      r.trip = t;
      var msg = 'Kein Laden geöffnet im Zeitfenster für ' + name + ' am ' + labelDay(r.needDate) + ' (Haltbarkeit ca. ' + shelf + ' Tag' + (shelf === 1 ? '' : 'e') + ').';
      if (t) {
        var l2 = diffDays(r.needDate, t);
        msg += ' Einkauf deshalb schon am ' + labelDay(t) + ' (' + (l2 > 0 ? l2 + ' Tag' + (l2 === 1 ? '' : 'e') + ' vorher' : 'nicht mehr rechtzeitig') + ') – bitte einfrieren, vorbestellen oder frisch am Vortag beim Metzger/Bäcker holen.';
      } else msg += ' Kein möglicher Einkaufstag gefunden.';
      warn(name, r.needDate, msg);
    });

    // 5) Touren aufbauen
    var tripMap = new Map();
    reqs.forEach(function (r) {
      if (!r.trip) return;
      var tr = tripMap.get(r.trip);
      if (!tr) { tr = { date: r.trip, items: new Map(), forSet: new Set() }; tripMap.set(r.trip, tr); }
      tr.forSet.add(r.needDate);
      var k = r.p.key + '|' + r.p.unit;
      var it = tr.items.get(k);
      if (!it) {
        it = { key: r.p.key, name: r.p.name, aisle: r.p.aisle, amount: 0, unit: r.p.unit, note: '', from: [], urgent: r.p.shelfDays <= 2, _notes: new Set() };
        tr.items.set(k, it);
      }
      it.amount = clean(it.amount + r.amount);
      r.notes.forEach(function (x) { it._notes.add(x); });
      addFrom(it.from, r.dishId, r.dishName, r.amount, r.p.unit, { needDate: r.needDate });
    });
    var trips = Array.from(tripMap.values()).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).map(function (tr) {
      var o = isOpen(tr.date);
      var groups = AISLE_ORDER.map(function (a) {
        var items = Array.from(tr.items.values()).filter(function (i) { return i.aisle === a; });
        items.forEach(function (i) { i.note = joinNotes(i._notes); });
        items.sort(function (x, y) { return x.name.localeCompare(y.name, 'de') || x.unit.localeCompare(y.unit, 'de'); });
        return { aisle: a, items: items.map(function (i) { return { key: i.key, name: i.name, amount: i.amount, unit: i.unit, note: i.note, from: i.from, urgent: i.urgent }; }) };
      }).filter(function (g) { return g.items.length; });
      return { date: tr.date, label: labelDay(tr.date), until: o.until, forDates: Array.from(tr.forSet).sort(), groups: groups };
    });

    var pant = Array.from(pantry.values()).sort(function (a, b) { return a.name.localeCompare(b.name, 'de'); });
    warnings.sort(function (a, b) { return a.needDate < b.needDate ? -1 : a.needDate > b.needDate ? 1 : a.name.localeCompare(b.name, 'de'); });
    return { trips: trips, pantry: pant, warnings: warnings };
  }

  var Shop = {
    AISLE_ORDER: AISLE_ORDER,
    canon: canon,
    merge: merge,
    fmtQty: fmtQty,
    isOpen: isOpen,
    labelDay: labelDay,
    planTrips: planTrips
  };
  void UNITS;
  return Shop;
})();
if (typeof module !== 'undefined') module.exports = Shop;
