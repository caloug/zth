// ZTH Stats — toute la logique de la page en un seul fichier (pas de build, pas de framework : juste
// `fetch` les JSON, pousser le résultat dans le DOM). Tout est dans une IIFE pour ne rien fuiter en global
// à part window.ZFX (fx.js) et quelques clés localStorage/sessionStorage préfixées "cf-"/"zth-".
// Plan du fichier : helpers tout en haut (TIERS/emblemSvg = l'emblème ranked en SVG, IMG = les URLs Brawlify),
// puis les graphiques SVG faits main (lineChart/barChart/donutChart), le système d'animation `M`, et enfin
// drawGraphs() + render() qui remplissent la page à chaque chargement de données (voir loadData plus bas).
// HOW TO READ THIS FILE (search for the "=====" titles):
//   1. small helpers      2. charts            3. parts of the pages
//   4. animations (M)     5. graphs            6. player choice, theme
//   7. render()           8. loading the data  9. share card and report
//   10. battle analysis   11. Monde and Rois   12. tabs and start-up
// Flow: load() downloads data.json, stores it in "data", then render() redraws
// everything for the selected player "sel".
// (The French header above says "loadData"; the function is really load().)
//
// ===== 1. SMALL HELPERS =====
(() => {
  // $('x') = the element with id="x". F() formats a number. el() creates an element.
  const $ = (id) => document.getElementById(id);
  const F = (v) => v == null || isNaN(v) ? '—' : Number(v).toLocaleString('fr-CH').replace(/[’']/g, ' ');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  // Noms FR des modes de jeu (l'API renvoie des clés anglaises type "gemGrab") + couleurs pour les graphiques/combats.
  // French names and colours of the game modes.
  const MODES = { gemGrab: 'Razzia de gemmes', brawlBall: 'Brawlball', brawlBall5V5: 'Brawlball 5c5', heist: 'Braquage', bounty: 'Prime', knockout: 'Hors-jeu',
    knockout5V5: 'Hors-jeu 5c5', hotZone: 'Zone réservée', soloShowdown: 'Survivant solo', duoShowdown: 'Survivant duo', trioShowdown: 'Survivant trio',
    wipeout: 'Élimination', wipeout5V5: 'Élimination 5c5', duels: 'Duels', basketBrawl: 'Basket Brawl', volleyBrawl: 'Volley Brawl', payload: 'Convoi',
    siege: 'Siège', bossFight: 'Combat de boss', roboRumble: 'Robo-attaque', bigGame: 'Gros gibier', hunters: 'Chasseurs', presentPlunder: 'Pillage de cadeaux',
    drumRoll: 'Roulement de tambour', unknown: 'Autre' };
  const MCOL = { gemGrab: '#9B4DFF', brawlBall: '#3D8BFF', heist: '#E54BA6', bounty: '#2EC5D9', knockout: '#FF8A2B', hotZone: '#E5484D',
    soloShowdown: '#3CB371', duoShowdown: '#2E9E5E', trioShowdown: '#258A52', duels: '#F2B705' };
  const PAL = ['#FFC93C', '#FF3D7F', '#6C3BFF', '#3D8BFF', '#3CB371', '#FF8A2B', '#2EC5D9', '#B57BFF', '#E5484D', '#F2B705'];
  const mode = (m) => MODES[m] || m.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

  // Ranked: rank number 1-22 → tier + division (1 = Bronze I … 19 = Maître I, 22 = Pro)
  // For each rank: name, background, two colours and the outline of its badge (SVG path).
  const TIERS = [
    ['Bronze', 'linear-gradient(135deg,#7A3610,#D07A34)', '#A64A16', '#F7A452', 'M8 6 L40 6 L40 24 Q40 38 24 45 Q8 38 8 24 Z'],
    ['Argent', 'linear-gradient(135deg,#2C4A82,#7E9FD6)', '#3F64A8', '#B4CDF4', 'M8 6 L40 6 L40 24 Q40 38 24 45 Q8 38 8 24 Z'],
    ['Or', 'linear-gradient(135deg,#8E5C00,#E0B320)', '#B87700', '#FFDC4E', 'M8 6 L40 6 L40 24 Q40 38 24 45 Q8 38 8 24 Z'],
    ['Diamant', 'linear-gradient(135deg,#0A4FA6,#2FB8E8)', '#0C63CC', '#52E6FF', 'M24 3 L44 22 L24 45 L4 22 Z'],
    ['Mythique', 'linear-gradient(135deg,#5A0F78,#D23DBE)', '#8A1AAE', '#FF6BE6', 'M24 3 L42 13 L42 35 L24 45 L6 35 L6 13 Z'],
    ['Légendaire', 'linear-gradient(135deg,#5E070B,#D0261E)', '#8A0B10', '#FF4A3A', 'M24 3 L29 17 L44 17 L32 26 L37 41 L24 32 L11 41 L16 26 L4 17 L19 17 Z'],
    ['Maître', 'linear-gradient(135deg,#0A4D1C,#3FAE2A)', '#0B6B25', '#8CF25E', 'M24 4 L30 12 L40 8 L38 20 L44 28 L34 32 L32 44 L24 38 L16 44 L14 32 L4 28 L10 20 L8 8 L18 12 Z'],
    ['Pro', 'linear-gradient(135deg,#2E3036,#8D929C)', '#5C606B', '#F4F4F4', 'M24 3 L44 14 L44 34 L24 45 L4 34 L4 14 Z'],
  ];
  // Rank number (1 to 22) to name and division.
  const rankTier = (n) => {
    const nn = Number.isFinite(+n) ? +n : 1;
    const i = Math.min(7, Math.max(0, Math.floor((nn - 1) / 3)));
    const div = i === 7 ? '' : ['I', 'II', 'III'][(nn - 1) % 3];
    const [name, bg, c1, c2, path] = TIERS[i];
    return { i, name: (name + ' ' + div).trim(), bg, c1, c2, path, div: i === 7 ? '' : String(((nn - 1) % 3) + 1) };
  };
  // Dessine l'emblème de rang à la main (pas d'image à charger) : forme du palier + dégradé + reflet du haut,
  // et des petites étincelles ajoutées à partir de Légendaire (t.i > 3) pour que ça "sente" le rang élevé.
  const emblemSvg = (t) => {
    const id = 'em' + t.i + Math.random().toString(36).slice(2, 7);
    const sparkles = [[1, 3], [47, 3], [1, 45], [47, 45]].slice(0, Math.max(0, t.i - 3))
      .map(([x, y]) => `<path d="M${x} ${y - 4} L${x + 1.2} ${y - 1.2} L${x + 4} ${y} L${x + 1.2} ${y + 1.2} L${x} ${y + 4} L${x - 1.2} ${y + 1.2} L${x - 4} ${y} L${x - 1.2} ${y - 1.2} Z" fill="#FFF6C8" stroke="${t.c1}" stroke-width=".6"/>`).join('');
    return `<svg width="52" height="52" viewBox="-4 -4 56 56" role="img" aria-label="Emblème ${t.name}" style="filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.c2}"/><stop offset="1" stop-color="${t.c1}"/></linearGradient>
      <radialGradient id="${id}g"><stop offset=".4" stop-color="${t.c2}" stop-opacity=".55"/><stop offset="1" stop-color="${t.c2}" stop-opacity="0"/></radialGradient>
      <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <clipPath id="${id}c"><path d="${t.path}"/></clipPath></defs>
      <circle cx="24" cy="24" r="28" fill="url(#${id}g)"/>
      <path d="${t.path}" fill="url(#${id})" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="0" y="0" width="48" height="20" fill="url(#${id}s)" clip-path="url(#${id}c)"/>
      <path d="${t.path}" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="1.5" transform="translate(24 24) scale(.74) translate(-24 -24)"/>
      ${sparkles}${t.div ? `<text x="24" y="30" text-anchor="middle" font-size="17" font-weight="900" fill="#fff" stroke="rgba(0,0,0,.45)" stroke-width="1" paint-order="stroke" font-family="system-ui,sans-serif">${t.div}</text>` : ''}</svg>`;
  };
  const elo = (x) => x.ranked && x.ranked.rankedElo != null ? x.ranked.rankedElo : null;

  // ---------- game images (Brawlify CDN, official Supercell art under the Fan Content Policy) ----------
  const CDN = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '/cdn' : 'https://cdn.brawlify.com';
  // Address of each game picture on the Brawlify image server.
  const IMG = {
    brawler: (id) => `${CDN}/brawlers/borderless/${id}.png`,
    icon: (id) => `${CDN}/profile-icons/regular/${id}.png`,
    rank: (n) => `${CDN}/ranked/tiered/${58000000 + Math.min(22, Math.max(1, n)) - 1}.png`,
    mode: (mid) => `${CDN}/game-modes/regular/${48000000 + mid}.png`,
    map: (id) => `${CDN}/maps/regular/${id}.png`,
    badge: (id) => `${CDN}/club-badges/regular/${id}.png`,
    sp: (id) => `${CDN}/star-powers/regular/${id}.png`,
    gadget: (id) => `${CDN}/gadgets/regular/${id}.png`,
  };
  const img = (src, cls, alt) => { const i = el('img', cls); i.src = src; i.alt = alt || ''; i.loading = 'lazy'; i.decoding = 'async'; i.onerror = () => { i.style.visibility = 'hidden'; }; return i; };

  // Photos perso (facultatives) pour la page d'accueil, uniquement pour les joueurs qui ont dit oui — sinon icône de jeu.
  const SQUAD_PHOTO = { 'RRLRRLYG9': 'photos/xuli.jpg', 'QQQ2RYLP0': 'photos/ca.jpg', 'GR0RVJ0CG': 'photos/matt.jpg' };
  const MODE_ID = { gemGrab: 0, heist: 2, bounty: 3, brawlBall: 5, soloShowdown: 6, bigGame: 7, roboRumble: 8, duoShowdown: 9, bossFight: 10, siege: 11, hotZone: 17, knockout: 20, duels: 24, wipeout: 25, payload: 26, hunters: 35, trioShowdown: 38 };
  const modeId = (m) => MODE_ID[m];
  const ROLES = { president: 'Président', vicePresident: 'Vice-président', senior: 'Senior', member: 'Membre' };
  const until = (s) => { const ms = battleDate(s) - Date.now(); if (ms <= 0) return 'terminé'; const h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4); return h ? `encore ${h} h ${String(m).padStart(2, '0')}` : `encore ${m} min`; };
  const ago = (s) => { const m = Math.round((Date.now() - battleDate(s)) / 6e4); return m < 60 ? `il y a ${Math.max(1, m)} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`; };
  // Brawl Stars' API has no real "online" flag, so the most recent battle is used as "last seen".
  const seen = (s) => { if (!s) return { cls: 'off', label: 'Pas de partie récente' }; const m = Math.floor((Date.now() - battleDate(s)) / 6e4); const cls = m < 30 ? 'on' : m < 1440 ? 'idle' : 'off'; return { cls, label: 'Dernier combat ' + (m < 3 ? 'à l\'instant' : ago(s)) }; };
  const TYPES = { soloRanked: ['Classé', 'rk2'], teamRanked: ['Classé', 'rk2'], ranked: ['Trophées', ''], friendly: ['Amical', ''], challenge: ['Défi', ''], tournament: ['Tournoi', ''], championshipChallenge: ['Championnat', 'rk2'] };
  // The current choices of the user (filters, sorting, "show all").
  let batFilter = 'all', batAll = false, bgSort = 'tr', bgAll = false, mpSort = 'n', mpScope = 'me', mpAll = false, wrView = 'week';
  const DDay = new Intl.DateTimeFormat('fr-CH', { timeZone: 'Europe/Zurich', weekday: 'long', day: 'numeric', month: 'long' });

  // "data" = data.json, "hist" = history.json. Everything on screen comes from them.
  let data = null;
  let hist = null;      // history.json ({points:[{t, p:{tag:{tr, elo}}}]}), may stay null
  let range = '7j';     // range for the "dans le temps" charts
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs, style) => { const e = document.createElementNS(NS, tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); if (style) Object.assign(e.style, style); return e; };
  const svText = (x, y, txt, attrs, style) => { const t = sv('text', Object.assign({ x, y, 'font-size': 11 }, attrs), Object.assign({ fill: 'var(--muted)' }, style)); t.textContent = txt; return t; };
  // Toutes les stats « suisses » (heures, jours, semaines) sont calculées en Europe/Zurich, jamais avec le fuseau du navigateur.
  const ZTZ = 'Europe/Zurich';
  const DT = new Intl.DateTimeFormat('fr-CH', { timeZone: ZTZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const DD = new Intl.DateTimeFormat('fr-CH', { timeZone: 'UTC', day: 'numeric', month: 'short' });   // clés « AAAA-MM-JJ » (minuit UTC)
  const DH = new Intl.DateTimeFormat('fr-CH', { timeZone: ZTZ, hour: '2-digit', minute: '2-digit' });
  const battleDate = (s) => s && /^\d{8}T/.test(s) ? new Date(s.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)/, '$1-$2-$3T$4:$5:$6')) : new Date(s);
  const zFmt = new Intl.DateTimeFormat('en-GB', { timeZone: ZTZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' });
  const WD0 = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
  const zp = (d) => { const o = {}; for (const x of zFmt.formatToParts(d)) o[x.type] = x.value; return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, wd: WD0[o.weekday] }; };
  const zDay = (v) => { const z = zp(v instanceof Date ? v : battleDate(v)); return z.y + '-' + String(z.mo).padStart(2, '0') + '-' + String(z.d).padStart(2, '0'); };
  const zHour = (v) => zp(v instanceof Date ? v : battleDate(v)).h;
  const empty = (box, msg) => { box.replaceChildren(el('div', 'empty', msg)); };
  const PCOL = (i) => ['var(--y)', 'var(--pink)', 'var(--purple)'][i] || PAL[i % PAL.length];
  const PHEX = (i) => ['#FFC93C', '#FF3D7F', '#6C3BFF'][i] || PAL[i % PAL.length];

  // Nice round tick values between lo and hi
  // ===== 2. CHARTS (drawn by hand in SVG, no library) =====
  // Picks round numbers for the axis.
  const niceTicks = (lo, hi, n = 4) => {
    const span = hi - lo || 1; const raw = span / n; const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw) || raw;
    const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 100) / 100 || 0); return out;
  };

  // Tooltip that follows pointer/touch; `pick(xPx)` returns {x, lines:[[color, text]...], marks:[[y, color]...]} or null
  // The little bubble that follows your mouse or finger on a chart.
  const attachTip = (box, svg, W, H, pick) => {
    const tip = el('div', 'tip'); tip.hidden = true; box.append(tip);
    const vline = sv('line', { y1: 8, y2: H - 22, 'stroke-width': 1 }, { stroke: 'var(--muted)', opacity: 0, strokeDasharray: '3 3' });
    const marks = sv('g'); svg.append(vline, marks);
    const move = (ev) => {
      const r = svg.getBoundingClientRect(); const xPx = (ev.clientX - r.left) * W / r.width;
      const hit = pick(xPx); if (!hit) return hide();
      vline.setAttribute('x1', hit.x); vline.setAttribute('x2', hit.x); vline.style.opacity = hit.noLine ? 0 : .6;
      marks.replaceChildren(...(hit.marks || []).map(([y, c]) => sv('circle', { cx: hit.x, cy: y, r: 4.5, 'stroke-width': 2 }, { fill: c, stroke: 'var(--panel)' })));
      tip.replaceChildren(...hit.lines.map(([c, t], i) => { const d = el('div'); if (c) { const k = el('span'); k.textContent = '● '; k.style.color = c; d.append(k); } d.append(i === 0 && !c ? Object.assign(el('b'), { textContent: t }) : t); return d; }));
      tip.hidden = false;
      const px = hit.x * r.width / W; const tw = tip.offsetWidth;
      tip.style.left = Math.min(Math.max(px, tw / 2 + 2), r.width - tw / 2 - 2) + 'px';
      tip.style.top = Math.max(0, (hit.top ?? 20) * r.height / H) + 'px';
    };
    const hide = () => { tip.hidden = true; vline.style.opacity = 0; marks.replaceChildren(); };
    svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move); svg.addEventListener('pointerleave', hide);
  };

  // Line chart. series: [{name, color, pts:[[x, y|null], ...]}]; opts: {time, height, fmtX(x), tipTitle(x), tipVal(v)}
  // Un graphique n'est reconstruit que si sa largeur, son thème ou ses données ont changé ; caché, il est laissé tel quel.
  // Avoids redrawing a chart when nothing changed.
  function memoChart(fn) {
    return function (box, a, ...rest) {
      if (!box.clientWidth) return;
      let sig; try { sig = Math.round(box.clientWidth) + '|' + document.body.classList.contains('light') + '|' + JSON.stringify([a, rest[0]]); } catch (_) { sig = null; }
      if (sig && box._sig === sig && box.firstChild) return; box._sig = sig; return fn.call(this, box, a, ...rest);
    };
  }
  const lineChart = memoChart(lineChartRaw), barChart = memoChart(barChartRaw), signedBars = memoChart(signedBarsRaw);
  // X() and Y() convert a value into a position on the drawing.
  function lineChartRaw(box, series, opts = {}) {
    box.replaceChildren();
    const W = Math.max(280, Math.round(box.clientWidth || 340)), H = opts.height || 220, L = 54, R = 10, T = 10, B = 24;
    const xs = series.flatMap((s) => s.pts.map((p) => p[0])), ys = series.flatMap((s) => s.pts.map((p) => p[1]).filter((v) => v != null));
    if (!ys.length) return;
    let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) { x0 -= 1; x1 += 1; }
    let y0 = Math.min(...ys), y1 = Math.max(...ys); if (opts.zero) { y0 = Math.min(0, y0); y1 = Math.max(0, y1); }
    const pad = (y1 - y0) * 0.08 || Math.max(5, Math.abs(y1) * 0.002); y0 -= pad; y1 += pad;
    const X = (x) => L + (x - x0) / (x1 - x0) * (W - L - R), Y = (y) => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': opts.label || 'Graphique' });
    niceTicks(y0, y1).forEach((v) => { svg.append(sv('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v) }, { stroke: 'var(--grid)' })); svg.append(svText(L - 6, Y(v) + 4, F(v), { 'text-anchor': 'end' })); });
    if (opts.zero && y0 < 0) svg.append(sv('line', { x1: L, x2: W - R, y1: Y(0), y2: Y(0), 'stroke-width': 1.5 }, { stroke: 'var(--muted)', opacity: .6 }));
    // x ticks
    const nT = Math.max(2, Math.min(5, Math.floor((W - L) / 90)));
    for (let i = 0; i <= nT; i++) { const x = x0 + (x1 - x0) * i / nT; svg.append(svText(X(x), H - 6, opts.fmtX ? opts.fmtX(x) : String(Math.round(x)), { 'text-anchor': i === 0 ? 'start' : i === nT ? 'end' : 'middle' })); }
    series.forEach((s) => {
      let d = '', pen = false; s.pts.forEach(([x, y]) => { if (y == null) { pen = false; return; } d += (pen ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(y).toFixed(1); pen = true; });
      svg.append(sv('path', { d, fill: 'none', 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, { stroke: s.color }));
      const last = [...s.pts].reverse().find((p) => p[1] != null); if (last) svg.append(sv('circle', { cx: X(last[0]), cy: Y(last[1]), r: 3.5 }, { fill: s.color }));
    });
    box.append(svg);
    attachTip(box, svg, W, H, (xPx) => {
      if (xPx < L - 10 || xPx > W - R + 10) return null;
      const xv = x0 + (xPx - L) / (W - L - R) * (x1 - x0);
      let best = null; xs.forEach((x) => { if (best == null || Math.abs(x - xv) < Math.abs(best - xv)) best = x; });
      const lines = [[null, opts.tipTitle ? opts.tipTitle(best) : String(best)]], marks = [];
      series.forEach((s) => { const p = s.pts.find((q) => q[0] === best); if (p && p[1] != null) { lines.push([s.color, (series.length > 1 || s.name ? s.name + ' · ' : '') + (opts.tipVal ? opts.tipVal(p[1], p) : F(p[1]))]); marks.push([Y(p[1]), s.color]); } });
      if (lines.length < 2) return null;
      return { x: X(best), lines, marks, top: Math.min(...marks.map((m) => m[0])) };
    });
    return { svg, X, Y, W, H };
  }

  // Vertical bar chart. items: [{label, value, color, tip}]
  // Vertical bars.
  function barChartRaw(box, items, opts = {}) {
    box.replaceChildren();
    const W = Math.max(280, Math.round(box.clientWidth || 340)), H = opts.height || 190, L = 30, R = 6, T = 16, B = 34;
    const max = Math.max(1, ...items.map((i) => i.value)); const n = items.length; const slot = (W - L - R) / n; const bw = Math.min(46, slot * 0.72);
    const Y = (v) => T + (1 - v / max) * (H - T - B);
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': opts.label || 'Graphique en barres' });
    niceTicks(0, max, 3).filter((v) => Number.isInteger(v)).forEach((v) => { svg.append(sv('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v) }, { stroke: 'var(--grid)' })); svg.append(svText(L - 5, Y(v) + 4, F(v), { 'text-anchor': 'end' })); });
    const every = Math.ceil(n / Math.max(1, Math.floor((W - L) / 44)));
    items.forEach((it, i) => {
      const cx = L + slot * (i + .5); const h = Y(0) - Y(it.value);
      svg.append(sv('rect', { x: cx - bw / 2, y: Y(it.value), width: bw, height: Math.max(0, h), rx: 4 }, { fill: it.color || 'var(--purple)' }));
      if (it.value) svg.append(svText(cx, Y(it.value) - 4, F(it.value), { 'text-anchor': 'middle', 'font-weight': 700 }, { fill: 'var(--fg)' }));
      if (i % every === 0) svg.append(svText(cx, H - 18, it.label, { 'text-anchor': 'middle', 'font-size': 11 }));
      if (it.sub && i % every === 0) svg.append(svText(cx, H - 6, it.sub, { 'text-anchor': 'middle', 'font-size': 9.5 }));
    });
    box.append(svg);
    attachTip(box, svg, W, H, (xPx) => { const i = Math.floor((xPx - L) / slot); const it = items[i]; if (!it) return null;
      return { x: L + slot * (i + .5), noLine: true, lines: [[null, it.tip || it.label], ['', F(it.value) + ' ' + (opts.unit || 'brawler') + (it.value > 1 ? 's' : '')]], top: Y(it.value) }; });
  }

  // Donut. items: [{label, value, color}]
  // The ring chart: each slice is a circle with only part of its outline drawn.
  function donutChart(box, legend, items) {
    box.replaceChildren(); legend.replaceChildren();
    const tot = items.reduce((s, i) => s + i.value, 0); if (!tot) return empty(box, 'Pas encore de combats.');
    const S = 150, R = 56, C = 2 * Math.PI * R; const svg = sv('svg', { viewBox: `0 0 ${S} ${S}`, role: 'img', 'aria-label': 'Modes joués par l\'équipe' });
    svg.append(sv('circle', { cx: S / 2, cy: S / 2, r: R, fill: 'none', 'stroke-width': 22 }, { stroke: 'var(--grid)' }));
    let acc = 0;
    items.forEach((it) => {
      const len = it.value / tot * C; const c = sv('circle', { cx: S / 2, cy: S / 2, r: R, fill: 'none', 'stroke-width': 22, 'stroke-dasharray': `${Math.max(0, len - 1.5)} ${C}`, 'stroke-dashoffset': -acc, transform: `rotate(-90 ${S / 2} ${S / 2})` }, { stroke: it.color });
      const tt = sv('title'); tt.textContent = `${it.label} · ${Math.round(it.value / tot * 100)} %`; c.append(tt); svg.append(c); acc += len;
      const lg = el('span'); const k = el('i'); k.style.background = it.color; lg.append(k, el('span', null, it.label), Object.assign(el('b'), { textContent: Math.round(it.value / tot * 100) + ' %' })); legend.append(lg);
    });
    const t1 = svText(S / 2, S / 2 + 2, F(tot), { 'text-anchor': 'middle', 'font-size': 22, 'font-weight': 800 }, { fill: 'var(--fg)' });
    const t2 = svText(S / 2, S / 2 + 20, 'combats', { 'text-anchor': 'middle', 'font-size': 11 });
    svg.append(t1, t2); box.append(svg);
  }

  // ---------- battles, events, club, Swiss ranks, brawler grid ----------
  // Une ligne de la liste "Derniers combats" : icône de mode + brawler joué, résultat (ou le rang au Survivant),
  // et le gain/perte de trophées s'il y en a. Le combat entier est aussi stocké dans data-b pour la modale de détail.
  // ===== 3. PARTS OF THE PAGES =====
  // One battle in a list.
  function battleRowEl(b) {
    const sd = /Showdown/i.test(b.mode || '');
    const res = b.result === 'win' ? 'win' : b.result === 'loss' ? 'loss' : '';
    const row = el('div', 'bt ' + (res === 'win' ? 'bw' : res === 'loss' ? 'bl2' : ''));
    const mi = b.modeId != null ? b.modeId : modeId(b.mode); row.append(mi != null ? img(IMG.mode(mi), 'ico l', mode(b.mode)) : el('span'));
    row.append(b.brawlerId ? img(IMG.brawler(b.brawlerId), 'bimg', b.brawler || '') : el('span'));
    const m = el('div', 'm'); const t = el('b', null, mode(b.mode || 'unknown')); const ty = TYPES[b.type];
    const sm = el('small'); if (ty) sm.append(el('span', 'tg ' + ty[1], ty[0]), ' '); sm.append((b.brawler || '') + (b.map ? ' · ' + b.map : '')); m.append(t, sm); row.append(m);
    const r = el('div', 'r', sd && b.rank ? 'Top ' + b.rank : res === 'win' ? 'Victoire' : res === 'loss' ? 'Défaite' : 'Égalité');
    r.style.color = res === 'win' ? 'var(--ok)' : res === 'loss' ? 'var(--bad)' : 'var(--muted)';
    r.append(el('small', null, (b.trophyChange != null ? (b.trophyChange >= 0 ? '+' : '') + b.trophyChange + ' 🏆 · ' : '') + ago(b.time))); row.append(r);
    row.dataset.b = JSON.stringify({ time: b.time, mode: b.mode, modeId: b.modeId, map: b.map, type: b.type, result: b.result, rank: b.rank, trophyChange: b.trophyChange, brawler: b.brawler, brawlerId: b.brawlerId });
    row.tabIndex = 0; row.setAttribute('role', 'button'); row.setAttribute('aria-label', 'Détail du combat : ' + (b.map || mode(b.mode || 'unknown')));
    return row;
  }
  // Une ligne "winrate par map" : barre de progression colorée selon le taux (vert ≥ 55 %, rouge < 45 %, jaune entre les deux).
  // One map with its win-rate bar.
  function mapRowEl(m) {
    const r = el('div', 'mp'); const ic = el('div', 'mp-i'); if (m.mapId) ic.append(img(IMG.map(m.mapId), 'mm', m.map)); if (m.modeId != null) ic.append(img(IMG.mode(m.modeId), 'mo', ''));
    const n = el('div', 'mp-n'); n.append(el('b', null, m.map || '—'), el('small', null, mode(m.mode || 'unknown') + ' · ' + m.n + ' combat' + (m.n > 1 ? 's' : '')));
    const col = m.wr == null ? 'var(--muted)' : m.wr >= 55 ? 'var(--ok)' : m.wr < 45 ? 'var(--bad)' : 'var(--y)';
    const t = el('div', 'track'); const f = el('div', 'fill'); f.style.width = (m.wr || 0) + '%'; f.style.background = col; t.append(f);
    const v = el('div', 'mp-v', m.wr == null ? '—' : m.wr + ' %'); v.style.color = col; v.append(el('small', null, `${m.w} V · ${m.l} D`));
    r.append(ic, n, t, v); return r;
  }
  const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  // Mini calendrier du mois en cours, une pastille verte/rouge par jour selon le winrate de ce jour-là
  // (type = 'ladder' pour les trophées normaux ou 'ranked' pour le classé — deux calendriers séparés dans l'UI).
  // Monthly calendar.
  function renderCal(boxId, p, type) {
    const box = $(boxId); if (!box) return; box.replaceChildren();
    const map = new Map((p.wrLog && p.wrLog.day || []).map((d) => [d.k, d]));
    const zn = zp(new Date()), year = zn.y, month = zn.mo - 1;
    box.append(el('div', 'cal-title', MONTHS_FR[month] + ' ' + year));
    const head = el('div', 'cal-head'); ['L', 'M', 'M', 'J', 'V', 'S', 'D'].forEach((d) => head.append(el('span', null, d))); box.append(head);
    const grid = el('div', 'cal-grid');
    const startWd = (new Date(year, month, 1).getDay() + 6) % 7, daysIn = new Date(year, month + 1, 0).getDate();
    for (let i = 0; i < startWd; i++) grid.append(el('div', 'cal-cell empty'));
    for (let d = 1; d <= daysIn; d++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`, rec = map.get(key);
      const w = type === 'ranked' ? (rec ? rec.rw : 0) : (rec ? rec.lw : 0), l = type === 'ranked' ? (rec ? rec.rl : 0) : (rec ? rec.ll : 0);
      const cell = el('div', 'cal-cell'); cell.append(el('span', 'cal-d', String(d)));
      if (w + l > 0) { const wr = Math.round(w / (w + l) * 100); cell.classList.add(wr >= 50 ? 'g' : 'b'); cell.append(el('span', 'cal-wr', wr + '%')); cell.title = `${d} ${MONTHS_FR[month]} · ${wr}% (${w}V/${l}D)`; }
      grid.append(cell);
    }
    box.append(grid);
  }
  // Remplit les sous-onglets "Trophées" et "Classé" de la page Combats : calendrier, derniers combats et maps,
  // une fois pour chaque type (ladder/ranked), sur le joueur sélectionné.
  // The Trophées / Classé sub-tabs.
  function renderTypeTabs(p) {
    renderCal('calLad', p, 'ladder'); renderCal('calRk', p, 'ranked');
    const listFor = (type) => [...((p.recent && p.recent.list) || [])].reverse().filter((b) => type === 'ranked' ? (b.type === 'soloRanked' || b.type === 'teamRanked') : b.type === 'ranked');
    const fillBat = (boxId, type) => { const bl = $(boxId); if (!bl) return; bl.replaceChildren(); const l = listFor(type); if (!l.length) bl.append(el('div', 'empty', 'Aucun combat ' + (type === 'ranked' ? 'classé' : 'trophées') + ' récent enregistré.')); l.slice(0, 25).forEach((b) => bl.append(battleRowEl(b))); };
    fillBat('batLad', 'ladder'); fillBat('batRk', 'ranked');
    const fillMaps = (boxId, arr) => { const ml = $(boxId); if (!ml) return; ml.replaceChildren(); const maps = (arr || []).filter((m) => m.wr != null).slice(0, 15); if (!maps.length) ml.append(el('div', 'empty', 'Pas encore assez de combats par map (3 minimum avec un même brawler).')); maps.forEach((m) => ml.append(mapRowEl(m))); };
    fillMaps('mpLad', p.mapsLadder); fillMaps('mpRk', p.mapsRanked);
  }
  // Fills: weekly summary, maps, records, battles, events, Swiss ranks, club, brawlers.
  function renderExtras(p, ps) {
    // ---- weekly summary (whole team, last 7 days) ----
    const wks = ps.filter((x) => x.week);
    $('wkCard').hidden = !wks.length;
    if (wks.length) {
      const sg = (v, suf) => v == null ? '—' : (v > 0 ? '+' : '') + F(v) + suf;
      const hi = $('wkHi'); hi.replaceChildren();
      const award = (t, e, x, v) => { if (!x) return; const a = el('div', 'award'); a.append(el('div', 'e', e), el('div', 't', t), el('div', 'n', x.name), el('div', 'v', v)); hi.append(a); };
      const best = (f, ok = () => true) => [...wks].filter((x) => ok(x) && f(x) != null).sort((a, b) => f(b) - f(a))[0];
      const mvp = best((x) => x.week.trophies, (x) => x.week.trophies > 0); award('MVP trophées', '🏆', mvp, mvp && sg(mvp.week.trophies, ' trophées'));
      { const mb = $('mvpBand'); if (mb) { mb.hidden = !mvp; if (mvp) { $('mvpName').textContent = mvp.name; $('mvpSub').textContent = sg(mvp.week.trophies, ' trophées') + ' cette semaine'; } } }
      const act = best((x) => x.week.battles, (x) => x.week.battles > 0); award('Le plus actif', '🎮', act, act && F(act.week.battles) + ' combats');
      const acc = best((x) => x.week.winRate, (x) => x.week.decided >= 5); award('Meilleur % de victoires', '🎯', acc, acc && acc.week.winRate + ' % sur ' + acc.week.decided + ' combats');
      const rk = best((x) => x.week.elo, (x) => x.week.elo > 0); award('Plus gros gain en classé', '⚔️', rk, rk && sg(rk.week.elo, ' points'));
      const wc = $('wkC'); wc.replaceChildren();
      wks.forEach((x) => {
        const w = x.week; const c = el('div', 'wk'); const h = el('div', 'wk-h'); if (x.icon) h.append(img(IMG.icon(x.icon), null, '')); h.append(el('b', null, x.name)); c.append(h);
        const line = (icon, ...parts) => { const l = el('div', 'wk-l'); if (icon) l.append(typeof icon === 'string' && icon.startsWith('http') || (typeof icon === 'string' && icon.startsWith('/')) ? img(icon, null, '') : el('span', null, icon)); const tx = el('span'); parts.forEach((pt) => tx.append(pt)); l.append(tx); c.append(l); return l; };
        const num = (v, suf) => el('span', v == null ? '' : v >= 0 ? 'up' : 'dn', sg(v, suf));
        line('🏆', num(w.trophies, ' trophées'));
        if (w.elo != null) line('⚔️', num(w.elo, ' points de classé'));
        line('🎮', `${F(w.battles)} combats${w.ranked ? ' (dont ' + w.ranked + ' en classé)' : ''}${w.winRate != null ? ' · ' + w.winRate + ' % de victoires' : ''}`);
        if (w.brawler) line(w.brawler.id ? IMG.brawler(w.brawler.id) : '🧍', 'Brawler de la semaine : ', Object.assign(el('b'), { textContent: w.brawler.name }), ` (${w.brawler.n} combats, ${w.brawler.w} V)`);
        if (w.bestMap) line(w.bestMap.modeId != null ? IMG.mode(w.bestMap.modeId) : '🗺️', 'Meilleure map : ', Object.assign(el('b'), { textContent: w.bestMap.map }), ` (${w.bestMap.wr} %)`);
        wc.append(c);
      });
      const since = data.tracked ? battleDate(data.tracked) : null;
      $('wkN').textContent = '7 derniers jours.' + (since && Date.now() - since < 7 * 864e5 ? ` Les combats sont enregistrés depuis ${DDay.format(since)} : le résumé se complète jour après jour.` : '');
    }

    // ---- win rate per map ----
    const scopes = [['me', p.name], ['team', 'Équipe']];
    $('mpScope').replaceChildren(...scopes.map(([k, lab]) => { const b = el('button', null, lab); b.type = 'button'; b.setAttribute('aria-pressed', mpScope === k); b.onclick = () => { mpScope = k; mpAll = false; renderExtras(p, ps); }; return b; }));
    $('mpS').value = mpSort; $('mpS').onchange = (e) => { mpSort = e.target.value; mpAll = false; renderExtras(p, ps); };
    let maps = [...((mpScope === 'team' ? data.team && data.team.maps : p.maps) || [])];
    if (mpSort !== 'n') maps = maps.filter((m) => m.w + m.l >= 3).sort((a, b) => mpSort === 'best' ? b.wr - a.wr || b.n - a.n : a.wr - b.wr || b.n - a.n);
    const ml = $('mpL'); ml.replaceChildren();
    if (!maps.length) ml.append(el('div', 'empty', mpSort === 'n' ? 'Pas encore de combats enregistrés.' : 'Il faut au moins 3 combats sur une map pour la classer. Revenez plus tard !'));
    maps.slice(0, mpAll ? 40 : 10).forEach((m) => ml.append(mapRowEl(m)));
    const mm = $('mpMore'); mm.hidden = mpAll || maps.length <= 10; mm.textContent = `Afficher les ${Math.min(40, maps.length)} maps`; mm.onclick = () => { mpAll = true; renderExtras(p, ps); };
    $('mpN').textContent = (mpScope === 'team' ? 'Toute l’équipe' : p.name) + (data.tracked ? ` · combats enregistrés depuis ${DDay.format(battleDate(data.tracked))}` : '') + '. Au Survivant, une victoire = finir dans la première moitié.';
    const worst = (p.maps || []).filter((m) => m.wr != null && m.w + m.l >= 3).sort((a, b) => a.wr - b.wr || b.n - a.n)[0];
    const mw = $('mpWorst'); mw.textContent = worst ? `😤 Bête noire de ${p.name} : ${worst.map} — ${worst.wr}% sur ${worst.n} combats` : '';
    mw.style.cssText = worst ? 'margin-top:10px;font-weight:700;color:var(--bad)' : '';
    const rc = $('records'); rc.replaceChildren();
    const nameOf = (tag) => (ps.find((x) => x.tag === tag) || {}).name || tag;
    const recAward = (e, t, who, v) => { if (!who) return; const a = el('div', 'award'); a.append(el('div', 'e', e), el('div', 't', t), el('div', 'n', who), el('div', 'v', v)); rc.append(a); };
    let best = null;
    if (hist && hist.points) for (const x of ps) { const m = new Map(); for (const q of hist.points) { const v = q.p[x.tag]; if (!v || v.tr == null) continue; m.set(zDay(q.t), v.tr); } const arr = [...m.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1); for (let i = 1; i < arr.length; i++) { const d = arr[i][1] - arr[i - 1][1]; if (!best || d > best.d) best = { d, tag: x.tag }; } }
    if (best && best.d > 0) recAward('📈', 'Plus gros gain en un jour', nameOf(best.tag), '+' + F(best.d) + ' 🏆');
    const bs = ps.filter((x) => x.bestStreak).sort((a, b) => b.bestStreak.n - a.bestStreak.n)[0];
    if (bs) recAward('🔥', 'Plus longue série', bs.name, bs.bestStreak.n + ' victoires');
    const ws = ps.filter((x) => (x.worstStreak || 0) >= 2).sort((a, b) => b.worstStreak - a.worstStreak)[0];
    if (ws) recAward('🧊', 'Plus longue série de défaites', ws.name, ws.worstStreak + ' défaites');
    const hr = ps.filter((x) => x.ranked && x.ranked.highestAllTimeRankedRank).sort((a, b) => b.ranked.highestAllTimeRankedRank - a.ranked.highestAllTimeRankedRank)[0];
    if (hr) recAward('⚔️', 'Plus haut rang atteint', hr.name, rankTier(hr.ranked.highestAllTimeRankedRank).name);
    const hotS = ps.filter((x) => x.currentStreak >= 2).sort((a, b) => b.currentStreak - a.currentStreak)[0];
    if (hotS) recAward('⚡', 'En feu en ce moment', hotS.name, hotS.currentStreak + " victoires d'affilée");
    // best brawler per map (selected player)
    $('mbT').textContent = '🎯 Meilleur brawler par map · ' + p.name;
    const mb = $('mapBr'); mb.replaceChildren(); const mbl = p.mapBrawler || [];
    if (!mbl.length) mb.append(el('div', 'empty', 'Pas encore assez de combats enregistrés par map.'));
    mbl.forEach((m) => { const r = el('div', 'mb-row');
      const ic = el('div', 'mp-i'); if (m.mapId) ic.append(img(IMG.map(m.mapId), 'mm', '')); if (m.modeId != null) ic.append(img(IMG.mode(m.modeId), 'mo', ''));
      const n = el('div', 'mp-n'); n.append(el('b', null, m.map || '—'), el('small', null, mode(m.mode || 'unknown')));
      const br = el('div', 'mb-br'); if (m.brawlerId) br.append(img(IMG.brawler(m.brawlerId), null, m.brawler)); br.append(el('span', null, m.brawler));
      const v = el('div', 'mp-v'); v.textContent = m.wr + ' %'; v.style.color = m.wr >= 55 ? 'var(--ok)' : m.wr < 45 ? 'var(--bad)' : 'var(--y)'; v.append(el('small', null, m.games + ' combats' + (m.games < 10 ? ' · tendance provisoire' : '')));
      r.append(ic, n, br, v); mb.append(r); });
    // weekly podium
    const pod = $('podium'); pod.replaceChildren();
    const wk = ps.filter((x) => x.week).map((x) => ({ x, t: x.week.trophies })).sort((a, b) => b.t - a.t);
    const medal = ['1', '2', '3'];
    if (!wk.length) pod.append(el('div', 'empty', 'Pas encore de données cette semaine.'));
    wk.slice(0, 3).forEach((e, i) => { const r = el('div', 'pod-row'); r.dataset.k = e.x.tag; r.append(el('span', 'pod-m', medal[i] || '•')); if (e.x.icon) r.append(img(IMG.icon(e.x.icon), null, '')); else r.append(el('span')); r.append(el('b', null, e.x.name)); const v = el('span', 'pod-v', (e.t >= 0 ? '+' : '') + F(e.t) + ' 🏆'); v.style.color = e.t >= 0 ? 'var(--ok)' : 'var(--bad)'; r.append(v); pod.append(r); });
    renderTypeTabs(p);

    // recent battles
    $('batT').textContent = '🕹️ Derniers combats · ' + p.name;
    const list = [...((p.recent && p.recent.list) || [])].reverse(); // newest first
    const counts = { all: list.length, rk: list.filter((b) => (TYPES[b.type] || [])[1] === 'rk2').length, tr: list.filter((b) => b.type === 'ranked').length };
    const fl = $('batF'); fl.replaceChildren(...[['all', 'Tout'], ['rk', 'Classé'], ['tr', 'Trophées']].map(([k, lab]) => { const b = el('button', null, `${lab} (${counts[k]})`); b.type = 'button'; b.setAttribute('aria-pressed', batFilter === k); b.onclick = () => setSub(k === 'rk' ? 'ranked' : k === 'tr' ? 'trophy' : 'all'); return b; }));
    const shown = list.filter((b) => batFilter === 'all' || (batFilter === 'rk' ? (TYPES[b.type] || [])[1] === 'rk2' : b.type === 'ranked'));
    const bl = $('batL'); bl.replaceChildren();
    if (!shown.length) bl.append(el('div', 'empty', 'Aucun combat de ce type récemment.'));
    shown.slice(0, batAll ? 25 : 8).forEach((b) => bl.append(battleRowEl(b)));
    const mo = $('batMore'); mo.hidden = batAll || shown.length <= 8; mo.textContent = `Afficher les ${shown.length} combats`; mo.onclick = () => { batAll = true; renderExtras(p, ps); };

    // events
    const evs = (data.rotation || []).filter((e) => battleDate(e.end) > Date.now()).sort((a, b) => (a.slot || 0) - (b.slot || 0));
    $('evCard').hidden = !evs.length; const ev = $('evs'); ev.replaceChildren();
    evs.forEach((e) => {
      const c = el('div', 'ev'); const top = el('div', 'ev-top'); top.style.background = MCOL[e.mode] || '#4A4F6A';
      if (e.modeId != null) top.append(img(IMG.mode(e.modeId), null, ''));
      top.append(el('span', 'ev-m', mode(e.mode || 'unknown'))); c.append(top);
      if (e.mapId) c.append(img(IMG.map(e.mapId), 'ev-map', 'Carte ' + (e.map || '')));
      const bt = el('div', 'ev-b'); bt.append(el('b', null, e.map || '—'), el('small', null, until(e.end))); c.append(bt); ev.append(c);
    });

    // Swiss rankings (whole team)
    const chr = $('chr'); chr.replaceChildren(); const CH = data.boards && data.boards.CH;
    ps.forEach((x) => {
      const box = el('div', 'chr-p'); const h = el('div', 'chr-h'); if (x.icon) h.append(img(IMG.icon(x.icon), null, ''));
      const nm = el('b', null, x.name); h.append(nm);
      const myRank = CH && CH.mine && CH.mine[x.tag];
      h.append(el('small', null, myRank ? `· #${myRank} en Suisse 🇨🇭` : CH && CH.min ? `· top 200 suisse : encore ${F(CH.min - x.trophies)} 🏆` : ''));
      box.append(h);
      const tags = el('div', 'tags');
      (x.chBrawlers || []).forEach((b) => { const d = el('span', 'bdg'); d.append(img(IMG.brawler(b.id), null, ''), Object.assign(el('b'), { textContent: '#' + b.rank }), ' ' + b.name); tags.append(d); });
      if (!(x.chBrawlers || []).length && data.brawlerBoards) {
        const near = (x.brawlers || []).slice(0, 8).map((b) => ({ b, bb: data.brawlerBoards[b.id] })).filter((z) => z.bb && z.bb.min && z.bb.n >= 200).map((z) => ({ ...z, gap: z.bb.min - z.b.trophies + 1 })).sort((a, c) => a.gap - c.gap)[0];
        tags.append(el('span', 'note', near ? `Aucun brawler dans le top 200 suisse. Le plus proche : ${near.b.name}, encore ${F(near.gap)} 🏆.` : 'Aucun brawler dans le top 200 suisse.'));
      }
      box.append(tags); chr.append(box);
    });

    // club of the selected player
    const club = p.clubTag && data.clubs && data.clubs[p.clubTag];
    $('clubCard').hidden = !club;
    if (club) {
      $('clubT').textContent = '🛡️ Club · ' + club.name;
      const ch = $('clubH'); ch.replaceChildren(); if (club.badgeId) ch.append(img(IMG.badge(club.badgeId), null, 'Badge du club'));
      const info = el('div'); info.append(el('div', 'big', F(club.trophies) + ' 🏆'), el('p', 'note', `${club.count} membres · dès ${F(club.requiredTrophies)} 🏆 · ${club.type === 'open' ? 'ouvert' : club.type === 'closed' ? 'fermé' : 'sur invitation'}`)); ch.append(info);
      const cl = $('clubL'); cl.replaceChildren();
      const ours = new Set(ps.map((z) => z.tag));
      club.members.forEach((m) => {
        const r = el('div', 'cm' + (ours.has(m.tag) ? ' me' : '')); r.append(el('span', 'pos', '#' + m.pos), m.icon ? img(IMG.icon(m.icon), null, '') : el('span'));
        const n = el('div', 'n'); const nb = el('span', null, m.name); if (m.nameColor && !document.body.classList.contains('light') && m.nameColor !== '#ffffff') nb.style.color = m.nameColor; n.append(nb, el('small', null, ROLES[m.role] || m.role)); r.append(n, el('span', 'val', F(m.trophies)));
        cl.append(r);
      });
    }

    // brawler grid
    const own = [...(p.brawlers || [])]; const ownIds = new Set(own.map((b) => b.id));
    const sorters = { tr: (a, b) => b.trophies - a.trophies, pw: (a, b) => b.power - a.power || b.trophies - a.trophies, st: (a, b) => b.maxStreak - a.maxStreak || b.trophies - a.trophies, nm: (a, b) => a.name.localeCompare(b.name) };
    own.sort(sorters[bgSort]); $('bgS').value = bgSort; $('bgS').onchange = (e) => { bgSort = e.target.value; renderExtras(p, ps); };
    $('bgT').textContent = `🧱 Brawlers · ${own.length} / ${(data.allBrawlers || []).length || p.brawlersTotal}`;
    const g = $('bg'); g.replaceChildren(); const LIM = innerWidth < 700 ? 18 : 40;
    own.forEach((b) => {
      const c = el('div', 'bc'); c.title = `${b.name} · niveau ${b.power} · ${F(b.trophies)} 🏆 (record ${F(b.highestTrophies)})${b.maxStreak ? ' · meilleure série ' + b.maxStreak : ''}${b.prestige ? ' · prestige ' + b.prestige : ''}`;
      c.append(img(IMG.brawler(b.id), null, b.name), el('span', 'bc-p' + (b.power === 11 ? ' max' : ''), String(b.power)));
      if (b.prestige) c.append(el('span', 'bc-x', '★'.repeat(Math.min(3, b.prestige))));
      c.append(el('div', 'bc-t', b.name), el('div', 'bc-s', '🏆 ' + F(b.trophies) + (b.maxStreak >= 5 ? ' · 🔥' + b.maxStreak : '')));
      g.append(c);
    });
    (data.allBrawlers || []).filter((b) => !ownIds.has(b.id)).forEach((b) => { const c = el('div', 'bc lock'); c.append(img(IMG.brawler(b.id), null, b.name), el('div', 'bc-t', b.name), el('div', 'bc-s', '🔒 Pas débloqué')); g.append(c); });
    const cards = [...g.children]; if (!bgAll) cards.slice(LIM).forEach((c) => c.remove());
    const bm = $('bgMore'); bm.hidden = bgAll || cards.length <= LIM; bm.textContent = `Afficher les ${cards.length} brawlers`; bm.onclick = () => { bgAll = true; renderExtras(p, ps); };
  }

  // ---------- graphs ----------
  const RANGES = [['24h', '24 h', 864e5], ['7j', '7 j', 6048e5], ['30j', '30 j', 2592e6], ['all', 'Tout', Infinity]];
  function signedBarsRaw(box, items, opts = {}) {
    box.replaceChildren();
    const W = Math.max(280, Math.round(box.clientWidth || 340)), H = opts.height || 190, L = 42, R = 8, T = 16, B = 26;
    const max = Math.max(1, ...items.map((i) => Math.abs(i.value)));
    const Y = (v) => T + (H - T - B) * (1 - (v + max) / (2 * max));
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': opts.label || 'Graphique' });
    [max, 0, -max].forEach((v) => { svg.append(sv('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v) }, { stroke: v === 0 ? 'var(--muted)' : 'var(--grid)', opacity: v === 0 ? .55 : 1 })); svg.append(svText(L - 5, Y(v) + 4, (v > 0 ? '+' : '') + F(v), { 'text-anchor': 'end' })); });
    const n = items.length, slot = (W - L - R) / n, bw = Math.min(30, slot * 0.6);
    const every = Math.ceil(n / Math.max(1, Math.floor((W - L) / 42)));
    items.forEach((it, i) => { const cx = L + slot * (i + .5), y0 = Y(0), y1 = Y(it.value), col = it.value >= 0 ? 'var(--ok)' : 'var(--bad)';
      svg.append(sv('rect', { x: cx - bw / 2, y: Math.min(y0, y1), width: bw, height: Math.max(1, Math.abs(y1 - y0)), rx: 3 }, { fill: col }));
      if (i % every === 0) svg.append(svText(cx, H - 6, it.label, { 'text-anchor': 'middle', 'font-size': 11 })); });
    box.append(svg);
    attachTip(box, svg, W, H, (xPx) => { const i = Math.floor((xPx - L) / slot); const it = items[i]; if (!it) return null;
      return { x: L + slot * (i + .5), noLine: true, lines: [[null, it.tip || it.label], ['', (it.value >= 0 ? '+' : '') + F(it.value) + ' 🏆']], top: Y(Math.max(0, it.value)) }; });
  }
  // =====================================================================
  //  ZTH motion system — every animation has one trigger and is gated by M.calm()
  // =====================================================================
  // ===== 4. ANIMATIONS, MESSAGES AND POP-UPS (object "M") =====
  // Everything checks calm() first: no animation if the user or device asks for none.
  const M = (() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const off = () => { try { return localStorage.getItem('cf-motion') === 'off'; } catch (_) { return false; } };
    const calm = () => mq.matches || off();
    const store = { get: (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} } };
    const root = document.documentElement;
    const applyOff = () => { root.dataset.motion = calm() ? 'off' : 'on'; const b = document.getElementById('motionToggle'); if (b) b.textContent = off() ? 'Animations : désactivées' : mq.matches ? 'Animations : réduites (réglage de l’appareil)' : 'Animations : activées'; };
    mq.addEventListener && mq.addEventListener('change', applyOff);
    const o = { switching: false, tro: new Map(), drawn: new Set(), calm };
    // ---- tween a number (data-driven count-up) ----
    const tween = (node, from, to, dur, fmt) => {
      cancelAnimationFrame(node._raf); if (calm() || from === to) { node.textContent = fmt(to); return; }
      const t0 = performance.now(); const step = (now) => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); node.textContent = fmt(Math.round(from + (to - from) * e)); if (k < 1) node._raf = requestAnimationFrame(step); };
      node._raf = requestAnimationFrame(step);
    };
    o.tween = tween;
    // ---- hero trophies: count-up on first open / player switch / real change ----
    o.hero = (p) => {
      const t = document.getElementById('hTro'); let ic = t.querySelector('.tro-ic'), n = t.querySelector('.tro-n');
      if (!ic) { ic = document.createElement('span'); ic.className = 'tro-ic'; ic.textContent = '🏆'; n = document.createElement('span'); n.className = 'tro-n'; t.replaceChildren(ic, n); }
      const to = +p.trophies || 0, prev = o.tro.get(p.tag); let from = null;
      if (o.switching || prev == null) from = 0; else if (prev !== to) from = prev;
      o.tro.set(p.tag, to);
      if (from == null || from === to) { n.textContent = F(to); return; }
      const big = Math.abs(to - from) > 20000; tween(n, from, to, big ? 500 : Math.min(900, 500 + Math.abs(to - from) / 40), F);
      if (prev != null && prev !== to && !o.switching) { ic.classList.remove('up', 'down'); void ic.offsetWidth; ic.classList.add(to > prev ? 'up' : 'down'); }
    };
    // ---- triggers for list entrances (user actions only, never the silent refresh) ----
    let inT; o.enter = () => { if (calm()) return; document.body.classList.add('mo-in'); clearTimeout(inT); inT = setTimeout(() => document.body.classList.remove('mo-in'), 700); };
    // ---- active nav indicator ----
    // ---- menu ⋯ : un attribut data-open, tout le reste est du CSS ----
    const mb = () => document.getElementById('moreBtn'), mm = () => document.getElementById('moreMenu');
    const isOpen = () => !!mm() && mm().hasAttribute('data-open');
    const openMenu = (focusFirst) => { mm().setAttribute('data-open', ''); mb().setAttribute('aria-expanded', 'true'); if (focusFirst) setTimeout(() => { const f = mm().querySelector('button'); if (f) f.focus({ preventScroll: true }); }, 30); };
    const closeMenu = (ret) => { if (!isOpen()) return; mm().removeAttribute('data-open'); mb().setAttribute('aria-expanded', 'false'); if (ret) mb().focus(); };
    document.addEventListener('click', (e) => {
      const t = e.target instanceof Element ? e.target : e.target.parentElement; if (!t) return;
      if (t.closest('#moreBtn')) { isOpen() ? closeMenu() : openMenu(e.detail === 0); return; }
      const item = t.closest('#moreMenu .menu-item'); if (item && item.id === 'reload') return;   // Actualiser reste ouvert pour voir le chargement
      closeMenu();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen()) { e.preventDefault(); closeMenu(true); return; }
      if (!isOpen() || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return; e.preventDefault();
      const f = [...mm().querySelectorAll('.menu-item:not(:disabled)')], i = f.indexOf(document.activeElement); f[(i + (e.key === 'ArrowDown' ? 1 : -1) + f.length) % f.length].focus();
    });
    window.addEventListener('scroll', () => { const t = document.getElementById('topbar'); if (t) t.toggleAttribute('data-stuck', scrollY > 6); }, { passive: true });
    o.onTab = (t, fromUser) => { if (fromUser !== undefined) o.enter(); if (t === 'equipe') setTimeout(() => { o.champion(); o.vs(); }, 60); if (t === 'brawlers') o.enter(); };
    // ---- charts: draw once per chart per player, when visible ----
    const io = ('IntersectionObserver' in window) ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); o.drawn.add(e.target.dataset.k); io.unobserve(e.target); } }), { threshold: .25 }) : null;
    o.charts = () => {
      document.querySelectorAll('.chart svg').forEach((svg) => {
        const box = svg.parentElement, key = (box.id || box.className) + '|' + sel; svg.querySelectorAll('path[fill="none"][stroke-linecap="round"]').forEach((p) => { p.setAttribute('pathLength', '1'); });
        if (calm() || !io || o.drawn.has(key)) { svg.classList.add('in'); return; }
        if (box.clientWidth === 0) return; // hidden pane: draw when it is opened
        svg.classList.add('anim-chart'); svg.dataset.k = key; io.observe(svg);
      });
    };
    // ---- before/after a data refresh: FLIP for ranking rows, pulse on changed stats ----
    o.snap = () => { const m = {}; ['race', 'podium', 'cmp'].forEach((id) => { const c = document.getElementById(id); if (!c) return; m[id] = [...c.querySelectorAll('[data-k]')].map((r) => [r.dataset.k, r.getBoundingClientRect().top, r.getBoundingClientRect().height]); }); return m; };
    o.flip = (snap) => {
      if (calm()) return;
      Object.keys(snap).forEach((id) => { const c = document.getElementById(id), old = snap[id]; if (!c || !old.length) return;
        const rows = [...c.querySelectorAll('[data-k]')]; if (old.map((r) => r[0]).join() === rows.map((r) => r.dataset.k).join()) return;
        rows.forEach((r) => { const was = old.find((x) => x[0] === r.dataset.k); const h = r.getBoundingClientRect(); if (!was || !was[2] || !h.height) return; const dy = was[1] - h.top; if (!dy) return;
          r.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.16,1,.3,1)' });
          const cls = dy > 0 ? 'mv-up' : 'mv-down'; r.classList.add(cls); setTimeout(() => r.classList.remove(cls), 1400); });
      });
    };
    o.afterData = (prev, d, snap, first) => {
      if (first && o.splashDone) o.splashDone();
      const lv = document.querySelector('.live'); if (lv && !calm() && !first) { lv.classList.remove('ping'); void lv.offsetWidth; lv.classList.add('ping'); }
      if (!first && prev) {
        o.flip(snap);
        const a = prev.players.find((x) => x.tag === sel), b = d.players.find((x) => x.tag === sel);
        if (a && b && !calm()) [['hTro', a.trophies, b.trophies], ['k3', a.wins3v3, b.wins3v3], ['kWr', a.recent && a.recent.winRate, b.recent && b.recent.winRate]].forEach(([id, x, y]) => { if (x !== y) { const e = document.getElementById(id); if (e) { e.classList.remove('upd'); void e.offsetWidth; e.classList.add('upd'); setTimeout(() => e.classList.remove('upd'), 1700); } } });
      }
      o.detect(d);
      o.afterRender(first);
    };
    // ---- KPI numbers count up from 0 on open / player switch ----
    o.kpis = () => { if (calm()) return; document.querySelectorAll('.pane[data-pane="overview"] .big').forEach((n) => { const t = n.textContent.trim(); if (!/^\d[\d\s\u00a0\u202f]*$/.test(t) || n.children.length) return; const v = parseInt(t.replace(/\D/g, ''), 10); if (v > 0) tween(n, 0, v, 700, F); }); };
    o.homeBat = () => {
      const src = document.getElementById('batL');
      const dst = document.getElementById('batHome'); if (src && dst) { dst.replaceChildren(...[...src.children].slice(0, 3).map((n) => n.cloneNode(true))); document.getElementById('homeBat').hidden = !dst.children.length; }
      // même activité récente, clonée pour la carte « Derniers combats » de l'écran d'accueil
      const dst2 = document.getElementById('homeActivity'); const sec2 = document.getElementById('homeActivitySection');
      if (src && dst2) { dst2.replaceChildren(...[...src.children].slice(0, 3).map((n) => n.cloneNode(true))); if (sec2) sec2.hidden = !dst2.children.length; }
    };
    document.addEventListener('click', (e) => { if (e.target.id === 'homeAll') setTab('combats', true); });
    document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#brandHome')) { showHome(); window.scrollTo({ top: 0, behavior: 'smooth' }); } });
    const fadeChips = () => { const c = document.getElementById('chips'); if (c) c.classList.toggle('fade', c.scrollWidth > c.clientWidth + 1); };
    window.addEventListener('resize', fadeChips);
    o.afterRender = (switching) => {
      requestAnimationFrame(fadeChips);
      try { o.homeBat(); } catch (_) {}
      if (switching) { o.enter(); o.ring(); o.kpis(); }
      o.switching = false;
    };
    // ---- progress ring: grows to the real value on first open / switch ----
    o.ring = () => { if (calm()) return; const c = document.querySelector('#kWr svg circle:last-child'); if (!c) return; const fin = c.getAttribute('stroke-dasharray'); if (!fin) return; const C = fin.split(' ')[1];
      c.style.transition = 'none'; c.setAttribute('stroke-dasharray', '0 ' + C); void c.getBoundingClientRect(); c.style.transition = 'stroke-dasharray .6s cubic-bezier(.16,1,.3,1)'; c.setAttribute('stroke-dasharray', fin); };
    // ---- toast / achievement ----
    const host = () => { let h = document.getElementById('toasts'); if (!h) { h = document.createElement('div'); h.id = 'toasts'; h.setAttribute('aria-live', 'polite'); document.body.append(h); } return h; };
    o.toast = (text, kind) => { const t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.textContent = (kind === 'ok' ? '✓ ' : kind === 'bad' ? '⚠ ' : '') + text; host().append(t); setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 220); }, 3800); };
    o.burst = (anchor) => { if (calm() || !anchor) return; const r = anchor.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      for (let i = 0; i < 12; i++) { const s = document.createElement('i'); s.className = 'pt'; const a = (i / 12) * Math.PI * 2 + Math.random() * .4, d = 28 + Math.random() * 26; s.style.cssText = `left:${cx}px;top:${cy}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;background:${i % 3 ? '#FFC93C' : '#6C3BFF'}`; document.body.append(s); setTimeout(() => s.remove(), 800); } };
    o.achieve = (icon, title, detail) => { const c = document.createElement('div'); c.className = 'ach'; c.setAttribute('role', 'status');
      const b = document.createElement('span'); b.className = 'ach-b'; b.textContent = icon; const tx = document.createElement('div'); tx.innerHTML = '<b></b><small></small>'; tx.firstChild.textContent = title; tx.lastChild.textContent = detail;
      const x = document.createElement('button'); x.type = 'button'; x.className = 'ach-x'; x.setAttribute('aria-label', 'Fermer'); x.textContent = '✕'; const close = () => { c.classList.add('out'); setTimeout(() => c.remove(), 220); }; x.onclick = close;
      c.append(b, tx, x); host().append(c); setTimeout(() => o.burst(b), 120); setTimeout(close, 9000); };
    // ---- genuine achievements only: compared with what this browser saw before ----
    o.detect = (d) => d.players.forEach((p) => {
      const mile = Math.floor((p.trophies || 0) / 5000) * 5000, mk = 'cf-mile:' + p.tag, sm = store.get(mk);
      if (sm == null) store.set(mk, String(mile)); else if (mile > +sm) { store.set(mk, String(mile)); o.achieve('🏆', F(mile) + ' trophées', p.name + ' vient de dépasser ce palier (' + F(p.trophies) + ' actuellement).'); }
      const rk = p.ranked && p.ranked.rankedRank, rkk = 'cf-rank:' + p.tag, sr = store.get(rkk);
      if (rk != null) { if (sr == null) store.set(rkk, String(rk)); else if (rk > +sr) { store.set(rkk, String(rk)); o.achieve('⚔️', 'Promotion Ranked', p.name + ' monte au rang ' + rankTier(rk).name + '.'); } }
      const bs = p.bestStreak && p.bestStreak.n, bk = 'cf-streak:' + p.tag, sb = store.get(bk);
      if (bs) { if (sb == null) store.set(bk, String(bs)); else if (bs > +sb) { store.set(bk, String(bs)); o.achieve('🔥', 'Nouveau record de série', p.name + ' : ' + bs + ' victoires de suite avec ' + p.bestStreak.brawler + '.'); } }
    });
    // ---- weekly champion reveal (once per week, tie-aware) ----
    o.champion = () => {
      if (!data) return; const wk = data.players.filter((x) => x.week && x.week.trophies != null).map((x) => ({ x, t: x.week.trophies })).sort((a, b) => b.t - a.t);
      if (!wk.length || wk[0].t <= 0) return; const zn = zp(new Date()), mon = new Date(Date.UTC(zn.y, zn.mo - 1, zn.d - zn.wd)), key = 'cf-champ:' + mon.toISOString().slice(0, 10); if (store.get(key)) return;
      const first = document.querySelector('#podium .pod-row'); if (!first || !first.getBoundingClientRect().height) return; store.set(key, '1');
      const tie = wk.length > 1 && wk[1].t === wk[0].t; const lab = document.createElement('span'); lab.className = 'champ'; lab.textContent = tie ? 'Égalité en tête' : 'Champion de la semaine'; first.append(lab);
      if (!calm()) { first.classList.add('reveal'); o.burst(first); const v = first.querySelector('b + *, .pod-v, span:last-of-type'); }
    };
    // ---- head-to-head: players enter from each side, once per comparison ----
    o.vs = () => { const h = document.getElementById('h2h'); if (!h || !h.getBoundingClientRect().height || calm()) return; const sig = [...document.querySelectorAll('#hA, #hB')].map((e) => e.value).join('|') || 'x'; if (h.dataset.vs === sig) return; h.dataset.vs = sig; h.classList.remove('vs-in'); void h.offsetWidth; h.classList.add('vs-in'); setTimeout(() => h.classList.remove('vs-in'), 900); };
    // ---- modal: focus trap, Escape, focus restore ----
    o.modal = ({ title, body, actions, onClose }) => {
      let prevFocus = o.ret || document.activeElement; o.ret = null; if (prevFocus && prevFocus.closest && prevFocus.closest('#moreMenu')) prevFocus = document.getElementById('moreBtn'); const back = document.createElement('div'); back.className = 'modal-back'; const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', title);
      const h = document.createElement('h2'); h.textContent = title; const x = document.createElement('button'); x.type = 'button'; x.className = 'btn modal-x'; x.setAttribute('aria-label', 'Fermer'); x.textContent = '✕';
      const bar = document.createElement('div'); bar.className = 'modal-act'; (actions || []).forEach((a) => bar.append(a)); m.append(x, h, body, bar); back.append(m); document.body.append(back);
      const close = () => { document.removeEventListener('keydown', key, true); back.classList.add('out'); setTimeout(() => { back.remove(); if (onClose) onClose(); if (prevFocus && prevFocus.focus) prevFocus.focus(); }, calm() ? 0 : 180); };
      const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'Tab') { const f = [...m.querySelectorAll('button,a[href],input,select')].filter((n) => !n.disabled); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } } };
      document.addEventListener('keydown', key, true); x.onclick = close; back.addEventListener('click', (e) => { if (e.target === back) close(); }); (actions && actions[0] || x).focus(); return close;
    };
    // ---- theme: one short transition on the whole page ----
    o.themeFx = () => { if (calm()) return; root.classList.add('theming'); setTimeout(() => root.classList.remove('theming'), 320); };
    // ---- info tooltips (never the only place for essential info) ----
    let tipEl; const closeTip = () => { if (tipEl) { tipEl.classList.remove('on'); } };
    o.info = (h, text) => { if (!h || h.querySelector('.info')) return; const b = document.createElement('button'); b.type = 'button'; b.className = 'info'; b.textContent = 'i'; b.setAttribute('aria-label', 'Explication : ' + text);
      const show = () => { if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tipbox'; tipEl.setAttribute('role', 'tooltip'); tipEl.id = 'tipbox'; document.body.append(tipEl); } tipEl.textContent = text; const r = b.getBoundingClientRect(); tipEl.style.left = Math.max(8, Math.min(innerWidth - 268, r.left - 120)) + 'px'; tipEl.style.top = (r.bottom + 8 + scrollY) + 'px'; tipEl.classList.add('on'); b.setAttribute('aria-describedby', 'tipbox'); };
      b.onclick = (e) => { e.stopPropagation(); tipEl && tipEl.classList.contains('on') ? closeTip() : show(); }; b.onmouseenter = show; b.onmouseleave = closeTip; b.onfocus = show; b.onblur = closeTip; h.append(' ', b); };
    document.addEventListener('click', closeTip); document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTip(); });
    // ---- brawler selection ----
    document.addEventListener('click', (e) => { const c = e.target.closest && e.target.closest('#bg .bc'); if (!c) return; const was = c.classList.contains('sel'); document.querySelectorAll('#bg .bc.sel').forEach((n) => n.classList.remove('sel')); const bi = document.getElementById('bcInfo'); if (was) { bi.hidden = true; return; } c.classList.add('sel'); bi.textContent = c.title; bi.hidden = false; bi.classList.remove('show'); void bi.offsetWidth; bi.classList.add('show'); });
    // ---- filters: short fade on the section that changed ----
    document.addEventListener('click', (e) => { const f = e.target.closest && e.target.closest('.flt button, .seg button, .rng button'); if (!f || calm()) return; const sec = f.closest('section, .card'); if (!sec) return; setTimeout(() => { sec.classList.remove('refilter'); void sec.offsetWidth; sec.classList.add('refilter'); setTimeout(() => sec.classList.remove('refilter'), 260); }, 0); });
    // ---- animations on/off switch (skip / disable) ----
    document.addEventListener('click', (e) => { if (e.target.id === 'motionToggle') { store.set('cf-motion', off() ? 'on' : 'off'); applyOff(); } });
    // ---- brand entrance: once per session, never blocking ----
    o.brand = () => {
      const sp = document.getElementById('splash'); if (!sp) return; let seenB = null; try { seenB = sessionStorage.getItem('zth-brand'); sessionStorage.setItem('zth-brand', '1'); } catch (_) {}
      if (seenB || calm()) { sp.remove(); return; }
      if (window.ZFX) ZFX.introUntil = Date.now() + 2050;
      const done = () => { if (!sp.isConnected) return; if (window.ZFX) ZFX.introUntil = 0; sp.classList.add('out'); setTimeout(() => sp.remove(), 250); };
      sp.addEventListener('click', done); document.addEventListener('keydown', done, { once: true }); setTimeout(() => { if (sp.isConnected) sp.remove(); }, 2700);
    };
    o.init = () => { applyOff(); o.brand(); setTimeout(() => { o.info(document.getElementById('wrT'), 'Taux calculé sur les combats archivés des 60 derniers jours. Le nombre de victoires et de défaites est toujours affiché à côté.'); o.info(document.getElementById('mbT'), 'Sous 10 combats avec un brawler sur une map, le résultat est une tendance provisoire : trop peu de parties pour conclure.'); o.info(document.querySelector('#podium') && document.querySelector('#podium').closest('section').querySelector('h2'), 'Gain de trophées sur les 7 derniers jours, d\'après l\'historique enregistré par le site.'); }, 0); };
    return o;
  })();
  function drawGraphs() { drawGraphsRaw(); try { M.charts(); } catch (_) {} }
  // ===== 5. GRAPHS =====
  // Draws each chart from "hist" (over time) and from the selected player.
  function drawGraphsRaw() {
    if (!data) return;
    const ps = data.players; const p = player(); const pi = ps.indexOf(p);
    // range buttons
    document.querySelectorAll('[data-rng]').forEach((g) => { if (g.children.length === RANGES.length) { [...g.children].forEach((b, i) => b.setAttribute('aria-pressed', RANGES[i][0] === range)); return; } g.replaceChildren(...RANGES.map(([k, lab]) => { const b = el('button', null, lab); b.type = 'button'; b.setAttribute('aria-pressed', k === range); b.onclick = () => { range = k; drawGraphs(); }; return b; })); });
    const pts = (hist && hist.points) || []; const span = RANGES.find((r) => r[0] === range)[2];
    const tEnd = pts.length ? new Date(pts[pts.length - 1].t).getTime() : Date.now();
    const win = pts.filter((q) => tEnd - new Date(q.t).getTime() <= span);
    const shortSpan = win.length > 1 && (new Date(win[win.length - 1].t) - new Date(win[0].t)) <= 1.6 * 864e5;
    const timeOpts = (unit) => ({ fmtX: (x) => (shortSpan ? DH : DD).format(new Date(x)), tipTitle: (x) => DT.format(new Date(x)), tipVal: (v) => F(v) + unit });
    const mk = (key) => ps.map((x, i) => ({ name: x.name, color: PCOL(i), hex: PHEX(i), pts: win.map((q) => [new Date(q.t).getTime(), q.p[x.tag] ? q.p[x.tag][key] ?? null : null]) }));
    const legend = (id, ser) => { const l = $(id); l.replaceChildren(...ser.map((s) => { const sp = el('span'); const k = el('i'); k.style.background = s.color; sp.append(k, s.name); return sp; })); };
    const MSG = "L'historique se remplit… revenez dans quelques heures.";
    // A. trophies
    const sT = mk('tr'); const nT = Math.max(0, ...sT.map((s) => s.pts.filter((q) => q[1] != null).length));
    if (nT < 2) { empty($('gTro'), MSG); $('gTroL').replaceChildren(); }
    else {
      // Trophy counts are very different (50 000 vs 140 000): show each player as change since the start of the range when the gap is large.
      const firsts = sT.map((s) => (s.pts.find((q) => q[1] != null) || [0, null])[1]).filter((v) => v != null);
      const spread = Math.max(...firsts) - Math.min(...firsts); const rel = firsts.length > 1 && spread > 5000;
      const ser = rel ? sT.map((s) => { const b = (s.pts.find((q) => q[1] != null) || [0, 0])[1]; return Object.assign({}, s, { abs: s.pts, pts: s.pts.map(([x, y]) => [x, y == null ? null : y - b]) }); }) : sT;
      lineChart($('gTro'), ser, Object.assign(timeOpts(' 🏆'), { label: 'Trophées dans le temps', zero: rel,
        tipVal: rel ? (v, q) => { const s = ser.find((z) => z.pts.includes(q)); const a = s.abs[s.pts.indexOf(q)][1]; return F(a) + ' 🏆 (' + (v >= 0 ? '+' : '') + F(v) + ')'; } : (v) => F(v) + ' 🏆' }));
      legend('gTroL', ser);
      if (rel) $('gTroL').append(el('span', null, '· gain depuis le début de la période'));
    }
    // B. ranked points
    const hasElo = ps.some((x) => elo(x) != null) || pts.some((q) => Object.values(q.p).some((v) => v.elo != null));
    $('gEloCard').hidden = !hasElo;
    if (hasElo) {
      const sE = mk('elo'); const nE = Math.max(0, ...sE.map((s) => s.pts.filter((q) => q[1] != null).length));
      if (nE < 2) { empty($('gElo'), MSG); $('gEloL').replaceChildren(); }
      else { lineChart($('gElo'), sE.filter((s) => s.pts.some((q) => q[1] != null)), Object.assign(timeOpts(' pts'), { label: 'Points de classé dans le temps' })); legend('gEloL', sE.filter((s) => s.pts.some((q) => q[1] != null))); }
    }
    // C. last 25 battles (selected player)
    $('gBatT').textContent = 'Les 25 derniers combats · ' + p.name;
    const list = (p.recent && p.recent.list) || [];
    if (!list.length) { empty($('gBat'), 'Pas de combats récents.'); $('gBatSq').replaceChildren(); }
    else {
      let cum = 0; const cpts = [[0, 0], ...list.map((b, i) => [i + 1, (cum += b.trophyChange || 0)])];
      const col = cum >= 0 ? 'var(--ok)' : 'var(--bad)';
      const desc = (b) => mode(b.mode || 'unknown') + (b.brawler ? ' · ' + b.brawler : '');
      const res = (b) => b.result === 'win' ? 'Victoire' : b.result === 'loss' ? 'Défaite' : 'Autre';
      const tc = (b) => b.trophyChange == null ? '' : ' · ' + (b.trophyChange >= 0 ? '+' : '') + b.trophyChange + ' 🏆';
      lineChart($('gBat'), [{ name: '', color: col, pts: cpts }], { height: 180, zero: true, label: 'Trophées cumulés sur les 25 derniers combats',
        fmtX: (x) => x === 0 ? 'plus ancien' : x >= list.length ? 'récent' : '', tipTitle: (x) => x === 0 ? 'Départ' : desc(list[x - 1]),
        tipVal: (v, q) => q[0] === 0 ? '0' : res(list[q[0] - 1]) + tc(list[q[0] - 1]) + ' · total ' + (v >= 0 ? '+' : '') + F(v) });
      const sq = $('gBatSq'); sq.replaceChildren(...list.map((b) => { const d = el('span'); d.style.background = b.result === 'win' ? 'var(--ok)' : b.result === 'loss' ? 'var(--bad)' : 'var(--muted)'; d.title = res(b) + ' · ' + desc(b) + tc(b); return d; }));
    }
    // D. brawler trophy spread (selected player)
    $('gDistT').textContent = 'Trophées des brawlers · ' + p.name;
    const bt = p.brawlerTrophies || [];
    if (!bt.length) empty($('gDist'), 'Pas de données.');
    else {
      const mx = Math.max(...bt); const raw = mx / 8; const step = [100, 250, 500, 750, 1000, 1500, 2000].find((x) => x >= raw) || 2500;
      const nb = Math.min(10, Math.max(1, Math.floor(mx / step) + 1)); const items = Array.from({ length: nb }, (_, i) => ({ value: 0, i }));
      bt.forEach((v) => items[Math.min(nb - 1, Math.floor(v / step))].value++);
      const lab = (v) => v >= 1000 ? (v / 1000).toLocaleString('fr-CH', { maximumFractionDigits: 2 }) + 'k' : String(v);
      items.forEach((it) => { const a = it.i * step, b = a + step - 1; const last = it.i === nb - 1 && mx > b; it.label = last ? lab(a) + '+' : lab(a); it.tip = last ? F(a) + ' trophées et plus' : F(a) + ' – ' + F(b) + ' trophées'; it.color = PHEX(pi); });
      barChart($('gDist'), items, { label: 'Répartition des trophées des brawlers' });
    }
    // E. power levels (selected player)
    $('gPowT').textContent = 'Niveaux de puissance · ' + p.name;
    const pl = p.powerLevels || [];
    if (!pl.length) empty($('gPow'), 'Pas de données.');
    else barChart($('gPow'), pl.map((v, i) => ({ label: String(i + 1), value: v, color: i === 10 ? 'var(--y)' : 'var(--purple)', tip: 'Niveau ' + (i + 1) })), { label: 'Niveaux de puissance' });
    // F. team modes donut
    const sqM = sumBy(ps.flatMap((x) => x.recent.modes.map((m) => [m.name, m.battles, x.tag])));
    const top = sqM.slice(0, 6); const rest = sqM.slice(6).reduce((s, m) => s + m.n, 0);
    const items = top.map((m, i) => ({ label: mode(m.k), value: m.n, color: MCOL[m.k] || PAL[(i + 3) % PAL.length] })); if (rest) items.push({ label: 'Autres', value: rest, color: '#8A8FA8' });
    donutChart($('gMod'), $('gModL'), items);
    $('gDayT').textContent = 'Trophées par jour · ' + p.name;
    const dMap = new Map();
    for (const q of pts) { const v = q.p[p.tag]; if (!v || v.tr == null) continue; dMap.set(zDay(q.t), v.tr); }
    const dEnt = [...dMap.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1);
    if (dEnt.length < 2) empty($('gDay'), MSG);
    else { const recd = dEnt.slice(-14), dItems = []; for (let i = 1; i < recd.length; i++) { const dt = new Date(recd[i][0]); dItems.push({ label: DD.format(dt).replace('.', ''), value: recd[i][1] - recd[i - 1][1], tip: new Intl.DateTimeFormat('fr-CH', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(dt) }); } signedBars($('gDay'), dItems, { label: 'Trophées par jour' }); }
    $('gHoursT').textContent = 'Quand ' + p.name + ' joue';
    const ph = p.playHours || [];
    if (!ph.some((v) => v)) empty($('gHours'), 'Pas encore assez de combats enregistrés.');
    else { const peak = ph.indexOf(Math.max(...ph)); barChart($('gHours'), ph.map((v, h) => ({ label: h + 'h', value: v, color: h === peak ? 'var(--y)' : 'var(--purple)', tip: h + 'h-' + ((h + 1) % 24) + 'h' })), { unit: 'combat', label: 'Combats par heure' }); }
    // win rate over time (Classé vs Trophées), selected player
    $('wrT').textContent = '🎯 Taux de victoire · ' + p.name;
    const WRV = [['day', 'Jour'], ['week', 'Semaine'], ['month', 'Mois']];
    $('wrView').replaceChildren(...WRV.map(([k, lab]) => { const b = el('button', null, lab); b.type = 'button'; b.setAttribute('aria-pressed', wrView === k); b.onclick = () => { wrView = k; drawGraphs(); }; return b; }));
    const wrTile = (lbl, o, col) => { const d = el('div', 'wrb'); d.append(el('div', 'lbl', lbl)); const big = el('div', 'big', o.rate == null ? '—' : o.rate + ' %'); big.style.color = o.rate == null ? 'var(--muted)' : col; d.append(big, el('div', 'note', o.w + ' V · ' + o.l + ' D')); return d; };
    $('wrNow').replaceChildren(wrTile('⚔️ Classé', (p.wr && p.wr.ranked) || { rate: null, w: 0, l: 0 }, 'var(--pink)'), wrTile('🏆 Trophées', (p.wr && p.wr.ladder) || { rate: null, w: 0, l: 0 }, 'var(--y)'));
    const wlog = (p.wrLog && p.wrLog[wrView]) || [];
    const toPts = (wk, lk) => wlog.map((b) => { const w = b[wk], l = b[lk]; return [new Date(b.k).getTime(), w + l ? Math.round(w / (w + l) * 100) : null]; });
    const wser = [{ name: 'Classé', color: 'var(--pink)', pts: toPts('rw', 'rl') }, { name: 'Trophées', color: 'var(--y)', pts: toPts('lw', 'll') }].filter((se) => se.pts.some((q) => q[1] != null));
    if (!wser.length) { empty($('gWR'), 'Pas encore assez de combats enregistrés.'); $('gWRL').replaceChildren(); }
    else { const fx = wrView === 'month' ? (xx) => new Intl.DateTimeFormat('fr-CH', { timeZone: 'UTC', month: 'short' }).format(new Date(xx)) : (xx) => new Intl.DateTimeFormat('fr-CH', { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(xx));
      const tt = wrView === 'month' ? (xx) => new Intl.DateTimeFormat('fr-CH', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(xx)) : (xx) => new Intl.DateTimeFormat('fr-CH', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(xx));
      lineChart($('gWR'), wser, { label: 'Taux de victoire', fmtX: fx, tipTitle: tt, tipVal: (v) => v + ' %' }); legend('gWRL', wser); }
    // per-type WR charts (Trophées tab + Ranked tab)
    [['wrViewLad'], ['wrViewRk']].forEach(([id]) => { const g = $(id); if (g) g.replaceChildren(...WRV.map(([k, lab]) => { const b = el('button', null, lab); b.type = 'button'; b.setAttribute('aria-pressed', wrView === k); b.onclick = () => { wrView = k; drawGraphs(); }; return b; })); });
    const wrTypeChart = (boxId, wk, lk, col, nm) => { const box = $(boxId); if (!box) return; const pts = ((p.wrLog && p.wrLog[wrView]) || []).map((b) => { const w = b[wk], l = b[lk]; return [new Date(b.k).getTime(), w + l ? Math.round(w / (w + l) * 100) : null]; }); if (!pts.some((q) => q[1] != null)) { empty(box, 'Pas encore assez de combats enregistrés.'); return; } const fxx = wrView === 'month' ? (xx) => new Intl.DateTimeFormat('fr-CH', { month: 'short' }).format(new Date(xx)) : (xx) => new Intl.DateTimeFormat('fr-CH', { day: 'numeric', month: 'short' }).format(new Date(xx)); lineChart(box, [{ name: nm, color: col, pts }], { label: nm, fmtX: fxx, tipTitle: (xx) => new Date(xx).toLocaleDateString('fr-CH'), tipVal: (v) => v + ' %' }); };
    wrTypeChart('gWRlad', 'lw', 'll', 'var(--y)', 'Trophées'); wrTypeChart('gWRrk', 'rw', 'rl', 'var(--pink)', 'Classé');
  }
  // ===== 6. CHOSEN PLAYER, HOME SCREEN, THEME =====
  // The player comes from the address (?p=TAG), else from the last visit.
  const normTag = (t) => (t || '').replace(/^#/, '').toUpperCase();
  let sel = null, cameFromUrl = false;
  try { sel = normTag(new URLSearchParams(location.search).get('p')); cameFromUrl = !!sel; } catch (_) {}
  if (!sel) { try { sel = localStorage.getItem('cf-player'); } catch (_) {} }
  // Écran d'accueil (choix du joueur) : montré une fois par session, sauf lien direct avec ?p=.
  let homeMode = false; try { homeMode = !cameFromUrl && !sessionStorage.getItem('cf-entered'); } catch (_) {}
  let homeRevealed = false;
  const homeAnimateNums = (sec) => { if (M.calm()) return; sec.querySelectorAll('.home-num-v[data-final]').forEach((n) => { const to = +n.dataset.final || 0, suf = n.dataset.suffix || ''; M.tween(n, 0, to, 900, (v) => F(v) + suf); }); };
  const homeReveal = () => {
    if (homeRevealed) return; homeRevealed = true;
    const els = document.querySelectorAll('#homeScreen .rv'); if (!els.length) return;
    if (!('IntersectionObserver' in window) || M.calm()) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); if (e.target.id === 'homeNumbers') homeAnimateNums(e.target); io.unobserve(e.target); } }), { threshold: 0, rootMargin: '0px 0px -8% 0px' });
    els.forEach((e) => io.observe(e));
  };
  const showHome = () => { homeMode = true; document.body.classList.add('pre-home'); const h = $('homeScreen'); if (h) h.hidden = false; homeReveal(); };
  const enterApp = () => { homeMode = false; try { sessionStorage.setItem('cf-entered', '1'); } catch (_) {} document.body.classList.remove('pre-home'); const h = $('homeScreen'); if (h) h.hidden = true; };
  if (homeMode) showHome();
  // Navigation de l'écran d'accueil : défilement vers une section, ou entrée directe dans l'app.
  document.addEventListener('click', (e) => {
    const go = e.target.closest && e.target.closest('[data-home-scroll]');
    if (go) { const t = $(go.dataset.homeScroll); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (e.target.closest && e.target.closest('#homeLogoBtn')) { const t = $('homeHero'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const en = e.target.closest && e.target.closest('[data-home-enter]');
    if (en || e.target.id === 'homeEnter') { enterApp(); setTab(en ? en.dataset.homeEnter : 'overview', true); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  });
  // Change the selected player everywhere: state, saved choice, and the address bar (so the link is shareable).
  // Changing player: save it, put it in the address, redraw.
  let swapT; const setSel = (tag) => { const prevSel = sel; sel = tag; try { localStorage.setItem('cf-player', tag); } catch (_) {}
    try { const u = new URL(location.href); u.searchParams.set('p', tag); history.replaceState(null, '', u); } catch (_) {}
    const order = (data && data.players || []).map((x) => x.tag), dir = Math.sign(order.indexOf(tag) - order.indexOf(prevSel)) || 1;
    document.body.style.setProperty('--dir', dir); document.body.classList.add('swap', 'intro'); clearTimeout(swapT); swapT = setTimeout(() => document.body.classList.remove('swap', 'intro'), 900);
    document.body.classList.add('anim'); clearTimeout(animT); animT = setTimeout(() => document.body.classList.remove('anim'), 800); M.switching = true; try { render(); } catch (e) { M.toast('Erreur d\'affichage', 'bad'); } M.afterRender(true); };
  let A = null, B = null, animT;

  // ---------- theme ----------
  const setTheme = (light) => { M.themeFx(); document.body.classList.toggle('light', light); $('theme').querySelector('.mi-t').textContent = light ? 'Sombre' : 'Clair'; };
  let light = false; try { light = localStorage.getItem('cf-theme') === 'light'; } catch (_) {}
  setTheme(light);
  $('theme').onclick = () => { light = !light; setTheme(light); iconTheme.refresh(); if (data) drawGraphs(); try { localStorage.setItem('cf-theme', light ? 'light' : 'dark'); } catch (_) {} };

  // ---------- helpers ----------
  // One horizontal bar: label, bar, value.
  const barRow = (label, value, max, color, valText, icon) => {
    const r = el('div', 'row');
    const l = el('span', 'row-l'); const d = icon ? img(icon, null, '') : el('span', 'dot'); if (!icon) d.style.background = color; l.append(d, el('span', null, label));
    const t = el('div', 'track'); const f = el('div', 'fill'); f.style.width = (max ? value / max * 100 : 0) + '%'; f.style.background = color; t.append(f);
    r.append(l, t, el('span', 'val', valText ?? F(value))); return r;
  };
  const player = () => data.players.find((p) => p.tag === sel) || data.players[0];
  const pct = (o) => o && o.total ? o.owned / o.total * 100 : 0;
  const completion = (p) => { const g = p.progress; const xs = [g.starPowers, g.gadgets, g.brawlers, g.maxPower].filter((x) => x && x.total); return xs.length ? Math.round(xs.reduce((s, x) => s + pct(x), 0) / xs.length * 10) / 10 : 0; };
  const sumBy = (rows) => { const m = new Map(); rows.forEach(([k, n, who]) => { const x = m.get(k) || { n: 0, who: new Set() }; x.n += n; x.who.add(who); m.set(k, x); }); return [...m].map(([k, x]) => ({ k, n: x.n, who: x.who.size })).sort((a, b) => b.n - a.n); };

  // ---------- thème qui suit l'icône de profil du joueur affiché ----------
  // On lit les couleurs de l'icône (image séparée en CORS, l'avatar visible n'est pas touché). Si l'icône est illisible : rouge par défaut.
  // Colours the page from the player's profile picture: read its pixels,
  // find the most common strong colour, build the palette from it.
  const iconTheme = (() => {
    const cache = new Map(); let curIcon = null;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const rgb2hsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
      const h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; };
    const hsl2rgb = (h, s, l) => { const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return [f(0), f(8), f(4)].map((v) => Math.round(v * 255)); };
    const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
    const lum = (c) => { const L = c.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * L[0] + .7152 * L[1] + .0722 * L[2]; };
    function extract(img) {                                    // teinte la plus présente parmi les pixels colorés
      const N = 40, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, N, N);
      const d = x.getImageData(0, 0, N, N).data, bins = Array.from({ length: 24 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const [h, sa, l] = rgb2hsl(d[i], d[i + 1], d[i + 2]); if (sa < .3 || l < .15 || l > .9) continue;
        const w = sa * sa * (1 - Math.abs(l - .5)), o = bins[Math.floor(h / 15) % 24]; o.w += w; o.r += d[i] * w; o.g += d[i + 1] * w; o.b += d[i + 2] * w; }
      const best = bins.reduce((a, z) => z.w > a.w ? z : a); return best.w > 8 ? [best.r / best.w, best.g / best.w, best.b / best.w] : null;
    }
    function theme(rgb, light) {
      const [h, s0] = rgb2hsl(...rgb), s = clamp(s0, .62, .92), L = light ? .42 : .56;
      const a = hsl2rgb(h, s, L), press = hsl2rgb(h, s, L - .12), t = hsl2rgb(h, s, light ? .4 : .68), tint = hsl2rgb(h, .75, .065);
      return { h, a, vars: { '--accent': hex(a), '--accent-press': hex(press), '--accent-t': hex(t), '--pill-a': hex(a), '--pill-b': hex(a), '--accent-rgb': a.join(' '), '--tint': hex(tint), '--on-accent': lum(a) > .3 ? '#000' : '#fff', '--hue-shift': Math.round(((h - 353 + 540) % 360) - 180) + 'deg' } };
    }
    const KEYS = ['--accent', '--accent-press', '--accent-t', '--pill-a', '--pill-b', '--accent-rgb', '--tint', '--on-accent', '--hue-shift'];
    function apply(rgb) {
      const st = document.body.style; KEYS.forEach((k) => st.removeProperty(k));
      document.body.dataset.iconTheme = rgb ? 'on' : 'off'; if (!rgb) return;
      const th = theme(rgb, document.body.classList.contains('light')); for (const k in th.vars) st.setProperty(k, th.vars[k]);
    }
    function set(p) {
      const id = p && p.icon; curIcon = id || null; if (!id) return apply(null);
      if (cache.has(id)) return apply(cache.get(id));
      const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
      im.onload = () => { let rgb = null; try { rgb = extract(im); } catch (_) { /* image non lisible (CORS) : on garde le rouge */ } cache.set(id, rgb); if (curIcon === id) apply(rgb); };
      im.onerror = () => { cache.set(id, null); if (curIcon === id) apply(null); };
      im.src = IMG.icon(id);
    }
    return { set, refresh: () => { if (curIcon && cache.has(curIcon)) apply(cache.get(curIcon)); } };
  })();

  // ---------- render ----------
  // ===== 7. RENDER: redraws the whole page from "data" =====
  // Each block below starts with a comment naming the part it fills.
  function render() { try {
    const ps = data.players; const p = player(); sel = p.tag;
    if (typeof wdFillBrawlers === 'function') wdFillBrawlers();

    // hero
    { const w = $('hWarn'), since = p.staleSince && Number.isFinite(Date.parse(p.staleSince)) ? ' (depuis le ' + DT.format(new Date(p.staleSince)) + ')' : '';
      const msg = p.stale ? 'Les stats de ce joueur n\'ont pas pu être actualisées : ce sont les dernières données connues' + since + '.'
        : p.recentStale ? 'Les derniers combats n\'ont pas pu être rechargés : les stats de combats datent d\'avant la dernière mise à jour.'
        : p.incomplete ? 'Les combats n\'ont pas pu être chargés pour l\'instant : les stats de combats peuvent être incomplètes.' : '';
      w.textContent = msg; w.hidden = !msg; }
    { const hn = $('hName'); if (window.ZFX && hn.dataset.t !== p.name) { hn.dataset.t = p.name; ZFX.glyphs(hn, p.name); } else if (!window.ZFX) hn.textContent = p.name; hn.style.color = p.nameColor || ''; }
    $('hMeta').textContent = '#' + p.tag + ' · Niveau ' + F(p.expLevel) + (p.prestige ? ' · Prestige total ' + F(p.prestige) : '');
    iconTheme.set(p);
    const av = $('hAva'); if (p.icon) { av.src = IMG.icon(p.icon); av.alt = 'Icône de ' + p.name; av.hidden = false; } else av.hidden = true;
    const pills = $('hPills'); pills.replaceChildren();
    const pill = (src, txt) => { const d = el('span', 'pill'); if (src) d.append(img(src, null, '')); d.append(txt); pills.append(d); };
    (p.alts || []).forEach((a) => pill(null, '🔗 Stats fusionnées avec ' + a.name + ' (' + F(a.trophies) + ' 🏆)'));
    if (p.ranked && p.ranked.rankedRank) pill(IMG.rank(p.ranked.rankedRank), rankTier(p.ranked.rankedRank).name + ' · ' + F(p.ranked.rankedElo) + ' pts');
    const club = p.clubTag && data.clubs && data.clubs[p.clubTag];
    if (p.club) pill(club && club.badgeId ? IMG.badge(club.badgeId) : null, (club ? '' : 'Club ') + p.club);
    if (p.fameTier) pill(null, '⭐ ' + p.fameTier.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()));
    if (p.currentStreak >= 3) pill(null, "🔥 " + p.currentStreak + " victoires d'affilée");
    else if (p.currentStreak <= -3) pill(null, "🧊 " + (-p.currentStreak) + " défaites d'affilée");
    [...pills.children].slice(2).forEach((n) => n.remove()); // deux pastilles au maximum
    const hs = $('hSeen'), sv = seen(p.lastBattle); hs.replaceChildren(el('span', 'sdot ' + sv.cls), el('span', null, sv.label)); hs.title = "D'apres la derniere partie - l'API Brawl Stars ne donne pas le statut en ligne"; hs.hidden = false;
    M.hero(p);
    const nearRec = !p.highestTrophies || p.trophies / p.highestTrophies >= 0.99;
    if (nearRec) {
      const step = p.trophies >= 100000 ? 10000 : 5000, nx = Math.floor(p.trophies / step) * step + step;
      $('hFill').style.width = ((p.trophies - (nx - step)) / step * 100) + '%';
      $('hBest').textContent = (p.trophies >= p.highestTrophies ? 'Au record ! 🔥' : 'Record ' + F(p.highestTrophies)) + ' · Prochain palier ' + F(nx);
      $('hLvl').textContent = 'encore ' + F(nx - p.trophies);
    } else {
      $('hFill').style.width = (p.trophies / p.highestTrophies * 100) + '%';
      $('hBest').textContent = 'Record ' + F(p.highestTrophies);
      $('hLvl').textContent = 'À ' + F(p.highestTrophies - p.trophies) + ' du record';
    }
    const tk = $('hTake'); tk.replaceChildren();
    const rc = p.recent;
    if (rc.battles) {
      tk.append('Sur les ', Object.assign(el('b'), { textContent: rc.battles }), ' derniers combats : ', Object.assign(el('b'), { textContent: rc.wins + ' victoires' }),
        rc.trophyChange != null ? ', ' : '.', ...(rc.trophyChange != null ? [Object.assign(el('b'), { textContent: (rc.trophyChange >= 0 ? '+' : '') + F(rc.trophyChange) + ' trophées' }), '.'] : []));
    } else tk.textContent = 'Aucun combat récent.';

    // chips
    const ch = $('chips'); ch.replaceChildren();
    const leadTag = ps.reduce((m, x) => x.trophies > m.trophies ? x : m, ps[0]).tag;
    ps.forEach((x) => { const b = el('button', 'chip' + (x.tag === leadTag ? ' lead' : '')); const sv = seen(x.lastBattle); b.append(el('span', 'sdot ' + sv.cls)); if (x.icon) b.append(img(IMG.icon(x.icon), null, '')); b.append(x.name + ' · ' + F(x.trophies) + ' 🏆'); b.title = sv.label; b.setAttribute('aria-pressed', x.tag === p.tag); b.onclick = () => setSel(x.tag); ch.append(b); });

    // écran d'accueil — présentation de l'équipe, clic = entrer dans l'app sur ce profil
    { const host = $('homeGrid'); if (host) { host.replaceChildren();
      ps.forEach((x) => {
        const card = el('button', 'sq-card' + (x.tag === p.tag && !homeMode ? ' on' : '')); card.type = 'button';
        card.setAttribute('aria-current', x.tag === p.tag && !homeMode ? 'true' : 'false');
        card.onclick = () => { enterApp(); setSel(x.tag); window.scrollTo({ top: 0, behavior: 'smooth' }); };
        const head = el('div', 'sq-head');
        const photo = SQUAD_PHOTO[x.tag];
        if (photo) head.append(img(photo, 'sq-ic', ''));
        else if (x.icon) head.append(img(IMG.icon(x.icon), 'sq-ic', ''));
        const nm = el('div', 'sq-nm'); nm.append(el('b', null, x.name));
        if (x.tag === leadTag) nm.append(el('span', 'sq-crown', ' 👑'));
        head.append(nm, el('span', 'sdot ' + seen(x.lastBattle).cls));
        const tro = el('div', 'sq-tro'); tro.append(F(x.trophies), ' 🏆');
        card.append(head, tro); host.append(card);
      });
    } }

    // écran d'accueil — l'équipe en chiffres (données réelles, pas inventées)
    { const host = $('homeNumbersGrid'); if (host) { host.replaceChildren();
      const wrs = ps.map((x) => x.recent && x.recent.winRate).filter((v) => v != null);
      const battles = ps.reduce((s, x) => s + ((x.recent && x.recent.list && x.recent.list.length) || 0), 0);
      const stats = [
        ['Trophées de l’équipe', ps.reduce((s, x) => s + (x.trophies || 0), 0), ''],
        ['Meilleur score', ps.length ? Math.max(...ps.map((x) => x.trophies || 0)) : null, ''],
        ['Combats récents', battles, ''],
        ['Victoires récentes', wrs.length ? Math.round(wrs.reduce((a, b) => a + b, 0) / wrs.length) : null, ' %'],
      ];
      stats.forEach(([lbl, val, suf]) => {
        const c = el('div', 'home-num');
        const big = el('div', 'big home-num-v', val == null ? '—' : F(val) + suf);
        if (val != null) { big.dataset.final = val; big.dataset.suffix = suf; }
        c.append(big, el('p', 'home-num-lbl', lbl)); host.append(c);
      });
    } }

    // écran d'accueil — classement interne aux trophées actuels (données réelles)
    { const host = $('homeRank'); if (host) { host.replaceChildren();
      const medal = ['gold', 'silver', 'bronze'], ic = ['🥇', '🥈', '🥉'];
      [...ps].sort((a, b) => b.trophies - a.trophies).forEach((x, i) => {
        const row = el('button', 'home-rank-row' + (medal[i] ? ' ' + medal[i] : '')); row.type = 'button';
        row.onclick = () => { enterApp(); setSel(x.tag); window.scrollTo({ top: 0, behavior: 'smooth' }); };
        row.append(el('span', 'home-rank-medal', ic[i] || (i + 1) + '.'));
        const photo = SQUAD_PHOTO[x.tag];
        if (photo) row.append(img(photo, 'home-rank-ic', '')); else if (x.icon) row.append(img(IMG.icon(x.icon), 'home-rank-ic', ''));
        row.append(el('span', 'home-rank-nm', x.name));
        row.append(el('span', 'home-rank-v', F(x.trophies) + ' 🏆'));
        host.append(row);
      });
    } }

    // KPIs
    const w = $('kWr'); w.replaceChildren();
    if (rc.winRate != null) {
      const R = 34, C = 2 * Math.PI * R, ns = 'http://www.w3.org/2000/svg';
      const s = document.createElementNS(ns, 'svg'); s.setAttribute('width', 84); s.setAttribute('height', 84); s.setAttribute('viewBox', '0 0 84 84'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', rc.winRate + ' % de victoires');
      const c1 = document.createElementNS(ns, 'circle'); Object.entries({ cx: 42, cy: 42, r: R, fill: 'none', 'stroke-width': 10 }).forEach(([k, v]) => c1.setAttribute(k, v)); c1.style.stroke = 'var(--grid)';
      const c2 = document.createElementNS(ns, 'circle'); Object.entries({ cx: 42, cy: 42, r: R, fill: 'none', 'stroke-width': 10, 'stroke-linecap': 'round', 'stroke-dasharray': `${C * rc.winRate / 100} ${C}`, transform: 'rotate(-90 42 42)' }).forEach(([k, v]) => c2.setAttribute(k, v));
      c2.style.stroke = rc.winRate >= 50 ? 'var(--ok)' : 'var(--bad)'; s.append(c1, c2);
      const box = el('div'); box.append(el('div', 'wr-num', rc.winRate + ' %'), el('p', 'note', rc.wins + ' victoires sur ' + rc.decided + ' combats'));
      if (p.wr) box.append(el('p', 'note', '⚔️ Classé ' + (p.wr.ranked.rate == null ? '—' : p.wr.ranked.rate + '%') + ' · 🏆 Troph. ' + (p.wr.ladder.rate == null ? '—' : p.wr.ladder.rate + '%')));
      w.append(s, box);
    } else w.textContent = '—';
    $('k3').textContent = F(p.wins3v3);
    $('kSd').textContent = 'Solo ' + F(p.soloWins) + ' · Duo ' + F(p.duoWins);
    $('kTop').textContent = p.topBrawler ? p.topBrawler.name : '—';
    $('kTopT').textContent = p.topBrawler ? F(p.topBrawler.trophies) + ' trophées' : '';
    const kti = $('kTopI'); if (p.topBrawler && p.topBrawler.id) { kti.src = IMG.brawler(p.topBrawler.id); kti.hidden = false; } else kti.hidden = true;
    const bs = p.bestStreak; $('kStr').textContent = bs ? bs.n + ' victoires' : '—'; $('kStrT').textContent = bs ? 'avec ' + bs.brawler : '';
    const ksi = $('kStrI'); if (bs && bs.id) { ksi.src = IMG.brawler(bs.id); ksi.hidden = false; } else ksi.hidden = true;
    $('kOwn').textContent = p.brawlersOwned + ' / ' + p.brawlersTotal;
    $('kMax').textContent = p.maxPower + ' au niveau 11';

    // what's missing
    const mb = $('missBars'); mb.replaceChildren();
    [['⭐ Pouvoirs stellaires', p.progress.starPowers], ['🔧 Gadgets', p.progress.gadgets], ['🧍 Brawlers', p.progress.brawlers], ['💪 Brawlers niveau 11', p.progress.maxPower]].forEach(([name, o]) => {
      const it = el('div', 'miss-item'); const top = el('div', 'miss-top'); const miss = o.total - o.owned;
      const onOwned = name.includes('stellaires') ? p.missing.starPowers.length : name.includes('Gadgets') ? p.missing.gadgets.length : null;
      const locked = onOwned == null ? 0 : Math.max(0, miss - onOwned);
      top.append(el('b', null, name), miss > 0 ? el('span', 'miss-n', F(miss) + ' manquant' + (miss > 1 ? 's' : '')) : el('span', 'done', '✓ Complet'));
      const t = el('div', 'track'); const f = el('div', 'fill'); f.style.width = pct(o) + '%'; f.style.background = miss > 0 ? 'linear-gradient(90deg,#6C3BFF,#FF3D7F)' : 'var(--ok)'; t.append(f);
      it.append(top, t, el('div', 'note', F(o.owned) + ' / ' + F(o.total) + ' · ' + Math.round(pct(o)) + ' %' + (locked ? ' · dont ' + F(locked) + ' sur des brawlers pas encore débloqués' : ''))); mb.append(it);
    });
    const ml = $('missLists'); ml.replaceChildren();
    const listBlock = (title, items, fmt) => {
      if (!items.length) return;
      const d = el('details'); d.append(el('summary', null, title + ' (' + items.length + ')'));
      const tg = el('div', 'tags'); items.forEach((x) => { const s = el('span', 'tag'); fmt(s, x); tg.append(s); }); d.append(tg); ml.append(d);
    };
    listBlock('Voir les pouvoirs stellaires manquants (brawlers débloqués)', p.missing.starPowers, (s, x) => { if (x.id) s.append(img(IMG.sp(x.id), 'ico s', '')); s.append(' ' + x.name + ' '); s.append(el('small', null, '· ' + x.brawler + (x.power < 9 ? ' (niv. ' + x.power + ')' : ''))); });
    listBlock('Voir les gadgets manquants (brawlers débloqués)', p.missing.gadgets, (s, x) => { if (x.id) s.append(img(IMG.gadget(x.id), 'ico s', '')); s.append(' ' + x.name + ' '); s.append(el('small', null, '· ' + x.brawler + (x.power < 7 ? ' (niv. ' + x.power + ')' : ''))); });
    listBlock('Voir les brawlers manquants', p.missing.brawlers.map((n, i) => ({ n, id: (p.missing.brawlerIds || [])[i] })), (s, x) => { if (x.id) s.append(img(IMG.brawler(x.id), 'ico s', '')); s.append(' ' + x.n); });
    const cp = $('completion'); cp.replaceChildren();
    ps.map((x) => ({ x, c: completion(x) })).sort((a, b) => b.c - a.c).forEach(({ x, c }, i) => cp.append(barRow((['1. ', '2. ', '3. '][i] || '') + x.name, c, 100, 'linear-gradient(90deg,#FFC93C,#FF9F1C)', c + ' %')));

    // ranked
    const R = p.ranked || {};
    const hasRk = R.rankedElo != null;
    $('rankedCard').hidden = !hasRk;
    if (hasRk) {
      const r = $('ranked'); r.replaceChildren();
      [['Actuel', R.rankedRank, R.rankedElo], ['Record de la saison', R.highestSeasonRankedRank, R.highestSeasonRankedElo], ['Record absolu', R.highestAllTimeRankedRank, R.highestAllTimeRankedElo]]
        .filter(([, n, e]) => n != null && e != null).forEach(([lab, n, elo]) => {
          const t = rankTier(n); const c = el('div', 'rk'); c.style.background = t.bg;
          const em = img(IMG.rank(n), null, 'Rang ' + t.name); const info = el('div');
          info.append(el('p', 'rk-l', lab), el('div', 'rk-n', t.name), el('div', 'rk-p', F(elo) + ' pts'));
          c.append(em, info); r.append(c);
        });
    }

    // ranked race
    const rr = ps.filter((x) => elo(x) != null && x.ranked && x.ranked.rankedRank != null).sort((a, b) => elo(b) - elo(a));
    $('raceCard').hidden = rr.length < 2;
    const race = $('race'); race.replaceChildren();
    const rmax = Math.max(1, ...rr.map((x) => Math.max(elo(x), x.ranked.highestAllTimeRankedElo || 0)));
    rr.forEach((x, i) => {
      const t = rankTier(x.ranked.rankedRank);
      const row = barRow('' + x.name, elo(x), rmax, t.bg, t.name + ' · ' + F(elo(x)), IMG.rank(x.ranked.rankedRank)); row.querySelector('.fill').style.background = t.bg;
      const tr = row.querySelector('.track'); tr.style.overflow = 'visible';
      if (x.ranked.highestAllTimeRankedElo) { const mk = el('div', 'race-mk'); mk.style.left = `calc(${x.ranked.highestAllTimeRankedElo / rmax * 100}% - 1px)`; tr.append(mk); }
      row.dataset.k = x.tag; race.append(row);
    });

    // modes / brawlers
    const md = $('modes'); md.replaceChildren(); const mMax = Math.max(1, ...rc.modes.map((m) => m.battles));
    rc.modes.forEach((m) => md.append(barRow(mode(m.name), m.battles, mMax, MCOL[m.name] || '#8A8FA8', null, modeId(m.name) != null ? IMG.mode(modeId(m.name)) : null)));
    if (!rc.modes.length) md.append(el('p', 'empty', 'Aucun combat récent.'));
    const bd = $('brawlers'); bd.replaceChildren(); const bMax = Math.max(1, ...rc.brawlers.map((m) => m.battles));
    const bid = (n) => { const b = (p.brawlers || []).find((z) => z.name === n) || (data.allBrawlers || []).find((z) => z.name === n); return b ? b.id : null; };
    rc.brawlers.forEach((m, i) => { const id = bid(m.name); bd.append(barRow(m.name, m.battles, bMax, PAL[i % PAL.length], null, id ? IMG.brawler(id) : null)); });
    if (!rc.brawlers.length) bd.append(el('p', 'empty', 'Aucun combat récent.'));

    renderExtras(p, ps); renderInsights(p); renderSpectrum(p);

    // awards
    const aw = $('awards'); aw.replaceChildren();
    const award = (title, emoji, get, unit) => {
      const sc = ps.map((x) => ({ x, v: get(x) })).filter((o) => o.v != null && !isNaN(o.v)); if (!sc.length) return;
      const best = Math.max(...sc.map((o) => o.v)); const wl = sc.filter((o) => o.v === best).map((o) => o.x.name); const who = wl.length > 1 ? wl.slice(0, -1).join(', ') + ' et ' + wl[wl.length - 1] : wl[0];
      const c = el('div', 'award'); c.append(el('div', 'e', emoji), el('p', 't', title), el('div', 'n', who), el('div', 'v', F(best) + ' ' + unit)); aw.append(c);
    };
    award('Roi des trophées', '🏆', (x) => x.trophies, 'trophées');
    award('Boss du classé', '👑', (x) => elo(x), 'points de classé');
    award('En feu', '🔥', (x) => x.recent.winRate, '% de victoires récentes');
    award('Joueur d\'équipe', '🤝', (x) => x.wins3v3, 'victoires 3c3');
    award('Star du Survivant', '💀', (x) => (x.soloWins || 0) + (x.duoWins || 0), 'victoires au Survivant');
    award('Collectionneur', '🎒', (x) => x.brawlersOwned, 'brawlers');
    award('Le plus maxé', '💪', (x) => x.maxPower, 'brawlers niveau 11');

    // totals
    const tt = $('totals'); tt.replaceChildren();
    const wrs = ps.map((x) => x.recent.winRate).filter((v) => v != null);
    [['Joueurs', ps.length], ['Trophées au total', ps.reduce((s, x) => s + (x.trophies || 0), 0)], ['Victoires 3c3 au total', ps.reduce((s, x) => s + (x.wins3v3 || 0), 0)],
     ['Victoires au Survivant', ps.reduce((s, x) => s + (x.soloWins || 0) + (x.duoWins || 0), 0)], ['Victoires récentes en moyenne', wrs.length ? Math.round(wrs.reduce((a, b) => a + b, 0) / wrs.length) : null, ' %']]
      .forEach(([l, v, suf]) => { const c = el('div', 'card acc'); c.style.setProperty('--c', 'var(--y)'); c.append(el('p', 'lbl', l), el('div', 'big', v == null ? '—' : F(v) + (suf || ''))); tt.append(c); });

    // fun facts
    const fc = $('facts'); fc.replaceChildren(); const add = (e, t) => { const li = el('li'); li.append(el('span', null, e), el('span', null, t)); fc.append(li); };
    const byT = [...ps].sort((a, b) => b.trophies - a.trophies);
    if (byT.length >= 2) { const rest = byT.slice(1).reduce((s, x) => s + x.trophies, 0);
      add('🏆', byT[0].trophies > rest ? `${byT[0].name} a plus de trophées que tous les autres réunis (${F(byT[0].trophies)} contre ${F(rest)}).` : `${byT[0].name} mène aux trophées avec ${F(byT[0].trophies)}, soit ${F(byT[0].trophies - byT[1].trophies)} de plus que ${byT[1].name}.`); }
    if (rr.length >= 2) {
      const first = rr[0], last = rr[rr.length - 1];
      add('⚔️', `Seulement ${F(elo(first) - elo(last))} points de classé séparent le premier (${first.name}, ${rankTier(first.ranked.rankedRank).name}) du dernier (${last.name}, ${rankTier(last.ranked.rankedRank).name}).`);
      const masters = ps.filter((x) => (x.ranked?.highestAllTimeRankedRank || 0) >= 19).length;
      if (masters) add('🟢', masters === ps.length ? 'Vous avez tous déjà atteint Maître ou plus à votre meilleur niveau.' : `${masters} joueurs sur ${ps.length} ont déjà atteint Maître ou plus.`);
    }
    const sqM = sumBy(ps.flatMap((x) => x.recent.modes.map((m) => [m.name, m.battles, x.tag])));
    if (sqM.length) { const tied = sqM.filter((m) => m.n === sqM[0].n).map((m) => mode(m.k)); add('🎮', tied.length > 1 ? `Les modes préférés de l'équipe en ce moment : ${tied.slice(0, -1).join(', ') + ' et ' + tied[tied.length - 1]} (${sqM[0].n} combats récents chacun).` : `Le mode préféré de l'équipe en ce moment : ${tied[0]} (${sqM[0].n} combats récents).`); }
    const sqB = sumBy(ps.flatMap((x) => x.recent.brawlers.map((m) => [m.name, m.battles, x.tag])));
    const shared = sqB.filter((b) => b.who >= 2).slice(0, 3).map((b) => b.k);
    if (shared.length) add('🤝', `${shared.join(', ')} ${shared.length > 1 ? 'sont joués' : 'est joué'} par plusieurs d'entre vous ces derniers temps.`);
    const byW = [...ps].sort((a, b) => (b.wins3v3 || 0) - (a.wins3v3 || 0));
    add('💥', `Ensemble, vous avez gagné ${F(ps.reduce((s, x) => s + (x.wins3v3 || 0), 0))} parties en 3c3, dont ${F(byW[0].wins3v3)} pour ${byW[0].name}.`);
    const hot = [...ps].filter((x) => x.recent.trophyChange != null).sort((a, b) => b.recent.trophyChange - a.recent.trophyChange)[0];
    if (hot && hot.recent.trophyChange > 0) add('📈', `${hot.name} est en forme : +${F(hot.recent.trophyChange)} trophées sur ses derniers combats.`);

    // milestones + pace projection (from the last 7 days of history)
    const paceOf = (tag) => { if (!hist || !hist.points) return null; const pp = hist.points.filter((q) => q.p[tag] && q.p[tag].tr != null); if (pp.length < 2) return null; const last = new Date(pp[pp.length - 1].t), from = last - 7 * 864e5; const rc = pp.filter((q) => new Date(q.t) >= from); if (rc.length < 2) return null; const d = rc[rc.length - 1].p[tag].tr - rc[0].p[tag].tr, days = (new Date(rc[rc.length - 1].t) - new Date(rc[0].t)) / 864e5; return days > 0 ? d / days : null; };
    const ms = $('milestones'); ms.replaceChildren();
    ps.map((x) => { const step = x.trophies >= 100000 ? 10000 : 5000; const next = Math.floor(x.trophies / step) * step + step; return { x, next, go: next - x.trophies, pc: (x.trophies - (next - step)) / step * 100 }; })
      .sort((a, b) => a.go - b.go).forEach(({ x, next, go, pc }) => {
        const box = el('div'); const top = el('div', 'ms-top'); top.append(el('b', null, x.name + ' → ' + F(next) + ' 🏆'), el('span', 'ms-go', 'encore ' + F(go)));
        const t = el('div', 'track'); const f = el('div', 'fill'); f.style.width = pc + '%'; f.style.background = 'linear-gradient(90deg,#6C3BFF,#FFC93C)'; t.append(f); box.append(top, t);
        const pace = paceOf(x.tag);
        if (pace && pace > 0) { const days = Math.ceil(go / pace); const dt = new Date(Date.now() + days * 864e5); box.append(el('div', 'ms-eta', days <= 120 ? `à ce rythme : ~${DDay.format(dt)}` : 'à ce rythme : dans plusieurs mois')); }
        else if (pace != null && pace <= 0) box.append(el('div', 'ms-eta', 'en baisse ces derniers jours'));
        ms.append(box);
      });

    // head to head
    const fillSel = (s, v) => { s.replaceChildren(...ps.map((x) => new Option(x.name, x.tag))); s.value = v; };
    if (!ps.find((x) => x.tag === A)) A = ps[0].tag; if (!ps.find((x) => x.tag === B)) B = (ps[1] || ps[0]).tag;
    fillSel($('hA'), A); fillSel($('hB'), B);
    if (A === B && ps.length > 1) B = ps.find((x) => x.tag !== A).tag;
    fillSel($('hB'), B);
    $('hA').onchange = (e) => { const old = A; A = e.target.value; if (A === B) B = old; render(); };
    $('hB').onchange = (e) => { const old = B; B = e.target.value; if (A === B) A = old; render(); };
    const a = ps.find((x) => x.tag === A), b = ps.find((x) => x.tag === B); const h = $('h2h'); h.replaceChildren();
    const head = el('div', 'h2h-row'); const ha = el('div', 'win', a.name); ha.style.cssText = 'text-align:right;color:#FFC93C';
    const hb = el('div', 'win', b.name); hb.style.color = '#FF3D7F'; head.append(ha, el('div', 'h2h-l', 'contre'), hb); h.append(head);
    [['Trophées', (x) => x.trophies], ['Record de trophées', (x) => x.highestTrophies], ['Points de classé', (x) => elo(x)], ['Record classé', (x) => x.ranked?.highestAllTimeRankedElo], ['Victoires 3c3', (x) => x.wins3v3], ['Victoires solo', (x) => x.soloWins],
     ['Victoires duo', (x) => x.duoWins], ['% victoires récentes', (x) => x.recent.winRate, ' %'], ['Brawlers niveau 11', (x) => x.maxPower], ['Brawler avec le plus de trophées 🏆', (x) => x.topBrawler?.trophies]]
      .forEach(([lab, get, suf]) => {
        const va = get(a), vb = get(b), mx = Math.max(va || 0, vb || 0) || 1;
        const side = (v, col, left, win) => { const s = el('div', 'side' + (left ? ' l' : '')); const bar = el('div', 'hb'); bar.style.background = col; bar.style.width = (v == null ? 0 : v / mx * 70) + '%';
          s.append(bar, el('span', win ? 'win' : '', v == null ? '—' : F(v) + (suf || ''))); return s; };
        const r = el('div', 'h2h-row'); r.append(side(va, '#FFC93C', true, va != null && (vb == null || va > vb)), el('div', 'h2h-l', lab), side(vb, '#FF3D7F', false, vb != null && (va == null || vb > va))); h.append(r);
      });

    // squad modes / brawlers
    const sm = $('sqModes'); sm.replaceChildren(); const smx = Math.max(1, ...sqM.map((m) => m.n));
    sqM.forEach((m) => sm.append(barRow(mode(m.k), m.n, smx, MCOL[m.k] || '#8A8FA8', null, modeId(m.k) != null ? IMG.mode(modeId(m.k)) : null)));
    const sb = $('sqBrawlers'); sb.replaceChildren(); const top8 = sqB.slice(0, 8); const sbx = Math.max(1, ...top8.map((m) => m.n));
    top8.forEach((m, i) => sb.append(barRow(m.k + (m.who > 1 ? ' · partagé' : ''), m.n, sbx, PAL[i % PAL.length])));

    // compare
    const cb = $('cmp'); cb.replaceChildren();
    [...ps].sort((x, y) => y.trophies - x.trophies).forEach((x) => {
      const tr = el('tr', x.tag === p.tag ? 'sel' : ''); tr.dataset.k = x.tag;
      [x.name, '#' + x.tag, F(x.trophies), F(x.highestTrophies), F(x.wins3v3), x.wr && x.wr.ranked.rate != null ? x.wr.ranked.rate + ' %' : '—', x.wr && x.wr.ladder.rate != null ? x.wr.ladder.rate + ' %' : '—', x.topBrawler ? x.topBrawler.name : '—']
        .forEach((v, i) => tr.append(el('td', i >= 2 && i <= 6 ? 'num' : '', v)));
      const sv = seen(x.lastBattle), sc = el('td'); sc.append(el('span', 'sdot ' + sv.cls), ' ' + sv.label.replace('Vu ', '')); tr.append(sc);
      tr.tabIndex = 0; tr.setAttribute('aria-label', 'Voir ' + x.name);
      tr.onclick = () => { setSel(x.tag); window.scrollTo({ top: 0, behavior: 'smooth' }); };
      tr.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tr.onclick(); } };
      cb.append(tr);
    });
    try { drawGraphs(); } catch (e) { console.warn('graphs', e); }
    tick();
    } catch (err) { console.error('render error', err); document.body.classList.remove('loading'); throw err; }
  }

  // ---------- "updated X min ago" ----------
  // The "updated X min ago" text and its green / orange / red dot.
  function tick() {
    if (!data) return;
    const mins = Math.max(0, Math.round((Date.now() - new Date(data.updatedAt)) / 60000));
    const lv = document.querySelector('.live'); lv.classList.toggle('warn', mins >= 20 && mins < 60); lv.classList.toggle('dead', mins >= 60);
    lv.title = mins >= 60 ? 'Plus de mise à jour depuis plus d\'une heure' : mins >= 20 ? 'Mise à jour en retard' : 'En direct';
    $('ago').textContent = mins < 1 ? "à l'instant" : mins < 60 ? `il y a ${mins} min` : `il y a ${Math.round(mins / 60)} h`;
  }

  // ---------- load + auto-refresh every minute (data changes every ~5 min) ----------
  // ===== 8. LOADING THE DATA =====
  // Redraw charts when the window width changes.
  let rz; let lastW = innerWidth; addEventListener('resize', () => { if (innerWidth === lastW) return; lastW = innerWidth; clearTimeout(rz); rz = setTimeout(() => data && drawGraphs(), 150); });
  // Never display a broken file: check its shape first.
  const validPlayer = (p) => p && typeof p.tag === 'string' && typeof p.name === 'string' && typeof p.trophies === 'number' && Array.isArray(p.brawlers) && p.progress && p.recent && Array.isArray(p.recent.list) && Array.isArray(p.recent.modes);
  const validData = (d) => d && typeof d === 'object' && Number.isFinite(Date.parse(d.updatedAt)) && Array.isArray(d.players) && d.players.length > 0 && d.players.every(validPlayer);
  const fetchJson = async (name, ms) => { const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms || 15000); try { return await fetch(name + '?t=' + Date.now(), { cache: 'no-store', signal: ctl.signal }); } finally { clearTimeout(t); } };
  let offlineMode = false;
  async function loadHistory() {
    try {
      const r = await fetchJson('history.json'); if (!r.ok) return; const h = await r.json();
      if (!h || !Array.isArray(h.points)) return;                                   // history is optional: ignore anything malformed
      if (!hist || h.updatedAt !== hist.updatedAt) { const old = hist; hist = h; if (data) { try { drawGraphs(); } catch (e) { hist = old; console.warn('history', e); } } }
    } catch (_) { /* history is optional */ }
  }
  // One refresh at a time: overlapping calls (timer, retry button, tab focus) share the same request.
  let loadP = null;
  function load() {
    if (loadP) return loadP;
    const rb = $('retry'); if (rb) rb.disabled = true;
    loadP = doLoad().finally(() => { loadP = null; if (rb) rb.disabled = false; });
    return loadP;
  }
  // Download data.json, check it, redraw only if it is newer than what is shown.
  async function doLoad() {
    loadHistory();
    try {
      const r = await fetchJson('data.json');
      const fromCache = r.headers.get('x-zth-cache') === '1';
      if (!r.ok) throw new Error(r.status === 503 ? 'hors ligne' : 'HTTP ' + r.status);
      let d; try { d = await r.json(); } catch (_) { throw new Error('JSON invalide'); }
      if (!validData(d)) throw new Error('données incomplètes ou inattendues');
      if (data && Date.parse(d.updatedAt) < Date.parse(data.updatedAt)) { offlineMode = fromCache; checkStale(); $('loadErr').hidden = true; return true; }   // an older copy never replaces newer data
      if (!data || d.updatedAt !== data.updatedAt) {
        const first = !data, prevData = data, snap = M.snap(); if (first) document.body.classList.add('anim');
        data = d;
        try { render(); } catch (err) { data = prevData; if (prevData) { try { render(); } catch (_) {} } throw err; }   // keep the last good data on screen
        document.body.classList.remove('loading'); M.afterData(prevData, d, snap, first);
        if (first) { document.body.classList.add('intro'); setTimeout(() => document.body.classList.remove('intro'), 1200); clearTimeout(animT); animT = setTimeout(() => document.body.classList.remove('anim'), 900); }
      }
      offlineMode = fromCache; $('loadErr').hidden = true; checkStale(); return true;
    } catch (e) {
      console.warn('load failed:', e && e.message || e);
      document.body.classList.remove('loading');
      const m = $('loadErrMsg'); if (m) m.textContent = data ? 'Impossible d\'actualiser les stats pour l\'instant (' + (e && e.message || 'erreur') + '). Les dernières données connues restent affichées.' : 'Impossible de charger les stats (' + (e && e.message || 'erreur') + '). Vérifie ta connexion puis réessaie.';
      $('loadErr').hidden = false; return false;
    }
  }
  // The "Partager" button.
  $('share').onclick = async () => {
    const p = data && player(); if (!p) return;
    let url; try { const u = new URL(location.href); u.searchParams.set('p', p.tag); url = u.href; } catch (_) { url = location.href; }
    const txt = p.name; const btn = $('share').querySelector('.mi-t'); const done = (ok) => { btn.textContent = ok ? 'Lien copié ✓' : url; setTimeout(() => { btn.textContent = 'Partager'; }, 2500); };
    if (window.ZTHApp && ZTHApp.shareText) { try { ZTHApp.shareText('Stats de ' + txt, url); return; } catch (_) {} }   // appli Android : feuille de partage native
    try { if (navigator.share) { await navigator.share({ title: 'Stats de ' + txt, url }); return; } } catch (_) { return; }
    try { await navigator.clipboard.writeText(url); done(true); } catch (_) { done(false); }
  };
  // ---------- shareable stat card (canvas → image) ----------
  // ===== 9. SHARE CARD AND TEXT REPORT =====
  // Drawing helpers for the card (rr = rounded rectangle).
  function drawStar(x, cx, cy, R, r, fill, stroke, w) {
    x.beginPath(); for (let i = 0; i < 10; i++) { const rad = i % 2 === 0 ? R : r, a = i * Math.PI / 5; const px = cx + rad * Math.sin(a), py = cy - rad * Math.cos(a); i ? x.lineTo(px, py) : x.moveTo(px, py); } x.closePath();
    x.fillStyle = fill; x.fill(); if (stroke) { x.lineWidth = w; x.strokeStyle = stroke; x.stroke(); }
  }
  function rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  function fitText(x, txt, fx, fy, maxW, size, font) { let sz = size; do { x.font = '800 ' + sz + 'px ' + font; if (x.measureText(txt).width <= maxW) break; sz -= 2; } while (sz > 20); x.fillText(txt, fx, fy); }
  // Carte partageable « rouge noir » : 1080×1350 (ou 2160×2700 en HD), même univers que le site.
  // Draws the picture pixel by pixel on a canvas: coordinates are in a 1080x1350 space.
  async function buildCard(p, scale) {
    scale = scale || 1;
    try { await Promise.all([document.fonts.load('800 60px Manrope'), document.fonts.load('700 60px Manrope'), document.fonts.load('600 28px Inter'), document.fonts.load('400 24px Inter')]); await document.fonts.ready; } catch (_) {}
    const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W * scale; c.height = H * scale; const x = c.getContext('2d'); x.scale(scale, scale);
    const HEAD = '"Manrope", "Inter", system-ui, sans-serif', SANS = '"Inter", system-ui, -apple-system, sans-serif';
    const cs = getComputedStyle(document.body), AC = (document.body.classList.contains('light') ? '' : cs.getPropertyValue('--accent').trim()) || '#EF233C';
    const AR = (cs.getPropertyValue('--accent-rgb').trim() || '239 35 60').split(/\s+/).join(','), TINT = cs.getPropertyValue('--tint').trim() || '#1A0505', ON = cs.getPropertyValue('--on-accent').trim() || '#000';
    const C = { red: AC, redD: '#B91C1C', text: '#FFFFFF', mute: '#A1A1AA', dim: '#71717A', line: 'rgba(255,255,255,.10)', ok: '#3DDC84', bad: '#FF8A96' };
    const sp = (px) => { try { x.letterSpacing = px + 'px'; } catch (_) {} };
    // fond : noir, voile bordeaux en haut, halo rouge, grille masquée, quelques étoiles
    const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, TINT); bg.addColorStop(.55, '#000'); x.fillStyle = bg; x.fillRect(0, 0, W, H);
    const glow = (cx, cy, rad, col) => { const rg = x.createRadialGradient(cx, cy, 0, cx, cy, rad); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = rg; x.fillRect(0, 0, W, H); };
    glow(860, 140, 620, 'rgba(' + AR + ',.22)'); glow(160, 620, 520, 'rgba(' + AR + ',.08)');
    x.save(); const gm = x.createRadialGradient(W / 2, 520, 0, W / 2, 520, 720); gm.addColorStop(0, 'rgba(255,255,255,.045)'); gm.addColorStop(1, 'rgba(255,255,255,0)'); x.strokeStyle = gm; x.lineWidth = 1;
    for (let gx = 0; gx <= W; gx += 40) { x.beginPath(); x.moveTo(gx + .5, 0); x.lineTo(gx + .5, H); x.stroke(); } for (let gy = 0; gy <= H; gy += 40) { x.beginPath(); x.moveTo(0, gy + .5); x.lineTo(W, gy + .5); x.stroke(); } x.restore();
    x.fillStyle = 'rgba(255,255,255,.5)'; [[134, 212, 2], [912, 330, 1.5], [702, 82, 1.5], [988, 612, 2], [58, 470, 1.5], [520, 690, 1.2], [300, 140, 1.2], [1010, 880, 1.5]].forEach(([a, b, r]) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); });
    // filigrane : grand ZTH en contour
    x.save(); x.textBaseline = 'alphabetic'; x.textAlign = 'right'; x.font = '800 420px ' + HEAD; sp(-18); x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.06)'; x.strokeText('ZTH', W + 30, 1000); sp(0); x.restore();
    x.textBaseline = 'middle'; x.textAlign = 'left';
    // en-tête : losange rouge + ZTH Stats + date (heure suisse) dans une pilule
    x.save(); x.translate(92, 112); x.rotate(Math.PI / 4); x.fillStyle = C.red; x.fillRect(-14, -14, 28, 28); x.restore();
    x.fillStyle = C.text; x.font = '800 42px ' + HEAD; x.fillText('ZTH', 128, 114); const zw = x.measureText('ZTH ').width; x.font = '600 42px ' + HEAD; x.fillStyle = C.mute; x.fillText('Stats', 128 + zw, 114);
    const ds = new Date().toLocaleDateString('fr-CH', { timeZone: ZTZ }); x.font = '600 26px ' + SANS; const dw = x.measureText(ds).width + 48;
    rr(x, W - 80 - dw, 86, dw, 54, 27); x.fillStyle = 'rgba(0,0,0,.6)'; x.fill(); x.lineWidth = 2; x.strokeStyle = C.line; x.stroke();
    x.textAlign = 'center'; x.fillStyle = C.mute; x.fillText(ds, W - 80 - dw / 2, 114); x.textAlign = 'left';
    // étiquette rouge + nom en dégradé blanc
    x.save(); x.translate(88, 214); x.rotate(Math.PI / 4); x.fillStyle = C.red; x.fillRect(-6, -6, 12, 12); x.restore();
    x.fillStyle = C.red; x.font = '700 24px ' + SANS; sp(4); x.fillText('JOUEUR BRAWL STARS', 108, 216); sp(0);
    const ng = x.createLinearGradient(0, 250, 0, 390); ng.addColorStop(0, '#FFFFFF'); ng.addColorStop(.5, '#FFFFFF'); ng.addColorStop(1, 'rgba(255,255,255,.45)');
    x.fillStyle = ng; sp(-3); fitText(x, p.name, 78, 320, W - 156, 132, HEAD); sp(0);
    x.fillStyle = C.mute; x.font = '500 34px ' + SANS; x.fillText('#' + p.tag + '  ·  Niveau ' + F(p.expLevel), 82, 412);
    // trophées
    x.fillStyle = C.mute; x.font = '600 24px ' + SANS; sp(4); x.fillText('TROPHÉES', 82, 506); sp(0);
    x.fillStyle = C.text; sp(-6); fitText(x, F(p.trophies), 76, 604, W - 420, 176, HEAD); sp(0);
    const wk = p.week && p.week.trophies;   // pastille « cette semaine » (seulement si la donnée existe)
    if (typeof wk === 'number' && wk !== 0) { const t = (wk > 0 ? '+' : '') + F(wk) + ' cette semaine'; x.font = '700 28px ' + SANS; const tw = x.measureText(t).width + 56;
      rr(x, W - 82 - tw, 574, tw, 60, 30); x.fillStyle = wk > 0 ? 'rgba(' + AR + ',.16)' : 'rgba(255,255,255,.06)'; x.fill(); x.lineWidth = 2; x.strokeStyle = wk > 0 ? 'rgba(' + AR + ',.55)' : C.line; x.stroke();
      x.textAlign = 'center'; x.fillStyle = wk > 0 ? AC : C.mute; x.fillText(t, W - 82 - tw / 2, 605); x.textAlign = 'left'; }
    const rec = p.highestTrophies || p.trophies || 1, ratio = Math.max(0, Math.min(1, (p.trophies || 0) / rec)), bx = 82, bw = W - 164;
    rr(x, bx, 704, bw, 12, 6); x.fillStyle = 'rgba(255,255,255,.08)'; x.fill();
    if (ratio > 0) { rr(x, bx, 704, Math.max(12, bw * ratio), 12, 6); x.fillStyle = C.red; x.fill(); }
    x.fillStyle = C.mute; x.font = '500 25px ' + SANS; x.fillText('Record ' + F(p.highestTrophies), bx, 752);
    x.textAlign = 'right'; x.fillText(ratio >= 1 ? 'Au record' : 'À ' + F(rec - p.trophies) + ' du record', bx + bw, 752); x.textAlign = 'left';
    // tuiles : noir, filet blanc 10 %, halo rouge en haut à droite, taux de victoire coloré
    const r = p.ranked || {}, tiles = [];
    if (r.rankedRank) tiles.push(['CLASSÉ', rankTier(r.rankedRank).name + ' · ' + F(r.rankedElo), null]);
    if (p.wr && p.wr.ranked.rate != null) tiles.push(['WR CLASSÉ', p.wr.ranked.rate + ' %', p.wr.ranked.rate]);
    if (p.wr && p.wr.ladder.rate != null) tiles.push(['WR TROPHÉES', p.wr.ladder.rate + ' %', p.wr.ladder.rate]);
    if (p.currentStreak >= 3) tiles.push(['SÉRIE', p.currentStreak + ' d\'affilée', null]);
    if (p.topBrawler) tiles.push(['BRAWLER N°1', p.topBrawler.name, null]);
    tiles.push(['COLLECTION', p.brawlersOwned + ' / ' + p.brawlersTotal, null]);
    tiles.push(['VICTOIRES 3C3', F(p.wins3v3), null]);
    const tt = tiles.slice(0, 4), gap = 24, tileW = (W - 164 - gap) / 2, tileH = 158, ox = 82, oy = 808;
    tt.forEach((t, i) => { const col = i % 2, row = (i / 2) | 0, tx = ox + col * (tileW + gap), ty = oy + row * (tileH + gap);
      x.save(); rr(x, tx, ty, tileW, tileH, 22); x.clip();
      const tg = x.createLinearGradient(0, ty, 0, ty + tileH); tg.addColorStop(0, 'rgba(24,24,27,.85)'); tg.addColorStop(1, 'rgba(0,0,0,.9)'); x.fillStyle = tg; x.fillRect(tx, ty, tileW, tileH);
      const hg = x.createRadialGradient(tx + tileW, ty, 0, tx + tileW, ty, tileW * .8); hg.addColorStop(0, 'rgba(' + AR + ',.16)'); hg.addColorStop(1, 'rgba(' + AR + ',0)'); x.fillStyle = hg; x.fillRect(tx, ty, tileW, tileH); x.restore();
      rr(x, tx, ty, tileW, tileH, 22); x.lineWidth = 2; x.strokeStyle = C.line; x.stroke();
      x.fillStyle = C.mute; x.font = '600 22px ' + SANS; sp(3); x.fillText(t[0], tx + 30, ty + 46); sp(0);
      x.fillStyle = t[2] == null ? C.text : t[2] >= 50 ? C.ok : C.bad; sp(-1); fitText(x, String(t[1]), tx + 30, ty + 106, tileW - 60, 56, HEAD); sp(0); });
    // bandeau rouge plein en bas (comme le MVP du site)
    const by = H - 150; x.fillStyle = C.red; x.fillRect(0, by, W, 150);
    x.fillStyle = ON; x.font = '800 40px ' + HEAD; sp(-1); x.fillText('caloug.github.io/zth', 82, by + 58); sp(0);
    x.fillStyle = ON === '#fff' ? 'rgba(255,255,255,.75)' : 'rgba(0,0,0,.68)'; x.font = '500 22px ' + SANS; x.fillText('Fan non officiel · Brawl Stars est une marque de Supercell', 82, by + 106);
    x.save(); x.translate(W - 112, by + 75); x.rotate(Math.PI / 4); x.fillStyle = ON; x.fillRect(-20, -20, 40, 40); x.fillStyle = C.red; x.fillRect(-9, -9, 18, 18); x.restore();
    return await new Promise((res, rej) => c.toBlob((b) => b ? res(b) : rej(new Error('toBlob')), 'image/png'));
  }
  // Shows the card with share and download buttons.
  async function shareCard() {
    const p = data && player(); if (!p) return; const cardBtn = $('card'), btn = cardBtn.querySelector('.mi-t'), old = btn.textContent; M.ret = document.activeElement; btn.textContent = 'Création…'; cardBtn.disabled = true;
    try {
      const blob = await buildCard(p); const name = 'zth-' + p.name.replace(/[^a-z0-9]/gi, '_') + '.png'; const file = new File([blob], name, { type: 'image/png' });
      const url = URL.createObjectURL(blob); const im = document.createElement('img'); im.src = url; im.alt = 'Carte de stats de ' + p.name; im.className = 'card-prev';
      const share = el('button', 'btn pri', 'Partager'); const dl = el('a', 'btn', 'Télécharger'); dl.href = url; dl.download = name;
      const hd = el('button', 'btn', 'Télécharger HD'); hd.type = 'button';
      hd.onclick = async () => { hd.disabled = true; hd.textContent = 'Création…'; try { const b2 = await buildCard(p, 2), u2 = URL.createObjectURL(b2), a2 = document.createElement('a'); a2.href = u2; a2.download = name.replace(/\.png$/, '-hd.png'); document.body.append(a2); a2.click(); a2.remove(); setTimeout(() => URL.revokeObjectURL(u2), 5000); } catch (e) { M.toast('Impossible de créer la carte HD', 'bad'); } hd.disabled = false; hd.textContent = 'Télécharger HD'; };
      share.onclick = async () => { if (window.ZTHApp && ZTHApp.shareImage) { try { const b64 = await new Promise((ok, ko) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1]); f.onerror = ko; f.readAsDataURL(blob); }); ZTHApp.shareImage(b64, p.name + ' · ' + F(p.trophies) + ' trophées'); } catch (_) { M.toast('Partage impossible', 'bad'); } return; }
        try { if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: 'Stats de ' + p.name, text: p.name + ' · ' + F(p.trophies) + ' trophées' }); else dl.click(); } catch (_) {} };
      M.modal({ title: 'Carte de ' + p.name, body: im, actions: [share, dl, hd], onClose: () => URL.revokeObjectURL(url) });
    } catch (e) { console.warn('card', e); M.toast('Impossible de créer la carte', 'bad'); }
    btn.textContent = old; cardBtn.disabled = false;
  }
  $('card').onclick = shareCard;
  $('reload').onclick = async () => {
    const r = $('reload'); if (r.disabled) return; r.disabled = true; r.classList.add('spinning'); r.setAttribute('aria-busy', 'true');
    let ok = false; try { ok = await load(); } finally { r.classList.remove('spinning'); r.disabled = false; r.removeAttribute('aria-busy'); }
    M.toast(ok ? 'Stats actualisées · ' + $('ago').textContent : 'Échec de l\'actualisation — les dernières données sont conservées', ok ? 'ok' : 'bad');
  };

  // ---------- rapport automatique: texte prêt à copier (Instagram, Discord, WhatsApp) ----------
  // Settings of the report: number of battles, mode, long or short.
  const REP = { n: 21, kind: 'rk', short: false, tag: null };
  let repArch = null;
  const repBrawler = (s) => String(s || '?').toLowerCase().replace(/(^|[\s.\-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  const repPlural = (n, one, many) => n + ' ' + (n > 1 ? many : one);
  let repAt = 0, repPend = null;
  async function repArchive() {
    if (repArch && Date.now() - repAt < 3 * 6e4) return repArch;
    if (!repPend) repPend = (async () => { try { const r = await fetch('battles.json?t=' + Date.now(), { cache: 'no-store' }); if (r.ok) { const j = await r.json(); repArch = Array.isArray(j.battles) ? j.battles : []; repAt = Date.now(); } } catch (_) {} repPend = null; return repArch || []; })();
    return repPend;
  }
  function repBattles(p, archive) {
    const want = (t) => REP.kind === 'rk' ? (t === 'soloRanked' || t === 'teamRanked') : t === 'ranked';
    let list = archive.filter((b) => b.g === p.tag && want(b.ty)).map((b) => ({ t: b.t, m: b.m, mp: b.mp, r: b.r, b: b.b }));
    if (list.length < REP.n) { // repli: les 25 derniers combats de data.json
      const rec = ((p.recent && p.recent.list) || []).filter((b) => want(b.type)).map((b) => ({ t: b.time, m: b.mode, mp: b.map, r: b.result, b: b.brawler }));
      if (rec.length > list.length) list = rec;
    }
    list.sort((a, b) => a.t < b.t ? 1 : a.t > b.t ? -1 : 0);
    return list.slice(0, REP.n).reverse(); // du plus ancien au plus récent
  }
  // Counts wins, losses, streaks, and results per mode, map and brawler.
  function repStats(list) {
    const s = { n: list.length, w: 0, l: 0, maxL: 0, maxW: 0, cur: 0, by: { m: {}, mp: {}, b: {} } };
    let rl = 0, rw = 0;
    list.forEach((x) => {
      const win = x.r === 'win', loss = x.r === 'loss';
      if (win) { s.w++; rw++; rl = 0; } else if (loss) { s.l++; rl++; rw = 0; } else { rl = 0; rw = 0; }
      s.maxL = Math.max(s.maxL, rl); s.maxW = Math.max(s.maxW, rw);
      [['m', x.m], ['mp', x.mp], ['b', x.b]].forEach(([k, v]) => { const o = s.by[k][v] || (s.by[k][v] = { k: v, n: 0, w: 0, l: 0 }); o.n++; if (win) o.w++; if (loss) o.l++; });
    });
    const last = list[list.length - 1]; s.cur = 0;
    for (let i = list.length - 1; i >= 0 && last && list[i].r === last.r; i--) s.cur++;
    s.curType = last ? last.r : null;
    s.wr = s.w + s.l ? Math.round(100 * s.w / (s.w + s.l)) : null;
    s.arr = (k) => Object.values(s.by[k]);
    return s;
  }
  function repRange(list) {
    if (!list.length) return '';
    const a = battleDate(list[0].t), b = battleDate(list[list.length - 1].t), p2 = (n) => String(n).padStart(2, '0');
    const hm = (d) => { const z = zp(d); return z.h + 'h' + p2(z.mi); }, day = (d) => d.toLocaleDateString('fr-CH', { timeZone: ZTZ, day: 'numeric', month: 'short' });
    return zDay(a) === zDay(b) ? day(a) + ', ' + hm(a) + ' → ' + hm(b) : day(a) + ' → ' + day(b);
  }
  // Writes the French text ready to paste.
  function repText(p, list, short) {
    const s = repStats(list), name = String(p.name || '').replace(/^[^|]*\|/, '').trim() || p.name, NAME = name.toUpperCase();
    if (!s.n) return 'Aucun combat ' + (REP.kind === 'rk' ? 'classé' : 'en trophées') + ' enregistré pour ' + name + '.';
    const kind = REP.kind === 'rk' ? 'classé' : 'trophées', wr = s.wr == null ? '—' : s.wr + ' %', trend = s.wr != null && s.wr < 50 ? '📉' : '📈';
    const bs = s.arr('b').sort((a, b) => b.n - a.n || b.w - a.w);
    let bad = bs.filter((x) => x.n >= 2 && x.w === 0); if (!bad.length) bad = bs.filter((x) => x.n >= 3 && x.w / x.n <= .25);
    bad = bad.slice(0, 6);
    const good = bs.filter((x) => x.n >= 3 && x.w / x.n >= .5).sort((a, b) => b.w - a.w || a.l - b.l).slice(0, 2);
    const watch = bs.filter((x) => x.n >= 3 && x.w > 0 && x.w / x.n < .35 && !bad.includes(x)).slice(0, 2);
    const mps = s.arr('mp').sort((a, b) => b.l - a.l || b.n - a.n), curse = mps.find((x) => x.n >= 3 && x.w === 0) || mps.find((x) => x.n >= 4 && x.w / x.n <= .25);
    const mds = s.arr('m').filter((x) => x.n >= 4).sort((a, b) => a.w / a.n - b.w / b.n), worstMode = mds[0], bestMode = mds[mds.length - 1];
    const top = bs.slice().sort((a, b) => b.w - a.w)[0], carry = top && s.w >= 3 && top.w >= 2 && top.w / s.w >= .5 ? top : null;
    const bdl = (x) => repBrawler(x.k) + ' (' + x.w + '/' + x.n + ')';
    if (short) {
      const o = [name + ' en ' + kind + ' 👀', s.w + ' V - ' + s.l + ' D (' + wr + ') ' + trend];
      if (s.maxL >= 3) o.push(repPlural(s.maxL, 'défaite', 'défaites') + " d'affilée 💀"); else if (s.maxW >= 3) o.push(repPlural(s.maxW, 'victoire', 'victoires') + " d'affilée 🔥");
      if (curse) o.push(curse.k + ' : ' + curse.w + '/' + curse.n + ' 🔥');
      if (bad.length) o.push('', '🚫 Brawlers interdits :', bad.map(bdl).join(', '));
      if (good.length) o.push('', '✅ ' + (good.length > 1 ? 'Autorisés : ' : 'Seul autorisé : ') + good.map((x) => repBrawler(x.k)).join(', ') + ' 🐐');
      o.push('', '#ZTH #BrawlStars'); return o.join('\n');
    }
    const o = ['📊 RAPPORT ' + (REP.kind === 'rk' ? 'CLASSÉ' : 'TROPHÉES') + ' DE ' + NAME + ' 📊', '(' + s.n + ' derniers combats, ' + repRange(list) + ')', '',
      '✅ ' + repPlural(s.w, 'victoire', 'victoires'), '❌ ' + repPlural(s.l, 'défaite', 'défaites'), trend + ' ' + wr + ' de winrate', '', '🔥 Faits marquants :'];
    const f = [];
    if (s.maxL >= 3) f.push(repPlural(s.maxL, 'défaite', 'défaites') + " d'affilée 💀");
    if (s.maxW >= 3) f.push(repPlural(s.maxW, 'victoire', 'victoires') + " d'affilée 🔥");
    if (worstMode && worstMode.w / worstMode.n < .4) f.push(mode(worstMode.k) + ' : ' + worstMode.w + 'V / ' + worstMode.l + 'D');
    else if (bestMode && bestMode.w / bestMode.n >= .6) f.push(mode(bestMode.k) + ' : ' + bestMode.w + 'V / ' + bestMode.l + 'D 💪');
    if (curse) f.push(curse.k + ' : ' + curse.w + ' sur ' + curse.n + ' 🔥 (la map maudite)');
    if (carry) f.push(repBrawler(carry.k) + ' porte ' + carry.w + ' victoire' + (carry.w > 1 ? 's' : '') + ' sur ' + s.w + ' 🐐');
    if (!f.length) f.push('Séance régulière, rien d\'extrême');
    f.forEach((x) => o.push('• ' + x));
    if (bad.length) { o.push('', '🚫 BRAWLERS INTERDITS À ' + NAME + ' 🚫'); bad.forEach((x) => o.push('• ' + repBrawler(x.k) + ' (' + x.w + '/' + x.n + ')')); }
    if (good.length || watch.length) o.push('');
    good.forEach((x) => o.push('✅ Brawler autorisé : ' + repBrawler(x.k) + ' (' + x.w + 'V / ' + x.l + 'D)'));
    watch.forEach((x) => o.push('⚠️ ' + repBrawler(x.k) + ' : sous surveillance (' + x.w + '/' + x.n + ')'));
    if (bad.length) o.push('', '⚠️ ' + name + ', tu ne dois plus jouer ' + (bad.length > 1 ? 'ces brawlers' : 'ce brawler') + '. C\'est officiel.');
    const v = s.wr == null ? '' : s.wr >= 65 ? name + ' est en feu 🔥' : s.wr >= 50 ? 'Séance solide ✅' : s.wr >= 35 ? 'Séance compliquée, ça peut mieux faire 😅' : good.length ? repBrawler(good[0].k) + ' est le seul à avoir bossé 🐐' : 'Séance à oublier 💀';
    o.push('', '🏆 Verdict : ' + v, '', 'Source : le site ZTH Stats 📈'); return o.join('\n');
  }
  // The report window.
  async function openReport() {
    if (!data || !data.players || !data.players.length) return;
    M.ret = document.activeElement; if (!REP.tag || !data.players.some((x) => x.tag === REP.tag)) REP.tag = sel || data.players[0].tag;
    const wrap = el('div', 'rep'), row1 = el('div', 'rep-row'), row2 = el('div', 'rep-row');
    const pick = el('select'); pick.setAttribute('aria-label', 'Joueur'); data.players.forEach((x) => { const o = el('option', null, x.name); o.value = x.tag; pick.append(o); }); pick.value = REP.tag;
    const grp = (label, items, get, set) => { const g = el('div', 'flt'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', label); const bs = items.map(([v, t]) => { const b = el('button', null, t); b.type = 'button'; b.onclick = () => { set(v); mark(); refresh(); }; b._v = v; g.append(b); return b; }); const mark = () => bs.forEach((b) => b.setAttribute('aria-pressed', String(get() === b._v))); mark(); return g; };
    row1.append(pick, grp('Mode', [['rk', 'Classé'], ['tr', 'Trophées']], () => REP.kind, (v) => { REP.kind = v; }));
    row2.append(grp('Nombre de combats', [[10, '10'], [21, '21'], [30, '30']], () => REP.n, (v) => { REP.n = v; }), grp('Format', [[false, 'Complet'], [true, 'Story']], () => REP.short, (v) => { REP.short = v; }));
    const ta = el('textarea', 'rep-txt'); ta.readOnly = true; ta.rows = 16; ta.setAttribute('aria-label', 'Rapport à copier'); ta.value = 'Chargement des combats…';
    const note = el('p', 'rep-note', 'Le texte se met à jour tout seul avec les derniers combats. Colle-le tel quel dans Instagram.');
    wrap.append(row1, row2, ta, note);
    const copy = el('button', 'btn pri', 'Copier'); copy.type = 'button';
    const share = el('button', 'btn', 'Partager'); share.type = 'button'; share.hidden = !navigator.share;
    copy.onclick = async () => { let ok = false; try { await navigator.clipboard.writeText(ta.value); ok = true; } catch (_) { ta.select(); try { ok = document.execCommand('copy'); } catch (__) {} } M.toast(ok ? 'Rapport copié ✅' : 'Copie impossible — sélectionne le texte à la main', ok ? 'ok' : 'bad'); };
    share.onclick = async () => { try { await navigator.share({ text: ta.value }); } catch (_) {} };
    let seq = 0;
    const refresh = async () => { const my = ++seq; const p = data.players.find((x) => x.tag === REP.tag) || data.players[0]; const arch = await repArchive(); if (my !== seq) return; ta.value = repText(p, repBattles(p, arch), REP.short); ta.rows = REP.short ? 10 : 16; };
    pick.onchange = () => { REP.tag = pick.value; refresh(); };
    M.modal({ title: 'Rapport automatique', body: wrap, actions: [copy, share] });
    const m = wrap.closest('.modal'); if (m) m.classList.add('wide');
    refresh();
  }
  $('report').onclick = openReport;
  const repBtn = $('repBtn'); if (repBtn) repBtn.onclick = openReport;

  // ---------- analyse automatique + détail d'un combat ----------
  // ===== 10. AUTOMATIC ANALYSIS AND BATTLE DETAILS =====
  // A "session" = battles with less than 30 minutes between them.
  const insMine = (arch, tag) => arch.filter((b) => b.g === tag && b.ty !== 'friendly' && b.ty !== 'challenge' && (b.r === 'win' || b.r === 'loss')).sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : 0);
  const insSessions = (list) => { const out = []; let cur = []; list.forEach((b, i) => { if (i && battleDate(b.t) - battleDate(list[i - 1].t) > 30 * 6e4) { out.push(cur); cur = []; } cur.push(b); }); if (cur.length) out.push(cur); return out; };
  const insRate = (l) => l.length ? Math.round(100 * l.filter((x) => x.r === 'win').length / l.length) : null;
  // Simple rules that produce sentences: form, fatigue, best brawler, best time...
  function insights(list, name) {
    const out = [];
    if (list.length < 15) return out;
    const last = list.slice(-20), prev = list.slice(-40, -20), a = insRate(last), b = prev.length >= 10 ? insRate(prev) : null;
    if (b != null && a - b >= 8) out.push(['📈', 'Forme en hausse', a + ' % de victoires sur les 20 derniers combats, contre ' + b + ' % juste avant.', 'good']);
    else if (b != null && b - a >= 8) out.push(['📉', 'Forme en baisse', a + ' % de victoires sur les 20 derniers combats, contre ' + b + ' % juste avant.', 'bad']);
    else out.push(['➖', 'Forme stable', a + ' % de victoires sur les 20 derniers combats.', '']);
    const ses = insSessions(list), early = [], late = []; ses.forEach((s) => s.forEach((x, i) => (i < 8 ? early : late).push(x)));
    if (early.length >= 12 && late.length >= 12) { const e = insRate(early), l = insRate(late); if (e - l >= 10) out.push(['😴', 'Fatigue', 'Après 8 combats d\'affilée, ton taux de victoire passe de ' + e + ' % à ' + l + ' %. Une pause ferait du bien.', 'bad']); }
    const by = (key) => { const m = {}; list.forEach((x) => { const o = m[x[key]] || (m[x[key]] = { k: x[key], n: 0, w: 0 }); o.n++; if (x.r === 'win') o.w++; }); return Object.values(m).map((o) => ({ ...o, wr: Math.round(100 * o.w / o.n) })); };
    const bw = by('b').filter((x) => x.n >= 6).sort((x, y) => y.wr - x.wr || y.n - x.n);
    if (bw.length) { const t = bw[0]; if (t.wr >= 50) out.push(['⭐', 'Point fort', repBrawler(t.k) + ' : ' + t.wr + ' % de victoires sur ' + t.n + ' combats.', 'good']); const w = bw[bw.length - 1]; if (bw.length > 1 && w.wr < 45) out.push(['🔧', 'À revoir', repBrawler(w.k) + ' : seulement ' + w.wr + ' % sur ' + w.n + ' combats.', 'bad']); }
    const parts = [['le matin', 6, 12], ['l\'après-midi', 12, 18], ['le soir', 18, 24], ['la nuit', 0, 6]].map(([lab, h0, h1]) => { const l = list.filter((x) => { const h = zHour(x.t); return h >= h0 && h < h1; }); return { lab, n: l.length, wr: insRate(l) }; }).filter((x) => x.n >= 10).sort((x, y) => y.wr - x.wr);
    if (parts.length > 1 && parts[0].wr - parts[parts.length - 1].wr >= 12) out.push(['🕒', 'Meilleur moment', name + ' joue mieux ' + parts[0].lab + ' (' + parts[0].wr + ' %) que ' + parts[parts.length - 1].lab + ' (' + parts[parts.length - 1].wr + ' %).', '']);
    const md = by('m').filter((x) => x.n >= 8).sort((x, y) => y.wr - x.wr);
    if (md.length && md[0].wr >= 55) out.push(['🎮', 'Meilleur mode', mode(md[0].k) + ' : ' + md[0].wr + ' % sur ' + md[0].n + ' combats.', 'good']);
    let cur = 0; const lastR = list[list.length - 1].r; for (let i = list.length - 1; i >= 0 && list[i].r === lastR; i--) cur++;
    if (cur >= 3) out.push([lastR === 'win' ? '🔥' : '🧊', 'Série en cours', cur + (lastR === 'win' ? ' victoires' : ' défaites') + ' d\'affilée.', lastR === 'win' ? 'good' : 'bad']);
    return out.slice(0, 5);
  }
  let insSeq = 0;
  async function renderInsights(p) {
    const card = $('insCard'); if (!card) return; const my = ++insSeq, arch = await repArchive(); if (my !== insSeq) return;
    const name = String(p.name || '').replace(/^[^|]*\|/, '').trim() || p.name, items = insights(insMine(arch, p.tag), name), box = $('insL'); box.replaceChildren();
    card.hidden = !items.length; if (!items.length) return;
    $('insT').textContent = 'Analyse de ' + name;
    items.forEach(([ic, t, tx, tone]) => { const r = el('div', 'ins ' + tone); r.append(el('span', 'ins-i', ic)); const d = el('div'); d.append(el('b', null, t), el('p', null, tx)); r.append(d); box.append(r); });
  }
  let specSeq = 0;
  async function renderSpectrum(p) {
    const card = $('specCard'); if (!card) return; const my = ++specSeq, arch = await repArchive(); if (my !== specSeq) return;
    const list = insMine(arch, p.tag), bins = Array.from({ length: 24 }, () => ({ n: 0, w: 0 }));
    list.forEach((x) => { const h = zHour(x.t); bins[h].n++; if (x.r === 'win') bins[h].w++; });
    let best = null; for (let a = 0; a <= 21; a++) { let n = 0, w = 0; for (let h = a; h < a + 3; h++) { n += bins[h].n; w += bins[h].w; } if (n >= 10) { const wr = w / n; if (!best || wr > best.wr || (wr === best.wr && n > best.n)) best = { a, b: a + 2, n, wr }; } }
    card.hidden = !best || list.length < 30; if (card.hidden) return;
    best.wr = Math.round(100 * best.wr); if (window.ZFX) ZFX.spectrum($('specC'), bins, best, $('specCap'), $('specHz'));
  }
  async function battleContext(b, box) {
    const arch = await repArchive(), list = insMine(arch, sel), i = list.findIndex((x) => x.t === b.time && x.m === b.mode && x.mp === b.map);
    const out = []; if (i >= 0) {
      const ses = insSessions(list).find((s) => s.includes(list[i])), k = ses.indexOf(list[i]) + 1, w = ses.filter((x) => x.r === 'win').length;
      out.push('Combat n°' + k + ' d\'une séance de ' + ses.length + ' combats (' + w + ' V / ' + (ses.length - w) + ' D).');
      const same = list.filter((x) => x.b === list[i].b && x.mp === list[i].mp); if (same.length >= 2) out.push(repBrawler(list[i].b) + ' sur ' + list[i].mp + ' : ' + same.filter((x) => x.r === 'win').length + ' V / ' + same.filter((x) => x.r === 'loss').length + ' D sur ' + same.length + ' combats archivés.');
    }
    box.textContent = ''; if (!out.length) { box.hidden = true; return; } out.forEach((t) => box.append(el('p', null, t)));
  }
  // The window shown when you tap a battle.
  function openBattle(b) {
    const win = b.result === 'win', loss = b.result === 'loss', sd = /Showdown/i.test(b.mode || ''), wrap = el('div', 'bd ' + (win ? 'win' : loss ? 'loss' : ''));
    const head = el('div', 'bd-head'); if (b.brawlerId) head.append(img(IMG.brawler(b.brawlerId), 'bd-img', b.brawler || ''));
    const t = el('div', 'bd-t'); t.append(el('b', null, sd && b.rank ? 'Top ' + b.rank : win ? 'Victoire' : loss ? 'Défaite' : 'Égalité'), el('small', null, ((TYPES[b.type] || [])[0] ? TYPES[b.type][0] + ' · ' : '') + mode(b.mode || 'unknown'))); head.append(t); wrap.append(head);
    const d = battleDate(b.time), rows = [['Carte', b.map || '—'], ['Brawler', b.brawler ? repBrawler(b.brawler) : '—'], ['Heure', d.toLocaleString('fr-CH', { timeZone: ZTZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })]];
    if (b.trophyChange != null) rows.push(['Trophées', (b.trophyChange >= 0 ? '+' : '') + b.trophyChange + ' 🏆']);
    const dl = el('dl', 'bd-grid'); rows.forEach(([k, v]) => dl.append(el('dt', null, k), el('dd', null, v))); wrap.append(dl);
    const ctx = el('div', 'bd-ctx', 'Analyse du contexte…'); wrap.append(ctx); battleContext(b, ctx).catch(() => { ctx.hidden = true; });
    M.ret = document.activeElement; M.modal({ title: 'Détail du combat', body: wrap, actions: [] });
  }
  const openRow = (e) => { const r = e.target.closest && e.target.closest('.bt[data-b]'); if (!r) return false; try { openBattle(JSON.parse(r.dataset.b)); } catch (_) {} return true; };
  document.addEventListener('click', openRow);
  document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.bt[data-b]')) { e.preventDefault(); openRow(e); } });

  // ---------- onglet Monde : classement officiel Brawl Stars, interrogé en direct via le Worker brawl-lookup
  // (ce n'est pas dans data.json : contrairement au reste du site, ça ne porte que sur 3 joueurs fixes, alors
  // qu'ici n'importe quelle région / n'importe quel brawler doit être consultable — donc un appel à la demande) ----------
  // ===== 11. "MONDE" AND "ROIS" TABS (live data) =====
  // These tabs call a separate Cloudflare Worker, brawl-lookup. Its code is not on
  // the main branch of this repository: it is on the branch "brawl-lookup".
  const WD_API = 'https://brawl-lookup.calebzth.workers.dev';
  const wdColor = (c) => typeof c === 'string' && /^0x[0-9a-f]{8}$/i.test(c) ? '#' + c.slice(4) : null; // l'API brute renvoie "0xAARRGGBB", pas déjà converti comme dans data.json
  let wdSub = 'players', wdReq = 0; const wdCache = new Map();
  const WD_REGIONS = [['global', 'Mondial'], ['CH', 'Suisse'], ['FR', 'France'], ['BE', 'Belgique'], ['DE', 'Allemagne'], ['IT', 'Italie'], ['GB', 'Royaume-Uni'], ['US', 'États-Unis'], ['CA', 'Canada'], ['BR', 'Brésil'], ['ES', 'Espagne']];
  let wdRegionVal = 'global', wdBrawlerVal = '';

  // menu déroulant générique (natif <select> illisible sur certains navigateurs/thèmes, et pas d'icônes possibles dedans)
  function wdDD(ddId, btnId, panelId) {
    const dd = $(ddId), btn = $(btnId), panel = $(panelId);
    function open() { document.querySelectorAll('.wd-dd-panel').forEach((p) => { if (p !== panel) { p.hidden = true; p.previousElementSibling.setAttribute('aria-expanded', 'false'); } }); panel.hidden = false; btn.setAttribute('aria-expanded', 'true'); const s = panel.querySelector('.wd-dd-search'); if (s) { s.value = ''; wdFilterPanel(panel, ''); s.focus(); } }
    function close() { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
    btn.onclick = (e) => { e.stopPropagation(); if (panel.hidden) open(); else close(); };
    return { dd, btn, panel, open, close };
  }
  function wdFilterPanel(panel, q) {
    q = q.trim().toLowerCase();
    panel.querySelectorAll('.wd-dd-opt').forEach((o) => { o.hidden = q && !o.dataset.name.includes(q); });
  }
  const wdRegionDD = wdDD('wdRegionDD', 'wdRegionBtn', 'wdRegionPanel');
  const wdBrawlerDD = wdDD('wdBrawlerDD', 'wdBrawlerBtn', 'wdBrawlerPanel');
  document.addEventListener('click', (e) => { if (!e.target.closest('.wd-dd')) { wdRegionDD.close(); wdBrawlerDD.close(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { wdRegionDD.close(); wdBrawlerDD.close(); } });

  WD_REGIONS.forEach(([code, name]) => {
    const o = el('button', 'wd-dd-opt' + (code === wdRegionVal ? ' on' : ''));
    o.type = 'button'; o.dataset.name = name.toLowerCase(); o.textContent = name;
    o.onclick = () => { wdRegionVal = code; wdRegionDD.btn.querySelector('span').textContent = name; wdRegionDD.panel.querySelectorAll('.wd-dd-opt').forEach((x) => x.classList.toggle('on', x === o)); wdRegionDD.close(); wdLoad(); };
    wdRegionDD.panel.append(o);
  });

  function wdSeg(sub) {
    if (!['players', 'clubs', 'brawlers'].includes(sub)) sub = 'players';
    wdSub = sub;
    document.querySelectorAll('#wdSeg button').forEach((b) => b.classList.toggle('on', b.dataset.sub === sub));
    $('wdSeg').style.setProperty('--i', ['players', 'clubs', 'brawlers'].indexOf(sub));
    $('wdBrawlerDD').hidden = sub !== 'brawlers';
    wdLoad();
  }
  document.querySelectorAll('#wdSeg button').forEach((b) => { b.onclick = () => wdSeg(b.dataset.sub); });
  function wdFillBrawlers() {
    const panel = $('wdBrawlerPanel'); if (!data || !Array.isArray(data.allBrawlers) || panel.children.length) return;
    const search = el('input', 'wd-dd-search'); search.type = 'search'; search.placeholder = 'Chercher un brawler…';
    search.oninput = () => wdFilterPanel(panel, search.value);
    panel.append(search);
    [...data.allBrawlers].sort((a, b) => a.name.localeCompare(b.name)).forEach((b) => {
      const o = el('button', 'wd-dd-opt'); o.type = 'button'; o.dataset.name = b.name.toLowerCase();
      o.append(img(IMG.brawler(b.id), null, ''), el('span', null, b.name));
      o.onclick = () => { wdBrawlerVal = String(b.id); wdBrawlerDD.btn.replaceChildren(img(IMG.brawler(b.id), null, ''), el('span', null, b.name)); panel.querySelectorAll('.wd-dd-opt').forEach((x) => x.classList.toggle('on', x === o)); wdBrawlerDD.close(); wdLoad(); };
      panel.append(o);
    });
  }
  async function wdLoad() {
    const region = wdRegionVal, type = wdSub, brawler = wdBrawlerVal;
    const list = $('wdList'), state = $('wdState');
    if (type === 'brawlers') { wdFillBrawlers(); if (!brawler) { list.replaceChildren(); state.hidden = false; state.className = 'wd-state'; state.textContent = 'Choisis un brawler.'; return; } }
    const key = region + ':' + type + ':' + (type === 'brawlers' ? brawler : '');
    const myReq = ++wdReq;
    if (wdCache.has(key)) { wdRender(wdCache.get(key)); return; }
    list.replaceChildren(); state.hidden = false; state.className = 'wd-state'; state.textContent = 'Chargement du classement…';
    let url = `${WD_API}/rankings?region=${encodeURIComponent(region)}&type=${type}`;
    if (type === 'brawlers') url += `&brawler=${encodeURIComponent(brawler)}`;
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
      const res = await fetch(url, { signal: ctl.signal }).finally(() => clearTimeout(t));
      const j = await res.json().catch(() => null);
      if (myReq !== wdReq) return; // une autre sélection a pris le relais entre-temps
      if (!res.ok || !j || j.error) { state.className = 'wd-state err'; state.textContent = (j && j.error) || 'Le classement n\'a pas pu être chargé.'; return; }
      const items = Array.isArray(j.items) ? j.items : [];
      wdCache.set(key, items);
      wdRender(items);
    } catch (e) {
      if (myReq !== wdReq) return;
      state.className = 'wd-state err'; state.textContent = 'Le classement n\'a pas pu être chargé (connexion ou Worker indisponible).';
    }
  }
  function wdRender(items) {
    const list = $('wdList'), state = $('wdState');
    if (!items.length) { list.replaceChildren(); state.hidden = false; state.className = 'wd-state'; state.textContent = 'Aucun résultat pour cette sélection.'; return; }
    state.hidden = true;
    const ourTags = new Set((data && data.players || []).map((p) => p.tag));
    list.replaceChildren();
    items.forEach((x) => {
      const tag = (x.tag || '').replace('#', '');
      const med = x.rank === 1 ? ' med1' : x.rank === 2 ? ' med2' : x.rank === 3 ? ' med3' : '';
      const r = el('div', 'cm' + (ourTags.has(tag) ? ' me' : '') + med);
      r.append(el('span', 'pos', '#' + x.rank));
      if (wdSub === 'clubs') r.append(x.badgeId ? img(IMG.badge(x.badgeId), null, '') : el('span'));
      else r.append(x.icon && x.icon.id ? img(IMG.icon(x.icon.id), null, '') : el('span')); // icône de profil du joueur, même pour "par brawler" (le brawler choisi est déjà affiché dans le sélecteur)
      const n = el('div', 'n'); const nb = el('span', null, x.name);
      if (x.nameColor && wdSub !== 'clubs' && !document.body.classList.contains('light')) { const c = wdColor(x.nameColor); if (c && c !== '#ffffff') nb.style.color = c; }
      n.append(nb);
      if (wdSub === 'clubs') n.append(el('small', null, F(x.memberCount) + ' membres'));
      else if (x.club && x.club.name) n.append(el('small', null, x.club.name));
      r.append(n, el('span', 'val', F(x.trophies)));
      list.append(r);
    });
  }
  (function wdInit() {
    const wd = document.querySelector('.pane[data-pane="monde"]'); if (!wd) return;
    let wasOn = wd.classList.contains('on');
    new MutationObserver(() => { const on = wd.classList.contains('on'); if (on && !wasOn) wdLoad(); wasOn = on; }).observe(wd, { attributes: true, attributeFilter: ['class'] });
    if (wasOn) wdLoad(); // l'URL pointait déjà sur #monde au chargement de la page
  })();

  // ---------- Brawler Kings : le #1 suisse (top 10 réel) pour chaque brawler du jeu, un par un ----------
  // Best Swiss player for every brawler, loaded 20 brawlers at a time.
  const KG_API = 'https://brawl-lookup.calebzth.workers.dev';
  const KG_PAGE = 20;
  const kgData = new Map(); // id -> {id, name, empty, top:[{tag,name,trophies,rank,club,icon}]}
  let kgSortMode = 'az', kgOnlyRanked = false, kgLoaded = false, kgLoading = false, kgUpdatedAt = null;

  async function kgFetchPage(offset) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
    const res = await fetch(`${KG_API}/kings?region=CH&offset=${offset}&limit=${KG_PAGE}`, { signal: ctl.signal }).finally(() => clearTimeout(t));
    const j = await res.json().catch(() => null);
    if (!res.ok || !j || j.error) throw new Error((j && j.error) || `HTTP ${res.status}`);
    return j;
  }
  async function kgLoad() {
    if (kgLoading || kgLoaded) return;
    kgLoading = true;
    const state = $('kgState');
    state.hidden = false; state.className = 'wd-state'; state.textContent = 'Chargement des classements par brawler (peut prendre quelques secondes)…';
    try {
      const first = await kgFetchPage(0);
      kgUpdatedAt = first.updatedAt;
      first.brawlers.forEach((b) => kgData.set(b.id, b));
      const offsets = []; for (let off = KG_PAGE; off < first.total; off += KG_PAGE) offsets.push(off);
      await Promise.all(offsets.map(async (off) => { const p = await kgFetchPage(off); p.brawlers.forEach((b) => kgData.set(b.id, b)); }));
      kgLoaded = true;
      state.hidden = true;
      kgRender();
    } catch (e) {
      state.className = 'wd-state err'; state.textContent = 'Le classement par brawler n\'a pas pu être chargé (connexion ou Worker indisponible).';
    } finally { kgLoading = false; }
  }
  function kgFilterSort() {
    let list = [...kgData.values()];
    const q = ($('kgSearch').value || '').trim().toLowerCase();
    if (q) list = list.filter((b) => b.name.toLowerCase().includes(q));
    if (kgOnlyRanked) list = list.filter((b) => !b.empty && b.top.length);
    if (kgSortMode === 'trophies') list.sort((a, z) => (z.top[0] ? z.top[0].trophies : -1) - (a.top[0] ? a.top[0].trophies : -1));
    else list.sort((a, z) => a.name.localeCompare(z.name));
    return list;
  }
  function kgRender() {
    const grid = $('kgGrid'), note = $('kgNote');
    if (kgUpdatedAt) note.textContent = 'Classement officiel Brawl Stars par brawler (Suisse), top 10 — mis à jour ' + new Date(kgUpdatedAt).toLocaleString('fr-CH') + '.';
    const list = kgFilterSort();
    grid.replaceChildren();
    if (!list.length) { grid.append(el('p', 'note', kgData.size ? 'Aucun brawler ne correspond à ce filtre.' : '')); return; }
    list.forEach((b) => {
      const c = el('button', 'kg-card'); c.type = 'button';
      c.append(img(IMG.brawler(b.id), 'kg-port', b.name), el('div', 'kg-name', b.name));
      const p1 = b.top && b.top[0];
      if (!p1) {
        c.append(el('div', 'kg-empty', 'Pas de classement CH'));
      } else {
        const who = el('div', 'kg-p1-who');
        who.append(el('b', null, p1.name));
        const meta = el('small', 'kg-meta'); meta.textContent = '#' + p1.tag + (p1.club ? ' · ' + p1.club : '');
        who.append(meta);
        const row = el('div', 'kg-p1');
        row.append(el('span', 'kg-p1-rank', '#1'), who, el('span', 'kg-p1-v', F(p1.trophies)));
        c.append(row);
      }
      c.onclick = () => kgOpenDetail(b);
      grid.append(c);
    });
  }
  function kgOpenDetail(b) {
    const card = $('kgModalCard'); card.replaceChildren();
    const x = el('button', 'x'); x.type = 'button'; x.setAttribute('aria-label', 'Fermer'); x.onclick = kgCloseDetail;
    const head = el('div', 'kg-m-head'); head.append(img(IMG.brawler(b.id), null, b.name), el('h3', null, b.name));
    card.append(x, head);
    const top = (b.top || []);
    if (!top.length) { card.append(el('p', 'note', 'Aucun joueur suisse classé avec ce brawler pour l\'instant.')); }
    else {
      const podium = el('div', 'kg-podium');
      [1, 0, 2].forEach((i) => {
        const p = top[i]; if (!p) return;
        const slot = el('div', 'kg-pod-slot kg-pod-' + (i + 1));
        slot.append(el('div', 'kg-pod-rank', '#' + p.rank), p.icon ? img(IMG.icon(p.icon), null, p.name) : el('span'), el('div', 'kg-pod-name', p.name), el('div', 'kg-pod-v', F(p.trophies)));
        podium.append(slot);
      });
      card.append(podium);
      if (top.length > 3) {
        const rest = el('div', 'kg-rest');
        top.slice(3).forEach((p) => rest.append((() => { const r = el('div', 'kg-rest-row'); r.append(el('span', 'pos', '#' + p.rank), el('span', 'n', p.name + (p.club ? ' · ' + p.club : '')), el('span', 'val', F(p.trophies))); return r; })()));
        card.append(rest);
      }
    }
    $('kgModal').hidden = false;
  }
  function kgCloseDetail() { $('kgModal').hidden = true; }
  (function kgInit() {
    const pane = document.querySelector('.pane[data-pane="kings"]'); if (!pane) return;
    $('kgModalBg').onclick = kgCloseDetail;
    $('kgSearch').addEventListener('input', kgRender);
    $('kgOnlyRanked').addEventListener('change', (e) => { kgOnlyRanked = e.target.checked; kgRender(); });
    document.querySelectorAll('#kgSort button').forEach((b) => { b.onclick = () => { kgSortMode = b.dataset.sort; document.querySelectorAll('#kgSort button').forEach((x) => x.classList.toggle('on', x === b)); $('kgSort').style.setProperty('--i', ['az', 'trophies'].indexOf(kgSortMode)); kgRender(); }; });
    let wasOn = pane.classList.contains('on');
    new MutationObserver(() => { const on = pane.classList.contains('on'); if (on && !wasOn) kgLoad(); wasOn = on; }).observe(pane, { attributes: true, attributeFilter: ['class'] });
    if (wasOn) kgLoad();
  })();

  // ---------- tabs: move each tagged section into its pane, then switch panes ----------
  // ===== 12. TABS AND START-UP =====
  // Welcome card, hidden forever once closed.
  (function introCard() { const c = $('introCard'); if (!c) return; let seenIt = false; try { seenIt = localStorage.getItem('cf-intro2') === '1'; } catch (_) {} c.hidden = seenIt; $('introX').onclick = () => { c.hidden = true; try { localStorage.setItem('cf-intro2', '1'); } catch (_) {} }; })();
  // Links to the brawler guides: [name shown, address part].
  (function guides() {
    const G = [["8-Bit","8bit"],["Alli","alli"],["Amber","amber"],["Angelo","angelo"],["Ash","ash"],["Barley","barley"],["Bea","bea"],["Belle","belle"],["Berry","berry"],["Bibi","bibi"],["Bo","bo"],["Bolt","bolt"],["Bonnie","bonnie"],["Brock","brock"],["Bull","bull"],["Buster","buster"],["Buzz","buzz"],["Byron","byron"],["Carl","carl"],["Charlie","charlie"],["Chester","chester"],["Chuck","chuck"],["Clancy","clancy"],["Colette","colette"],["Colt","colt"],["Cordelius","cordelius"],["Cosmo","cosmo"],["Crow","crow"],["Damian","damian"],["Darryl","darryl"],["Doug","doug"],["Draco","draco"],["Dynamike","dynamike"],["Edgar","edgar"],["El Primo","elprimo"],["Emz","emz"],["Eve","eve"],["Fang","fang"],["Finx","finx"],["Frank","frank"],["Gale","gale"],["Gene","gene"],["Gigi","gigi"],["Glowy","glowy"],["Gray","gray"],["Griff","griff"],["Grom","grom"],["Gus","gus"],["Hank","hank"],["Jacky","jacky"],["Jae-Yong","jaeyong"],["Janet","janet"],["Jessie","jessie"],["Juju","juju"],["Kaze","kaze"],["Kenji","kenji"],["Kit","kit"],["Larry & Lawrie","larrylawrie"],["Leon","leon"],["Lily","lily"],["Lola","lola"],["Lou","lou"],["Lumi","lumi"],["Maisie","maisie"],["Mandy","mandy"],["Max","max"],["Meeple","meeple"],["Meg","meg"],["Melodie","melodie"],["Mico","mico"],["Mina","mina"],["Moe","moe"],["Mortis","mortis"],["Mr. P","mrp"],["Najia","najia"],["Nani","nani"],["Nita","nita"],["Nori","nori"],["Ollie","ollie"],["Otis","otis"],["Pam","pam"],["Pearl","pearl"],["Penny","penny"],["Pierce","pierce"],["Piper","piper"],["Poco","poco"],["R-T","rt"],["Rico","rico"],["Rosa","rosa"],["Ruffs","ruffs"],["Sam","sam"],["Sandy","sandy"],["Shade","shade"],["Shelly","shelly"],["Sirius","sirius"],["Spike","spike"],["Sprout","sprout"],["Squeak","squeak"],["Starr Nova","starrnova"],["Stu","stu"],["Surge","surge"],["Tara","tara"],["Tick","tick"],["Trunk","trunk"],["Vince","vince"],["Wendy","wendy"],["Willow","willow"],["Ziggy","ziggy"]], grid = document.getElementById('gdGrid'), inp = document.getElementById('gdFilter');
    if (!grid) return;
    G.forEach(([n, slug]) => { const a = document.createElement('a'); a.href = 'https://powerleagueprodigy.com/' + slug; a.target = '_blank'; a.rel = 'noopener'; a.textContent = n; a.dataset.n = n.toLowerCase(); grid.appendChild(a); });
    inp.addEventListener('input', () => { const q = inp.value.trim().toLowerCase(); grid.querySelectorAll('a').forEach((a) => { a.style.display = !q || a.dataset.n.includes(q) ? '' : 'none'; }); });
  })();
  // All sections are in index.html; this moves each one into its tab (data-tab, data-o).
  const TAB_LIST = ['overview', 'combats', 'brawlers', 'equipe', 'tierlist', 'monde', 'kings'];
  window.addEventListener('DOMContentLoaded', () => { if (!window.ZFX) return; ZFX.ribbons(document.getElementById('heroFx')); ZFX.tiles(); ZFX.dock(document.getElementById('tabs')); });
  (function layoutTabs() {
    TAB_LIST.forEach((t) => {
      const pane = document.querySelector(`.pane[data-pane="${t}"]`); if (!pane) return;
      [...document.querySelectorAll(`[data-tab="${t}"][data-o]`)].sort((a, b) => (+a.dataset.o) - (+b.dataset.o)).forEach((el) => pane.appendChild(el));
    });
    const g = $('graphs'); if (g) g.remove(); // its charts have been moved out
    if (window.ZFX) ZFX.reveal();
  })();

  M.init();
  let curTab = 'overview';
  const scrolls = {}; let leaveT;
  // Switch tab, remember it and put it in the address.
  function setTab(t, fromUser, nav) {
    if (!TAB_LIST.includes(t)) t = 'overview';
    const prev = curTab, idx = TAB_LIST.indexOf(t);
    if (fromUser) scrolls[curTab] = scrollY;
    curTab = t; M.onTab(t, fromUser);
    // dock : la position de la pastille vient uniquement de l'index
    const dock = $('tabs'), dp = $('dockPill'); dock.style.setProperty('--i', idx);
    document.querySelectorAll('.dock-btn').forEach((b) => { const on = b.dataset.go === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    if (dp && t !== prev && !M.calm()) { dp.classList.remove('go'); void dp.offsetWidth; dp.classList.add('go'); }
    const apply = () => {
      document.querySelectorAll('.pane').forEach((pn) => { pn.classList.remove('leaving'); pn.classList.toggle('on', pn.dataset.pane === t); });
      try { localStorage.setItem('cf-tab', t); } catch (_) {}
      try { if (fromUser && !nav && t !== prev) history.pushState(null, '', '#' + t); else history.replaceState(null, '', '#' + t); } catch (_) {}
      if (data) { try { drawGraphs(); } catch (_) {} }        // dimensionne les graphiques de la page devenue visible
      if (fromUser) scrollTo({ top: scrolls[t] || 0, behavior: 'instant' });
    };
    // sortie rapide (opacité) puis entrée ; clics rapprochés : le dernier gagne
    clearTimeout(leaveT);
    const old = document.querySelector('.pane.on');
    if (fromUser && t !== prev && old && !M.calm()) { old.classList.add('leaving'); leaveT = setTimeout(apply, 110); } else apply();
  }
  document.querySelectorAll('.dock-btn').forEach((b) => { b.onclick = () => setTab(b.dataset.go, true); });
  function setSub(sub) {
    if (!['all', 'trophy', 'ranked'].includes(sub)) sub = 'all';
    const pn = document.querySelector('.pane[data-pane="combats"]'); if (pn) pn.dataset.sub = sub;
    document.querySelectorAll('#cSeg button').forEach((b) => b.classList.toggle('on', b.dataset.sub === sub));
    $('cSeg').style.setProperty('--i', ['all', 'trophy', 'ranked'].indexOf(sub));
    try { localStorage.setItem('cf-sub', sub); } catch (_) {}
    batFilter = sub === 'ranked' ? 'rk' : sub === 'trophy' ? 'tr' : 'all'; batAll = false;
    if (data) { try { drawGraphs(); } catch (_) {} try { renderExtras(player(), data.players); } catch (_) {} }
  }
  document.querySelectorAll('#cSeg button').forEach((b) => { b.onclick = () => setSub(b.dataset.sub); });
  (function initSub() { let h = '', sub = 'all'; try { h = location.hash.replace('#', ''); sub = localStorage.getItem('cf-sub') || 'all'; } catch (_) {} if (h === 'trophy' || h === 'ranked') sub = h; setSub(sub); })();
  (function initTab() { let t; try { t = location.hash.replace('#', '') || localStorage.getItem('cf-tab'); } catch (_) {} if (t === 'trophy' || t === 'ranked') t = 'combats'; if (t === 'classe') t = 'equipe'; setTab(TAB_LIST.includes(t) ? t : 'overview'); })();
  addEventListener('hashchange', () => { const t = location.hash.replace('#', ''); if (TAB_LIST.includes(t) && t !== curTab) setTab(t, true, true); });   // bouton retour/avant du navigateur

  // START: everything above only defined things, this launches the first load.
  load();
  $('retry').onclick = () => load();
  function checkStale() {
    const b = $('staleBar'); if (!b || !data) return; const msgs = [];
    if (offlineMode) msgs.push('Hors ligne : ce sont les dernières stats enregistrées sur cet appareil.');
    const m = Math.floor((Date.now() - new Date(data.updatedAt)) / 6e4);
    if (m >= 30) msgs.push('Ces stats datent d\'il y a ' + (m < 120 ? m + ' min' : Math.round(m / 60) + ' h') + ' : la mise à jour automatique est peut-être en panne.');
    const st = data.players.filter((x) => x.stale); if (st.length) msgs.push('Mise à jour partielle : ' + st.map((x) => x.name).join(', ') + ' n\'a pas pu être actualisé, ses dernières stats connues sont affichées.');
    b.hidden = !msgs.length; b.textContent = msgs.join(' ');
  }
  const plainHeads = () => document.querySelectorAll('h2').forEach((h) => { const n = h.firstChild; if (n && n.nodeType === 3) { const t = n.textContent.replace(/^[\p{Extended_Pictographic}\uFE0F\u200d\s]+/u, ''); if (t !== n.textContent) n.textContent = t; } });
  plainHeads(); setInterval(plainHeads, 1500);
  // Interface sans emojis : les textes dynamiques sont nettoyés au fur et à mesure (le rapport à copier garde ses emojis).
  // Removes emojis from anything displayed, even text the code above writes with them.
  (function noEmoji() {
    const EMO = /\p{Extended_Pictographic}|\uFE0F|\u200D|\p{Regional_Indicator}/gu, KEEP = '★✓✕✔';
    const fix = (t) => { const v = t.nodeValue, o = v.replace(EMO, (m) => KEEP.includes(m) ? m : ''); if (o !== v) t.nodeValue = o.replace(/ {2,}/g, ' ').replace(/^ (?=\S)/, ''); };
    const walk = (n) => { if (!n) return; if (n.nodeType === 3) { fix(n); return; } if (n.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.tagName)) return; for (let c = n.firstChild; c; c = c.nextSibling) walk(c); };
    walk(document.body);
    new MutationObserver((ms) => ms.forEach((m) => { if (m.type === 'characterData') { if (m.target.parentNode && m.target.parentNode.tagName !== 'TEXTAREA') fix(m.target); } else m.addedNodes.forEach(walk); })).observe(document.body, { childList: true, subtree: true, characterData: true });
  })();
  // Keep the page fresh: reload data every minute and when you come back to it.
  setInterval(() => { if (!document.hidden) load(); }, 60 * 1000); setInterval(checkStale, 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); tick(); checkStale(); } });
  addEventListener('online', () => load());
  setInterval(tick, 20 * 1000);
  // Mise à jour automatique : dès qu'une nouvelle version de l'app prend le relais, la page se recharge une seule fois.
  // Version number. Change it here AND in sw.js at each release (a test checks it).
  const BUILD = 'v52';
  if ('serviceWorker' in navigator) {
    const hadController = !!navigator.serviceWorker.controller; let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadController || reloaded) return; reloaded = true; location.reload(); });
    addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update().catch(() => {})).catch(() => {}));
  }
  (function stamp() { const f = document.querySelector('.foot'); if (f) f.append(document.createElement('br'), 'Version ' + BUILD); })();
})();
