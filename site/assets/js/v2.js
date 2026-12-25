// ZTH Stats — les cartes de la V2 (explorateur de combats, maps × brawlers, équipe, séances, records…).
// Les calculs sont dans stats.js (ZStats). app.js appelle ZV2(api) une fois, puis draw() à chaque rendu : seules les cartes de la
// section ouverte sont dessinées, et seulement si leurs données ou leurs réglages ont changé.
window.ZV2 = (api) => {
  const { $, el, F, IMG, img, mode, modeId, M, DT, DD, zDay, name: nice } = api, Z = window.ZStats;
  const S = { kind: 'all', days: 30, q: '', map: null, mode: null, brawler: null, sort: 'new', shown: 10, mxKind: 'trophy', mxSort: 'n', mxQ: '', mxAll: false, mxOpen: new Set() };
  const plural = (n, a, b) => F(n) + ' ' + (n > 1 ? b || a + 's' : a);
  const btn = (cls, txt, fn, label) => { const b = el('button', cls, txt); b.type = 'button'; if (fn) b.onclick = fn; if (label) b.setAttribute('aria-label', label); return b; };
  const flt = (host, items, cur, set, label) => { host.setAttribute('role', 'group'); if (label) host.setAttribute('aria-label', label); host.replaceChildren(...items.map(([k, t]) => { const b = btn(null, t, () => set(k)); b.setAttribute('aria-pressed', String(cur === k)); return b; })); };
  const col = (g) => g.wr == null ? 'var(--muted)' : g.wr >= 55 ? 'var(--ok)' : g.wr < 45 ? 'var(--bad)' : 'var(--fg)';
  const vd = (g) => g.w + ' V · ' + g.l + ' D';
  const sk = (n, cls) => Array.from({ length: n }, () => { const d = el('div', 'sk ' + (cls || '')); d.setAttribute('aria-hidden', 'true'); return d; });
  const empty = (txt, action, fn) => { const d = el('div', 'empty v2-empty'); d.append(el('p', null, txt)); if (action) d.append(btn('btn', action, fn)); return d; };
  const stat = (lab, val, sub, color) => { const d = el('div', 'st'); const b = el('b', null, val); if (color) b.style.color = color; d.append(b, el('span', null, lab)); if (sub) d.append(el('small', null, sub)); return d; };
  const kindTxt = { all: 'Tous les combats', trophy: 'Trophées', ranked: 'Classé' };
  // Une ligne qu'on peut toucher : image, titre, détail, taux de victoire.
  const row = ({ src, round, title, sub, right, small, color, on, label }) => {
    const r = on ? btn('v2-row', null, on, label) : el('div', 'v2-row'); r.append(src ? img(src, round ? 'rd' : '', '') : el('span', 'ph'));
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
    api.setSub(f.kind || 'all'); api.setTab('combats', true);
    setTimeout(() => { draw(true); const c = $('exCard'); scrollTo({ top: Math.max(0, c.getBoundingClientRect().top + scrollY - 96), behavior: M.calm() ? 'instant' : 'smooth' }); }, M.calm() ? 0 : 160);
  }

  // ---------- 1. explorateur de combats ----------
  const daysItems = [[7, '7 jours'], [30, '30 jours'], [60, '60 jours']];
  const cur = (skip) => { const f = { tag: api.player().tag, kind: S.kind, days: S.days, q: S.q, map: S.map, mode: S.mode, brawler: S.brawler, sort: S.sort }; if (skip) f[skip] = null; return Z.select(all(), f, Date.now(), label); };
  const set = (o) => { Object.assign(S, o, { shown: 10 }); draw(true); };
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
    const left = l.length - S.shown; more.hidden = left <= 0; more.textContent = 'Afficher ' + Math.min(20, left) + ' combats de plus'; more.onclick = () => { S.shown += 20; draw(true); };
  }
  { let t; const q = $('exQ'); q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => set({ q: q.value }), 120); }); q.addEventListener('keydown', (e) => { if (e.key === 'Enter') q.blur(); }); $('exClear').onclick = () => { q.value = ''; set({ q: '' }); q.focus(); }; }

  // ---------- 2. détail d'un combat ----------
  function battleExtras(b, wrap) {
    if (b.mapId) { const i = img(IMG.map(b.mapId), 'bd-map', 'Carte ' + (b.map || '')); i.onerror = () => i.remove(); wrap.prepend(i); }
    if (!b.map || !b.brawler || (b.result !== 'win' && b.result !== 'loss' && b.rank == null)) wrap.append(el('p', 'note', 'Certains détails de ce combat ne sont pas disponibles.'));
    const me = all().find((x) => x.g === api.player().tag && x.t === b.time && (x.mp || null) === (b.map || null)), l = me ? Z.mates(all(), me) : []; if (!l.length) return;
    const h = el('div', 'v2-list'); h.append(el('h3', 'sub', 'Autres joueurs ZTH dans ce match')); l.forEach((x) => { const p = api.data().players.find((z) => z.tag === x.g); if (p) h.append(row({ src: x.bi ? IMG.brawler(x.bi) : null, title: p.name, sub: nice(x.b), right: '' })); }); wrap.append(h);
  }

  // ---------- 3. performance par map (map × brawler) ----------
  function maps(p) {
    const kind = S.kind === 'all' ? S.mxKind : S.kind, k = $('mxKind'); k.hidden = S.kind !== 'all';
    flt(k, [['trophy', 'Trophées'], ['ranked', 'Classé']], S.mxKind, (v) => { S.mxKind = v; S.mxAll = false; draw(true); }, 'Type de combats');
    $('mxT').textContent = 'Performance par map · ' + kindTxt[kind]; const box = $('mxL'), more = $('mxMore');
    if (!ready() && !api.archive().list.length) { box.replaceChildren(...sk(4, 'line')); more.hidden = true; $('mxN').textContent = 'Analyse des performances…'; return; }
    let l = Z.matrix(Z.select(all(), { tag: p.tag, kind }, Date.now())); const total = l.length, q = Z.norm(S.mxQ), worst = l.filter((m) => m.d >= 5).sort((a, b) => Z.byRate(b, a))[0];
    if (q) l = l.filter((m) => Z.norm(m.map + ' ' + mode(m.mode || 'unknown')).includes(q));
    if (S.mxSort !== 'n') l = l.filter((m) => m.d >= 3).sort((a, b) => S.mxSort === 'best' ? Z.byRate(a, b) : Z.byRate(b, a));
    const vis = l.slice(0, S.mxAll ? 60 : 6); box.replaceChildren(...vis.map((m) => mapCard(m, kind)));
    if (!vis.length) box.replaceChildren(empty(!total ? 'Pas encore de combats enregistrés dans ce type de partie.' : q ? 'Aucune map ne correspond à ta recherche.' : 'Il faut au moins 3 combats sur une map pour la classer.'));
    more.hidden = l.length <= vis.length; more.textContent = 'Afficher les ' + l.length + ' maps'; more.onclick = () => { S.mxAll = true; draw(true); };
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
  { let t; const q = $('mxQ'); q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { S.mxQ = q.value; S.mxAll = false; draw(true); }, 120); }); $('mxS').onchange = (e) => { S.mxSort = e.target.value; S.mxAll = false; draw(true); }; }

  // ---------- dessin ----------
  const CARDS = [['exCard', explorer], ['mxCard', maps]];
  const last = {}; let lastTag = null;
  function draw(force) {
    const d = api.data(); if (!d) return; const p = api.player(), a = api.archive(); if (a.state === 'idle') { api.reloadArchive().then(() => draw(true)); }
    if (lastTag !== p.tag) { if (lastTag) { Object.assign(S, { map: null, mode: null, brawler: null, q: '', shown: 10, mxAll: false }); S.mxOpen.clear(); $('exQ').value = ''; } lastTag = p.tag; }
    const s = [p.tag, api.archive().ver, api.archive().state, api.archive().cached, d.updatedAt, api.histKey(), innerWidth, document.body.classList.contains('light'), S.kind].join('|');
    CARDS.forEach(([id, fn]) => { const c = $(id), pane = c && c.closest('.pane'); if (!pane || !pane.classList.contains('on') || (c.dataset.sub && pane.dataset.sub !== c.dataset.sub)) return;
      if (!force && last[id] === s) return; last[id] = s; try { fn(p); } catch (e) { console.warn('carte ' + id, e); last[id] = ''; const box = c.querySelector('.v2-body') || c; if (box !== c) box.replaceChildren(empty('Impossible de calculer ces statistiques.', 'Réessayer', () => draw(true))); } });
  }
  return { draw, goBattles, sheet, battleExtras, setKind: (k) => { S.kind = k; S.shown = 10; S.mxAll = false; } };
};
