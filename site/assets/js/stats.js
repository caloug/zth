// ZTH Stats — tous les calculs de la V2, sans rien d'affiché : des fonctions pures, testées dans tests/stats.test.mjs.
// Un combat archivé (battles.json) : { g: tag, t: date UTC "20261126T200837.000Z", m: mode, mi: id du mode, mp: map, id: id de la map,
//   ty: type, r: 'win' | 'loss' | autre, k: place (Survivant), tc: trophées gagnés ou perdus, b: brawler, bi: id du brawler }.
// L'archive garde 60 jours. Elle ne contient NI les équipes complètes NI les adversaires : rien ici ne prétend le contraire.
(function (root, make) { const Z = make(); if (typeof module === 'object' && module.exports) module.exports = Z; else root.ZStats = Z; })(typeof self !== 'undefined' ? self : this, () => {
  const DAY = 864e5, GAP = 30 * 6e4;
  // Date en millisecondes, NaN si elle est absente ou invalide (jamais remplacée par zéro).
  const seenT = new Map();   // chaque date n'est analysée qu'une fois
  const ms = (t) => { let v = seenT.get(t); if (v === undefined) seenT.set(t, v = parse(t)); return v; };
  const parse = (t) => {
    if (typeof t !== 'string') return NaN;
    const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)/.exec(t);
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : Date.parse(t);
  };
  const isRanked = (b) => b.ty === 'soloRanked' || b.ty === 'teamRanked';
  const isTrophy = (b) => b.ty === 'ranked';                                   // l'API appelle « ranked » les parties à trophées
  const isComp = (b) => isRanked(b) || isTrophy(b);                            // hors amical, défis, tournois
  const ofKind = (b, kind) => kind === 'ranked' ? isRanked(b) : kind === 'trophy' ? isTrophy(b) : true;
  const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const mapKey = (b) => (b.m || '?') + '|' + (b.mp || '?');

  // Taux de victoire = victoires / (victoires + défaites). Les combats sans résultat et les amicaux sont comptés à part.
  function summary(list) {
    let w = 0, l = 0; for (const b of list) { if (!isComp(b)) continue; if (b.r === 'win') w++; else if (b.r === 'loss') l++; }
    const d = w + l; return { n: list.length, w, l, o: list.length - d, d, wr: d ? Math.round(w / d * 100) : null };
  }
  // Solidité d'un échantillon : des seuils d'affichage, pas une preuve statistique.
  function confidence(d) {
    return d < 3 ? { k: 'none', label: 'Pas assez de combats' } : d < 10 ? { k: 'low', label: 'Tendance provisoire' } : d < 20 ? { k: 'ok', label: 'Échantillon correct' } : { k: 'high', label: 'Échantillon solide' };
  }
  const newest = (a, b) => ms(b.t) - ms(a.t);

  // Combats d'un joueur, filtrés. `label(b)` donne le texte où chercher (noms affichés en français).
  function select(all, f, now, label) {
    const from = f.days ? now - f.days * DAY : -Infinity, words = norm(f.q).split(/\s+/).filter(Boolean);
    const out = all.filter((b) => {
      if (f.tag && b.g !== f.tag) return false;
      const t = ms(b.t); if (!Number.isFinite(t) || t < from) return false;
      if (f.kind && f.kind !== 'all' && !ofKind(b, f.kind)) return false;
      if (f.comp && !isComp(b)) return false;
      if (f.map && mapKey(b) !== f.map) return false;
      if (f.mode && b.m !== f.mode) return false;
      if (f.brawler && b.b !== f.brawler) return false;
      if (words.length) { const h = norm(label ? label(b) : (b.mp || '') + ' ' + (b.b || '')); if (!words.every((x) => h.includes(x))) return false; }
      return true;
    });
    out.sort(newest); if (f.sort === 'old') out.reverse(); return out;
  }

  // Regroupe par clé et compte victoires et défaites.
  function groupBy(list, key, info) {
    const m = new Map();
    for (const b of list) {
      const k = key(b); if (k == null || k === '') continue;
      let g = m.get(k); if (!g) m.set(k, g = Object.assign({ k, n: 0, w: 0, l: 0 }, info ? info(b) : null));
      g.n++; if (b.r === 'win') g.w++; else if (b.r === 'loss') g.l++;
    }
    return [...m.values()].map((g) => { g.d = g.w + g.l; g.wr = g.d ? Math.round(g.w / g.d * 100) : null; return g; });
  }
  const rate = (g) => g.d ? g.w / g.d : -1;
  const byRate = (a, b) => rate(b) - rate(a) || b.d - a.d || String(a.k).localeCompare(String(b.k));
  const brawlerInfo = (b) => ({ brawler: b.b, bi: b.bi });
  const mapInfo = (b) => ({ map: b.mp, id: b.id, mode: b.m, mi: b.mi });

  // Map × brawler. Un brawler n'est proposé qu'à partir de 3 combats décidés ; à égalité de taux, tous les premiers sont donnés
  // (triés par nombre de combats).
  function matrix(list, min = 3) {
    const per = new Map(); for (const b of list) { if (!b.mp) continue; const k = mapKey(b); if (!per.has(k)) per.set(k, []); per.get(k).push(b); }
    return groupBy(list.filter((b) => b.mp), mapKey, mapInfo).map((g) => {
      g.brawlers = groupBy(per.get(g.k), (b) => b.b, brawlerInfo).sort((a, b) => (b.d >= min) - (a.d >= min) || byRate(a, b));
      const ok = g.brawlers.filter((x) => x.d >= min); g.best = ok.length ? ok.filter((x) => rate(x) === rate(ok[0])) : []; return g;
    }).sort((a, b) => b.n - a.n || String(a.k).localeCompare(String(b.k)));
  }

  // Une séance = des combats séparés de 30 minutes au plus. Les dates invalides sont ignorées. La plus récente d'abord.
  function sessions(list, gap = GAP) {
    const l = list.filter((b) => Number.isFinite(ms(b.t))).sort((a, b) => ms(a.t) - ms(b.t)), out = []; let cur = null, last = 0;
    for (const b of l) { const t = ms(b.t); if (!cur || t - last > gap) out.push(cur = []); cur.push(b); last = t; }
    return out.map((x) => { const tc = x.filter((b) => isTrophy(b) && Number.isFinite(b.tc)), s = summary(x);
      return Object.assign(s, { list: x, from: x[0].t, to: x[x.length - 1].t, tc: tc.length ? tc.reduce((a, b) => a + b.tc, 0) : null }); }).reverse();
  }

  // Matchs de l'équipe sans doublon : le même match (même heure, même map, même résultat) apparaît chez chaque joueur ZTH qui y était.
  // En solo et en duel, chacun joue pour soi : ces combats ne sont jamais fusionnés. Deux joueurs face à face (résultats opposés) comptent à part.
  const alone = (m) => /^(soloShowdown|duels)$/.test(m || '');
  const matchKey = (b) => [b.t, b.m, b.mp, b.ty, b.r, alone(b.m) ? b.g : ''].join('|');
  function teamMatches(list) {
    const m = new Map(), seen = new Set();
    for (const b of list) { const own = b.g + '|' + b.t + '|' + (b.mp || ''); if (seen.has(own)) continue; seen.add(own);
      const k = matchKey(b); let g = m.get(k); if (!g) m.set(k, g = { t: b.t, m: b.m, mi: b.mi, mp: b.mp, id: b.id, ty: b.ty, r: b.r, tags: [] }); g.tags.push(b.g); }
    return [...m.values()];
  }
  // Les coéquipiers ZTH présents dans le même match (preuve : le combat est aussi dans leur archive).
  const mates = (all, b) => alone(b.m) ? [] : all.filter((x) => x.g !== b.g && matchKey(x) === matchKey(b));

  // Deux périodes de même durée qui se suivent. Une conclusion seulement avec 10 combats décidés de chaque côté.
  function trend(list, days, now, min = 10) {
    const a = now - days * DAY, z = a - days * DAY, cur = summary(list.filter((b) => ms(b.t) >= a)), prev = summary(list.filter((b) => { const t = ms(b.t); return t >= z && t < a; }));
    if (cur.d < min || prev.d < min) return { cur, prev, delta: null, k: 'none' };
    const delta = Math.round((cur.w / cur.d - prev.w / prev.d) * 1000) / 10;
    return { cur, prev, delta, k: delta >= 3 ? 'up' : delta <= -3 ? 'down' : 'flat' };
  }

  // Relevés réels de l'historique (jamais d'interpolation). key : 'tr' (trophées) ou 'elo' (points Classé).
  const series = (points, tag, key, from = -Infinity) => (points || []).map((q) => [Date.parse(q.t), q.p && q.p[tag] ? q.p[tag][key] : null]).filter(([t, v]) => Number.isFinite(t) && t >= from && Number.isFinite(v));
  function change(points, tag, key, from) {
    const s = series(points, tag, key, from); if (s.length < 2) return null;
    return { d: s[s.length - 1][1] - s[0][1], from: s[0][0], to: s[s.length - 1][0], first: s[0][1], last: s[s.length - 1][1], n: s.length };
  }
  const highest = (s) => s.reduce((m, x) => !m || x[1] > m[1] ? x : m, null);
  // Gain entre deux jours qui se suivent vraiment (dernier relevé de chaque jour) ; un jour manquant ne crée pas de faux record.
  function bestDay(points, tag, dayOf) {
    const m = new Map(); series(points, tag, 'tr').forEach(([t, v]) => m.set(dayOf(new Date(t)), v));
    const e = [...m].sort((a, b) => a[0] < b[0] ? -1 : 1); let best = null;
    for (let i = 1; i < e.length; i++) { if (Date.parse(e[i][0]) - Date.parse(e[i - 1][0]) !== DAY) continue; const d = e[i][1] - e[i - 1][1]; if (d > 0 && (!best || d > best.d)) best = { d, day: e[i][0] }; }
    return best;
  }
  function streak(list) {
    let best = null, n = 0, from = null;
    for (const b of [...list].filter((x) => x.r === 'win' || x.r === 'loss').sort((a, c) => ms(a.t) - ms(c.t))) { if (b.r === 'win') { if (!n) from = b.t; n++; if (!best || n > best.n) best = { n, from, to: b.t }; } else n = 0; }
    return best;
  }

  // Fraîcheur des données : moins de 10 min = à jour, jusqu'à 20 = en retard, au-delà = anciennes.
  function freshness(updatedAt, now, offline) {
    const t = Date.parse(updatedAt), min = Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / 6e4)) : null;
    return { min, k: offline ? 'offline' : min == null ? 'none' : min < 10 ? 'fresh' : min <= 20 ? 'late' : 'stale' };
  }
  return { DAY, ms, isRanked, isTrophy, isComp, ofKind, norm, mapKey, summary, confidence, select, groupBy, byRate, brawlerInfo, mapInfo, matrix, sessions, teamMatches, mates, trend, series, change, highest, bestDay, streak, freshness };
});
