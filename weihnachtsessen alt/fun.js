/* Geschmacksanalyse: Persönliches Profil und Gruppen-Auszeichnungen aus den Stimmen. */
(function () {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const PD = isNode ? require('./plandata.js') : window.PlanData;

  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const f1 = (x) => (x === null ? '–' : (Math.round(x * 10) / 10).toString().replace('.', ','));
  const sgn = (x) => (x > 0 ? '+' + x : String(x));

  function enrich(votes, dishMap) {
    return votes.map((v) => {
      const d = dishMap[v.dish_id]; if (!d) return null;
      return { ...v, dish: d, tags: PD.tagsFor(d) };
    }).filter(Boolean);
  }

  // Einzelprofil. votes: [{dish_id, score, day}] einer Person.
  function profile(votes, dishMap, totalDishes) {
    const v = enrich(votes, dishMap);
    if (v.length < 5) return null;
    const sc = v.map((x) => x.score);
    const mean = avg(sc);
    const by = (fn) => avg(v.filter(fn).map((x) => x.score));
    const mains = v.filter((x) => x.dish.category !== 'nachtisch');
    const meatAvg = avg(mains.filter((x) => x.tags.meat).map((x) => x.score));
    const vegAvg = avg(mains.filter((x) => !x.tags.meat).map((x) => x.score));
    const sweet = by((x) => x.dish.category === 'nachtisch');
    const savory = avg(mains.map((x) => x.score));
    const heavy = by((x) => x.dish.category !== 'nachtisch' && x.tags.weight >= 4);
    const light = by((x) => x.dish.category !== 'nachtisch' && x.tags.weight <= 2);
    const hard = by((x) => x.dish.category !== 'nachtisch' && x.tags.effort >= 4);
    const easy = by((x) => x.dish.category !== 'nachtisch' && x.tags.effort <= 2);
    const festive = by((x) => x.dish.category !== 'nachtisch' && x.tags.festive >= 4);
    const everyday = by((x) => x.dish.category !== 'nachtisch' && x.tags.festive <= 2);
    const vetos = v.filter((x) => x.score === -2).length;
    const loves = v.filter((x) => x.score === 3).length;
    const zeros = v.filter((x) => x.score === 0).length;
    const wishes = v.filter((x) => x.day && x.day !== 'egal').length;
    const rated = v.length;
    const spread = Math.sqrt(avg(sc.map((s) => (s - mean) ** 2)));

    const traits = [];
    const diff = (a, b) => (a !== null && b !== null ? a - b : 0);
    if (diff(meatAvg, vegAvg) >= 0.8) traits.push({ k: 'fleisch', w: diff(meatAvg, vegAvg), title: 'Typ Fleischliebhaber', line: `Fleischgerichte bekommen im Schnitt ${f1(meatAvg)} Punkte, vegetarische nur ${f1(vegAvg)}.` });
    if (diff(vegAvg, meatAvg) >= 0.6) traits.push({ k: 'vegi', w: diff(vegAvg, meatAvg), title: 'Typ Gemüse-Fan', line: `Vegetarisches schlägt Fleisch bei dir: ${f1(vegAvg)} gegen ${f1(meatAvg)} Punkte.` });
    if (sweet !== null && savory !== null && diff(sweet, savory) >= 0.7) traits.push({ k: 'sweet', w: diff(sweet, savory), title: 'Naschkatze', line: `Nachtische bekommen ${f1(sweet)} Punkte, Herzhaftes nur ${f1(savory)}. Der Magen hat ein extra Fach für Süßes.` });
    if (diff(savory, sweet) >= 0.7) traits.push({ k: 'herzhaft', w: diff(savory, sweet), title: 'Typ Herzhaft', line: `Beim Nachtisch bleibst du verhalten (${f1(sweet)}), beim Hauptgang aber ${f1(savory)}.` });
    if (diff(hard, easy) >= 0.7) traits.push({ k: 'aufwand', w: diff(hard, easy), title: 'Aufwand-Liebhaber', line: `Je länger es in der Küche dauert, desto besser: aufwendige Gerichte ${f1(hard)}, schnelle ${f1(easy)}.` });
    if (diff(easy, hard) >= 0.7) traits.push({ k: 'schnell', w: diff(easy, hard), title: 'Typ Unkompliziert', line: `Schnelle Gerichte (${f1(easy)}) mögen dich mehr als Küchenmarathons (${f1(hard)}).` });
    if (diff(festive, everyday) >= 0.7) traits.push({ k: 'fest', w: diff(festive, everyday), title: 'Festtags-Genießer', line: 'Es darf feierlich sein: Festessen punkten bei dir deutlich vor dem Alltag.' });
    if (diff(everyday, festive) >= 0.7) traits.push({ k: 'alltag', w: diff(everyday, festive), title: 'Typ Hausmannskost', line: 'Du magst es bodenständig. Alltagsgerichte schlagen bei dir das Festmenü.' });
    if (diff(light, heavy) >= 0.8) traits.push({ k: 'leicht', w: diff(light, heavy), title: 'Leichtfuß', line: `Leichtes (${f1(light)}) vor Deftigem (${f1(heavy)}). Du willst nach dem Essen noch laufen können.` });
    if (diff(heavy, light) >= 0.8) traits.push({ k: 'schwer', w: diff(heavy, light), title: 'Deftig-Fan', line: `Je schwerer, desto lieber: Deftiges ${f1(heavy)}, Leichtes ${f1(light)}.` });
    if (mean >= 1.4) traits.push({ k: 'opt', w: mean - 0.5, title: 'Der große Optimist', line: `Durchschnitt ${f1(mean)} Punkte. Du kannst fast alles essen und siehst überall das Gute.` });
    if (mean <= 0.3) traits.push({ k: 'krit', w: 1 - mean, title: 'Strenge Kritik', line: `Durchschnitt nur ${f1(mean)} Punkte. Bei dir muss ein Gericht sich anstrengen.` });
    if (vetos >= 6) traits.push({ k: 'veto', w: vetos / 4, title: 'Veto-Meister', line: `${vetos}× „Bloß nicht“. Wer deine Gunst will, muss sie sich verdienen.` });
    if (zeros >= rated * 0.4) traits.push({ k: 'egal', w: 1, title: 'Entspannt', line: `${zeros} von ${rated} Gerichten sind dir egal. Hauptsache, es gibt was.` });
    if (spread >= 1.9) traits.push({ k: 'extrem', w: spread - 1, title: 'Alles oder nichts', line: 'Deine Bewertungen schwanken stark. Du liebst oder du lehnst ab, dazwischen ist wenig.' });
    if (wishes >= rated * 0.45) traits.push({ k: 'planer', w: 1, title: 'Planer mit Tagesplan', line: `${wishes}× hast du einen Wunschtag gesetzt. Der Plan steht bei dir schon im Kopf.` });

    traits.sort((a, b) => b.w - a.w);
    const top = traits[0] || { title: 'Ausgewogener Genießer', line: `Durchschnitt ${f1(mean)} Punkte, keine Vorlieben, die aus der Reihe fallen. Mit dir kann man jeden Plan kochen.` };
    const best = [...v].sort((a, b) => b.score - a.score).filter((x) => x.score >= 2).slice(0, 3).map((x) => x.dish.name);
    const worst = [...v].sort((a, b) => a.score - b.score).filter((x) => x.score <= -1).slice(0, 3).map((x) => x.dish.name);
    return {
      title: top.title, headline: top.line,
      extra: traits.slice(1, 4).map((t) => t.line),
      best, worst, mean, loves, vetos, rated, total: totalDishes || rated,
      facts: [
        ['Durchschnitt', f1(mean)], ['Unbedingt', String(loves)], ['Bloß nicht', String(vetos)], ['Wunschtage', String(wishes)],
      ],
    };
  }

  // Ähnlichkeit zweier Personen (−1…1 Pearson, nur gemeinsam bewertete)
  function similarity(a, b) {
    const m = new Map(a.map((x) => [x.dish_id, x.score]));
    const pairs = b.filter((x) => m.has(x.dish_id)).map((x) => [m.get(x.dish_id), x.score]);
    if (pairs.length < 8) return null;
    const ma = avg(pairs.map((p) => p[0])), mb = avg(pairs.map((p) => p[1]));
    let sab = 0, saa = 0, sbb = 0;
    for (const [x, y] of pairs) { sab += (x - ma) * (y - mb); saa += (x - ma) ** 2; sbb += (y - mb) ** 2; }
    if (!saa || !sbb) return null;
    const dist = avg(pairs.map(([x, y]) => Math.abs(x - y)));
    return { r: sab / Math.sqrt(saa * sbb), dist, n: pairs.length };
  }

  // Gruppenanalyse
  function group(ov, dishMap) {
    const people = ov.people.filter((p) => p.submitted).map((p) => p.name);
    const votes = ov.votes || [];
    const per = {}; for (const n of people) per[n] = votes.filter((v) => v.name === n);
    const out = { twins: null, opposites: null, divisive: null, agreed: null, awards: [], people: people.length };
    if (people.length < 2) return out;
    const pairs = [];
    for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
      const s = similarity(per[people[i]], per[people[j]]);
      if (s) pairs.push({ a: people[i], b: people[j], ...s });
    }
    if (pairs.length) {
      const t = [...pairs].sort((x, y) => y.r - x.r)[0];
      const o = [...pairs].sort((x, y) => x.r - y.r)[0];
      out.twins = { ...t, text: `${t.a} und ${t.b} sind Geschmackszwillinge: Im Schnitt liegen sie nur ${f1(t.dist)} Punkte auseinander.` };
      if (o !== t) out.opposites = { ...o, text: `${o.a} und ${o.b} sind das ungleichste Paar: ${f1(o.dist)} Punkte Unterschied pro Gericht. Beim Essen aushandeln!` };
    }
    // Spaltende / einigende Gerichte
    const dishStats = ov.stats.map((s) => {
      const d = dishMap[s.id]; if (!d) return null;
      const vs = votes.filter((v) => v.dish_id === s.id).map((v) => v.score);
      if (vs.length < 3) return null;
      const m = avg(vs); const sd = Math.sqrt(avg(vs.map((x) => (x - m) ** 2)));
      return { d, m, sd, n: vs.length };
    }).filter(Boolean);
    if (dishStats.length) {
      const dv = [...dishStats].sort((a, b) => b.sd - a.sd)[0];
      out.divisive = { name: dv.d.name, emoji: dv.d.emoji, text: `${dv.d.name} spaltet die Runde am stärksten (Streuung ${f1(dv.sd)}).` };
      const ag = [...dishStats].filter((x) => x.m >= 1).sort((a, b) => a.sd - b.sd || b.m - a.m)[0];
      if (ag) out.agreed = { name: ag.d.name, emoji: ag.d.emoji, text: `${ag.d.name} ist der kleinste gemeinsame Nenner: Alle sind sich einig (Ø ${f1(ag.m)}).` };
    }
    // Auszeichnungen
    const stat = people.map((n) => {
      const v = enrich(per[n], dishMap);
      const sc = v.map((x) => x.score);
      const mains = v.filter((x) => x.dish.category !== 'nachtisch');
      return {
        n, mean: avg(sc), vetos: sc.filter((s) => s === -2).length, loves: sc.filter((s) => s === 3).length, zeros: sc.filter((s) => s === 0).length,
        wishes: v.filter((x) => x.day && x.day !== 'egal').length,
        veg: avg(mains.filter((x) => !x.tags.meat).map((x) => x.score)), meat: avg(mains.filter((x) => x.tags.meat).map((x) => x.score)),
        sweet: avg(v.filter((x) => x.dish.category === 'nachtisch').map((x) => x.score)),
        count: sc.length,
      };
    }).filter((s) => s.count >= 5);
    const best = (fn, desc) => { const l = stat.filter((s) => fn(s) !== null && fn(s) !== undefined && !Number.isNaN(fn(s))); if (l.length < 2) return null; l.sort((a, b) => (desc ? fn(b) - fn(a) : fn(a) - fn(b))); return fn(l[0]) === fn(l[1]) ? null : l[0]; };
    const add = (icon, title, who, text) => { if (who) out.awards.push({ icon, title, name: who.n, text }); };
    add('🏅', 'Strengste Jury', best((s) => s.mean, false), '');
    add('😇', 'Größter Optimist', best((s) => s.mean, true), '');
    add('🚫', 'Veto-König', best((s) => s.vetos, true), '');
    add('🔥', 'Feuer und Flamme', best((s) => s.loves, true), '');
    add('🤷', 'Entspannteste Person', best((s) => s.zeros, true), '');
    add('📅', 'Tagesplaner', best((s) => s.wishes, true), '');
    add('🍬', 'Naschkatze', best((s) => s.sweet, true), '');
    add('🥩', 'Fleischfreund', best((s) => (s.meat !== null && s.veg !== null ? s.meat - s.veg : null), true), '');
    add('🥦', 'Gemüsefreund', best((s) => (s.meat !== null && s.veg !== null ? s.veg - s.meat : null), true), '');
    const fill = {
      'Strengste Jury': (a) => `${a.name}: niedrigster Durchschnitt (${f1(stat.find((s) => s.n === a.name).mean)}).`,
      'Größter Optimist': (a) => `${a.name}: höchster Durchschnitt (${f1(stat.find((s) => s.n === a.name).mean)}).`,
      'Veto-König': (a) => `${a.name} hat ${stat.find((s) => s.n === a.name).vetos}× „Bloß nicht“ vergeben.`,
      'Feuer und Flamme': (a) => `${a.name} hat ${stat.find((s) => s.n === a.name).loves}× „Unbedingt“ vergeben.`,
      'Entspannteste Person': (a) => `${a.name}: bei ${stat.find((s) => s.n === a.name).zeros} Gerichten „egal“.`,
      'Tagesplaner': (a) => `${a.name} hat ${stat.find((s) => s.n === a.name).wishes} Wunschtage gesetzt.`,
      'Naschkatze': (a) => `${a.name} gibt Nachtischen im Schnitt ${f1(stat.find((s) => s.n === a.name).sweet)} Punkte.`,
      'Fleischfreund': (a) => `${a.name} mag Fleischgerichte am deutlichsten mehr als vegetarische.`,
      'Gemüsefreund': (a) => `${a.name} mag Vegetarisches am deutlichsten mehr als Fleischgerichte.`,
    };
    out.awards = out.awards.map((a) => ({ ...a, text: fill[a.title](a) }));
    // Gleiche Person nicht mehr als 2× auszeichnen
    const cnt = {}; out.awards = out.awards.filter((a) => (cnt[a.name] = (cnt[a.name] || 0) + 1) <= 2);
    return out;
  }

  const Fun = { profile, group, similarity, f1, sgn };
  if (isNode) module.exports = Fun; else window.Fun = Fun;
})();
