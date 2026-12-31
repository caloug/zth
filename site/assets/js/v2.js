// ZTH Stats — les cartes de la V2 (explorateur de combats, maps × brawlers, équipe, séances, records…).
// Les calculs sont dans stats.js (ZStats). app.js appelle ZV2(api) une fois, puis draw() à chaque rendu : seules les cartes de la
// section ouverte sont dessinées, et seulement si leurs données ou leurs réglages ont changé.
window.ZV2 = (api) => {
  const { $, el, F, IMG, img, mode, modeId, M, DT, DD, zDay, name: nice } = api, Z = window.ZStats;
  const S = { kind: 'all', days: 30, q: '', map: null, mode: null, brawler: null, sort: 'new', shown: 10, mxKind: 'trophy', mxSort: 'n', mxQ: '', mxAll: false, mxOpen: new Set(),
    seN: 3, seOpen: new Set(), trD: 7, tmD: 30, tmT: 'p', reT: 't', vsD: 30, bgQ: '', bgF: 'all', bgS: 'tr', bgAll: false, rkD: 30, rkO: false, brAll: false, dfMap: null, dfSel: {}, cnWho: 'me', cnSide: 'e', cnSort: 'n', cnAll: false,
    skF: 'all', skR: null, skQ: '', skAll: new Set(), skGem: false };
  const plural = (n, a, b) => F(n) + ' ' + (n > 1 ? b || a + 's' : a);
  const btn = (cls, txt, fn, label) => { const b = el('button', cls, txt); b.type = 'button'; if (fn) b.onclick = fn; if (label) b.setAttribute('aria-label', label); return b; };
  const flt = (host, items, cur, set, label) => { host.setAttribute('role', 'group'); if (label) host.setAttribute('aria-label', label); host.replaceChildren(...items.map(([k, t]) => { const b = btn(null, t, () => set(k)); b.setAttribute('aria-pressed', String(cur === k)); return b; })); };
  const col = (g) => g.wr == null ? 'var(--muted)' : g.wr >= 55 ? 'var(--ok)' : g.wr < 45 ? 'var(--bad)' : 'var(--fg)';
  const col10 = (g) => g.d >= 10 ? col(g) : 'var(--fg)';   // conseils : la couleur seulement à partir de 10 combats
  const vd = (g) => g.w + ' V · ' + g.l + ' D';
  const sk = (n, cls) => Array.from({ length: n }, () => { const d = el('div', 'sk ' + (cls || '')); d.setAttribute('aria-hidden', 'true'); return d; });
  const empty = (txt, action, fn) => { const d = el('div', 'empty v2-empty'); d.append(el('p', null, txt)); if (action) d.append(btn('btn', action, fn)); return d; };
  const stat = (lab, val, sub, color) => { const d = el('div', 'st'); const b = el('b', null, val); if (color) b.style.color = color; d.append(b, el('span', null, lab)); if (sub) d.append(el('small', null, sub)); return d; };
  const kindTxt = { all: 'Tous les combats', trophy: 'Trophées', ranked: 'Classé' };
  // Une ligne qu'on peut toucher : image, titre, détail, taux de victoire.
  const row = ({ src, round, title, sub, right, small, color, on, label }) => {
    const r = on ? btn('v2-row', null, on, label) : el('div', 'v2-row'); if (src) r.append(img(src, round ? 'rd' : '', '')); else r.classList.add('ni');
    const m = el('span', 'm'); m.append(el('b', null, title)); if (sub) m.append(el('small', null, sub)); const v = el('span', 'v'); const n = el('b', null, right); if (color) n.style.color = color; v.append(n); if (small) v.append(el('small', null, small)); r.append(m, v); return r;
  };

  // ---------- archive des combats (battles.json), complétée par les 25 derniers combats de data.json ----------
  let base = null, sig = '';
  const all = () => {
    const a = api.archive(), d = api.data(), s = a.ver + '|' + (d && d.updatedAt); if (base && sig === s) return base;
    const have = new Set(a.list.map((b) => b.g + b.t)), extra = [];
    ((d && d.players) || []).forEach((p) => ((p.recent && p.recent.list) || []).forEach((b) => { if (!have.has(p.tag + b.time)) extra.push({ g: p.tag, t: b.time, m: b.mode, mi: b.modeId, mp: b.map, id: b.mapId, ty: b.type, r: b.result, k: b.rank, tc: b.trophyChange, b: b.brawler, bi: b.brawlerId }); }));
    sig = s; return (base = a.list.concat(extra));
  };
  const old = (b) => ({ time: b.t, mode: b.m, modeId: b.mi, map: b.mp, mapId: b.id, type: b.ty, result: b.r, rank: b.k, trophyChange: b.tc, brawler: b.b, brawlerId: b.bi });
  const label = (b) => (b.mp || '') + ' ' + (b.b || '') + ' ' + mode(b.m || 'unknown');
  const ready = () => api.archive().state !== 'loading';
  const retry = () => { api.reloadArchive().then(() => draw(true)); draw(true); };
  // Prévient quand l'archive manque : on n'a alors que les 25 derniers combats.
  const note = (host) => { const a = api.archive(); host.replaceChildren(); host.hidden = !(a.state === 'error' || a.cached); if (host.hidden) return;
    if (a.state === 'error') host.append(el('span', null, a.list.length ? 'Impossible d\'actualiser les combats. Les derniers combats connus restent affichés.' : 'Impossible de charger l\'archive : seuls les derniers combats sont affichés.'), btn('lnk', 'Réessayer', retry));
    else host.append(el('span', null, 'Données archivées · dernière mise à jour connue')); };

  // ---------- feuille qui monte du bas (glisser vers le bas, toucher dehors ou Échap pour fermer) ----------
  function sheet(title, body, actions) {
    const close = M.modal({ title, body, actions: actions || [], sheet: true }), m = body.closest('.modal'); let y0 = null, dy = 0;
    m.addEventListener('touchstart', (e) => { y0 = m.scrollTop <= 0 && !e.target.closest('.scroll') ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
    m.addEventListener('touchmove', (e) => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); if (m.scrollTop > 0) dy = 0; if (!M.calm()) { m.style.transition = 'none'; m.style.transform = dy ? `translateY(${dy}px)` : ''; } }, { passive: true });
    m.addEventListener('touchend', () => { if (y0 == null) return; y0 = null; m.style.transition = ''; if (dy > 90) close(); else m.style.transform = ''; });
    return close;
  }
  // Choix dans une liste (map, mode, brawler, tri).
  function choose(title, items, cur, set) {
    const box = el('div', 'v2-list'); let close; items.forEach((it) => { const r = row({ src: it.src, title: it.title, sub: it.sub, right: it.k === cur ? '✓' : '', on: () => { close(); set(it.k); } }); if (it.k === cur) r.setAttribute('aria-current', 'true'); box.append(r); });
    if (!items.length) box.append(empty('Aucune donnée disponible')); close = sheet(title, box);
  }

  // ---------- aller à l'explorateur avec des filtres déjà posés ----------
  function goBattles(f) {
    Object.assign(S, { q: '', map: null, mode: null, brawler: null, shown: 10, sort: 'new', days: 60 }, f); $('exQ').value = S.q;
    api.setSub(f.kind || 'all'); api.setTab('combats/list', true);
    setTimeout(() => { draw(true); const c = $('exCard'); scrollTo({ top: Math.max(0, c.getBoundingClientRect().top + scrollY - 150), behavior: M.calm() ? 'instant' : 'smooth' }); }, M.calm() ? 0 : 160);
  }

  // ---------- 1. explorateur de combats ----------
  const daysItems = [[7, '7 jours'], [30, '30 jours'], [60, '60 jours']];
  const cur = (skip) => { const f = { tag: api.player().tag, kind: S.kind, days: S.days, q: S.q, map: S.map, mode: S.mode, brawler: S.brawler, sort: S.sort }; if (skip) f[skip] = null; return Z.select(all(), f, Date.now(), label); };
  const set = (o) => { Object.assign(S, o, { shown: 10 }); draw('exCard'); };
  function explorer(p) {
    $('batT').textContent = 'Combats · ' + p.name; note($('exNote'));
    flt($('exDays'), daysItems, S.days, (k) => set({ days: k }), 'Période');
    const chips = $('exChips'), keep = chips.scrollLeft, chip = (txt, on, fn, lab) => { const b = btn('fchip' + (on ? ' on' : ''), txt, fn, lab); b.append(el('i', null, on ? '✕' : '▾')); return b; };
    const pick = (dim, title, none, key, info, view) => { const v = S[dim];
      const g = v ? null : () => choose(title, Z.groupBy(cur(dim), key, info).sort((a, b) => b.n - a.n).map(view), null, (k) => set({ [dim]: k }));
      const txt = v ? (dim === 'map' ? v.split('|')[1] : dim === 'mode' ? mode(v) : nice(v)) : none; return chip(txt, !!v, v ? () => set({ [dim]: null }) : g, v ? 'Retirer le filtre ' + txt : none); };
    const sub = (g) => plural(g.n, 'combat') + (g.wr == null ? '' : ' · ' + g.wr + ' %');
    chips.replaceChildren(
      pick('map', 'Choisir une map', 'Toutes les maps', (b) => b.mp ? Z.mapKey(b) : null, Z.mapInfo, (g) => ({ k: g.k, title: g.map, sub: mode(g.mode || 'unknown') + ' · ' + sub(g), src: g.id ? IMG.map(g.id) : null })),
      pick('mode', 'Choisir un mode', 'Tous les modes', (b) => b.m, (b) => ({ mi: b.mi }), (g) => ({ k: g.k, title: mode(g.k), sub: sub(g), src: g.mi != null ? IMG.mode(g.mi) : null })),
      pick('brawler', 'Choisir un brawler', 'Tous les brawlers', (b) => b.b, Z.brawlerInfo, (g) => ({ k: g.k, title: nice(g.k), sub: sub(g), src: g.bi ? IMG.brawler(g.bi) : null })),
      chip(S.sort === 'old' ? 'Plus anciens' : 'Plus récents', false, () => choose('Trier', [{ k: 'new', title: 'Plus récents' }, { k: 'old', title: 'Plus anciens' }], S.sort, (k) => set({ sort: k })), 'Trier les combats'));
    chips.scrollLeft = keep; $('exClear').hidden = !S.q;
    const box = $('batL'), more = $('batMore'), sum = $('exSum');
    if (!ready() && !api.archive().list.length) { sum.replaceChildren(...sk(3, 'st')); box.replaceChildren(...sk(4, 'line')); box.setAttribute('aria-label', 'Chargement des combats…'); more.hidden = true; return; }
    box.removeAttribute('aria-label'); const l = cur(), s = Z.summary(l);
    sum.replaceChildren(stat('Combats', F(s.n)), stat('Victoires', F(s.w), s.l ? plural(s.l, 'défaite') : ''), stat('Taux de victoire', s.wr == null ? '—' : s.wr + ' %', s.d && s.d < 10 ? 'Échantillon limité' : '', col(s)));
    const x = $('exOther'); x.hidden = !s.o; x.textContent = s.o ? plural(s.o, 'combat amical, défi ou sans résultat, non compté', 'combats amicaux, défis ou sans résultat, non comptés') + ' dans le taux.' : '';
    if (!l.length) box.replaceChildren(empty('Aucun combat ne correspond à ces filtres.', 'Réinitialiser les filtres', () => { $('exQ').value = ''; S.kind !== 'all' && api.setSub('all'); set({ q: '', map: null, mode: null, brawler: null, days: 60, sort: 'new' }); }));
    else box.replaceChildren(...l.slice(0, S.shown).map((b) => api.battleRow(old(b))));
    const left = l.length - S.shown; more.hidden = left <= 0; more.textContent = 'Afficher ' + Math.min(20, left) + ' combats de plus'; more.onclick = () => { S.shown += 20; draw('exCard'); };
  }
  { let t; const q = $('exQ'); q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => set({ q: q.value }), 120); }); q.addEventListener('keydown', (e) => { if (e.key === 'Enter') q.blur(); }); $('exClear').onclick = () => { q.value = ''; set({ q: '' }); q.focus(); }; }

  // ---------- 2. détail d'un combat ----------
  function battleExtras(b, wrap) {
    if (b.mapId) { const i = img(IMG.map(b.mapId), 'bd-map', 'Carte ' + (b.map || '')); i.onerror = () => i.remove(); wrap.prepend(i); }
    if (!b.map || !b.brawler || (b.result !== 'win' && b.result !== 'loss' && b.rank == null)) wrap.append(el('p', 'note', 'Certains détails de ce combat ne sont pas disponibles.'));
    const me = all().find((x) => x.g === api.player().tag && x.t === b.time && (x.mp || null) === (b.map || null)), l = me ? Z.mates(all(), me) : [];
    if (me && Z.known(me)) { const g = el('div', 'lineup'); [['Ton équipe', [me.bi, ...me.a]], ['En face', me.e]].forEach(([t, ids]) => { const x = el('div'), r = el('div', 'r'); ids.forEach((id) => { const i = id ? img(IMG.brawler(id), null, bn(id)) : null; if (i) { i.title = bn(id); r.append(i); } }); x.append(el('small', null, t), r, el('span', null, ids.filter(Boolean).map(bn).join(', '))); g.append(x); }); wrap.append(g); }
    if (!l.length) return;
    const h = el('div', 'v2-list'); h.append(el('h3', 'sub', 'Autres joueurs ZTH dans ce match')); l.forEach((x) => { const p = api.data().players.find((z) => z.tag === x.g); if (p) h.append(row({ src: x.bi ? IMG.brawler(x.bi) : null, title: p.name, sub: nice(x.b), right: '' })); }); wrap.append(h);
  }

  // ---------- 3. performance par map (map × brawler) ----------
  function maps(p) {
    const kind = S.kind === 'all' ? S.mxKind : S.kind, k = $('mxKind'); k.hidden = S.kind !== 'all';
    flt(k, [['trophy', 'Trophées'], ['ranked', 'Classé']], S.mxKind, (v) => { S.mxKind = v; S.mxAll = false; draw('mxCard'); }, 'Type de combats');
    $('mxT').textContent = 'Performance par map · ' + kindTxt[kind]; const box = $('mxL'), more = $('mxMore');
    if (!ready() && !api.archive().list.length) { box.replaceChildren(...sk(4, 'line')); more.hidden = true; $('mxN').textContent = 'Analyse des performances…'; return; }
    let l = Z.matrix(Z.select(all(), { tag: p.tag, kind }, Date.now())); const total = l.length, q = Z.norm(S.mxQ), worst = l.filter((m) => m.d >= 5).sort((a, b) => Z.byRate(b, a))[0];
    if (q) l = l.filter((m) => Z.norm(m.map + ' ' + mode(m.mode || 'unknown')).includes(q));
    if (S.mxSort !== 'n') l = l.filter((m) => m.d >= 3).sort((a, b) => S.mxSort === 'best' ? Z.byRate(a, b) : Z.byRate(b, a));
    const vis = l.slice(0, S.mxAll ? 60 : 5); box.replaceChildren(...vis.map((m) => mapCard(m, kind)));
    if (!vis.length) box.replaceChildren(empty(!total ? 'Pas encore de combats enregistrés dans ce type de partie.' : q ? 'Aucune map ne correspond à ta recherche.' : 'Il faut au moins 3 combats sur une map pour la classer.'));
    more.hidden = l.length <= vis.length; more.textContent = 'Afficher les ' + l.length + ' maps'; more.onclick = () => { S.mxAll = true; draw('mxCard'); };
    $('mxN').textContent = (worst && worst.wr < 45 ? 'Map la plus difficile : ' + worst.map + ' (' + worst.wr + ' % sur ' + worst.d + ' combats). ' : '') + 'Combats des 60 derniers jours. Un brawler est proposé à partir de 3 combats ; sous 10, c\'est une tendance provisoire. Au Survivant, une victoire = finir dans la première moitié.';
  }
  function mapCard(m, kind) {
    const c = el('div', 'mx'), id = kind + m.k, open = S.mxOpen.has(id), h = btn('mx-h', null, () => { const o = !S.mxOpen.has(id); o ? S.mxOpen.add(id) : S.mxOpen.delete(id); c.classList.toggle('open', o); h.setAttribute('aria-expanded', String(o)); if (o) fill(); });
    h.setAttribute('aria-expanded', String(open)); const ic = el('span', 'mp-i'); if (m.id) ic.append(img(IMG.map(m.id), 'mm', '')); if (m.mi != null) ic.append(img(IMG.mode(m.mi), 'mo', ''));
    const n = el('span', 'm'); n.append(el('b', null, m.map), el('small', null, mode(m.mode || 'unknown') + ' · ' + plural(m.n, 'combat'))); const v = el('span', 'v'), r = el('b', null, m.wr == null ? '—' : m.wr + ' %'); r.style.color = col(m); v.append(r, el('small', null, vd(m)));
    const b = el('span', 'mx-best'); if (m.best.length) { const t = m.best[0]; if (t.bi) b.append(img(IMG.brawler(t.bi), null, '')); b.append(el('span', null, m.best.slice(0, 2).map((x) => nice(x.brawler)).join(' et ') + (m.best.length > 2 ? ' +' + (m.best.length - 2) : '') + ' · ' + t.wr + ' % sur ' + t.d), el('em', 'cf ' + Z.confidence(t.d).k, Z.confidence(t.d).label)); } else b.append(el('span', null, 'Pas assez de combats pour conseiller un brawler'));
    h.append(ic, n, v, b); const d = el('div', 'mx-d'), fill = () => { if (d.firstChild) return; d.append(...m.brawlers.map((x) => row({ src: x.bi ? IMG.brawler(x.bi) : null, title: nice(x.brawler), sub: vd(x) + (x.d < 3 ? ' · pas assez de combats' : ''), right: x.wr == null ? '—' : x.wr + ' %', small: plural(x.n, 'combat'), color: x.d < 3 ? 'var(--muted)' : col(x), label: 'Voir les combats de ' + nice(x.brawler) + ' sur ' + m.map, on: () => goBattles({ map: m.k, brawler: x.brawler, kind }) }))); };
    c.classList.toggle('open', open); if (open) fill(); c.append(h, d); return c;
  }
  { let t; const q = $('mxQ'); q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { S.mxQ = q.value; S.mxAll = false; draw('mxCard'); }, 120); }); $('mxS').onchange = (e) => { S.mxSort = e.target.value; S.mxAll = false; draw('mxCard'); }; }

  // ---------- 4. séances de jeu ----------
  const clock = (t) => { const z = api.zp(new Date(Z.ms(t))); return z.h + 'h' + String(z.mi).padStart(2, '0'); }, dayTxt = (t) => { const d = zDay(new Date(Z.ms(t))), n = zDay(new Date()), y = zDay(new Date(Date.now() - 864e5)); return d === n ? 'Aujourd\'hui' : d === y ? 'Hier' : api.DDay.format(new Date(Z.ms(t))).replace(/^./, (c) => c.toUpperCase()); };
  const signed = (v) => (v > 0 ? '+' : '') + F(v);
  const wait = (box, n) => { if (ready() || api.archive().list.length) return false; box.replaceChildren(...sk(n, 'line')); return true; };
  function sessions(p) {
    const box = $('seL'), more = $('seMore'); more.hidden = true; if (wait(box, 3)) return;
    const l = Z.sessions(Z.select(all(), { tag: p.tag, kind: S.kind, days: 60 }, Date.now())); if (!l.length) { box.replaceChildren(empty('Aucune séance enregistrée pour cette période.')); return; }
    box.replaceChildren(...l.slice(0, S.seN).map((s) => {
      const c = el('div', 'mx se'), id = p.tag + s.from, h = btn('mx-h se-h', null, () => { const o = !S.seOpen.has(id); o ? S.seOpen.add(id) : S.seOpen.delete(id); c.classList.toggle('open', o); h.setAttribute('aria-expanded', String(o)); if (o) fill(); }); h.setAttribute('aria-expanded', String(S.seOpen.has(id)));
      const m = el('span', 'm'), min = Math.round((Z.ms(s.to) - Z.ms(s.from)) / 6e4); m.append(el('b', null, dayTxt(s.from)), el('small', null, clock(s.from) + (s.n > 1 ? ' → ' + clock(s.to) + (min >= 60 ? ' · ' + Math.floor(min / 60) + ' h ' + String(min % 60).padStart(2, '0') : ' · ' + min + ' min') : '')));
      const v = el('span', 'v'), r = el('b', null, s.tc != null ? signed(s.tc) + ' trophées' : vd(s)); if (s.tc != null) { r.style.color = s.tc > 0 ? 'var(--ok)' : s.tc < 0 ? 'var(--bad)' : ''; v.append(r, el('small', null, vd(s) + (s.d > 1 ? ' · ' + s.wr + ' %' : ''))); } else v.append(r, el('small', null, s.d > 1 ? s.wr + ' %' : plural(s.n, 'combat')));
      const bar = el('span', 'se-b'); bar.setAttribute('aria-hidden', 'true'); s.list.forEach((b) => bar.append(el('i', b.r === 'win' ? 'w' : b.r === 'loss' ? 'l' : ''))); h.append(m, v, bar);
      const d = el('div', 'mx-d'), fill = () => { if (!d.firstChild) d.append(...[...s.list].reverse().map((b) => { const x = api.battleRow(old(b)); const t = x.querySelector('.r small'); if (t) t.textContent = (b.tc != null && Z.isTrophy(b) ? signed(b.tc) + ' · ' : '') + clock(b.t); return x; })); };
      if (S.seOpen.has(id)) { c.classList.add('open'); fill(); } c.append(h, d); return c; }));
    more.hidden = l.length <= S.seN; more.textContent = 'Afficher plus de séances'; more.onclick = () => { S.seN += 8; draw('seCard'); };
  }

  // Accueil : la journée du joueur, ou sa dernière séance s'il n'a pas encore joué.
  function today(p) {
    const now = Date.now(), n = zDay(new Date(now)), l = Z.select(all(), { tag: p.tag, comp: true, days: 60 }, now), ses = Z.sessions(l)[0], c = $('tdCard'); c.hidden = !ses; if (!ses) return;
    const day = l.filter((b) => zDay(new Date(Z.ms(b.t))) === n).sort((a, b) => Z.ms(a.t) - Z.ms(b.t)), on = day.length > 0, g = on ? day : ses.list, s = Z.summary(g), tc = g.filter((b) => Z.isTrophy(b) && Number.isFinite(b.tc)), sum = tc.reduce((a, b) => a + b.tc, 0);
    $('tdT').textContent = on ? 'Aujourd\'hui' : 'Dernière séance'; $('tdS').textContent = on ? 'dernier combat à ' + clock(day[day.length - 1].t) : dayTxt(ses.from) + ', ' + clock(ses.from);
    const st = el('div', 'sts'), bar = el('div', 'se-b'); st.append(stat('Combats', F(s.n)), stat('Victoires', F(s.w), plural(s.l, 'défaite') + (s.d >= 10 ? ' · ' + s.wr + ' %' : '')), stat('Trophées', tc.length ? signed(sum) : '—', tc.length ? '' : 'Que du Classé', sum > 0 ? 'var(--ok)' : sum < 0 ? 'var(--bad)' : ''));
    bar.setAttribute('aria-hidden', 'true'); g.forEach((b) => bar.append(el('i', b.r === 'win' ? 'w' : b.r === 'loss' ? 'l' : ''))); $('tdB').replaceChildren(st, bar);
  }

  // ---------- 5. évolution : deux périodes de même durée comparées ----------
  function trends(p) {
    const D = S.trD, now = Date.now(); flt($('trP'), [[7, '7 jours'], [14, '14 jours'], [30, '30 jours']], D, (k) => { S.trD = k; draw('trCard'); }, 'Période'); $('trT').textContent = 'Évolution · ' + p.name; const box = $('trB'); if (wait(box, 3)) return;
    const l = Z.select(all(), { tag: p.tag, kind: S.kind, comp: true, days: 60 }, now), t = Z.trend(l, D, now), pts = (api.hist() || {}).points, from = now - D * 864e5, tr = Z.change(pts, p.tag, 'tr', from), elo = Z.change(pts, p.tag, 'elo', from);
    const g = (v) => v > 0 ? 'var(--ok)' : v < 0 ? 'var(--bad)' : '', dt = (d) => signed(d).replace('.', ',') + ' pts', st = el('div', 'sts');
    st.append(stat('Taux de victoire', t.cur.wr == null ? '—' : t.cur.wr + ' %', t.delta != null ? dt(t.delta) : 'Échantillon limité', col(t.cur)), stat('Trophées', tr ? signed(tr.d) : '—', tr ? '' : 'Pas assez de relevés', tr ? g(tr.d) : ''), stat('Points Classé', elo ? signed(elo.d) : '—', elo ? '' : 'Pas de relevé', elo ? g(elo.d) : ''));
    const txt = { up: 'Le taux de victoire progresse.', down: 'Le taux de victoire est en baisse.', flat: 'Le taux de victoire reste stable.', none: 'Pas assez de combats pour dégager une tendance.' }[t.k], de = el('details', 'v2-more ' + t.k); de.append(el('summary', null, txt), el('p', 'note', 'Ces ' + D + ' jours : ' + vd(t.cur) + (t.cur.wr != null ? ' (' + t.cur.wr + ' %)' : '') + '. Les ' + D + ' jours d\'avant : ' + vd(t.prev) + (t.prev.wr != null ? ' (' + t.prev.wr + ' %)' : '') + '. Il faut 10 combats décidés dans chaque période, et 3 points d\'écart pour parler de hausse ou de baisse. ' + (S.kind === 'all' ? 'Trophées et Classé réunis.' : 'Seulement les combats ' + (S.kind === 'ranked' ? 'classés.' : 'à trophées.'))));
    const ms = Z.groupBy(l.filter((b) => Z.ms(b.t) >= from), (b) => b.m, (b) => ({ mi: b.mi })).sort((a, b) => b.n - a.n).slice(0, 5), li = el('div', 'v2-list');
    ms.forEach((m) => { const x = Z.trend(l.filter((b) => b.m === m.k), D, now); li.append(row({ src: m.mi != null ? IMG.mode(m.mi) : null, title: mode(m.k), sub: vd(m) + (x.delta != null ? ' · ' + x.prev.wr + ' % avant' : ''), right: m.wr == null ? '—' : m.wr + ' %', small: x.delta != null ? dt(x.delta) : m.d < 10 ? 'Échantillon limité' : '', color: col(m), on: () => goBattles({ mode: m.k, kind: S.kind, days: D > 7 ? (D > 30 ? 60 : 30) : 7 }), label: 'Voir les combats en ' + mode(m.k) })); });
    box.replaceChildren(st, de, ...(ms.length ? [el('h3', 'sub', 'Par mode'), li] : []));
  }

  // ---------- 6. analyse de l'équipe : chaque match compté une seule fois ----------
  function team() {
    flt($('tmP'), daysItems, S.tmD, (k) => { S.tmD = k; draw('tmCard'); }, 'Période'); const box = $('tmB'); if (wait(box, 4)) return;
    const ps = api.data().players, l = Z.select(all(), { comp: true, days: S.tmD }, Date.now()).filter((b) => ps.some((p) => p.tag === b.g)), mt = Z.teamMatches(l), s = Z.summary(mt), tg = Z.summary(mt.filter((m) => m.tags.length > 1)), so = Z.summary(mt.filter((m) => m.tags.length < 2));
    if (!mt.length) { box.replaceChildren(empty('Pas assez de combats pour analyser l\'équipe.')); return; }
    const st = el('div', 'sts'); st.append(stat('Matchs de l\'équipe', F(s.n)), stat('Victoires', F(s.w), plural(s.l, 'défaite')), stat('Taux de victoire', s.wr == null ? '—' : s.wr + ' %', s.d < 5 ? 'Échantillon trop limité' : '', col(s)));
    const two = el('div', 'duo-st'), sd = (t, x) => { const d = el('div', 'st'), b = el('b', null, x.d < 5 ? '—' : x.wr + ' %'); if (x.d >= 5) b.style.color = col(x); d.append(b, el('span', null, t), el('small', null, x.d < 5 ? 'Échantillon trop limité' : vd(x))); return d; }; two.append(sd('Quand vous jouez ensemble', tg), sd('Quand vous jouez séparément', so));
    const tabs = el('div', 'flt wide'); flt(tabs, [['p', 'Joueurs'], ['m', 'Modes'], ['c', 'Maps'], ['b', 'Brawlers']], S.tmT, (k) => { S.tmT = k; draw('tmCard'); }, 'Détail'); const li = el('div', 'v2-list'), pc = (g) => ({ right: g.d < 5 ? '—' : g.wr + ' %', color: g.d < 5 ? 'var(--muted)' : col(g), small: g.d < 5 ? 'Échantillon trop limité' : vd(g) });
    if (S.tmT === 'p') ps.map((p) => Object.assign({ p }, Z.summary(l.filter((b) => b.g === p.tag)))).sort((a, b) => b.n - a.n).forEach((g) => li.append(row({ src: g.p.icon ? IMG.icon(g.p.icon) : null, round: true, title: g.p.name, sub: plural(g.n, 'combat'), ...pc(g), label: 'Voir le profil de ' + g.p.name, on: () => { api.setSel(g.p.tag); api.setTab('overview', true); scrollTo({ top: 0, behavior: 'instant' }); } })));
    if (S.tmT === 'm') Z.groupBy(mt, (b) => b.m, (b) => ({ mi: b.mi })).sort((a, b) => b.n - a.n).slice(0, 8).forEach((g) => li.append(row({ src: g.mi != null ? IMG.mode(g.mi) : null, title: mode(g.k), sub: plural(g.n, 'match', 'matchs'), ...pc(g), label: 'Voir mes combats en ' + mode(g.k), on: () => goBattles({ mode: g.k }) })));
    if (S.tmT === 'c') Z.groupBy(mt.filter((b) => b.mp), Z.mapKey, Z.mapInfo).sort((a, b) => b.n - a.n).slice(0, 8).forEach((g) => li.append(row({ src: g.id ? IMG.map(g.id) : null, title: g.map, sub: mode(g.mode || 'unknown') + ' · ' + plural(g.n, 'match', 'matchs'), ...pc(g), label: 'Voir mes combats sur ' + g.map, on: () => goBattles({ map: g.k }) })));
    if (S.tmT === 'b') Z.groupBy(l, (b) => b.b, Z.brawlerInfo).sort((a, b) => b.n - a.n).slice(0, 8).forEach((g) => { const who = ps.filter((p) => l.some((b) => b.g === p.tag && b.b === g.k)); li.append(row({ src: g.bi ? IMG.brawler(g.bi) : null, title: nice(g.k), sub: plural(g.n, 'combat') + ' · ' + (who.length > 1 ? plural(who.length, 'joueur') : who[0].name), ...pc(g), label: 'Voir ' + nice(g.k), on: () => brawlerSheet(g.k, g.bi) })); });
    box.replaceChildren(st, two, tabs, li, el('p', 'note', S.tmT === 'b' ? 'Chaque joueur choisit son brawler : ici, on compte un combat par joueur.' : 'Un match joué à plusieurs ne compte qu\'une fois, quand il apparaît dans l\'archive de plusieurs joueurs ZTH.'));
  }

  // ---------- 7. records du joueur : officiels (API) ou observés par le site ----------
  const day = (ms) => new Date(ms).toLocaleDateString('fr-CH', { timeZone: 'Europe/Zurich', day: 'numeric', month: 'long', year: 'numeric' });
  function records(p) {
    $('reT').textContent = 'Records · ' + p.name; flt($('reC'), [['t', 'Trophées'], ['r', 'Classé'], ['b', 'Combats'], ['g', 'Progression']], S.reT, (k) => { S.reT = k; draw('reCard'); }, 'Catégorie'); const box = $('reB'); if (wait(box, 3)) return;
    const pts = (api.hist() || {}).points || [], since = pts.length ? 'relevés depuis le ' + day(Date.parse(pts[0].t)) : '', l = Z.select(all(), { tag: p.tag, comp: true }, Date.now()), out = [], R = p.ranked || {}, add = (title, right, sub, o) => right != null && out.push(row({ title, right, sub, ...o }));
    if (S.reT === 't') { add('Record de trophées', p.highestTrophies ? F(p.highestTrophies) : null, 'Officiel, depuis la création du compte'); const h = Z.highest(Z.series(pts, p.tag, 'tr')); if (h) add('Plus haut observé', F(h[1]), 'Le ' + day(h[0]) + ' · ' + since); const t = p.topBrawler; if (t) add('Meilleur brawler', F(t.trophies), nice(t.name) + ' · officiel', { src: t.id ? IMG.brawler(t.id) : null, on: () => brawlerSheet(t.name, t.id), label: 'Voir ' + nice(t.name) }); }
    if (S.reT === 'r') { if (R.highestAllTimeRankedRank) add('Meilleur rang', F(R.highestAllTimeRankedElo) + ' pts', api.rankTier(R.highestAllTimeRankedRank).name + ' · officiel, tous les temps', { src: IMG.rank(R.highestAllTimeRankedRank) }); if (R.highestSeasonRankedRank) add('Record de la saison', F(R.highestSeasonRankedElo) + ' pts', api.rankTier(R.highestSeasonRankedRank).name + ' · officiel', { src: IMG.rank(R.highestSeasonRankedRank) }); const h = Z.highest(Z.series(pts, p.tag, 'elo')); if (h) add('Plus haut observé', F(h[1]) + ' pts', 'Le ' + day(h[0]) + ' · ' + since); }
    if (S.reT === 'b') { const s = l.length >= 10 ? Z.streak(l) : null, link = (f) => ({ on: () => goBattles(f), label: 'Voir ces combats' }); if (p.bestStreak && p.bestStreak.n) add('Plus longue série avec un brawler', p.bestStreak.n + ' V', nice(p.bestStreak.brawler) + ' · officiel'); if (s) add('Plus longue série observée', s.n + ' V', 'Le ' + day(Z.ms(s.from)) + ' · combats archivés, 60 jours');
      const top = (a) => a.sort((x, y) => y.n - x.n)[0], m = top(Z.groupBy(l, (b) => b.m, (b) => ({ mi: b.mi }))), b = top(Z.groupBy(l, (x) => x.b, Z.brawlerInfo)), mp = Z.groupBy(l.filter((x) => x.mp), Z.mapKey, Z.mapInfo).filter((x) => x.d >= 5).sort(Z.byScore)[0];
      if (m) add('Mode le plus joué', F(m.n), mode(m.k) + ' · 60 jours', { src: m.mi != null ? IMG.mode(m.mi) : null, ...link({ mode: m.k }) }); if (b) add('Brawler le plus utilisé', F(b.n), nice(b.k) + ' · 60 jours', { src: b.bi ? IMG.brawler(b.bi) : null, ...link({ brawler: b.k }) }); if (mp) add('Meilleure map', mp.wr + ' %', mp.map + ' · ' + vd(mp) + ' · ' + Z.confidence(mp.d).label.toLowerCase(), { src: mp.id ? IMG.map(mp.id) : null, ...link({ map: mp.k }) }); }
    if (S.reT === 'g') { const d = Z.bestDay(pts, p.tag, zDay), s = Z.sessions(l).filter((x) => x.tc > 0).sort((a, b) => b.tc - a.tc)[0]; if (d) add('Meilleure journée', '+' + F(d.d), 'Le ' + day(Date.parse(d.day + 'T12:00:00Z')) + ' · ' + since); if (s) add('Meilleure séance', '+' + F(s.tc), 'Le ' + day(Z.ms(s.from)) + ' · ' + vd(s)); [[7, 'Sur 7 jours'], [30, 'Sur 30 jours']].forEach(([n, t]) => { const c = Z.change(pts, p.tag, 'tr', Date.now() - n * 864e5); if (c) add(t, signed(c.d), 'Trophées, du ' + day(c.from) + ' au ' + day(c.to), { color: c.d > 0 ? 'var(--ok)' : c.d < 0 ? 'var(--bad)' : '' }); }); }
    box.replaceChildren(...(out.length ? out : [empty('Aucun record disponible pour cette catégorie.')]));
  }

  // ---------- 8. face-à-face dans le temps ----------
  function versus() {
    const [ta, tb] = api.vs(), ps = api.data().players, a = ps.find((x) => x.tag === ta), b = ps.find((x) => x.tag === tb), box = $('vsB'); if (!a || !b || a === b) { box.replaceChildren(); return; }
    flt($('vsP'), [[7, '7 j'], [30, '30 j'], [90, '90 j'], [0, 'Tout']], S.vsD, (k) => { S.vsD = k; draw('vsCard'); }, 'Période'); if (wait(box, 3)) return;
    const pts = (api.hist() || {}).points || [], now = Date.now(), from = S.vsD ? now - S.vsD * 864e5 : -Infinity, ch = (x, k) => Z.change(pts, x.tag, k, from), wr = (x) => Z.summary(Z.select(all(), { tag: x.tag, comp: true, days: Math.min(S.vsD || 60, 60) }, now));
    const line = (t, x, y, f, sub, sure) => { const r = el('div', 'vs-r'), one = (v, w) => { const s = el('b', w ? 'win' : '', v == null ? '—' : f(v)); return s; }, best = sure && x != null && y != null && x !== y; const m = el('span', null, t); if (sub) m.append(el('small', null, sub)); r.append(one(x, best && x > y), m, one(y, best && y > x)); return r; };
    const A = [ch(a, 'tr'), ch(a, 'elo'), wr(a)], B = [ch(b, 'tr'), ch(b, 'elo'), wr(b)], g = el('div', 'vs'), w5 = (s) => s.d >= 5 ? s.wr : null;
    g.append(line('Trophées gagnés', A[0] && A[0].d, B[0] && B[0].d, signed, '', true), line('Points Classé gagnés', A[1] && A[1].d, B[1] && B[1].d, signed, '', true), line('Taux de victoire', w5(A[2]), w5(B[2]), (v) => v + ' %', F(A[2].d) + ' et ' + F(B[2].d) + ' combats' + (!S.vsD || S.vsD > 60 ? ', 60 jours' : ''), A[2].d >= 10 && B[2].d >= 10));
    const ser = [[a, '#2F7CF6'], [b, '#FF9F0A']].map(([x, color]) => { const s = Z.series(pts, x.tag, 'tr', from), z = s.length ? s[0][1] : 0; return { name: x.name, color, pts: s.map(([t, v]) => [t, v - z]) }; }).filter((s) => s.pts.length > 1), c = el('div', 'chart'); let short = ''; box.replaceChildren(g, el('h3', 'sub', 'Trophées gagnés depuis le début de la période'), c);
    if (ser.length < 2) { c.append(empty('Historique insuffisant pour comparer cette période.')); }
    else { api.lineChart(c, ser, { zero: true, height: 200, label: 'Progression de ' + a.name + ' et ' + b.name, fmtX: (x) => DD.format(new Date(x)), tipTitle: (x) => DT.format(new Date(x)), tipVal: (v) => signed(v) + ' trophées' }); const lg = el('div', 'legend'); ser.forEach((s) => { const x = el('span'), i = el('i'); i.style.background = s.color; x.append(i, s.name); lg.append(x); }); box.append(lg); const d0 = Math.abs(ser[0].pts[0][0] - ser[1].pts[0][0]); if (d0 > 2 * 864e5) short = 'L\'historique ne commence pas le même jour pour les deux joueurs. '; }
    box.append(el('p', 'note', short + 'Gains calculés entre le premier et le dernier relevé de la période.'));
  }

  // ---------- 9. explorateur de brawlers ----------
  const perf = (tag) => { const m = new Map(); Z.groupBy(Z.select(all(), { tag, comp: true }, Date.now()), (b) => b.b, Z.brawlerInfo).forEach((g) => m.set(g.k, g)); return m; };
  const count = (v) => Array.isArray(v) ? v.length : Number.isFinite(+v) ? +v : 0;
  function brawlers(p) {
    const st = perf(p.tag), own = p.brawlers || [], tot = (api.data().allBrawlers || []).length || p.brawlersTotal, ids = new Set(own.map((b) => b.id)), q = Z.norm(S.bgQ), z = { n: 0, w: 0, d: 0 }, of = (b) => st.get(b.name) || z; $('bgT').textContent = 'Brawlers · ' + own.length + ' / ' + tot;
    flt($('bgF'), [['all', 'Tous'], ['max', 'Niveau 11'], ['best', 'Performants']], S.bgF, (k) => { S.bgF = k; S.bgAll = false; draw('bgCard'); }, 'Filtre');
    const by = { tr: (a, b) => b.trophies - a.trophies, pw: (a, b) => b.power - a.power, st: (a, b) => (b.maxStreak || 0) - (a.maxStreak || 0), nm: (a, b) => a.name.localeCompare(b.name), n: (a, b) => of(b).n - of(a).n, w: (a, b) => of(b).w - of(a).w, wr: (a, b) => (of(b).d >= 5) - (of(a).d >= 5) || Z.byRate(of(a), of(b)) }, key = S.bgF === 'best' && S.bgS === 'tr' ? 'wr' : S.bgS;
    let l = own.filter((b) => (!q || Z.norm(b.name).includes(q)) && (S.bgF !== 'max' || b.power === 11) && (S.bgF !== 'best' || (of(b).d >= 5 && of(b).wr >= 55))).sort((a, b) => by[key](a, b) || b.trophies - a.trophies);
    const lock = S.bgF === 'all' ? (api.data().allBrawlers || []).filter((b) => !ids.has(b.id) && (!q || Z.norm(b.name).includes(q))) : [], LIM = innerWidth < 700 ? 12 : 32, n = l.length + lock.length, box = $('bg');
    const card = (b, off) => { const g = of(b), c = btn('bc' + (off ? ' lock' : ''), null, () => brawlerSheet(b.name, b.id), nice(b.name) + (off ? ', pas débloqué' : ', ' + F(b.trophies) + ' trophées, niveau ' + b.power)); c.append(img(IMG.brawler(b.id), null, '')); if (!off) { c.append(el('span', 'bc-p' + (b.power === 11 ? ' max' : ''), String(b.power))); if (b.prestige) c.append(el('span', 'bc-x', '★'.repeat(Math.min(3, b.prestige)))); }
      c.append(el('span', 'bc-t', nice(b.name)), el('span', 'bc-s', off ? 'Pas débloqué' : S.bgS === 'st' && key === 'st' ? 'Série de ' + (b.maxStreak || 0) : F(b.trophies))); if (!off) { const x = el('span', 'bc-w', g.d >= 5 ? g.wr + ' %' : g.n ? plural(g.n, 'combat') : '—'); if (g.d >= 5) { x.style.color = col(g); x.append(el('small', null, ' · ' + F(g.n))); } c.append(x); } return c; };
    box.replaceChildren(...l.map((b) => [b, 0]).concat(lock.map((b) => [b, 1])).slice(0, S.bgAll ? 999 : LIM).map(([b, o]) => card(b, o))); if (!n) box.replaceChildren(empty(q ? 'Aucun brawler ne correspond à ta recherche.' : S.bgF === 'best' ? 'Aucun brawler à 55 % ou plus avec au moins 5 combats.' : 'Aucun brawler niveau 11.'));
    const m = $('bgMore'); m.hidden = S.bgAll || n <= LIM; m.textContent = 'Afficher les ' + n + ' brawlers'; m.onclick = () => { S.bgAll = true; draw('bgCard'); }; $('bgS').value = S.bgS;
  }
  function brawlerSheet(name, id) {
    const p = api.player(), b = (p.brawlers || []).find((x) => x.name === name), l = Z.select(all(), { tag: p.tag, comp: true, brawler: name }, Date.now()), w = el('div', 'bs'); let close; const jump = (f) => () => { close(); goBattles({ brawler: name, ...f }); };
    const h = el('div', 'bs-h'); if (id) h.append(img(IMG.brawler(id), null, '')); const t = el('div'); t.append(el('b', null, nice(name)), el('small', null, b ? 'Niveau ' + b.power + (b.prestige ? ' · Prestige ' + b.prestige : '') : p.name + ' ne l\'a pas débloqué')); h.append(t); w.append(h);
    if (b) { const s = el('div', 'sts'); s.append(stat('Trophées', F(b.trophies)), stat('Record', F(b.highestTrophies)), stat('Meilleure série', b.maxStreak ? b.maxStreak + ' V' : '—')); w.append(s); const eq = [[count(b.sp), 'pouvoir stellaire', 'pouvoirs stellaires'], [count(b.gadgets), 'gadget', 'gadgets'], [count(b.gears), 'équipement', 'équipements']].filter((x) => x[0]).map(([n, a, z]) => plural(n, a, z)); if (count(b.hc)) eq.push('hypercharge'); w.append(el('p', 'note', eq.length ? 'Débloqué : ' + eq.join(', ') + '.' : 'Aucun gadget ni pouvoir stellaire débloqué.')); }
    const kinds = [['trophy', 'En trophées'], ['ranked', 'En Classé']].map(([k, tx]) => [k, tx, Z.summary(l.filter((x) => Z.ofKind(x, k)))]); w.append(el('h3', 'sub', 'Combats de ' + p.name + ' · 60 jours'));
    if (!l.length) w.append(el('p', 'note', 'Pas assez de combats archivés pour analyser ce brawler.'));
    else { const d = el('div', 'duo-st'); kinds.forEach(([, tx, s]) => { const x = el('div', 'st'), v = el('b', null, s.d < 5 ? '—' : s.wr + ' %'); if (s.d >= 5) v.style.color = col(s); x.append(v, el('span', null, tx), el('small', null, s.d ? vd(s) + (s.d < 10 ? ' · échantillon limité' : '') : 'Aucun combat')); d.append(x); }); w.append(d);
      const mp = Z.groupBy(l.filter((x) => x.mp), Z.mapKey, Z.mapInfo).filter((g) => g.d >= 3).sort(Z.byScore).slice(0, 4), md = Z.groupBy(l, (x) => x.m, (x) => ({ mi: x.mi })).sort((a, c) => c.n - a.n).slice(0, 4), ls = (ti, a, f) => { if (!a.length) return; const x = el('div', 'v2-list'); a.forEach((g) => x.append(row(f(g)))); w.append(el('h3', 'sub', ti), x); };
      ls('Meilleures maps', mp, (g) => ({ src: g.id ? IMG.map(g.id) : null, title: g.map, sub: mode(g.mode || 'unknown') + ' · ' + Z.confidence(g.d).label.toLowerCase(), right: g.wr + ' %', small: vd(g), color: col(g), on: jump({ map: g.k }), label: 'Voir les combats sur ' + g.map })); ls('Modes joués', md, (g) => ({ src: g.mi != null ? IMG.mode(g.mi) : null, title: mode(g.k), sub: plural(g.n, 'combat'), right: g.d < 5 ? '—' : g.wr + ' %', small: vd(g), color: g.d < 5 ? 'var(--muted)' : col(g), on: jump({ mode: g.k }), label: 'Voir les combats en ' + mode(g.k) })); }
    const mates = api.data().players.filter((x) => x.tag !== p.tag).map((x) => [x, Z.summary(Z.select(all(), { tag: x.tag, comp: true, brawler: name }, Date.now()))]).filter((x) => x[1].n); if (mates.length) { const x = el('div', 'v2-list'); mates.forEach(([m, s]) => x.append(row({ src: m.icon ? IMG.icon(m.icon) : null, round: true, title: m.name, sub: plural(s.n, 'combat'), right: s.d < 5 ? '—' : s.wr + ' %', small: vd(s), color: s.d < 5 ? 'var(--muted)' : col(s) }))); w.append(el('h3', 'sub', 'Dans l\'équipe'), x); }
    close = sheet(nice(name), w, l.length ? [btn('btn pri', 'Voir les ' + F(l.length) + ' combats', jump({}))] : []); w.closest('.modal').classList.add('bare');
  }
  { let t; const q = $('bgQ'); q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { S.bgQ = q.value; S.bgAll = false; draw(true); }, 120); }); $('bgS').onchange = (e) => { S.bgS = e.target.value; S.bgAll = false; draw(true); }; }

  // ---------- 10. analyse Classé (sous-onglet Classé de Combats) ----------
  function ranked(p) {
    const box = $('rkB'), R = p.ranked || {}, pts = (api.hist() || {}).points || [], now = Date.now(), s = Z.series(pts, p.tag, 'elo', S.rkD ? now - S.rkD * 864e5 : -Infinity), l = Z.select(all(), { tag: p.tag, kind: 'ranked', days: S.rkD || 60 }, now); $('rkT').textContent = 'Analyse Classé · ' + p.name;
    flt($('rkP'), [[7, '7 jours'], [30, '30 jours'], [0, 'Tout']], S.rkD, (k) => { S.rkD = k; draw('rkCard'); }, 'Période'); if (wait(box, 4)) return; const out = [];
    if (R.rankedRank) { const h = el('div', 'rk-now'), t = api.rankTier(R.rankedRank), x = el('div'); h.append(img(IMG.rank(R.rankedRank), null, '')); x.append(el('b', null, t.name), el('small', null, F(R.rankedElo) + ' points' + (R.highestSeasonRankedElo ? ' · record de la saison ' + F(R.highestSeasonRankedElo) : ''))); h.append(x); out.push(h); }
    else out.push(el('p', 'note', s.length ? 'Le rang actuel n\'est pas disponible. La courbe montre d\'anciens relevés.' : 'Les données Classé ne sont pas disponibles pour ce joueur.'));
    const c = el('div', 'chart'), u = Z.summary(l), st = el('div', 'sts'); if (s.length > 1) out.push(c); st.append(stat('Combats', F(u.n), S.rkD ? '' : '60 derniers jours'), stat('Victoires', F(u.w), plural(u.l, 'défaite')), stat('Taux de victoire', u.d < 5 ? '—' : u.wr + ' %', u.d < 10 ? 'Échantillon limité' : '', u.d < 5 ? '' : col(u))); out.push(st);
    const top = (ti, a, f) => { a = a.filter((g) => g.d >= 3).sort(Z.byScore).slice(0, 3); if (!a.length) return; const x = el('div', 'v2-list'); a.forEach((g) => x.append(row({ right: g.wr + ' %', small: vd(g), color: col(g), ...f(g) }))); best.append(el('h3', 'sub', ti), x); }, days = S.rkD || 60, best = el('details', 'v2-more'); best.append(el('summary', null, 'Meilleures maps et meilleurs brawlers'));
    top('Meilleures maps', Z.groupBy(l.filter((b) => b.mp), Z.mapKey, Z.mapInfo), (g) => ({ src: g.id ? IMG.map(g.id) : null, title: g.map, sub: mode(g.mode || 'unknown') + ' · ' + Z.confidence(g.d).label.toLowerCase(), on: () => goBattles({ map: g.k, kind: 'ranked', days }), label: 'Voir les combats classés sur ' + g.map }));
    top('Meilleurs brawlers', Z.groupBy(l, (b) => b.b, Z.brawlerInfo), (g) => ({ src: g.bi ? IMG.brawler(g.bi) : null, title: nice(g.k), sub: Z.confidence(g.d).label, on: () => goBattles({ brawler: g.k, kind: 'ranked', days }), label: 'Voir les combats classés avec ' + nice(g.k) }));
    if (best.children.length > 1) out.push(best); best.open = S.rkO; best.ontoggle = () => { S.rkO = best.open; };
    if (!l.length) out.push(el('p', 'note', 'Pas assez de combats classés sur cette période.')); box.replaceChildren(...out);
    if (s.length > 1) api.lineChart(c, [{ name: '', color: 'var(--accent)', pts: s }], { height: 190, label: 'Points Classé de ' + p.name, fmtX: (x) => DD.format(new Date(x)), tipTitle: (x) => DT.format(new Date(x)), tipVal: (v) => F(v) + ' pts' });
  }

  // ---------- 11. état des données ----------
  function status() {
    const f = api.fresh(), box = el('div'), g = el('dl', 'bd-grid'), T = { fresh: ['Données à jour', 'ok'], late: ['Données en retard', 'y'], stale: ['Données anciennes', 'bad'], offline: ['Mode hors ligne', 'muted'], none: ['Aucune donnée', 'muted'] }[f.k], h = el('p', 'fresh'), i = el('i'); i.style.background = 'var(--' + T[1] + ')'; h.append(i, T[0]); box.append(h);
    const at = (x) => x ? DT.format(new Date(x)) : 'Jamais'; [['Dernière mise à jour', api.data() ? at(api.data().updatedAt) : 'Aucune'], ['Dernière synchronisation réussie', at(f.sync)], ['Connexion', navigator.onLine === false ? 'Hors ligne' : 'En ligne'], ['Archive des combats', { ok: api.archive().cached ? 'Copie enregistrée' : 'À jour', error: 'Indisponible', loading: 'Chargement…', idle: 'Pas encore chargée' }[api.archive().state]], ['Classements en direct', { ok: 'Disponibles', bad: 'Indisponibles' }[f.live] || 'Pas encore consultés'], ['Source', 'API officielle Brawl Stars']].forEach(([a, b]) => g.append(el('dt', null, a), el('dd', null, b))); box.append(g);
    box.append(el('p', 'note', f.k === 'offline' ? 'Tu es hors ligne. Les données enregistrées restent disponibles.' : f.k === 'fresh' ? 'Le site récupère les statistiques toutes les 5 minutes environ.' : 'La mise à jour automatique a pris du retard. Les dernières données disponibles restent affichées.'));
    const r = btn('btn pri', 'Actualiser', async () => { r.disabled = true; r.textContent = 'Actualisation…'; const ok = await api.reload(); await api.reloadArchive(); close(); M.toast(ok && api.fresh().k !== 'offline' ? 'Statistiques actualisées' : 'Impossible de récupérer les dernières données.', ok && api.fresh().k !== 'offline' ? 'ok' : 'bad'); }), close = sheet('État des données', box, [r]);
  }

  // ---------- 12. briefing du jour : les maps en ligne, et ce qui a marché pour chacun ----------
  const byId = () => new Map(((api.data() || {}).allBrawlers || []).map((b) => [b.id, b.name])), bn = (id) => { const n = byId().get(id); return n ? nice(n) : 'Brawler inconnu'; };
  const compOf = (tag) => Z.select(all(), { tag, comp: true, days: 60 }, Date.now()), ownNames = (p) => (p.brawlers || []).map((b) => b.name);
  const events = () => ((api.data() || {}).rotation || []).filter((e) => e.map && e.mode && Z.ms(e.end) > Date.now() && !(Z.ms(e.start) > Date.now()));
  function briefing() {
    const d = api.data(), ps = d.players, box = $('brB'), more = $('brMore'), z = api.zp(new Date(d.updatedAt)), f = api.fresh().k; more.hidden = true;
    $('brS').textContent = new Date().toLocaleDateString('fr-CH', { timeZone: 'Europe/Zurich', weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase()) + ' · ' + (f === 'fresh' || f === 'late' ? 'mis à jour à ' + z.h + 'h' + String(z.mi).padStart(2, '0') : 'dernières données disponibles');
    if (wait(box, 3)) return; const mine = new Map(ps.map((p) => [p.tag, compOf(p.tag)]));
    const evs = events().map((e) => ({ e, r: ps.map((p) => ({ p, k: Z.picks(mine.get(p.tag), ownNames(p), { m: e.mode, mp: e.map }) })) })).map((x) => Object.assign(x, { n: x.r.reduce((a, r) => a + r.k.all.d, 0) })).sort((a, b) => b.n - a.n || (a.e.slot || 0) - (b.e.slot || 0));
    if (!evs.length) { box.replaceChildren(empty(d.rotation && d.rotation.length ? 'La rotation enregistrée est terminée. Les nouvelles maps arrivent à la prochaine mise à jour.' : 'Les événements actuels ne sont pas disponibles.')); return; }
    const out = evs.slice(0, S.brAll ? 99 : 3).map(({ e, r }) => {
      const c = el('div', 'br'), h = btn('br-h', null, () => goDraft(e.mode, e.map), 'Préparer un draft sur ' + e.map), ic = el('span', 'mp-i'); if (e.mapId) ic.append(img(IMG.map(e.mapId), 'mm', '')); if (e.modeId != null) ic.append(img(IMG.mode(e.modeId), 'mo', ''));
      const m = el('span', 'm'); m.append(el('b', null, e.map), el('small', null, mode(e.mode) + ' · ' + api.until(e.end))); h.append(ic, m, el('span', 'go', 'Draft')); const g = el('div', 'br-p');
      r.forEach(({ p, k }) => { const t = k.list[0]; if (!t) { const x = el('div', 'br-c no'); x.append(el('span', 'who', p.name), el('small', null, 'Pas assez de combats')); g.append(x); return; }
        const x = btn('br-c', null, () => { api.setSel(p.tag); brawlerSheet(t.k, t.bi); }, p.name + ' : ' + nice(t.k) + ', ' + t.wr + ' % sur ' + t.d + ' combats' + (t.on === 'mode' ? ', dans ce mode' : '')), n = el('span', 'n'), w = el('b', null, t.wr + ' %'); w.style.color = col10(t); if (t.bi) n.append(img(IMG.brawler(t.bi), null, '')); n.append(w);
        x.append(el('span', 'who', p.name), n, el('small', null, nice(t.k)), el('small', null, (t.on === 'mode' ? 'mode, ' : '') + plural(t.d, 'combat'))); g.append(x); });
      c.append(h, g); return c; });
    const weak = evs.flatMap(({ e, r }) => r.filter((x) => x.k.all.d >= 5 && x.k.all.wr < 45).map((x) => ({ e, p: x.p, s: x.k.all }))).sort((a, b) => Z.score({ d: b.s.d, w: b.s.l }) - Z.score({ d: a.s.d, w: a.s.l })).slice(0, 3);
    if (weak.length) { const l = el('div', 'v2-list'); weak.forEach(({ e, p, s }) => l.append(row({ src: e.mapId ? IMG.map(e.mapId) : null, title: p.name + ' sur ' + e.map, sub: mode(e.mode) + ' · ' + Z.confidence(s.d).label.toLowerCase(), right: s.wr + ' %', small: vd(s), color: col(s), label: 'Voir les combats de ' + p.name + ' sur ' + e.map, on: () => { api.setSel(p.tag); setTimeout(() => goBattles({ map: Z.mapKey({ m: e.mode, mp: e.map }) }), 0); } }))); out.push(el('h3', 'sub', 'Points de vigilance'), l); }
    box.replaceChildren(...out); more.hidden = S.brAll || evs.length <= 3; more.textContent = 'Afficher les ' + evs.length + ' maps en ligne'; more.onclick = () => { S.brAll = true; draw('brCard'); };
  }

  // ---------- 13. salle de draft : un brawler par joueur, sur la map choisie ----------
  function goDraft(m, mp) { S.dfMap = Z.mapKey({ m, mp }); S.dfSel = {}; $('gdSeg').querySelector('[data-k=draft]').click(); api.setTab('tierlist', true); draw('dfCard'); scrollTo({ top: 0, behavior: 'instant' }); }
  function draft() {
    const ps = api.data().players, box = $('dfB'); if (wait(box, 4)) return; const act = events(), arch = Z.select(all(), { comp: true, days: 60 }, Date.now()), maps = new Map();
    act.forEach((e) => maps.set(Z.mapKey({ m: e.mode, mp: e.map }), { m: e.mode, mp: e.map, id: e.mapId, mi: e.modeId, n: 0, end: e.end }));
    Z.groupBy(Z.unique(arch).filter((b) => b.mp), Z.mapKey, Z.mapInfo).forEach((g) => { const o = maps.get(g.k); if (o) o.n = g.n; else maps.set(g.k, { m: g.mode, mp: g.map, id: g.id, mi: g.mi, n: g.n }); });
    const l = [...maps].map(([k, v]) => Object.assign(v, { k })).sort((a, b) => !!b.end - !!a.end || b.n - a.n); if (!l.length) { box.replaceChildren(empty('Aucune map disponible pour le moment.')); return; }
    const team = (x) => !/showdown|duel/i.test(x.m), M0 = maps.get(S.dfMap) || l.find((x) => team(x)) || l[0]; S.dfMap = M0.k;
    const pickMap = btn('df-map', null, () => choose('Choisir une map', l.map((x) => ({ k: x.k, title: x.mp, sub: mode(x.m) + (x.end ? ' · en ligne' : '') + ' · ' + (x.n ? plural(x.n, 'match', 'matchs') : 'jamais jouée'), src: x.id ? IMG.map(x.id) : null })), S.dfMap, (k) => { S.dfMap = k; S.dfSel = {}; draw('dfCard'); }), 'Changer de map, actuellement ' + M0.mp), t = el('span', 'm');
    t.append(el('b', null, M0.mp), el('small', null, mode(M0.m) + ' · ' + (M0.end ? 'en ligne, ' + api.until(M0.end) : 'pas en ligne en ce moment'))); if (M0.id) pickMap.append(img(IMG.map(M0.id), null, '')); pickMap.append(t, el('span', 'go', 'Changer'));
    const sel = S.dfSel, put = (tag, name) => { sel[tag] === name ? delete sel[tag] : sel[tag] = name; draw('dfCard'); }, info = ps.map((p) => ({ p, k: Z.picks(arch.filter((b) => b.g === p.tag), ownNames(p), M0) })), out = [pickMap];
    info.forEach(({ p, k }) => {
      const s = el('section', 'df-p'), h = el('div', 'df-h'); if (p.icon) h.append(img(IMG.icon(p.icon), null, '')); const n = el('div', 'm'); n.append(el('b', null, p.name), el('small', null, k.all.d ? k.all.wr + ' % sur cette map, ' + plural(k.all.d, 'combat') : 'Jamais joué sur cette map')); h.append(n); s.append(h);
      const r = el('div', 'df-r scroll'), show = k.list.slice(0, 6), extra = sel[p.tag] && !show.some((g) => g.k === sel[p.tag]) ? (p.brawlers || []).find((b) => b.name === sel[p.tag]) : null, card = (name, id, big, small, c) => { const on = sel[p.tag] === name, b = btn('df-c' + (on ? ' on' : ''), null, () => { const x = r.scrollLeft; put(p.tag, name); const q = $('dfB').querySelectorAll('.df-r')[ps.indexOf(p)]; if (q) q.scrollLeft = x; }, nice(name) + ', ' + big + ', ' + small); b.setAttribute('aria-pressed', String(on)); if (id) b.append(img(IMG.brawler(id), null, '')); const v = el('b', null, big); if (c && !on) v.style.color = c; b.append(el('span', null, nice(name)), v, el('small', null, small)); return b; };
      if (extra) r.append(card(extra.name, extra.id, 'Niv. ' + extra.power, 'ton choix'));
      show.forEach((g) => { const own = (p.brawlers || []).find((b) => b.name === g.k); r.append(card(g.k, g.bi, g.wr + ' %', (g.on === 'mode' ? 'mode, ' : '') + plural(g.d, 'combat') + (own && own.power < 11 ? ' · niv. ' + own.power : ''), col10(g))); });
      const other = btn('df-c more', null, () => choose('Brawler de ' + p.name, [...(p.brawlers || [])].sort((a, b) => b.power - a.power || b.trophies - a.trophies).map((b) => ({ k: b.name, title: nice(b.name), sub: 'Niveau ' + b.power + ' · ' + F(b.trophies) + ' trophées', src: IMG.brawler(b.id) })), sel[p.tag], (v) => { if (sel[p.tag] !== v) put(p.tag, v); }), 'Choisir un autre brawler pour ' + p.name); other.append(el('b', null, '+'), el('span', null, 'Autre')); r.append(other);
      s.append(r); if (!show.length) s.append(el('p', 'note', 'Pas assez de combats pour conseiller un brawler. Choisis dans la collection.')); out.push(s); });
    const got = ps.filter((p) => sel[p.tag]), sum = el('div', 'df-s'), slots = el('div', 'df-slots'), idOf = (p) => ((p.brawlers || []).find((b) => b.name === sel[p.tag]) || {}).id; ps.forEach((p) => { const x = el('div', 'df-slot'), id = idOf(p); if (id) x.append(img(IMG.brawler(id), null, '')); else x.append(el('i')); x.append(el('b', null, sel[p.tag] ? nice(sel[p.tag]) : 'À choisir'), el('small', null, p.name)); slots.append(x); }); sum.append(el('h3', 'sub', 'Votre composition'), slots);
    const names = got.map((p) => sel[p.tag]), dup = names.find((x, i) => names.indexOf(x) !== i); if (dup) sum.append(el('p', 'v2-note warn', 'Deux joueurs ont choisi ' + nice(dup) + '.'));
    if (got.length === 3 && ps.length === 3) { const c = Z.comp(arch.filter((b) => b.m === M0.m), ps.map(idOf)); sum.append(el('p', 'note', c.d ? 'Cette composition, dans ce mode : ' + vd(c) + ' depuis le début de la collecte.' : 'Jamais jouée ensemble dans ce mode depuis le début de la collecte.')); }
    if (got.length) { const a = el('div', 'df-a'), txt = 'Draft ZTH · ' + M0.mp + ' (' + mode(M0.m) + ')\n' + got.map((p) => p.name + ' : ' + nice(sel[p.tag])).join('\n'); a.append(btn('btn', 'Réinitialiser', () => { S.dfSel = {}; draw('dfCard'); }), btn('btn pri', 'Partager', async () => { try { if (navigator.share) await navigator.share({ text: txt }); else { await navigator.clipboard.writeText(txt); M.toast('Composition copiée', 'ok'); } } catch (e) { if (!e || e.name !== 'AbortError') M.toast('Impossible de partager.', 'bad'); } })); sum.append(a); }
    out.push(sum); box.replaceChildren(...out);
  }

  // ---------- 14. carnet des adversaires : les brawlers d'en face (jamais les noms des joueurs) ----------
  const metList = () => { const ps = new Set(api.data().players.map((p) => p.tag)), l = Z.select(all(), { tag: S.cnWho === 'me' ? api.player().tag : null, kind: S.kind, comp: true, days: 60 }, Date.now()).filter((b) => Z.known(b) && ps.has(b.g)); return S.cnWho === 'me' ? l : Z.unique(l); };
  function carnet(p) {
    const box = $('cnB'), more = $('cnMore'); more.hidden = true; const e = S.cnSide === 'e', who = [['me', p.name], ['zth', 'Équipe ZTH']], sorts = [['n', 'Plus croisés'], ['bad', e ? 'Les plus durs' : 'Moins bons résultats'], ['ok', e ? 'Les plus faciles' : 'Meilleurs résultats']], set1 = (k, v) => { S[k] = v; S.cnAll = false; draw('cnCard'); };
    $('cnW').replaceChildren(...[['cnWho', 'Qui', who], ['cnSort', 'Trier', sorts]].map(([k, t, o]) => { const b = btn('fchip', o.find((x) => x[0] === S[k])[1], () => choose(t, o.map((x) => ({ k: x[0], title: x[1] })), S[k], (v) => set1(k, v)), t); b.setAttribute('aria-label', t + ' : ' + b.textContent); b.append(el('i', null, '▾')); return b; })); const card = $('cnCard'); card.hidden = false; if (wait(box, 4)) return; const l = metList(); if (!all().some(Z.known)) { card.hidden = true; return; }
    if (!l.length) { box.replaceChildren(empty('Aucun adversaire enregistré pour l\'instant. Les brawlers d\'en face sont gardés à partir du 26 décembre 2026.')); return; }
    let g = Z.faced(l, S.cnSide); const total = g.length, st = el('div', 'duo-st'), s = Z.summary(l); st.append(stat('Matchs analysés', F(l.length), 'depuis le ' + DD.format(new Date(Z.ms(l[l.length - 1].t)))), stat(S.cnSide === 'e' ? 'Brawlers croisés en face' : 'Brawlers alliés', F(total), s.wr == null ? '' : s.wr + ' % de victoires en moyenne'));
    const side = el('div', 'flt wide'); flt(side, [['e', 'Adversaires'], ['a', 'Alliés']], S.cnSide, (k) => { S.cnSide = k; S.cnAll = false; draw('cnCard'); }, 'Camp');
    if (S.cnSort !== 'n') { g = g.filter((x) => x.d >= 5 && (S.cnSort === 'ok' ? x.wr >= 50 : x.wr < 50)); g.sort(S.cnSort === 'ok' ? Z.byScore : (a, b) => Z.score({ d: b.d, w: b.l }) - Z.score({ d: a.d, w: a.l })); }
    const li = el('div', 'v2-list'); g.slice(0, S.cnAll ? 200 : 5).forEach((x) => li.append(row({ src: IMG.brawler(x.k), title: bn(x.k), sub: plural(x.n, 'match', 'matchs') + (x.d < 5 ? ' · échantillon limité' : ''), right: x.d < 5 ? '—' : x.wr + ' %', small: vd(x), color: x.d < 5 ? 'var(--muted)' : col(x), label: 'Détail ' + (e ? 'contre ' : 'avec ') + bn(x.k), on: () => metSheet(x.k) })));
    if (!g.length) li.append(empty('Rien à montrer ici : il faut au moins 5 combats ' + (e ? 'contre' : 'avec') + ' un même brawler.')); box.replaceChildren(side, st, li); more.hidden = S.cnAll || g.length <= 5; more.textContent = 'Afficher les ' + g.length + ' brawlers'; more.onclick = () => { S.cnAll = true; draw('cnCard'); };
  }
  function metSheet(id) {
    const e = S.cnSide === 'e', l = metList().filter((b) => b[S.cnSide].includes(id)), s = Z.summary(l), w = el('div', 'bs'), h = el('div', 'bs-h'), t = el('div'); t.append(el('b', null, bn(id)), el('small', null, (e ? 'En face de ' : 'Avec ') + (S.cnWho === 'me' ? api.player().name : 'ZTH') + ' · ' + plural(l.length, 'match', 'matchs'))); h.append(img(IMG.brawler(id), null, ''), t); w.append(h);
    const x = el('div', 'sts'); x.append(stat('Victoires', F(s.w)), stat('Défaites', F(s.l)), stat('Taux de victoire', s.d < 5 ? '—' : s.wr + ' %', s.d < 10 ? 'Échantillon limité' : '', s.d < 5 ? '' : col(s))); w.append(x); const ls = (ti, a, f) => { if (!a.length) return; const q = el('div', 'v2-list'); a.forEach((g) => q.append(row({ right: g.d < 5 ? '—' : g.wr + ' %', small: vd(g), color: g.d < 5 ? 'var(--muted)' : col(g), ...f(g) }))); w.append(el('h3', 'sub', ti), q); }, top = (a) => a.sort((m, n) => n.n - m.n).slice(0, 5);
    ls(S.cnWho === 'me' ? 'Avec quel brawler' : 'Brawlers joués par ZTH', top(Z.groupBy(l, (b) => b.b, Z.brawlerInfo)), (g) => ({ src: g.bi ? IMG.brawler(g.bi) : null, title: nice(g.k), sub: plural(g.n, 'match', 'matchs') })); ls('Sur quelles maps', top(Z.groupBy(l.filter((b) => b.mp), Z.mapKey, Z.mapInfo)), (g) => ({ src: g.id ? IMG.map(g.id) : null, title: g.map, sub: mode(g.mode || 'unknown') + ' · ' + plural(g.n, 'match', 'matchs') }));
    w.append(el('p', 'note', 'Jouer ' + (e ? 'contre' : 'avec') + ' un brawler n\'explique pas à lui seul une victoire ou une défaite.')); sheet(bn(id), w); w.closest('.modal').classList.add('bare');
  }

  // ---------- 15. skins de C.A (skins.json : relevé à la main dans le Catalogue du jeu, pas par l'API) ----------
  let skD = null, skState = 'idle'; const price = (g) => { try { const p = JSON.parse(localStorage.getItem('prices') || '{}')[g.k]; if (Number.isFinite(p) && p >= 0) return p; } catch (_) {} return g.price; };
  const skSee = 'IntersectionObserver' in window ? new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('see'); skSee.unobserve(e.target); } }), { rootMargin: '500px' }) : null;   // les planches d'images ne se chargent qu'à l'approche
  async function skLoad() { skState = 'loading'; try { const r = await fetch('skins.json'); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); if (!Array.isArray(j.groups)) throw new Error('JSON invalide'); skD = j; skState = 'ok'; } catch (_) { skState = 'error'; } draw('skCard'); }
  function skins() {
    const top = $('skTop'), box = $('skB'); if (!skD) { if (skState === 'error') { top.replaceChildren(); box.replaceChildren(empty('La collection n\'a pas pu être chargée.', 'Réessayer', skLoad)); } else { top.replaceChildren(...sk(3, 'line')); box.replaceChildren(); if (skState === 'idle') skLoad(); } return; }
    const X = skD.excl, ex = new Set(X ? X.own : []), xv = S.skF === 'x', G = skD.groups, have = (g) => g.skins.filter((x) => x[1]).length, sum = (f) => G.reduce((a, g) => a + f(g), 0), own = sum(have), tot = sum((g) => g.skins.length), st = el('div', 'sts');
    const gems = el('details', 'v2-more'), val = sum((g) => have(g) * price(g)), miss = sum((g) => (g.skins.length - have(g)) * price(g)); gems.open = S.skGem;
    st.append(stat('Skins possédés', F(own), 'sur ' + F(tot)), stat('Il en manque', F(tot - own)), stat('Icônes de joueur', F(skD.icons[0]), 'sur ' + F(skD.icons[1])));
    const sm = el('summary', null, 'Valeur estimée : ' + F(val) + ' gemmes'), form = el('div', 'sk-price'); gems.ontoggle = () => { S.skGem = gems.open; };
    G.forEach((g) => { const l = el('label'), i = el('input'); i.type = 'number'; i.min = 0; i.inputMode = 'numeric'; i.value = price(g); i.onchange = () => { try { const p = JSON.parse(localStorage.getItem('prices') || '{}'); p[g.k] = Math.max(0, +i.value || 0); localStorage.setItem('prices', JSON.stringify(p)); } catch (_) {} draw('skCard'); }; l.append(el('span', null, g.label), i); form.append(l); });
    gems.append(sm, el('p', 'note', 'Nombre de skins × un prix habituel par rareté, que tu peux changer. Les skins manquants coûteraient environ ' + F(miss) + ' gemmes. C\'est une estimation, pas une valeur de revente.'), form);
    const bars = el('div', 'sk-r'); G.forEach((g) => { const n = have(g), on = S.skR === g.k, b = btn('sk-b' + (on ? ' on' : ''), null, () => { S.skR = on ? null : g.k; S.skAll.clear(); draw('skCard'); }, g.label + ' : ' + n + ' sur ' + g.skins.length), i = el('i'), u = el('u'); u.style.cssText = 'width:' + 100 * n / g.skins.length + '%;background:' + g.col; i.append(u); b.setAttribute('aria-pressed', String(on)); b.append(el('span', null, g.label), el('b', null, n + ' / ' + g.skins.length), i); bars.append(b); });
    top.replaceChildren(st, gems, bars); flt($('skF'), [['all', 'Tous'], ['0', 'Manquants'], ['1', 'Possédés'], ...(X ? [['x', 'Exclusifs']] : [])], S.skF, (k) => { S.skF = k; if (k === 'x') S.skR = null; S.skAll.clear(); draw('skCard'); }, 'Filtre');
    const q = Z.norm(S.skQ), out = [], xg = el('div', 'sk-g'); G.forEach((g) => {
      if (S.skR && S.skR !== g.k) return; const l = g.skins.map((x, i) => [x[0], x[1], i]).filter((x) => (S.skF === 'all' || (xv ? ex.has(x[0]) : String(x[1]) === S.skF)) && (!q || Z.norm(x[0]).includes(q))); if (!l.length) return;
      const all = S.skAll.has(g.k) || S.skR === g.k || !!q || xv, grid = xv ? xg : el('div', 'sk-g'); if (skSee) skSee.observe(grid); else grid.classList.add('see');
      (all ? l : l.slice(0, 9)).forEach(([n, o, i]) => { const f = el('figure', 's-' + g.k + (o ? '' : ' no')), d = el('div'); d.style.backgroundPosition = i % 10 * 100 / 9 + '% ' + (g.rows > 1 ? Math.floor(i / 10) * 100 / (g.rows - 1) : 0) + '%'; d.style.backgroundSize = '1000% ' + g.rows * 100 + '%'; const c = el('figcaption', null, n); if (!o) c.append(el('small', null, 'Manquant')); else if (ex.has(n)) c.append(el('small', 'sk-x', 'Exclusif')); f.append(d, c); grid.append(f); });
      if (!xv) out.push(el('h3', 'sub', g.label + ' · ' + F(l.length)), grid); if (!all && l.length > 9) out.push(btn('btn more', 'Afficher les ' + l.length, () => { S.skAll.add(g.k); draw('skCard'); }, 'Afficher les ' + l.length + ' skins ' + g.label)); });
    if (xv) {   // exclusifs : skins qu'on ne peut plus obtenir ; ceux que C.A n'a pas sont absents du Catalogue, donc sans image ni rareté
      const n = xg.childElementCount, L = S.skR ? [] : X.missing.map(([t, l]) => [t, l.filter((x) => !q || Z.norm(x).includes(q) || Z.norm(t).includes(q))]).filter((x) => x[1].length), dl = el('dl', 'sk-l');
      if (n) out.push(el('h3', 'sub', 'C.A les a · ' + n), xg);
      if (L.length) { L.forEach(([t, l]) => { const d = el('dt', null, t); d.append(el('span', null, String(l.length))); dl.append(d, el('dd', null, l.join(', '))); }); out.push(el('h3', 'sub', 'C.A ne les a pas · ' + L.reduce((a, x) => a + x[1].length, 0)), dl); }
      if (out.length) out.push(el('p', 'note', 'Skins qu\'on ne peut plus obtenir, d\'après des sites de fans le ' + X.asOf.split('-').reverse().join('.') + '. Supercell n\'a pas de liste officielle et peut toujours en remettre un en vente. Ceux que C.A n\'a pas sont cachés dans le Catalogue du jeu : ils ne comptent pas dans les skins manquants.'));
    }
    box.replaceChildren(...(out.length ? out : [empty('Aucun skin ne correspond.')])); $('skN').textContent = 'Compte principal, relevé dans le Catalogue du jeu le ' + skD.asOf.split('-').reverse().join('.') + '. Ces données ne se mettent pas à jour toutes seules : l\'API ne donne pas les skins.';
  }
  { let t; $('skQ').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { S.skQ = e.target.value; draw('skCard'); }, 120); }); }

  // ---------- dessin ----------
  const CARDS = [['tdCard', today], ['rkCard', ranked], ['brCard', briefing], ['exCard', explorer], ['seCard', sessions], ['mxCard', maps], ['cnCard', carnet], ['trCard', trends], ['tmCard', team], ['reCard', records], ['vsCard', versus], ['bgCard', brawlers], ['dfCard', draft], ['skCard', skins]];
  const last = {}; let lastTag = null, queue = 0;
  function draw(force) {
    const d = api.data(); if (!d) return; const p = api.player(), a = api.archive(); if (a.state === 'idle') { api.reloadArchive().then(() => draw(true)); }
    if (lastTag !== p.tag) { if (lastTag) { Object.assign(S, { map: null, mode: null, brawler: null, q: '', shown: 10, mxAll: false, seN: 3, bgAll: false, cnAll: false }); S.mxOpen.clear(); S.seOpen.clear(); $('exQ').value = ''; } lastTag = p.tag; }
    const s = [p.tag, api.archive().ver, api.archive().state, api.archive().cached, d.updatedAt, api.histKey(), innerWidth, document.body.classList.contains('light'), S.kind, api.vs().join()].join('|');
    // force = true : tout redessiner ; force = 'xxCard' : seulement cette carte (un filtre touché ne recalcule pas les autres)
    const paint = (id, fn) => { last[id] = s; try { fn(p); } catch (e) { console.warn('carte ' + id, e); last[id] = ''; const c = $(id), box = c.querySelector('.v2-body') || c; if (box !== c) box.replaceChildren(empty('Impossible de calculer ces statistiques.', 'Réessayer', () => draw(id))); } };
    const todo = CARDS.filter(([id]) => { const c = $(id), pane = c && c.closest('.pane'); if (!pane || !pane.classList.contains('on') || c.classList.contains('off') || (c.dataset.sub && pane.dataset.sub !== c.dataset.sub)) return false; return typeof force === 'string' ? id === force : force || last[id] !== s; });
    // Les deux premières cartes tout de suite, les suivantes (plus bas dans la page) juste après, une par une, pour ne jamais bloquer l'écran.
    if (typeof force === 'string') { todo.forEach(([id, fn]) => paint(id, fn)); return; }
    clearTimeout(queue); todo.slice(0, 2).forEach(([id, fn]) => paint(id, fn)); const rest = todo.slice(2);
    rest.forEach(([id]) => { last[id] = ''; }); const next = () => { const x = rest.shift(); if (!x) return; paint(...x); if (rest.length) queue = setTimeout(next, 0); }; if (rest.length) queue = setTimeout(next, 16);
  }
  return { draw, stat, row, goBattles, sheet, battleExtras, brawlerSheet, status, setKind: (k) => { S.kind = k; S.shown = 10; S.mxAll = false; S.seN = 3; } };
};
