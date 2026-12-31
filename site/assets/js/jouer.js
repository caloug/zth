// ZTH Stats — « À jouer maintenant » (Aperçu) et « Pause ? » (Combats). D'abord les calculs, purs et testés dans tests/jouer.test.mjs,
// puis l'affichage (mount), branché par app.js sur le même dessin que ZV2. Aucune requête ici : tout vient de l'api de l'app.
(function (root) {
  const Z = root.ZStats, MIN = 6e4, FULL = 10, NEED = 30, LATE = 3 * MIN, ALONE = /^(soloShowdown|duels)$/;
  const decided = (b) => b.r === 'win' || b.r === 'loss';

  // L'archive, complétée par les 25 derniers combats de data.json (la même règle que v2.js : les deux cartes voient les mêmes combats).
  function merge(arch, data) {
    const have = new Set(arch.map((b) => b.g + b.t)), extra = [];
    ((data && data.players) || []).forEach((p) => ((p.recent && p.recent.list) || []).forEach((b) => { if (!have.has(p.tag + b.time)) extra.push({ g: p.tag, t: b.time, m: b.mode, mi: b.modeId, mp: b.map, id: b.mapId, ty: b.type, r: b.result, k: b.rank, tc: b.trophyChange, b: b.brawler, bi: b.brawlerId }); }));
    return arch.concat(extra);
  }
  // Maps en ligne à cet instant, chacune une seule fois (la même map peut occuper deux emplacements : on garde la fin la plus tardive).
  function online(rotation, now) {
    const m = new Map();
    for (const e of rotation || []) { if (!e.map || !e.mode || !(Z.ms(e.end) > now) || Z.ms(e.start) > now) continue; const k = Z.mapKey({ m: e.mode, mp: e.map }), o = m.get(k); if (!o || Z.ms(e.end) > Z.ms(o.end)) m.set(k, e); }
    return [...m.values()];
  }
  // Peu de combats sur la map : on complète avec le même brawler ailleurs dans le mode, jusqu'à 10 combats au total. Dès 10 combats
  // sur la map, elle compte seule. Un long passé dans le mode ne pèse donc jamais plus que 10 combats. Sert à classer, jamais affiché.
  function blend(map, mode) {
    const d = mode.d - map.d, w = mode.w - map.w, k = d > 0 ? Math.min(1, Math.max(0, FULL - map.d) / d) : 0;
    return { w: map.w + w * k, d: map.d + d * k };
  }
  // Le coéquipier ZTH avec qui ça marche : 3 matchs ensemble sur la map, sinon 5 dans le mode, et au moins une victoire sur deux.
  function mate(matches, tag, ev, tags) {
    const mine = matches.filter((x) => x.m === ev.mode && x.tags.includes(tag)), out = [];
    for (const t of tags) {
      if (t === tag) continue; const l = mine.filter((x) => x.tags.includes(t)), a = Z.summary(l.filter((x) => x.mp === ev.map)), b = Z.summary(l), s = a.d >= 3 ? a : b.d >= 5 ? b : null;
      if (s && s.w * 2 >= s.d) out.push({ k: t, tag: t, w: s.w, l: s.l, d: s.d, wr: s.wr, on: s === a ? 'map' : 'mode', score: Z.score(blend(a, b)) });
    }
    return out.sort((x, y) => y.score - x.score || y.d - x.d || (x.k < y.k ? -1 : 1))[0] || null;
  }
  // Les idées, de la meilleure à la moins bonne. Sur une map, l'ordre des brawlers est celui de Z.picks, comme dans le briefing du jour :
  // les deux cartes ne peuvent pas se contredire. Le score combiné ne sert qu'à choisir ENTRE les maps.
  function ideas({ list, all, own, evs, tag, tags, team, now, max = 6 }) {
    const matches = team ? Z.teamMatches(all) : [], lanes = [];
    for (const e of evs) {
      if (team && ALONE.test(e.mode)) continue;
      const inMode = list.filter((b) => b.m === e.mode), per = new Map(Z.groupBy(inMode, (b) => b.b).map((g) => [g.k, g])), pk = Z.picks(list, own, { m: e.mode, mp: e.map }).list;
      const bad = pk.findIndex((g) => g.w * 2 < g.d), ok = bad < 0 ? pk : pk.slice(0, bad);   // on s'arrête au premier brawler perdant, sans passer par-dessus
      const mt = team ? mate(matches, tag, e, tags) : null, late = Z.ms(e.end) - now < LATE;   // moins de 3 minutes : plus le temps d'une partie
      if (ok.length) lanes.push({ late, mt, l: ok.map((g) => { const s = Z.score(blend(g.on === 'map' ? g : { w: 0, d: 0 }, per.get(g.k))); return { e, g, mate: mt, score: mt ? (s + mt.score) / 2 : s }; }) });
    }
    const out = [], best = (a, b) => a.late - b.late || !!b.mt - !!a.mt || b.l[0].score - a.l[0].score || b.l[0].g.d - a.l[0].g.d || (Z.mapKey({ m: a.l[0].e.mode, mp: a.l[0].e.map }) < Z.mapKey({ m: b.l[0].e.mode, mp: b.l[0].e.map }) ? -1 : 1);
    while (out.length < max) { const c = lanes.filter((x) => x.l.length).sort(best)[0]; if (!c) break; out.push(c.l.shift()); }
    return out;
  }
  // Rien de solide sur les maps en ligne : le meilleur mode (5 combats au moins), d'abord parmi les modes en ligne.
  function bestMode(list, evs, team) {
    const l = Z.groupBy(list.filter((b) => !team || !ALONE.test(b.m)), (b) => b.m, (b) => ({ mi: b.mi })).filter((g) => g.d >= 5).sort(Z.byScore), on = new Set(evs.map((e) => e.mode)), live = l.find((g) => on.has(g.k)), g = live || l[0];
    return g ? Object.assign(g, { live: !!live }) : null;
  }

  // Après 2 défaites de suite ou plus dans la même séance, contre tous les autres combats de séance. Une égalité casse la série ;
  // les amicaux ne comptent pas. Un écart n'est annoncé que s'il est crédible : 30 combats de chaque côté et test de deux
  // proportions à 95 % (|z| ≥ 1,96). Un seul seuil (2), fixé d'avance : en essayer plusieurs finirait par en trouver un « bon » par hasard.
  function tilt(list) {
    const after = { w: 0, d: 0 }, rest = { w: 0, d: 0 };
    for (const s of Z.sessions(list)) { let n = 0; for (const b of s.list) { if (!Z.isComp(b)) continue; if (!decided(b)) { n = 0; continue; } const g = n >= 2 ? after : rest; g.d++; if (b.r === 'win') { g.w++; n = 0; } else n++; } }
    return Object.assign({ after, rest }, compare(after, rest));
  }
  function compare(a, b) {
    for (const g of [a, b]) g.wr = g.d ? Math.round(g.w / g.d * 100) : null;
    if (a.d < NEED || b.d < NEED) return { k: 'few', z: null };
    const p = (a.w + b.w) / (a.d + b.d), se = Math.sqrt(p * (1 - p) * (1 / a.d + 1 / b.d)), z = se ? (a.w / a.d - b.w / b.d) / se : 0;
    return { k: z <= -1.96 ? 'worse' : z >= 1.96 ? 'better' : 'none', z };
  }
  // En pleine séance (dernier combat il y a moins de 30 minutes) : nombre de défaites de suite, et l'heure où la séance sera finie.
  function losing(list, now) {
    const s = Z.sessions(list)[0], end = s ? Z.ms(s.to) + 30 * MIN : 0; if (!s || end <= now) return { n: 0, end: 0 };
    let n = 0; for (const b of s.list.filter(Z.isComp).reverse()) { if (b.r !== 'loss') break; n++; } return { n, end };
  }
  function left(ms) {
    if (!(ms > 0)) return 'terminé'; const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), p = (v) => String(v).padStart(2, '0');
    return 'encore ' + (h ? h + ' h ' + p(m) + ' min ' + p(s % 60) + ' s' : m ? m + ' min ' + p(s % 60) + ' s' : s + ' s');
  }

  // ---------- affichage ----------
  function mount(V2, api) {
    const { $, el, IMG, img, mode, name: nice } = api, last = {}; let team = true, cur = null, end = 0, banEnd = 0, clock = null, base = null, sig = '', ownerTag = null;
    try { team = localStorage.getItem('cf-play') !== 'solo'; } catch (_) {}
    const all = () => { const a = api.archive(), s = a.ver + '|' + api.data().updatedAt; if (!base || sig !== s) { sig = s; base = merge(a.list, api.data()); } return base; };
    const open = (id) => { const p = $(id) && $(id).closest('.pane'); return !!p && p.classList.contains('on'); };
    const waiting = () => { const a = api.archive(); return (a.state === 'idle' || a.state === 'loading') && !a.list.length; };
    const sk = (n) => Array.from({ length: n }, () => { const d = el('div', 'sk line'); d.setAttribute('aria-hidden', 'true'); return d; });
    const wins = (g) => g.w + (g.w > 1 ? ' victoires sur ' : ' victoire sur ') + g.d;
    const small = (g) => g.d < 10 ? ' Petit échantillon.' : '';
    const partial = () => api.archive().state === 'error' && !api.archive().list.length ? ' L\'archive est indisponible : calcul sur les derniers combats seulement.' : '';

    function play(p) {
      const d = api.data(), now = Date.now(), box = $('jnB'), more = $('jnMore'), pos = $('jnPos'), foot = $('jnFoot'), time = $('jnTime'); clock = null; end = 0;
      $('jnWho').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.k === 'team') === team)));
      foot.hidden = true; time.hidden = true; if (waiting()) { box.replaceChildren(...sk(2)); return; }
      const ps = d.players, comp = Z.select(all(), { comp: true, days: 60 }, now), list = comp.filter((b) => b.g === p.tag), evs = online(d.rotation, now);
      const l = ideas({ list, all: comp, own: (p.brawlers || []).map((b) => b.name), evs, tag: p.tag, tags: ps.map((x) => x.tag), team, now });
      if (evs.length) end = Math.min(...evs.map((e) => Z.ms(e.end)));   // une map qui se termine change la liste : on redessine à ce moment
      if (!l.length) { box.replaceChildren(...nothing(d, list, evs)); return; }
      const key = (x) => Z.mapKey({ m: x.e.mode, mp: x.e.map }) + '|' + x.g.k, i = Math.max(0, l.findIndex((x) => key(x) === cur)), x = l[i], { e, g, mate: mt } = x; cur = key(x);
      const b = el('button', 'jn-b'), m = el('span', 'm'); b.type = 'button'; b.onclick = () => V2.brawlerSheet(g.k, g.bi); b.setAttribute('aria-label', nice(g.k) + ' sur ' + e.map + ', ' + mode(e.mode) + '. Voir ses statistiques');
      const im = el('span', 'jn-i'); if (g.bi) im.append(img(IMG.brawler(g.bi), null, '')); if (e.modeId != null) im.append(img(IMG.mode(e.modeId), 'mo', ''));
      m.append(el('b', null, nice(g.k)), el('span', null, 'sur ' + e.map), el('small', null, mode(e.mode))); b.append(im, m);
      const out = [b, el('p', 'jn-w', (g.on === 'map' ? wins(g) + ' sur cette map.' : wins(g) + ' dans ce mode, trop peu joué sur cette map.') + small(g) + partial())];
      if (mt) { const q = ps.find((z) => z.tag === mt.tag), r = el('p', 'jn-m'), t = el('span'); if (q.icon) r.append(img(IMG.icon(q.icon), null, '')); t.append(el('b', null, 'Avec ' + q.name), ' : ' + wins(mt) + ' ensemble ' + (mt.on === 'map' ? 'sur cette map.' : 'dans ce mode.')); r.append(t); out.push(r); }
      else if (team) out.push(el('p', 'note', 'Pas de coéquipier à conseiller ici d\'après vos matchs ensemble.'));
      box.replaceChildren(...out); clock = Z.ms(e.end); time.hidden = false; time.textContent = 'Map en ligne ' + left(clock - now);
      foot.hidden = false; more.hidden = l.length < 2; pos.textContent = l.length > 1 ? 'Idée ' + (i + 1) + ' sur ' + l.length : ''; more.onclick = () => { cur = key(l[(i + 1) % l.length]); draw('jnCard'); };
    }
    // Pas de conseil possible : on dit pourquoi, puis le meilleur mode s'il y en a un.
    function nothing(d, list, evs) {
      const why = evs.length ? 'Pas assez de bons résultats sur les maps en ligne pour conseiller un brawler.' : d.rotation && d.rotation.length ? 'La rotation enregistrée est terminée. Les nouvelles maps arrivent à la prochaine mise à jour.' : 'Les maps en ligne ne sont pas disponibles.';
      const g = bestMode(list, evs, team), out = [el('p', 'jn-w', why + partial())]; if (!g) { out.push(el('p', 'note', 'Il faut au moins 5 combats dans un mode pour en conseiller un.')); return out; }
      const r = el('div', 'jn-b'), im = el('span', 'jn-i md'), m = el('span', 'm'); if (g.mi != null) im.append(img(IMG.mode(g.mi), null, '')); m.append(el('b', null, mode(g.k)), el('span', null, wins(g) + ' (' + g.wr + ' %)'), el('small', null, g.live ? 'Ton meilleur mode en ligne' : 'Ton meilleur mode sur 60 jours')); r.append(im, m); out.push(r); return out;
    }

    const memo = {}; const tiltOf = (p) => { const s = p.tag + '|' + api.archive().ver + '|' + api.data().updatedAt; if (memo.s !== s) { memo.l = Z.select(all(), { tag: p.tag, days: 60 }, Date.now()); memo.t = tilt(memo.l); memo.s = s; } return memo; };
    const pc = (g) => el('b', null, g.wr + ' %');
    function pause(p) {
      const box = $('paB'); if (waiting()) { box.replaceChildren(...sk(1)); return; } const { after: a, rest: r, k } = tiltOf(p).t, q = el('p', 'pa-t'), n = (v) => v + (v > 1 ? ' combats' : ' combat');
      if (k === 'few') q.append(a.d < NEED ? 'Pas assez de combats pour le dire : ' + n(a.d) + ' après 2 défaites de suite, il en faut ' + NEED + '.' : 'Pas assez de combats pour le dire : il en faut ' + NEED + ' hors des séries de défaites, il y en a ' + r.d + '.');
      else q.append(k === 'none' ? 'Aucun effet visible : après 2 défaites de suite ou plus, tu gagnes ' : 'Après 2 défaites de suite ou plus, tu gagnes ' + (k === 'worse' ? 'moins' : 'plus') + ' souvent : ', pc(a), ' (' + n(a.d) + '), contre ', pc(r), ' le reste du temps (' + n(r.d) + ').' + (k === 'none' && a.wr !== r.wr ? ' Cet écart peut venir du hasard.' : ''));
      box.replaceChildren(q);
    }
    function banner(p) {
      const b = $('paNow'), c = waiting() ? null : tiltOf(p), s = c ? losing(c.l, Date.now()) : { n: 0 }; banEnd = 0; b.hidden = !(s.n >= 3 && c.t.k === 'worse'); if (b.hidden) return; banEnd = s.end;
      const q = el('p'); q.append('Après 2 défaites de suite ou plus, tu gagnes ', pc(c.t.after), ' de tes combats (' + c.t.after.d + '), contre ', pc(c.t.rest), ' le reste du temps (' + c.t.rest.d + ').'); b.replaceChildren(el('b', null, s.n + ' défaites de suite'), q);
    }

    // Même principe que ZV2.draw : seulement la section ouverte, et seulement si quelque chose a changé.
    function draw(force) {
      const d = api.data(); if (!d) return; const p = api.player(), a = api.archive(), s = [p.tag, a.ver, a.state, d.updatedAt, team].join('|'); if (ownerTag !== p.tag) { ownerTag = p.tag; cur = null; }
      [['paNow', banner], ['jnCard', play], ['paCard', pause]].forEach(([id, fn]) => {
        if (!open(id) || (typeof force === 'string' ? id !== force : !force && last[id] === s)) return; last[id] = s;
        try { fn(p); } catch (e) { console.warn('carte ' + id, e); last[id] = ''; if (id === 'paNow') $(id).hidden = true; else { if (id === 'jnCard') { clock = null; $('jnTime').hidden = $('jnFoot').hidden = true; } $(id).querySelector('.v2-body').replaceChildren(el('p', 'note', 'Impossible de calculer ce conseil pour le moment.')); } }
      });
    }
    $('jnWho').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; team = b.dataset.k === 'team'; cur = null; try { localStorage.setItem('cf-play', team ? 'team' : 'solo'); } catch (_) {} draw('jnCard'); };
    const tick = () => {
      if (document.hidden || !open('jnCard')) return; const now = Date.now(); if (end && end <= now) draw('jnCard'); if (banEnd && banEnd <= now) draw('paNow');
      if (clock) $('jnTime').textContent = 'Map en ligne ' + left(clock - now);
    };
    setInterval(tick, 1000); document.addEventListener('visibilitychange', tick);
    const v2 = V2.draw; V2.draw = (f) => { v2(f); draw(f); }; return V2;
  }
  root.ZJouer = { merge, online, blend, mate, ideas, bestMode, tilt, compare, losing, left, mount };
})(window);
