// Planer-Daten: Tags für alle Gerichte, Familien, Heuristik für eigene Ideen und Extras (Beilagen/Getränke).
// Klassisches Browser-Skript (ES2019), setzt genau ein Global: PlanData.
var PlanData = (function () {
  'use strict';

  // ---------------------------------------------------------------- A) Familien
  var FAMILIES = [
    'kartoffel', 'kaese', 'tomate', 'sahne', 'ei', 'apfel', 'birne', 'schoko', 'zimt', 'kohl',
    'kuerbis', 'speck', 'pilz', 'mais', 'orange', 'beeren', 'nuss', 'wein', 'zwiebel', 'teig',
    'vanille', 'schwein', 'rind', 'gefluegel', 'wild', 'wurst', 'fisch', 'pasta', 'brot', 'zitrus',
    'kirsche', 'honig',
    // Ergänzungen
    'schinken', 'spinat', 'mandel', 'marzipan', 'karamell', 'banane', 'mascarpone', 'gurke',
    'paprika', 'kokos', 'keks', 'joghurt', 'reis', 'bier', 'linse', 'karotte', 'fenchel', 'sellerie'
  ];

  var STARCHES = ['kartoffel', 'kloss', 'nudel', 'spaetzle', 'brot', 'teig', 'reis', 'keine'];
  var PROTEINS = ['schwein', 'rind', 'gefluegel', 'wild', 'wurst', 'fisch', 'ei', 'kaese', 'vegi', 'keins'];
  var ROLES = ['main', 'soup', 'starter', 'dessert', 'treat'];
  var DAYS = ['heiligabend', 'weihnachten', 'silvester', 'neujahr', 'werktag', 'egal'];
  var STYLES = {
    main: ['deftig', 'leicht', 'italienisch', 'party', 'braten', 'vegetarisch', 'fingerfood'],
    soup: ['cremig', 'klar', 'deftig', 'frisch', 'fingerfood'],
    dessert: ['fruchtig', 'cremig', 'schokoladig', 'warm-suess', 'eis', 'gebaeck', 'leicht', 'getraenk']
  };

  var DAYCODE = { H: 'heiligabend', W: 'weihnachten', S: 'silvester', N: 'neujahr', T: 'werktag', E: 'egal' };

  function mk(role, asMain, protein, meat, starch, weight, effort, festive, interactive, makeAheadDays,
              reheats, families, style, servedWarm, days, note) {
    return {
      role: role,
      asMain: asMain,
      protein: protein,
      meat: meat,
      starch: starch,
      weight: weight,
      effort: effort,
      festive: festive,
      interactive: interactive,
      makeAheadDays: makeAheadDays,
      reheats: reheats,
      families: families,
      style: style,
      servedWarm: servedWarm,
      bestFor: days.split('').map(function (c) { return DAYCODE[c]; }),
      note: note,
      light: role === 'main' && weight <= 2
    };
  }

  // Kürzel: T = true, F = false
  var T = true, F = false;

  // ---------------------------------------------------------------- B) TAGS
  var TAGS = {
    // ---- Hauptgerichte
    'ente-rotkohl-kloesse': mk('main', F, 'gefluegel', T, 'kloss', 5, 5, 5, F, 1, T,
      ['gefluegel', 'kohl', 'apfel', 'wein', 'zwiebel'], 'braten', T, 'WH',
      'Der festliche Klassiker für den großen Tag – der Rotkohl lässt sich einen Tag vorher kochen.'),
    'raclette': mk('main', F, 'kaese', T, 'kartoffel', 4, 2, 4, T, 0, F,
      ['kaese', 'kartoffel', 'schinken', 'wurst', 'zwiebel'], 'party', T, 'SHN',
      'Mitmach-Essen, wenig Küchenstress am Abend und alle sitzen lange gemütlich zusammen.'),
    'rinderrouladen': mk('main', F, 'rind', T, 'kloss', 5, 5, 5, F, 1, T,
      ['rind', 'speck', 'zwiebel', 'kohl', 'wein'], 'braten', T, 'WH',
      'Festlicher Schmorbraten, der am Folgetag aufgewärmt noch besser schmeckt.'),
    'wildgulasch': mk('main', F, 'wild', T, 'spaetzle', 4, 3, 4, F, 2, T,
      ['wild', 'wein', 'zwiebel', 'sahne'], 'deftig', T, 'WN',
      'Winterlicher Schmortopf, den man zwei Tage vorher kochen kann – er wird nur besser.'),
    'laugenstangen': mk('main', F, 'kaese', F, 'brot', 2, 1, 2, F, 0, F,
      ['brot', 'kaese', 'zwiebel'], 'fingerfood', T, 'TNS',
      'Fast ohne Kochen – ideal als Verschnaufpause nach schweren Festtagen.'),
    'burger': mk('main', F, 'rind', T, 'brot', 4, 2, 2, T, 0, F,
      ['rind', 'speck', 'kaese', 'brot', 'tomate'], 'party', T, 'SNT',
      'Mitmach-Essen: Jeder belegt seinen Burger selbst, das macht Stimmung am Tisch.'),
    'spiegeleier': mk('main', F, 'ei', F, 'brot', 2, 1, 1, F, 0, F,
      ['ei', 'brot'], 'leicht', T, 'TN',
      'Schnell, leicht und genau richtig für einen ruhigen Tag zwischen den Festessen.'),
    'nudelsalat': mk('main', F, 'wurst', T, 'nudel', 3, 1, 1, F, 1, F,
      ['pasta', 'wurst', 'ei', 'mais', 'gurke'], 'leicht', F, 'ST',
      'Wird am Vortag zubereitet und braucht am Tag selbst keine Küchenzeit.'),
    'kartoffelsalat-wuerstchen': mk('main', F, 'wurst', T, 'kartoffel', 3, 1, 3, F, 1, T,
      ['kartoffel', 'wurst', 'zwiebel', 'gurke'], 'deftig', T, 'HST',
      'Der unkomplizierte Heiligabend-Klassiker – wenig Aufwand, viel Familienstimmung.'),
    'flammkuchen': mk('main', F, 'schwein', T, 'teig', 3, 2, 3, T, 0, F,
      ['teig', 'speck', 'zwiebel', 'sahne', 'honig'], 'party', T, 'SNT',
      'Mitmach-Essen mit fertigem Teig: Jeder belegt, der Ofen erledigt den Rest.'),
    'pizza': mk('main', F, 'wurst', T, 'teig', 4, 3, 3, T, 1, F,
      ['teig', 'tomate', 'kaese', 'wurst', 'pilz'], 'party', T, 'SNT',
      'Mitmach-Essen, bei dem alle ihren Belag selbst wählen – der Teig geht vorab auf.'),
    'pommes-schnitzel': mk('main', F, 'schwein', T, 'kartoffel', 4, 2, 2, F, 0, F,
      ['schwein', 'kartoffel', 'ei', 'zitrus'], 'deftig', T, 'TN',
      'Beliebter Wunsch-Klassiker, der auch Kindern und Mäkelessern gefällt.'),
    'kaesespaetzle': mk('main', F, 'kaese', F, 'spaetzle', 5, 2, 2, F, 0, F,
      ['kaese', 'zwiebel', 'ei'], 'vegetarisch', T, 'WNT',
      'Herzhaftes vegetarisches Wohlfühlessen – ein frischer Salat gehört dazu.'),
    'kroketten-rotkohl': mk('main', F, 'vegi', F, 'kartoffel', 3, 1, 2, F, 0, T,
      ['kartoffel', 'kohl', 'apfel'], 'vegetarisch', T, 'TN',
      'Fleischloser, unkomplizierter Tag mit winterlichem Rotkohl.'),
    'schweinebraten': mk('main', F, 'schwein', T, 'kloss', 5, 3, 4, F, 1, T,
      ['schwein', 'kohl', 'zwiebel', 'bier'], 'braten', T, 'WN',
      'Deftiger Sonntagsbraten, der sich bequem im Ofen gart und am nächsten Tag noch schmeckt.'),
    'bratwuerste-kartoffelbrei': mk('main', F, 'wurst', T, 'kartoffel', 4, 1, 2, F, 0, F,
      ['wurst', 'kartoffel', 'zwiebel'], 'deftig', T, 'THN',
      'Schnelles Hausmannsessen mit wenig Aufwand für einen entspannten Abend.'),
    'lasagne': mk('main', F, 'rind', T, 'nudel', 5, 3, 3, F, 1, T,
      ['rind', 'pasta', 'tomate', 'kaese', 'wein'], 'italienisch', T, 'WNT',
      'Lässt sich einen Tag vorher schichten und wird am Festtag nur noch gebacken.'),
    'cordon-bleu': mk('main', F, 'schwein', T, 'keine', 4, 3, 3, F, 0, F,
      ['schwein', 'schinken', 'kaese', 'ei'], 'deftig', T, 'WNT',
      'Gefüllt und knusprig – etwas Besonderes, aber ohne langen Ofenbetrieb.'),
    'carbonara': mk('main', F, 'schwein', T, 'nudel', 4, 1, 2, F, 0, F,
      ['pasta', 'speck', 'ei', 'kaese', 'schwein'], 'italienisch', T, 'TNS',
      'In 30 Minuten fertig – perfekt, wenn die Küche mal Pause haben soll.'),

    // ---- Suppen / Vorspeisen
    'kuerbissuppe': mk('soup', F, 'vegi', F, 'keine', 2, 1, 3, F, 2, T,
      ['kuerbis', 'kartoffel', 'kokos', 'zwiebel'], 'cremig', T, 'HWE',
      'Wärmende, leichte Vorspeise, die sich vorkochen und einfrieren lässt.'),
    'kartoffelsuppe': mk('soup', T, 'wurst', T, 'kartoffel', 3, 1, 2, F, 2, T,
      ['kartoffel', 'wurst', 'sahne', 'zwiebel'], 'deftig', T, 'THN',
      'Sättigende Suppe mit Würstchen – als Vorspeise oder als leichtes Hauptgericht.'),
    'tomate-mozzarella': mk('starter', F, 'kaese', F, 'brot', 2, 1, 3, F, 1, T,
      ['tomate', 'kaese', 'sahne', 'zwiebel', 'brot'], 'cremig', T, 'HSE',
      'Frisch-fruchtige Tomatensuppe mit Mozzarella – eine leichte Vorspeise vor schweren Gängen.'),
    'blaetterteigschnecken': mk('starter', F, 'wurst', T, 'teig', 3, 2, 3, F, 1, F,
      ['teig', 'schinken', 'kaese', 'spinat'], 'fingerfood', T, 'SHW',
      'Fingerfood zum Empfang – lässt sich vorbereiten und kommt nur kurz in den Ofen.'),
    'maissuppe': mk('soup', F, 'vegi', F, 'keine', 2, 1, 2, F, 2, T,
      ['mais', 'kartoffel', 'sahne', 'zwiebel'], 'cremig', T, 'TNE',
      'Schnelle, milde Suppe, die sich gut vorkochen und aufwärmen lässt.'),

    // ---- Nachtische
    'obstsalat': mk('dessert', F, 'keins', F, 'keine', 1, 1, 2, F, 0, F,
      ['apfel', 'birne', 'orange', 'zitrus', 'honig'], 'fruchtig', F, 'E',
      'Frisch und leicht – nach einem schweren Hauptgericht genau richtig.'),
    'creme-brulee': mk('dessert', F, 'keins', F, 'keine', 3, 3, 5, F, 1, F,
      ['sahne', 'ei', 'vanille', 'karamell'], 'cremig', F, 'HWS',
      'Edler Klassiker, der am Vortag gebacken wird und nur noch karamellisiert werden muss.'),
    'zimtparfait': mk('dessert', F, 'keins', F, 'keine', 3, 2, 4, F, 2, F,
      ['zimt', 'sahne', 'ei', 'beeren', 'vanille'], 'eis', F, 'HWS',
      'Weihnachtlich gewürztes Eisparfait, das lange vorher im Gefrierfach reifen darf.'),
    'mohr-im-hemd': mk('dessert', F, 'keins', F, 'keine', 4, 3, 4, F, 0, F,
      ['schoko', 'ei', 'mandel', 'sahne'], 'schokoladig', T, 'WSN',
      'Warmer Schokoladentraum – ein Highlight nach einem leichten Hauptgang.'),
    'pudding': mk('dessert', F, 'keins', F, 'keine', 2, 1, 1, F, 1, F,
      ['vanille', 'schoko'], 'cremig', F, 'TE',
      'Schlichter, schneller Nachtisch für Tage ohne Festtagsstress.'),
    'sterneneis': mk('dessert', F, 'keins', F, 'keine', 3, 2, 4, F, 2, F,
      ['vanille', 'sahne', 'ei', 'beeren'], 'eis', F, 'HWS',
      'Selbstgemachtes Eis in Sternform, das komplett vorbereitet werden kann.'),
    'bratapfel': mk('dessert', F, 'keins', F, 'keine', 3, 2, 5, F, 0, T,
      ['apfel', 'marzipan', 'nuss', 'zimt', 'vanille'], 'warm-suess', T, 'HW',
      'Der Duft nach Weihnachten schlechthin – das Aroma wärmt nach einem leichten Hauptgang.'),
    'plaetzchen': mk('treat', F, 'keins', F, 'teig', 2, 3, 5, F, 3, F,
      ['teig', 'zitrus', 'vanille'], 'gebaeck', F, 'HWE',
      'Zum Naschen zwischendurch oder zum Kaffee – lässt sich Tage vorher backen.'),
    'goetterspeise': mk('dessert', F, 'keins', F, 'keine', 1, 1, 1, F, 1, F,
      ['vanille', 'sahne', 'kirsche'], 'fruchtig', F, 'TE',
      'Leicht, fruchtig und super einfach – ein Kinderliebling.'),
    'vanilleeis-himbeeren': mk('dessert', F, 'keins', F, 'keine', 2, 1, 2, F, 0, F,
      ['vanille', 'beeren', 'zitrus'], 'eis', F, 'E',
      'In 15 Minuten fertig und mit heißen Himbeeren schön fruchtig.'),
    'lebkuchen-tiramisu': mk('dessert', F, 'keins', F, 'keine', 3, 2, 5, F, 1, F,
      ['zimt', 'mascarpone', 'orange', 'ei', 'schoko'], 'cremig', F, 'HWS',
      'Weihnachtliche Tiramisu-Variante, die über Nacht durchzieht.'),
    'schokofondue': mk('dessert', F, 'keins', F, 'keine', 3, 1, 4, T, 0, F,
      ['schoko', 'sahne', 'beeren', 'banane'], 'schokoladig', T, 'SWN',
      'Mitmach-Nachtisch: Alle tunken Früchte in die Schokolade, das sorgt für Tafelspaß.'),
    'mousse-chocolat': mk('dessert', F, 'keins', F, 'keine', 3, 2, 4, F, 1, F,
      ['schoko', 'sahne', 'ei', 'beeren', 'vanille'], 'cremig', F, 'HWS',
      'Luftige weiße Mousse, die am Vortag fertig im Kühlschrank steht.'),
    'birnen-rotwein': mk('dessert', F, 'keins', F, 'keine', 2, 1, 4, F, 2, T,
      ['birne', 'wein', 'zimt', 'zitrus'], 'fruchtig', F, 'HW',
      'Fruchtig-winterlich und leicht – zieht gut durch, wenn man es vorab ansetzt.'),
    'rote-gruetze': mk('dessert', F, 'keins', F, 'keine', 2, 1, 2, F, 2, F,
      ['beeren', 'kirsche', 'vanille'], 'fruchtig', F, 'E',
      'Fruchtiger Klassiker, der gut zwei Tage vorher gekocht werden kann.'),
    'orangen-creme': mk('dessert', F, 'keins', F, 'keine', 2, 2, 3, F, 1, F,
      ['orange', 'sahne'], 'fruchtig', F, 'WNE',
      'Frisch-fruchtige Creme, die über Nacht fest wird.'),
    'bowle': mk('treat', F, 'keins', F, 'keine', 1, 1, 3, F, 1, F,
      ['wein', 'orange', 'apfel'], 'getraenk', F, 'S',
      'Festliches Getränk zum Anstoßen – mit Wein und Sekt, nicht für Kinder.'),
    'joghurt-honig-nuesse': mk('dessert', F, 'keins', F, 'keine', 1, 1, 2, F, 0, F,
      ['joghurt', 'honig', 'nuss', 'zimt'], 'leicht', F, 'E',
      'In zehn Minuten fertig und leicht – nach deftigem Essen ideal.'),
    'milchreis': mk('dessert', F, 'keins', F, 'reis', 3, 1, 2, F, 1, T,
      ['reis', 'vanille', 'zimt', 'kirsche'], 'warm-suess', T, 'TN',
      'Wärmender Wohlfühl-Nachtisch mit wenig Aufwand.'),
    'kaiserschmarrn': mk('dessert', F, 'keins', F, 'teig', 4, 3, 3, F, 0, F,
      ['ei', 'teig', 'apfel'], 'warm-suess', T, 'WNT',
      'Warmer Süßspeisen-Klassiker – am besten nach einer leichten Hauptmahlzeit.'),
    'dampfnudeln': mk('dessert', F, 'keins', F, 'teig', 4, 4, 3, F, 0, F,
      ['teig', 'vanille'], 'warm-suess', T, 'NW',
      'Üppiger Hefeteig-Nachtisch, wenn viel Zeit und ein leichtes Hauptgericht davor sind.'),
    'apfelcrumble': mk('dessert', F, 'keins', F, 'keine', 3, 2, 3, F, 1, T,
      ['apfel', 'zimt', 'vanille', 'zitrus'], 'warm-suess', T, 'HWN',
      'Warm, würzig und einfach – lässt sich vorbereiten und kurz vor dem Essen backen.'),
    'spekulatius-dessert': mk('dessert', F, 'keins', F, 'keine', 3, 1, 4, F, 1, F,
      ['keks', 'zimt', 'kirsche', 'mascarpone', 'sahne'], 'cremig', F, 'HW',
      'Weihnachtliches Schichtdessert ohne Backen, am Vortag vorzubereiten.'),
    'zimtschnecken': mk('dessert', F, 'keins', F, 'teig', 3, 4, 4, F, 1, F,
      ['teig', 'zimt'], 'gebaeck', T, 'WN',
      'Duftendes Hefegebäck – für Tage mit viel Zeit am Vormittag.'),
    'waffeln': mk('dessert', F, 'keins', F, 'teig', 3, 2, 2, T, 0, F,
      ['teig', 'kirsche', 'vanille', 'schoko', 'banane'], 'warm-suess', T, 'SNT',
      'Mitmach-Nachtisch: Jeder belegt seine Waffel nach Lust und Laune.')
  };

  // ---------------------------------------------------------------- C) guessTags
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .replace(/é|è|ê/g, 'e');
  }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  function guessTags(name, category) {
    var raw = typeof name === 'string' ? name : '';
    var n = norm(raw);
    var words = n.split(/[^a-z0-9]+/).filter(Boolean);
    function has(re) { return re.test(n); }
    function hasEis() {
      return words.some(function (w) {
        return (/^eis/.test(w) || /eis$/.test(w)) && !/reis$/.test(w) && !/^eisberg/.test(w) && w !== 'eisbein';
      });
    }

    var cat = String(category || '');
    var isSoupName = has(/suppe|eintopf|bruehe|consomme|bisque/);
    var isDessertName = has(/kuchen|torte|tarte|stollen|muffin|pudding|creme|mousse|tiramisu|panna ?cotta|dessert|nachtisch|schmarrn|waffel|crumble|strudel|gruetze|parfait|sorbet|kompott|brownie|cheesecake|obstsalat|fruchtsalat|plaetzchen|pralin|konfekt|bowle|punsch|kekse/) || hasEis();
    var role;
    if (cat === 'nachtisch' || cat === 'dessert') role = 'dessert';
    else if (cat === 'suppen' || cat === 'suppe') role = 'soup';
    else if (cat === 'mittag' || cat === 'main') role = 'main';
    else role = isSoupName ? 'soup' : (isDessertName ? 'dessert' : 'main');
    if (role === 'dessert' && has(/plaetzchen|pralin|konfekt|bowle|punsch|gluehwein|likoer|kekse\b|stollenkonfekt|marzipankartoffel/)) role = 'treat';

    var t = {
      role: role, asMain: false, protein: 'keins', meat: false, starch: 'keine',
      weight: 3, effort: 3, festive: 3, interactive: false, makeAheadDays: 0, reheats: false,
      families: [], style: role === 'main' ? 'deftig' : (role === 'soup' || role === 'starter' ? 'cremig' : 'cremig'),
      servedWarm: role === 'main' || role === 'soup', bestFor: ['egal'],
      note: 'Eigene Idee – Einordnung nach Stichwörtern geschätzt.', light: false
    };
    var fam = [];
    var days = null;
    var noted = false;
    function note(s) { if (!noted) { t.note = s; noted = true; } }
    function addF() { for (var i = 0; i < arguments.length; i++) fam.push(arguments[i]); }
    function set(p) { for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k)) t[k] = p[k]; }

    if (role === 'main' || role === 'soup' || role === 'starter') {
      // Protein / Fleisch
      if (has(/gans|ente\b|enten|entenbrust|pute|truthahn|huhn|haehnchen|hahn|poularde|geflue?gel/)) {
        var big = has(/gans|ente\b|enten|truthahn|pute\b/);
        set({ protein: 'gefluegel', meat: true, weight: big ? 5 : 3, effort: big ? 5 : 3, festive: big ? 5 : 3, style: big ? 'braten' : 'deftig', makeAheadDays: big ? 1 : 0, reheats: true });
        addF('gefluegel');
        days = ['heiligabend', 'weihnachten'];
        note(big ? 'Klassischer Festtagsbraten – aufwendig, aber ideal für den großen Tag.' : 'Geflügelgericht mit mittlerem Aufwand.');
      }
      if (has(/rouladen?\b|rinderbraten|sauerbraten|rinder|rind\b|steak|filet|tafelspitz|hackbraten|hackfleisch|bolognese|boeuf|burger/)) {
        set({ protein: 'rind', meat: true, weight: has(/roulade|sauerbraten|rinderbraten|tafelspitz/) ? 5 : 4, effort: has(/roulade|sauerbraten|rinderbraten/) ? 5 : 3, festive: has(/roulade|sauerbraten|rinderbraten|filet|tafelspitz|boeuf/) ? 5 : 3, style: has(/roulade|sauerbraten|rinderbraten|tafelspitz|boeuf|filet/) ? 'braten' : 'deftig', reheats: has(/roulade|sauerbraten|rinderbraten|bolognese|hackbraten/) });
        addF('rind');
        if (has(/roulade|sauerbraten|rinderbraten/)) { set({ makeAheadDays: 1 }); days = ['heiligabend', 'weihnachten']; }
        note('Herzhaftes Rindfleischgericht, das gut sättigt.');
      }
      if (has(/schwein|schnitzel|haxe|kassler|kasseler|rippchen|schaeufele|krustenbraten|cordon|eisbein|leberkaes|sauerkraut/) && !has(/ente\b|gans/)) {
        set({ protein: 'schwein', meat: true, weight: has(/haxe|schweinebraten|krustenbraten|eisbein/) ? 5 : 4, effort: has(/braten|haxe/) ? 3 : 2, festive: has(/braten|haxe|kassler|kasseler/) ? 4 : 2, style: has(/braten|haxe/) ? 'braten' : 'deftig', makeAheadDays: has(/braten|haxe/) ? 1 : 0, reheats: has(/braten|haxe|kassler|kasseler/) });
        addF('schwein');
        note('Deftiges Schweinefleisch-Gericht.');
      }
      if (has(/\w*braten\b/) && t.protein === 'keins' && !has(/kartoffel|bratkartoffel/)) {
        set({ protein: 'schwein', meat: true, weight: 5, effort: 4, festive: 4, style: 'braten', makeAheadDays: 1, reheats: true });
        addF('schwein');
        days = ['weihnachten', 'neujahr'];
        note('Klassischer Braten – wenig Handarbeit, aber lange Garzeit.');
      }
      if (has(/gulasch|ragout|geschnetzel|schmorbraten|bourguignon|gaisburger/)) {
        set({ weight: 4, effort: 3, festive: Math.max(t.festive, 3), style: 'deftig', makeAheadDays: 2, reheats: true });
        if (t.protein === 'keins') set({ protein: 'rind', meat: true });
        note('Schmorgericht, das man vorkochen kann und das aufgewärmt noch besser schmeckt.');
      }
      if (has(/wild|reh|hirsch|hase\b|wildschwein|fasan/)) {
        set({ protein: 'wild', meat: true, weight: 4, effort: Math.max(t.effort, 3), festive: 4, style: 'deftig', reheats: true });
        addF('wild');
        days = ['weihnachten', 'neujahr'];
        note('Winterliches Wildgericht, festlich und gut vorzubereiten.');
      }
      if (has(/wurst|wuerst|bockwurst|currywurst|bratwurst|wiener|frankfurter|leberkaese|salami|schinken|speck|bacon/) && t.protein === 'keins') {
        set({ protein: 'wurst', meat: true, weight: 3, effort: 2, festive: 2 });
        addF('wurst');
        note('Unkompliziertes Wurstgericht mit wenig Aufwand.');
      }
      if (has(/fisch|lachs|forelle|karpfen|kabeljau|zander|thunfisch|garnele|scampi|shrimp|dorade|seelachs|matjes|hering|meeresfruechte/)) {
        set({ protein: 'fisch', meat: true, weight: 3, effort: 3, festive: 4, style: 'leicht', starch: 'keine' });
        addF('fisch');
        days = ['heiligabend', 'silvester'];
        note('Leichtes, festliches Fischgericht – eine Abwechslung zu Fleisch.');
      }
      if (has(/kaese|mozzarella|gratin|ueberbacken|raclette/) && t.protein === 'keins') {
        set({ protein: 'kaese', meat: false, weight: 4 });
        addF('kaese');
      }
      if (has(/\bei\b|eier|omelett|rührei|ruehrei|spiegelei|eiersalat|quiche/) && t.protein === 'keins') {
        set({ protein: 'ei', meat: false, weight: 2, effort: 1, festive: 1 });
        addF('ei');
      }
      if (has(/vegetarisch|vegan|veggie|gemuese|linse|bohnen|kichererbse|tofu|falafel|pilz|champignon|ofengemuese/) && t.protein === 'keins') {
        set({ protein: 'vegi', meat: false });
      }
      if (has(/vegetarisch|vegan|veggie/)) { set({ meat: false, style: role === 'main' ? 'vegetarisch' : t.style }); if (t.protein !== 'kaese' && t.protein !== 'ei') t.protein = 'vegi'; }

      // Mitmach-Essen
      if (has(/fondue|raclette|hot ?pot|steinofen|tischgrill|teppanyaki|sushi|tacos?\b|wraps?\b|fajita|bao\b|flammkuchen|pizza|burger|do-it-yourself|buffet|grillplatte|bruschetta/)) {
        set({ interactive: true, style: 'party', effort: Math.min(t.effort, 2), festive: Math.max(t.festive, 3) });
        days = ['silvester', 'neujahr'];
        note('Mitmach-Essen, wenig Küchenstress am Abend.');
      }
      if (has(/fondue/)) {
        if (has(/chinoise|bourguignonne|fleisch|bruehe/)) { set({ protein: 'rind', meat: true, weight: 3, festive: 4, style: 'party' }); addF('rind'); }
        else if (has(/kaese|kaesefondue|schweizer/)) { set({ protein: 'kaese', meat: false, weight: 4, festive: 4, style: 'party' }); addF('kaese', 'wein'); }
        days = ['silvester', 'heiligabend'];
        note('Fondue ist Tafelspaß pur und braucht kaum Küchenarbeit am Abend.');
      }
      if (has(/raclette/)) { set({ protein: 'kaese', meat: true, starch: 'kartoffel', festive: 4, weight: 4 }); addF('kaese', 'kartoffel'); }
      if (has(/pizza/)) { set({ protein: t.protein === 'keins' ? 'kaese' : t.protein, starch: 'teig', weight: 4, style: 'party' }); addF('teig', 'tomate', 'kaese'); }
      if (has(/flammkuchen/)) { set({ starch: 'teig', weight: 3 }); addF('teig', 'zwiebel', 'sahne'); }
      if (has(/burger/)) { set({ protein: 'rind', meat: true, starch: 'brot', weight: 4 }); addF('rind', 'brot'); }

      // Beilagen / Sättigung
      if (has(/nudel|pasta|spaghetti|lasagne|tortellini|ravioli|penne|tagliatelle|maccaroni|makkaroni|rigatoni|fusilli|cannelloni/)) {
        set({ starch: 'nudel', style: 'italienisch', weight: has(/lasagne|cannelloni|ueberbacken/) ? 5 : 4 });
        if (has(/lasagne|cannelloni/)) set({ makeAheadDays: 1, reheats: true, effort: 3 });
        addF('pasta');
      }
      if (has(/risotto|reis\b|curry|paella/)) { set({ starch: 'reis' }); addF('reis'); }
      if (has(/kartoffel|pommes|kroketten|puere|pueree|puree|gratin|roesti|roeschti|rosmarinkartoffeln|salzkartoffel/)) {
        if (t.starch === 'keine' || t.starch === 'brot') set({ starch: 'kartoffel' });
        addF('kartoffel');
        if (has(/pommes|kroketten|roesti/)) t.weight = Math.max(t.weight, 3);
      }
      if (has(/kloss|kloesse|knoedel|semmelknoedel|serviettenknoedel/)) { set({ starch: 'kloss', weight: Math.max(t.weight, 4) }); }
      if (has(/spaetzle|knoepfle/)) { set({ starch: 'spaetzle', weight: Math.max(t.weight, 4) }); addF('teig', 'ei'); }
      if (has(/brot|toast|baguette|broetchen|brezel|laugen|stulle|schnittchen|bruschetta|sandwich|ciabatta/) && t.starch === 'keine') { set({ starch: 'brot' }); addF('brot'); }
      if (has(/teig|strudel|maultasche|quiche|blaetterteig|pastete|teigtasche/) && t.starch === 'keine') { set({ starch: 'teig' }); addF('teig'); }

      // Salate & Leichtes
      if (has(/salat/) && !has(/kartoffelsalat|nudelsalat|wurstsalat/)) {
        set({ weight: Math.min(t.weight, 2), effort: Math.min(t.effort, 2), festive: Math.min(t.festive, 2), style: 'leicht', servedWarm: false });
        note('Leichte, frische Option für einen ruhigen Tag.');
      }
      if (has(/kartoffelsalat|nudelsalat|wurstsalat/)) { set({ servedWarm: false, effort: 1, makeAheadDays: 1, reheats: true }); }
      if (has(/auflauf|gratin|ueberbacken/)) { set({ weight: Math.max(t.weight, 4), reheats: true, makeAheadDays: 1 }); }

      // Familien nach Zutaten
      if (has(/tomate|tomaten|bolognese|pizza|lasagne/)) addF('tomate');
      if (has(/kuerbis|hokkaido/)) { addF('kuerbis'); }
      if (has(/pilz|champignon|steinpilz|pfifferling/)) addF('pilz');
      if (has(/speck|bacon|carbonara|schinken/)) addF(has(/schinken/) ? 'schinken' : 'speck');
      if (has(/kohl|sauerkraut|blaukraut|rotkraut|wirsing|rosenkohl/)) addF('kohl');
      if (has(/zwiebel/)) addF('zwiebel');
      if (has(/mais\b|maissuppe/)) addF('mais');
      if (has(/sahne|rahm|cremig|carbonara/)) addF('sahne');
      if (has(/apfel/)) addF('apfel');
      if (has(/linsen/)) addF('linse');
      if (has(/spinat/)) addF('spinat');
      if (has(/kaese|mozzarella|gouda|parmesan|emmentaler|feta/) && fam.indexOf('kaese') < 0) addF('kaese');
      if (has(/wein\b|rotwein|weissweinsauce/)) addF('wein');
      if (has(/kartoffel/) && fam.indexOf('kartoffel') < 0) addF('kartoffel');
      if (has(/\bei\b|eier/) && fam.indexOf('ei') < 0) addF('ei');

      // Suppe
      if (isSoupName || role === 'soup') {
        if (role === 'main') {
          set({ weight: Math.max(t.weight, 3), style: 'deftig', asMain: true });
        } else {
          set({ weight: Math.min(t.weight, 3), effort: Math.min(t.effort, 2), makeAheadDays: Math.max(t.makeAheadDays, 2), reheats: true, servedWarm: true });
          if (has(/klar|bruehe|consomme|hochzeitssuppe|nudelsuppe|rinderbruehe/)) set({ style: 'klar', weight: 1, festive: Math.max(t.festive, 3) });
          else if (has(/eintopf|linsen|erbsen|gulasch|graupen|kartoffel|bohnen|wurst|speck|mit /)) set({ style: 'deftig', asMain: has(/eintopf|linsen|erbsen|gulasch|graupen|bohnen|wurst|speck/), weight: 3 });
          else if (has(/gazpacho|kalt|frisch/)) set({ style: 'frisch', servedWarm: false, weight: 1 });
          else set({ style: 'cremig', weight: 2 });
          if (has(/kuerbis|tomate|mais|karotten|moehren|broccoli|brokkoli|spargel|champignon|pilz|erbsen|zucchini/)) { set({ style: 'cremig' }); if (t.protein === 'keins') t.protein = 'vegi'; }
          if (has(/linsen/)) { set({ protein: t.protein === 'keins' ? 'vegi' : t.protein, weight: 3 }); }
        }
        note(t.asMain ? 'Sättigende Suppe – auch als leichtes Hauptgericht tauglich, lässt sich vorkochen.' : 'Leichte Vorspeise, die sich gut vorkochen lässt.');
      }
      if (role === 'soup' && t.protein === 'keins' && !t.meat) t.protein = 'vegi';
      if (role === 'soup' && fam.length === 0) fam.push('zwiebel');
    } else {
      // Nachtisch / Naschen
      set({ protein: 'keins', meat: false, starch: 'keine', servedWarm: false, weight: 3, style: 'cremig' });
      if (has(/schoko|kakao|brownie|mohr|nougat|trueffel/)) { set({ style: 'schokoladig', weight: 4 }); addF('schoko'); }
      if (has(/obst|frucht|beere|himbeer|erdbeer|kirsch|gruetze|orange|mandarin|zitron|zitrus|birne|pflaume|kompott|mango|ananas|granatapfel|sorbet/)) {
        set({ style: 'fruchtig', weight: 2 });
        if (has(/orange|mandarin|clementine/)) addF('orange');
        if (has(/zitron|zitrus|limette/)) addF('zitrus');
        if (has(/beere|himbeer|erdbeer|gruetze|heidelbeer|johannisbeer/)) addF('beeren');
        if (has(/kirsch/)) addF('kirsche');
        if (has(/birne/)) addF('birne');
      }
      if (has(/pudding|creme|mousse|tiramisu|panna ?cotta|quark|mascarpone|sahne|parfait|joghurt|joghurt|flan/)) {
        set({ style: 'cremig' });
        if (has(/tiramisu|mascarpone/)) { set({ festive: 4, makeAheadDays: 1 }); addF('mascarpone'); }
        if (has(/mousse|panna ?cotta|creme|parfait|tiramisu/)) set({ makeAheadDays: Math.max(t.makeAheadDays, 1) });
        if (has(/pudding/)) set({ weight: 2, festive: 1, effort: 1 });
        if (has(/joghurt/)) { set({ weight: 1, style: 'leicht', effort: 1 }); addF('joghurt'); }
        if (has(/creme|mousse|panna|sahne|parfait|tiramisu/)) addF('sahne');
        if (has(/brulee/)) { set({ festive: 5 }); addF('ei', 'karamell'); }
      }
      if (hasEis()) { set({ style: 'eis', weight: 2, makeAheadDays: 1 }); }
      if (has(/parfait|eiscreme|sterneneis/)) set({ makeAheadDays: 2, festive: 4 });
      if (has(/kuchen|torte|tarte|stollen|gebaeck|muffin|plaetzchen|cookie|kekse|strudel|brownie|cheesecake|tarte/)) {
        set({ style: 'gebaeck', effort: 4, makeAheadDays: has(/stollen|plaetzchen|kekse|cookie/) ? 3 : 1, starch: 'teig' });
        addF('teig');
      }
      if (has(/schmarrn|waffel|pfannkuchen|palatschinken|crepe|dampfnudel|auflauf|milchreis|griess|crumble|bratapfel|strudel|germknoedel|apfelkuechle|kaiser/)) {
        set({ style: 'warm-suess', servedWarm: true, weight: 4 });
        if (has(/milchreis/)) { set({ starch: 'reis', weight: 3, effort: 1 }); addF('reis'); }
        if (has(/crumble|bratapfel/)) set({ weight: 3 });
        if (has(/schmarrn|waffel|pfannkuchen|palatschinken|crepe|dampfnudel|germknoedel/)) set({ starch: 'teig' });
      }
      if (has(/fondue/)) { set({ interactive: true, style: 'schokoladig', servedWarm: true, festive: 4, effort: 1 }); addF('schoko'); }
      if (has(/waffel/)) set({ interactive: true });
      if (has(/apfel|bratapfel/)) addF('apfel');
      if (has(/zimt|spekulatius|lebkuchen/)) addF('zimt');
      if (has(/vanille/)) addF('vanille');
      if (has(/nuss|nuesse|mandel|haselnuss|walnuss|pistazie|marzipan/)) addF(has(/marzipan/) ? 'marzipan' : 'nuss');
      if (has(/honig/)) addF('honig');
      if (has(/wein|rotwein|sekt|gluehwein|likoer/)) addF('wein');
      if (has(/karamell|caramel/)) addF('karamell');
      if (has(/banane/)) addF('banane');
      if (has(/apfel/) && has(/kuchen|torte|strudel|crumble/)) { /* Apfel bereits eingetragen */ }
      if (role === 'treat') {
        set({ weight: 1, style: has(/bowle|punsch|gluehwein|likoer/) ? 'getraenk' : 'gebaeck', effort: has(/bowle|punsch/) ? 1 : 3, makeAheadDays: has(/bowle|punsch/) ? 1 : 3, festive: Math.max(t.festive, 4) });
        note('Zum Naschen oder Anstoßen zwischendurch, nicht als Nachtisch eingeplant.');
      } else {
        var lead = { fruchtig: 'Fruchtig und frisch nach einem schweren Hauptgericht.', cremig: 'Cremiger Abschluss, der sich vorbereiten lässt.', schokoladig: 'Schokoladiger Abschluss für Naschkatzen.', 'warm-suess': 'Warmer Süßspeisen-Nachtisch – am besten nach einem leichten Hauptgang.', eis: 'Eisdessert, das vorab zubereitet werden kann.', gebaeck: 'Gebäck, das zum Kaffee oder als Abschluss schmeckt.', leicht: 'Leichter, schneller Abschluss.' };
        note(lead[t.style] || t.note);
      }
    }

    // gemeinsame Nachbearbeitung
    var seen = {};
    t.families = fam.filter(function (f) {
      if (FAMILIES.indexOf(f) < 0 || seen[f]) return false;
      seen[f] = true; return true;
    }).slice(0, 5);
    if (days) t.bestFor = days.concat(['egal']).filter(function (d, i, a) { return a.indexOf(d) === i; }).slice(0, 3);

    t.weight = clamp(Math.round(t.weight), 1, 5);
    t.effort = clamp(Math.round(t.effort), 1, 5);
    t.festive = clamp(Math.round(t.festive), 1, 5);
    t.makeAheadDays = clamp(Math.round(t.makeAheadDays), 0, 3);
    if (t.protein === 'keins' || t.protein === 'ei' || t.protein === 'kaese' || t.protein === 'vegi') {
      if (!(t.protein === 'kaese' && has(/raclette/))) t.meat = false;
    }
    if (t.meat && ['schwein', 'rind', 'gefluegel', 'wild', 'wurst', 'fisch', 'kaese'].indexOf(t.protein) < 0) t.protein = 'wurst';
    if (STYLES[role === 'treat' ? 'dessert' : (role === 'starter' ? 'soup' : role)].indexOf(t.style) < 0) {
      t.style = role === 'main' ? 'deftig' : 'cremig';
    }
    t.light = t.role === 'main' && t.weight <= 2;
    if (t.role === 'main' && t.asMain) t.asMain = false;
    return t;
  }

  // ---------------------------------------------------------------- D) EXTRAS
  function ing(item, amount, unit, aisle) { return { item: item, amount: amount, unit: unit, aisle: aisle }; }
  var OG = 'Obst & Gemüse', MI = 'Milch & Eier', GE = 'Gewürze & Öle', TR = 'Trockenwaren', BA = 'Backwaren',
      FL = 'Fleisch & Fisch', GT = 'Getränke', SO = 'Sonstiges';

  var EXTRAS = [
    {
      id: 'x-feldsalat-birne-walnuss', name: 'Feldsalat mit Birne und Walnüssen', emoji: '🥗', category: 'extra', kind: 'salat',
      blurb: 'Nussiger Feldsalat mit saftigen Birnenspalten, knackigen Walnüssen und leichtem Honig-Dressing.',
      time_min: 15, difficulty: 1, vegetarian: true, colors: ['#4f7a3a', '#d9a441'],
      ingredients: [ing('Feldsalat', 200, 'g', OG), ing('Birnen', 2, 'Stk', OG), ing('Walnüsse', 60, 'g', TR), ing('Zitrone', 1, 'Stk', OG),
        ing('Olivenöl', 4, 'EL', GE), ing('Honig', 1, 'EL', SO), ing('Senf', 1, 'TL', SO), ing('Salz', 1, 'Prise', GE), ing('Pfeffer', 1, 'Prise', GE)],
      steps: ['Feldsalat verlesen, gründlich waschen und gut trocken schleudern.', 'Birnen vierteln, entkernen und in dünne Spalten schneiden; mit etwas Zitronensaft beträufeln.',
        'Walnüsse grob hacken und in einer trockenen Pfanne kurz anrösten.', 'Zitronensaft, Olivenöl, Honig, Senf, Salz und Pfeffer zu einem Dressing verrühren.', 'Salat mit Birnen und Nüssen anrichten und erst kurz vor dem Servieren mit dem Dressing mischen.'],
      fit: { weightMin: 3, weightMax: 5, styles: ['braten', 'deftig', 'italienisch'], needsNoFamilies: ['birne', 'nuss'] },
      why: 'Frische Säure und knackige Nüsse schneiden die Fettigkeit eines schweren Hauptgerichts.'
    },
    {
      id: 'x-gemischter-salat-honigsenf', name: 'Gemischter Salat mit Honig-Senf-Dressing', emoji: '🥬', category: 'extra', kind: 'salat',
      blurb: 'Bunter Blattsalat mit Tomaten, Möhren und Gurke im süß-scharfen Honig-Senf-Dressing.',
      time_min: 15, difficulty: 1, vegetarian: true, colors: ['#6aa84f', '#e8a33d'],
      ingredients: [ing('Blattsalat gemischt', 250, 'g', OG), ing('Cherrytomaten', 200, 'g', OG), ing('Möhren', 2, 'Stk', OG), ing('Gurke', 0.5, 'Stk', OG),
        ing('Zwiebeln', 1, 'Stk', OG), ing('Olivenöl', 4, 'EL', GE), ing('Essig', 2, 'EL', GE), ing('Honig', 1, 'EL', SO), ing('Senf', 1, 'EL', SO), ing('Salz', 1, 'Prise', GE), ing('Pfeffer', 1, 'Prise', GE)],
      steps: ['Salatblätter waschen, trocken schleudern und in mundgerechte Stücke zupfen.', 'Tomaten halbieren, Möhren raspeln und Gurke in Scheiben schneiden.', 'Zwiebel fein würfeln.',
        'Öl, Essig, Honig, Senf, Salz und Pfeffer mit der Zwiebel zu einem Dressing verrühren.', 'Alles kurz vor dem Servieren vermengen.'],
      fit: { weightMin: 2, weightMax: 5, avoidWith: ['pommes-schnitzel', 'kaesespaetzle', 'burger', 'nudelsalat', 'kartoffelsalat-wuerstchen'] },
      why: 'Ein frischer, einfacher Begleiter, der zu fast jedem Hauptgericht passt.'
    },
    {
      id: 'x-gurken-dill-salat', name: 'Gurken-Dill-Salat', emoji: '🥒', category: 'extra', kind: 'salat',
      blurb: 'Knackiger Gurkensalat mit Dill, Joghurt und einem Hauch Zitrone.',
      time_min: 15, difficulty: 1, vegetarian: true, colors: ['#5c9a4a', '#cfe3b4'],
      ingredients: [ing('Gurke', 2, 'Stk', OG), ing('Dill', 1, 'Bund', OG), ing('Joghurt', 150, 'g', MI), ing('Zitrone', 1, 'Stk', OG),
        ing('Zwiebeln', 1, 'Stk', OG), ing('Zucker', 1, 'TL', TR), ing('Salz', 1, 'TL', GE), ing('Pfeffer', 1, 'Prise', GE)],
      steps: ['Gurken waschen und in dünne Scheiben hobeln, mit Salz bestreuen und 10 Minuten ziehen lassen.', 'Überschüssiges Wasser abgießen oder ausdrücken.', 'Dill hacken, Zwiebel fein würfeln.',
        'Joghurt mit Zitronensaft, Zucker, Dill und Zwiebel verrühren und über die Gurken geben.', 'Mit Pfeffer abschmecken und kühl servieren.'],
      fit: { weightMin: 3, weightMax: 5, starches: ['kartoffel', 'kloss', 'nudel'], proteins: ['schwein', 'wurst', 'fisch', 'gefluegel'], needsNoFamilies: ['gurke'], avoidWith: ['pommes-schnitzel'] },
      why: 'Kühle, frische Gurke bringt Leichtigkeit zu panierten und deftigen Gerichten.'
    },
    {
      id: 'x-waldorfsalat', name: 'Waldorfsalat', emoji: '🍏', category: 'extra', kind: 'salat',
      blurb: 'Klassiker aus Sellerie, Äpfeln und Walnüssen in cremigem Joghurt-Mayo-Dressing.',
      time_min: 20, difficulty: 1, vegetarian: true, colors: ['#b5c96a', '#f2e9c9'],
      ingredients: [ing('Sellerie', 300, 'g', OG), ing('Äpfel', 2, 'Stk', OG), ing('Walnüsse', 60, 'g', TR), ing('Mayonnaise', 3, 'EL', SO),
        ing('Joghurt', 100, 'g', MI), ing('Zitrone', 1, 'Stk', OG), ing('Zucker', 1, 'TL', TR), ing('Salz', 1, 'Prise', GE), ing('Pfeffer', 1, 'Prise', GE)],
      steps: ['Sellerie schälen und fein raspeln oder in dünne Streifen schneiden; sofort mit Zitronensaft mischen.', 'Äpfel entkernen, in Stifte schneiden und unterheben.', 'Walnüsse grob hacken.',
        'Mayonnaise, Joghurt, Zucker, Salz und Pfeffer verrühren und mit dem Salat vermengen.', 'Mindestens 30 Minuten durchziehen lassen und mit Nüssen bestreuen.'],
      fit: { weightMin: 3, weightMax: 5, proteins: ['schwein', 'gefluegel', 'wild', 'wurst', 'kaese'], needsNoFamilies: ['apfel', 'nuss', 'sellerie'] },
      why: 'Süß-säuerlich und cremig – ein klassischer Partner für Fleischgerichte und Käse.'
    },
    {
      id: 'x-karotten-orangen-salat', name: 'Karotten-Orangen-Salat', emoji: '🥕', category: 'extra', kind: 'salat',
      blurb: 'Fruchtig-frischer Rohkostsalat aus geraspelten Möhren und Orangen mit etwas Zimt.',
      time_min: 15, difficulty: 1, vegetarian: true, colors: ['#e8832a', '#f6c35b'],
      ingredients: [ing('Möhren', 500, 'g', OG), ing('Orangen', 2, 'Stk', OG), ing('Zitrone', 1, 'Stk', OG), ing('Olivenöl', 2, 'EL', GE),
        ing('Honig', 1, 'EL', SO), ing('Zimt', 1, 'Prise', GE), ing('Petersilie', 0.5, 'Bund', OG), ing('Salz', 1, 'Prise', GE)],
      steps: ['Möhren schälen und fein raspeln.', 'Orangen filetieren, dabei den Saft auffangen.', 'Orangensaft, Zitronensaft, Öl, Honig, Zimt und Salz verrühren.',
        'Möhren und Orangenfilets mit dem Dressing mischen.', 'Kurz durchziehen lassen und mit gehackter Petersilie bestreuen.'],
      fit: { weightMin: 2, weightMax: 4, proteins: ['fisch', 'gefluegel', 'ei', 'kaese', 'vegi'], needsNoFamilies: ['orange', 'karotte'], avoidWith: ['cordon-bleu', 'kroketten-rotkohl'] },
      why: 'Fruchtige Frische ohne Schwere – passt zu mildem Fleisch, Fisch und Käse.'
    },
    {
      id: 'x-tomaten-rucola-parmesan', name: 'Tomaten-Rucola-Salat mit Parmesan', emoji: '🍅', category: 'extra', kind: 'salat',
      blurb: 'Herber Rucola, aromatische Tomaten und Parmesanspäne mit Balsamico-Dressing.',
      time_min: 15, difficulty: 1, vegetarian: true, colors: ['#c0392b', '#6a994e'],
      ingredients: [ing('Rucola', 100, 'g', OG), ing('Cherrytomaten', 300, 'g', OG), ing('Parmesan', 60, 'g', MI), ing('Pinienkerne', 30, 'g', TR),
        ing('Olivenöl', 4, 'EL', GE), ing('Balsamico', 2, 'EL', GE), ing('Honig', 1, 'TL', SO), ing('Salz', 1, 'Prise', GE), ing('Pfeffer', 1, 'Prise', GE)],
      steps: ['Rucola waschen und trocken schleudern, Tomaten halbieren.', 'Pinienkerne ohne Fett goldbraun anrösten.', 'Balsamico, Öl, Honig, Salz und Pfeffer zu einem Dressing verrühren.',
        'Parmesan mit dem Sparschäler in Späne hobeln.', 'Alles locker anrichten und erst am Tisch mit dem Dressing mischen.'],
      fit: { weightMin: 3, weightMax: 5, styles: ['deftig', 'braten', 'italienisch'], needsNoFamilies: ['tomate'] },
      why: 'Die herbe Frische von Rucola und Tomate hält schwere, sättigende Gerichte im Gleichgewicht.'
    },
    {
      id: 'x-krautsalat', name: 'Krautsalat (Coleslaw)', emoji: '🥬', category: 'extra', kind: 'salat',
      blurb: 'Knackiger Weißkohl mit Möhren in cremig-säuerlichem Dressing, gut vorzubereiten.',
      time_min: 20, difficulty: 1, vegetarian: true, colors: ['#9bbf7a', '#f3ecd2'],
      ingredients: [ing('Weißkohl', 600, 'g', OG), ing('Möhren', 2, 'Stk', OG), ing('Mayonnaise', 4, 'EL', SO), ing('Joghurt', 150, 'g', MI),
        ing('Essig', 3, 'EL', GE), ing('Zucker', 1, 'EL', TR), ing('Senf', 1, 'TL', SO), ing('Salz', 1, 'TL', GE), ing('Pfeffer', 1, 'Prise', GE)],
      steps: ['Weißkohl fein hobeln und mit Salz und Zucker kräftig durchkneten.', 'Möhren raspeln und untermischen.', 'Mayonnaise, Joghurt, Essig und Senf zu einem Dressing verrühren.',
        'Dressing unter den Kohl mischen und abschmecken.', 'Mindestens eine Stunde, besser über Nacht, durchziehen lassen.'],
      fit: { weightMin: 3, weightMax: 5, proteins: ['rind', 'schwein', 'wurst', 'gefluegel'], styles: ['party', 'deftig'], needsNoFamilies: ['kohl'] },
      why: 'Die kühle, knackige Frische passt perfekt zu Burger, Würstchen und Paniertem – und lässt sich vorbereiten.'
    },
    {
      id: 'x-chicoree-orangen-salat', name: 'Chicorée-Orangen-Salat', emoji: '🍊', category: 'extra', kind: 'salat',
      blurb: 'Leicht bittere Chicorée-Blätter mit süßen Orangenfilets und einem Honig-Zitronen-Dressing.',
      time_min: 15, difficulty: 1, vegetarian: true, colors: ['#e2a93b', '#f1e6b2'],
      ingredients: [ing('Chicorée', 3, 'Stk', OG), ing('Orangen', 2, 'Stk', OG), ing('Walnüsse', 40, 'g', TR), ing('Zitrone', 1, 'Stk', OG),
        ing('Olivenöl', 3, 'EL', GE), ing('Honig', 1, 'EL', SO), ing('Senf', 1, 'TL', SO), ing('Salz', 1, 'Prise', GE), ing('Pfeffer', 1, 'Prise', GE)],
      steps: ['Chicorée putzen, den bitteren Strunk keilförmig herausschneiden und in Streifen schneiden.', 'Orangen filetieren und den Saft auffangen.', 'Orangensaft, Zitronensaft, Öl, Honig, Senf, Salz und Pfeffer verrühren.',
        'Chicorée und Orangenfilets mit dem Dressing mischen.', 'Mit gehackten Walnüssen bestreuen.'],
      fit: { weightMin: 3, weightMax: 5, proteins: ['gefluegel', 'schwein', 'wild', 'rind'], styles: ['braten', 'deftig'], needsNoFamilies: ['orange'] },
      why: 'Bittere und fruchtige Noten wirken wie ein Gegengewicht zu fettigem Braten.'
    },
    {
      id: 'x-rotkohl-rohkost-apfel', name: 'Rotkohl-Rohkost mit Apfel', emoji: '🥗', category: 'extra', kind: 'salat',
      blurb: 'Fein gehobelter Rotkohl mit Apfel und Orangensaft, mariniert statt gekocht.',
      time_min: 20, difficulty: 1, vegetarian: true, colors: ['#8e3a7a', '#d9b3c9'],
      ingredients: [ing('Rotkohl', 400, 'g', OG), ing('Äpfel', 2, 'Stk', OG), ing('Orangen', 1, 'Stk', OG), ing('Walnüsse', 40, 'g', TR),
        ing('Olivenöl', 3, 'EL', GE), ing('Essig', 2, 'EL', GE), ing('Honig', 1, 'EL', SO), ing('Salz', 1, 'TL', GE), ing('Pfeffer', 1, 'Prise', GE)],
      steps: ['Rotkohl sehr fein hobeln, mit Salz und Essig kräftig durchkneten.', 'Äpfel entkernen, in feine Stifte schneiden und untermischen.', 'Orangensaft, Öl, Honig und Pfeffer verrühren und unterheben.',
        'Mindestens 30 Minuten ziehen lassen.', 'Mit gehackten Walnüssen servieren.'],
      fit: { weightMin: 3, weightMax: 5, proteins: ['kaese', 'schwein', 'wurst', 'ei'], needsNoFamilies: ['kohl'] },
      why: 'Rohkost-Frische und fruchtige Säure bringen Leichtigkeit zu Käse- und Fleischgerichten.'
    },
    {
      id: 'x-antipasti-platte', name: 'Antipasti-Platte', emoji: '🫒', category: 'extra', kind: 'snack',
      blurb: 'Bunte Platte mit mariniertem Gemüse, Oliven, Schinken und Frischkäse zum Knabbern.',
      time_min: 20, difficulty: 1, vegetarian: false, colors: ['#9c3b2e', '#6b7a32'],
      ingredients: [ing('Antipasti-Gemüse (Glas)', 400, 'g', SO), ing('Oliven', 150, 'g', SO), ing('Cherrytomaten', 200, 'g', OG), ing('Mozzarella', 250, 'g', MI),
        ing('Rohschinken', 150, 'g', FL), ing('Baguette', 1, 'Stk', BA), ing('Olivenöl', 3, 'EL', GE), ing('Basilikum', 1, 'Bund', OG), ing('Pfeffer', 1, 'Prise', GE)],
      steps: ['Antipasti-Gemüse und Oliven abtropfen lassen und auf einer großen Platte verteilen.', 'Mozzarella und Tomaten halbieren, mit Basilikum und Olivenöl beträufeln.', 'Rohschinken locker auffächern.',
        'Baguette in Scheiben schneiden, ggf. kurz anrösten.', 'Mit frisch gemahlenem Pfeffer bestreuen und zum Teilen auf den Tisch stellen.'],
      fit: { weightMin: 1, weightMax: 3, styles: ['leicht', 'party', 'fingerfood', 'vegetarisch'], avoidWith: ['pizza', 'lasagne', 'carbonara'] },
      why: 'Zum Knabbern vorweg oder als lockeres Abendessen, wenn das Hauptgericht leicht ausfällt.'
    },
    {
      id: 'x-kaese-obst-platte', name: 'Käse- und Obstplatte', emoji: '🧀', category: 'extra', kind: 'snack',
      blurb: 'Gemischte Käsesorten mit Trauben, Birnen, Nüssen und Feigensenf.',
      time_min: 15, difficulty: 1, vegetarian: true, colors: ['#e0b04b', '#7d4f8a'],
      ingredients: [ing('Käse gemischt (Camembert, Gouda, Blauschimmelkäse)', 400, 'g', MI), ing('Weintrauben', 300, 'g', OG), ing('Birnen', 2, 'Stk', OG), ing('Walnüsse', 60, 'g', TR),
        ing('Honig', 2, 'EL', SO), ing('Baguette', 1, 'Stk', BA), ing('Cracker', 1, 'Pck', BA)],
      steps: ['Käse etwa eine Stunde vor dem Servieren aus dem Kühlschrank nehmen.', 'Trauben abzupfen, Birnen in Spalten schneiden.', 'Käse in Stücke schneiden und mit Obst und Nüssen auf einem Brett anrichten.',
        'Honig in ein Schälchen geben, Baguette und Cracker dazu stellen.'],
      fit: { weightMin: 1, weightMax: 3, proteins: ['ei', 'vegi', 'keins', 'wurst'], styles: ['leicht', 'fingerfood', 'party'], needsNoFamilies: ['kaese'] },
      why: 'Unkompliziertes Teilen ohne Kochen – ein leichter Begleiter zu schlichten Gerichten.'
    },
    {
      id: 'x-brot-kraeuterbutter', name: 'Brot-Körbchen mit Kräuterbutter', emoji: '🥖', category: 'extra', kind: 'beilage',
      blurb: 'Knuspriges Brot und Baguette mit selbstgemachter Kräuterbutter.',
      time_min: 15, difficulty: 1, vegetarian: true, colors: ['#c58b4b', '#f1dd9b'],
      ingredients: [ing('Baguette', 2, 'Stk', BA), ing('Butter', 125, 'g', MI), ing('Petersilie', 1, 'Bund', OG), ing('Schnittlauch', 1, 'Bund', OG),
        ing('Knoblauch', 1, 'Stk', OG), ing('Zitrone', 0.5, 'Stk', OG), ing('Salz', 1, 'Prise', GE), ing('Pfeffer', 1, 'Prise', GE)],
      steps: ['Butter weich werden lassen.', 'Petersilie und Schnittlauch fein hacken, Knoblauch pressen.', 'Alles mit Zitronensaft, Salz und Pfeffer zur Butter geben und verrühren.',
        'Baguette kurz im Ofen aufbacken und in Scheiben schneiden.', 'Kräuterbutter zum Brot servieren.'],
      fit: { weightMin: 3, weightMax: 5, starches: ['keine', 'nudel'], styles: ['deftig', 'italienisch'], needsNoFamilies: ['brot', 'teig'] },
      why: 'Zum Auftunken von Soße und Sauce – wenn das Gericht selbst keine Beilage zum Dippen hat.'
    },
    {
      id: 'x-bruehe-einlage', name: 'Klare Brühe mit Flädle', emoji: '🍜', category: 'extra', kind: 'vorspeise',
      blurb: 'Kräftige Rinderbrühe mit feinen Pfannkuchenstreifen. Leicht, wärmend und ein guter Start vor schweren Hauptgerichten.',
      time_min: 25, difficulty: 1, vegetarian: false, colors: ['#c9953c', '#f1dd9b'],
      ingredients: [ing('Rinderbrühe', 1500, 'ml', FL), ing('Eier', 2, 'Stk', MI), ing('Mehl', 100, 'g', TR), ing('Milch', 150, 'ml', MI), ing('Schnittlauch', 1, 'Bund', OG), ing('Muskat', 1, 'Prise', GE), ing('Butter', 1, 'EL', MI)],
      steps: ['Aus Eiern, Mehl, Milch, Salz und Muskat einen dünnen Teig rühren und 10 Minuten quellen lassen.', 'In der Pfanne mit Butter dünne Pfannkuchen backen, auskühlen lassen und in feine Streifen schneiden.', 'Brühe erhitzen und abschmecken.', 'Flädle in Teller geben, Brühe darübergießen und mit Schnittlauch bestreuen.'],
      fit: { weightMin: 4, weightMax: 5, needsNoFamilies: ['ei'] },
      why: 'Eine klare, leichte Brühe macht Appetit und nimmt dem schweren Hauptgang nichts weg.'
    },
    {
      id: 'x-bruschetta', name: 'Bruschetta mit Tomate und Basilikum', emoji: '🍅', category: 'extra', kind: 'vorspeise',
      blurb: 'Geröstetes Baguette mit marinierten Tomaten, Knoblauch und frischem Basilikum.',
      time_min: 20, difficulty: 1, vegetarian: true, colors: ['#c0392b', '#6b8e23'],
      ingredients: [ing('Baguette', 1, 'Stk', BA), ing('Tomaten', 500, 'g', OG), ing('Knoblauch', 2, 'Stk', OG), ing('Basilikum', 1, 'Bund', OG), ing('Olivenöl', 4, 'EL', GE), ing('Balsamico', 1, 'EL', GE), ing('Salz', 1, 'Prise', GE), ing('Pfeffer', 1, 'Prise', GE)],
      steps: ['Tomaten fein würfeln, mit Olivenöl, Balsamico, Salz, Pfeffer und gehacktem Basilikum mischen.', 'Baguette in Scheiben schneiden und im Ofen oder in der Pfanne rösten.', 'Mit einer Knoblauchzehe einreiben und die Tomatenmischung daraufgeben.'],
      fit: { weightMin: 1, weightMax: 4, needsNoFamilies: ['tomate', 'pasta', 'teig', 'brot'] },
      why: 'Frisch, säuerlich und schnell gemacht: eine leichte Vorspeise vor Gerichten ohne Tomate.'
    },
    {
      id: 'x-lachs-crostini', name: 'Räucherlachs-Crostini mit Meerrettich', emoji: '🐟', category: 'extra', kind: 'vorspeise',
      blurb: 'Knusprige Brotscheiben mit Meerrettich-Frischkäse, Räucherlachs und Dill.',
      time_min: 20, difficulty: 1, vegetarian: false, colors: ['#e0845a', '#f3e2c7'],
      ingredients: [ing('Baguette', 1, 'Stk', BA), ing('Räucherlachs', 200, 'g', FL), ing('Frischkäse', 150, 'g', MI), ing('Meerrettich (Glas)', 2, 'TL', SO), ing('Dill', 1, 'Bund', OG), ing('Zitrone', 1, 'Stk', OG), ing('Pfeffer', 1, 'Prise', GE)],
      steps: ['Baguette in dünne Scheiben schneiden und knusprig rösten.', 'Frischkäse mit Meerrettich, etwas Zitronensaft und Pfeffer verrühren.', 'Auf die Brotscheiben streichen, Lachs darauflegen und mit Dill garnieren.'],
      fit: { weightMin: 3, weightMax: 5, needsNoFamilies: ['fisch', 'kaese'], proteins: ['schwein', 'rind', 'gefluegel', 'wild'] },
      why: 'Ein feiner Auftakt für Festtage, klein genug, um den Hauptgang nicht zu belasten.'
    },
    {
      id: 'x-ziegenkaese-crostini', name: 'Ziegenkäse-Crostini mit Honig und Walnuss', emoji: '🧀', category: 'extra', kind: 'vorspeise',
      blurb: 'Warm überbackener Ziegenkäse auf Brot, dazu Honig, Walnüsse und etwas Thymian.',
      time_min: 15, difficulty: 1, vegetarian: true, colors: ['#d9a441', '#f3e9d2'],
      ingredients: [ing('Baguette', 1, 'Stk', BA), ing('Ziegenfrischkäse', 200, 'g', MI), ing('Honig', 3, 'EL', SO), ing('Walnüsse', 50, 'g', TR), ing('Thymian', 1, 'Bund', OG)],
      steps: ['Baguette in Scheiben schneiden und mit Ziegenkäse belegen.', 'Im Ofen bei 200 Grad etwa 6 Minuten überbacken.', 'Mit Honig beträufeln, gehackte Walnüsse und Thymian darüberstreuen.'],
      fit: { weightMin: 1, weightMax: 4, needsNoFamilies: ['kaese', 'sahne'] },
      why: 'Warm, süß-herzhaft und vegetarisch: passt vor schlichte Hauptgerichte ohne Käse.'
    },
    {
      id: 'x-kinderpunsch', name: 'Kinderpunsch (alkoholfrei)', emoji: '🍹', category: 'extra', kind: 'drink',
      blurb: 'Heißer Fruchtpunsch aus Saft, Tee und Gewürzen, auf Wunsch mit Schuss für Erwachsene.',
      time_min: 20, difficulty: 1, vegetarian: true, colors: ['#a93226', '#f0b27a'],
      ingredients: [ing('Roter Traubensaft', 500, 'ml', GT), ing('Apfelsaft', 500, 'ml', GT), ing('Früchtetee-Beutel', 2, 'Stk', TR), ing('Orangen', 1, 'Stk', OG),
        ing('Zimtstange', 2, 'Stk', GE), ing('Nelken', 4, 'Stk', GE), ing('Honig', 2, 'EL', SO), ing('Glühwein (optional für Erwachsene)', 500, 'ml', GT)],
      steps: ['Früchtetee aufbrühen und 5 Minuten ziehen lassen.', 'Säfte mit Tee, Zimtstange, Nelken und Orangenscheiben in einem Topf erhitzen, nicht kochen.', 'Mit Honig abschmecken.',
        'Etwa 10 Minuten ziehen lassen und durch ein Sieb gießen.', 'Für Erwachsene einen Teil mit Glühwein auffüllen.'],
      fit: { weightMin: 1, weightMax: 5 },
      why: 'Warmes, alkoholfreies Getränk für Kinder und alle, die fahren – passt zu jedem Menü.'
    },
    {
      id: 'x-heisse-schokolade', name: 'Heiße Schokolade', emoji: '☕', category: 'extra', kind: 'drink',
      blurb: 'Dichte, cremige Trinkschokolade mit Sahnehaube und einer Prise Zimt.',
      time_min: 10, difficulty: 1, vegetarian: true, colors: ['#5d3a1a', '#d7b98e'],
      ingredients: [ing('Milch', 1000, 'ml', MI), ing('Zartbitterschokolade', 150, 'g', TR), ing('Vollmilchschokolade', 100, 'g', TR), ing('Zucker', 1, 'EL', TR),
        ing('Zimt', 1, 'Prise', GE), ing('Sahne', 100, 'ml', MI), ing('Marshmallows', 1, 'Pck', SO)],
      steps: ['Milch in einem Topf bei mittlerer Hitze erwärmen.', 'Schokolade grob hacken und in der Milch unter Rühren schmelzen.', 'Mit Zucker und Zimt abschmecken.',
        'Sahne halb steif schlagen.', 'In Tassen füllen und mit Sahne und Marshmallows servieren.'],
      fit: { weightMin: 1, weightMax: 3, styles: ['leicht', 'fingerfood', 'vegetarisch'], needsNoFamilies: ['schoko'] },
      why: 'Ein kleiner süßer Abschluss, wenn das Essen leicht war und kein Nachtisch ansteht.'
    },
    {
      id: 'x-orangen-fenchel-salat', name: 'Orangen-Fenchel-Salat', emoji: '🍊', category: 'extra', kind: 'salat',
      blurb: 'Hauchdünner Fenchel mit Orangenfilets, Oliven und Zitronen-Dressing.',
      time_min: 20, difficulty: 1, vegetarian: true, colors: ['#e67e22', '#b8d8a0'],
      ingredients: [ing('Fenchel', 2, 'Stk', OG), ing('Orangen', 3, 'Stk', OG), ing('Oliven', 50, 'g', SO), ing('Zitrone', 1, 'Stk', OG),
        ing('Olivenöl', 3, 'EL', GE), ing('Honig', 1, 'TL', SO), ing('Salz', 1, 'Prise', GE), ing('Pfeffer', 1, 'Prise', GE)],
      steps: ['Fenchel putzen, das Grün aufheben, die Knolle sehr fein hobeln.', 'Orangen filetieren und den Saft auffangen.', 'Saft, Zitronensaft, Öl, Honig, Salz und Pfeffer verrühren.',
        'Fenchel, Orangen und Oliven mischen, Dressing unterheben.', 'Mit Fenchelgrün bestreuen und kurz ziehen lassen.'],
      fit: { weightMin: 3, weightMax: 5, proteins: ['fisch', 'gefluegel', 'schwein', 'wild'], styles: ['braten', 'leicht', 'deftig'], needsNoFamilies: ['orange', 'fenchel'] },
      why: 'Frisch und fruchtig – Anis und Zitrus bringen Leichtigkeit zu Braten und Fisch.'
    },
    {
      id: 'x-ofengemuese', name: 'Ofengemüse', emoji: '🥕', category: 'extra', kind: 'beilage',
      blurb: 'Möhren, Pastinaken, Paprika und Zucchini mit Thymian aus dem Ofen.',
      time_min: 45, difficulty: 1, vegetarian: true, colors: ['#d35400', '#7d9b4d'],
      ingredients: [ing('Möhren', 400, 'g', OG), ing('Pastinaken', 300, 'g', OG), ing('Paprika, bunt', 2, 'Stk', OG), ing('Zucchini', 1, 'Stk', OG),
        ing('Zwiebeln', 2, 'Stk', OG), ing('Olivenöl', 4, 'EL', GE), ing('Thymian', 4, 'Stk', OG), ing('Salz', 1, 'TL', GE), ing('Pfeffer', 1, 'Prise', GE)],
      steps: ['Ofen auf 200 °C Ober-/Unterhitze vorheizen.', 'Gemüse waschen, schälen und in grobe, gleichmäßige Stücke schneiden.', 'Mit Öl, Thymian, Salz und Pfeffer mischen und auf einem Blech verteilen.',
        'Etwa 30–35 Minuten backen, zwischendurch wenden.', 'Heiß servieren.'],
      fit: { weightMin: 2, weightMax: 4, starches: ['keine', 'brot', 'nudel', 'teig'], proteins: ['fisch', 'gefluegel', 'ei', 'kaese', 'vegi'], avoidWith: ['cordon-bleu', 'kroketten-rotkohl'] },
      why: 'Eine einfache Gemüsebeilage, die sich im Ofen von selbst macht und das Gericht leichter wirken lässt.'
    },
    {
      id: 'x-gewuerz-apfelpunsch', name: 'Gewürz-Apfelpunsch', emoji: '🍎', category: 'extra', kind: 'drink',
      blurb: 'Heißer Apfelsaft mit Zimt, Nelken, Orange und Ingwer, auch alkoholfrei ein Wintergenuss.',
      time_min: 20, difficulty: 1, vegetarian: true, colors: ['#c0752a', '#f4d58d'],
      ingredients: [ing('Apfelsaft', 1500, 'ml', GT), ing('Orangen', 1, 'Stk', OG), ing('Zitrone', 1, 'Stk', OG), ing('Zimtstange', 2, 'Stk', GE),
        ing('Nelken', 5, 'Stk', GE), ing('Sternanis', 2, 'Stk', GE), ing('Ingwer', 1, 'Stk', OG), ing('Honig', 2, 'EL', SO)],
      steps: ['Orange und Zitrone in Scheiben schneiden, Ingwer in dünne Scheiben.', 'Apfelsaft mit Zimt, Nelken, Sternanis und Ingwer langsam erhitzen, nicht kochen.', 'Orangen- und Zitronenscheiben dazugeben.',
        '15 Minuten ziehen lassen.', 'Mit Honig abschmecken und durch ein Sieb in Tassen füllen.'],
      fit: { weightMin: 1, weightMax: 5, needsNoFamilies: ['apfel'] },
      why: 'Gewürzter Apfelpunsch wärmt und bleibt alkoholfrei, ideal für alle am Tisch.'
    },
    {
      id: 'x-glasierte-moehren', name: 'Glasierte Möhren', emoji: '🥕', category: 'extra', kind: 'beilage',
      blurb: 'Zarte Möhren in Butter und Honig geschwenkt, mit etwas Orangensaft abgelöscht.',
      time_min: 25, difficulty: 1, vegetarian: true, colors: ['#e67e22', '#f8c471'],
      ingredients: [ing('Möhren', 600, 'g', OG), ing('Butter', 30, 'g', MI), ing('Honig', 2, 'EL', SO), ing('Orangen', 1, 'Stk', OG),
        ing('Petersilie', 0.5, 'Bund', OG), ing('Salz', 1, 'Prise', GE), ing('Pfeffer', 1, 'Prise', GE)],
      steps: ['Möhren schälen und in Stifte oder schräge Scheiben schneiden.', 'Butter in einer Pfanne zerlassen, Möhren 3–4 Minuten anbraten.', 'Honig zugeben und leicht karamellisieren lassen.',
        'Mit Orangensaft ablöschen und zugedeckt 8–10 Minuten garen.', 'Mit Salz und Pfeffer abschmecken, mit Petersilie bestreuen.'],
      fit: { weightMin: 3, weightMax: 5, proteins: ['gefluegel', 'schwein', 'wild', 'rind'], needsNoFamilies: ['karotte'], avoidWith: ['cordon-bleu', 'kroketten-rotkohl', 'wildgulasch', 'rinderrouladen'] },
      why: 'Süßliches Gemüse ergänzt kräftige Braten und Soßen, ohne Konkurrenz zu machen.'
    }
  ];

  // ---------------------------------------------------------------- E) tagsFor
  function tagsFor(dish) {
    dish = dish || {};
    return TAGS[dish.id] || guessTags(dish.name, dish.category);
  }

  return {
    FAMILIES: FAMILIES,
    TAGS: TAGS,
    EXTRAS: EXTRAS,
    guessTags: guessTags,
    tagsFor: tagsFor
  };
})();

if (typeof module !== 'undefined') module.exports = PlanData;
