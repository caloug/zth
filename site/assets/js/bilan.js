// ZTH Stats — le Bilan : une story de quelques cartes et une image 1080×1920 à partager.
// En haut, des calculs purs (testés dans tests/bilan.test.mjs) ; en bas, `mount(api)` qui dessine, avec les accès donnés par app.js.
// L'archive garde 60 jours : on affiche toujours les dates vraiment couvertes, jamais « toute l'année ».
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make; else root.ZBilan = make(root.ZStats); })(typeof self !== 'undefined' ? self : this, (Z) => {
  const DAY = Z.DAY, MIN = { n: 5, best: 10, streak: 3, hour: 20, dayW: 5, se: 5, seMin: 30, fin: 14 }, MAX = 6, NB = '\u00a0';
  // ---------- dates suisses (un seul calcul par heure : l'archive compte des milliers de combats) ----------
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23', weekday: 'short' }), seen = new Map();
  const zp = (t) => { const k = Math.floor(t / 36e5); let v = seen.get(k); if (!v) { const o = {}; for (const x of fmt.formatToParts(new Date(k * 36e5))) o[x.type] = x.value; seen.set(k, v = { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour % 24, wd: o.weekday }); } return v; };
  const dayOf = (t) => { const z = zp(t); return z.y * 1e4 + z.mo * 100 + z.d; };
  const MO = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'], WD = { Mon: 'lundi', Tue: 'mardi', Wed: 'mercredi', Thu: 'jeudi', Fri: 'vendredi', Sat: 'samedi', Sun: 'dimanche' };
  const dm = (z) => (z.d === 1 ? '1er' : z.d) + NB + MO[z.mo - 1], dayTxt = (t) => { const z = zp(t); return WD[z.wd] + ' ' + dm(z); };
  function dates(from, to) {
    const a = zp(from), b = zp(to); if (dayOf(from) === dayOf(to)) return 'le ' + dm(b) + ' ' + b.y;
    return 'du ' + (a.y !== b.y ? dm(a) + ' ' + a.y : a.mo !== b.mo ? dm(a) : a.d === 1 ? '1er' : a.d) + ' au ' + dm(b) + ' ' + b.y;
  }

  // ---------- périodes ----------
  // « Fin 2026 » : du premier combat archivé au 31 décembre, minuit heure suisse. Proposée en décembre, puis tant qu'il en reste au moins 14 jours dans l'archive.
  function periods(all, now) {
    const z = zp(now), y = z.mo === 12 ? z.y : z.y - 1, end = Date.UTC(y, 11, 31, 23), out = [{ k: '30', label: '30 jours', days: 30, id: '30-' + z.y + '-' + z.mo }, { k: '7', label: '7 jours', days: 7, id: '7' }];
    let first = Infinity; for (const b of all) { const t = Z.ms(b.t); if (t < first) first = t; }
    if (z.mo === 12 || (z.mo <= 2 && first <= end - MIN.fin * DAY)) out.unshift({ k: 'fin', label: 'Fin ' + y, end, id: 'fin' + y });
    return out;
  }
  // Les 25 derniers combats de data.json complètent l'archive (ou la remplacent si elle n'a pas pu être chargée).
  function merge(list, players) {
    const have = new Set(list.map((b) => b.g + b.t)), extra = [];
    (players || []).forEach((p) => ((p.recent && p.recent.list) || []).forEach((b) => { if (!have.has(p.tag + b.time)) extra.push({ g: p.tag, t: b.time, m: b.mode, mi: b.modeId, mp: b.map, id: b.mapId, ty: b.type, r: b.result, k: b.rank, tc: b.trophyChange, b: b.brawler, bi: b.brawlerId }); }));
    return list.concat(extra);
  }

  // ---------- calculs ----------
  // { all: combats, points: relevés de history.json, tag, now, period } → chiffres bruts ; une valeur null = pas assez de données.
  function compute({ all, points, tag, now, period }) {
    const start = period.days ? now - period.days * DAY : -Infinity, to = Math.min(now, period.end ? period.end - 1 : now);
    const cut = (l) => l.filter((b) => { const t = Z.ms(b.t); return t >= start && t <= to; });
    // Début réel : celui de la période, ou le premier combat archivé s'il est plus récent.
    const begin = (l) => { let f = Infinity; for (const b of l) { const t = Z.ms(b.t); if (t < f) f = t; } return Number.isFinite(f) ? Math.min(Math.max(start, f), to) : null; };
    const own = all.filter((b) => b.g === tag), list = cut(own), comp = list.filter(Z.isComp), from = begin(own), s = Z.summary(list);
    const best = (key, info) => Z.groupBy(comp.filter(key), key, info).filter((g) => g.d >= MIN.best && g.w / g.d >= .5).sort(Z.byScore)[0] || null;
    const move = (k) => { if (from == null) return null; const c = Z.change((points || []).filter((q) => Date.parse(q.t) <= to), tag, k, from); return c && c.d > 0 ? Object.assign(c, { late: c.from - from > 1.5 * DAY }) : null; };
    const by = (k) => { const m = new Map(); for (const b of list) { const x = k(Z.ms(b.t)); m.set(x, (m.get(x) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]; };
    const days = Z.groupBy(comp, (b) => dayOf(Z.ms(b.t)), (b) => ({ t: Z.ms(b.t) })).sort((a, b) => b.w - a.w || a.l - b.l || b.k - a.k), st = Z.streak(comp), h = by((t) => zp(t).h);
    const se = Z.sessions(list).filter((x) => x.n >= MIN.se).map((x) => ({ n: x.n, t: Z.ms(x.from), min: Math.round((Z.ms(x.to) - Z.ms(x.from)) / 6e4) })).sort((a, b) => b.min - a.min || b.t - a.t)[0];
    const fav = Z.groupBy(list, (b) => b.b, Z.brawlerInfo).sort((a, b) => b.n - a.n || b.w - a.w)[0];
    // L'équipe : un match joué à deux ou trois ne compte qu'une fois. En solo et en duel, on n'est jamais « ensemble ».
    const team = cut(all), tm = Z.summary(Z.teamMatches(team).filter((m) => m.tags.length > 1));
    return { tag, from, to, period, s, ok: s.n >= MIN.n,
      trophies: move('tr'), ranked: move('elo'),
      brawler: best((b) => b.b, Z.brawlerInfo), map: best((b) => b.mp ? Z.mapKey(b) : null, Z.mapInfo), fav: fav && fav.n >= MIN.best ? fav : null,
      day: days[0] && days[0].w >= MIN.dayW ? days[0] : null, streak: st && st.n >= MIN.streak ? st : null,
      session: se && se.min >= MIN.seMin ? se : null, hour: h && s.n >= MIN.hour ? { h: h[0], n: h[1] } : null,
      team: tm.n >= MIN.n ? Object.assign(tm, { from: begin(all), to }) : null };
  }

  // ---------- phrases : un grand chiffre et une phrase courte par carte ----------
  const F = (v) => String(Math.abs(v)).replace(/\B(?=(\d{3})+$)/g, NB), pct = (g) => g.wr + NB + '%', dur = (m) => m >= 60 ? Math.floor(m / 60) + NB + 'h' + NB + String(m % 60).padStart(2, '0') : m + NB + 'min';
  const since = (c) => c.late ? ' depuis le ' + dm(zp(c.from)) : '';
  const RANK = ['battles', 'trophies', 'brawler', 'map', 'streak', 'ranked', 'hour', 'day', 'session', 'fav'], ORDER = ['battles', 'hour', 'session', 'fav', 'brawler', 'map', 'day', 'streak', 'ranked', 'trophies'];
  function cards(r, name = (x) => x) {
    if (!r.ok) return []; const c = {}, { s } = r;
    c.battles = { big: F(s.n), txt: s.d >= 10 ? 'combats joués, et ' + pct(s) + ' de victoires.' : 'combats joués.' };
    if (r.hour) c.hour = { big: r.hour.h + NB + 'h', txt: 'Ton heure préférée : ' + F(r.hour.n) + ' combats entre ' + r.hour.h + NB + 'h et ' + (r.hour.h + 1) % 24 + NB + 'h.' };
    if (r.session) c.session = { big: dur(r.session.min), txt: 'Ta plus longue séance : ' + r.session.n + ' combats, ' + dayTxt(r.session.t) + '.' };
    if (r.fav) c.fav = { big: F(r.fav.n), txt: 'combats avec ' + name(r.fav.brawler) + ', ton brawler le plus joué.', bi: r.fav.bi };
    if (r.brawler) c.brawler = { big: pct(r.brawler), txt: 'de victoires avec ' + name(r.brawler.brawler) + ', ton meilleur brawler, sur ' + r.brawler.d + ' combats.', bi: r.brawler.bi };
    if (r.map) c.map = { big: pct(r.map), txt: 'de victoires sur ' + r.map.map + ', ta meilleure map, en ' + r.map.d + ' combats.', map: r.map.id };
    if (r.day) c.day = { big: F(r.day.w), txt: 'victoires en un jour : ton record, ' + dayTxt(r.day.t) + '.' };
    if (r.streak) c.streak = { big: F(r.streak.n), txt: 'victoires d\'affilée, ta plus longue série, ' + dayTxt(Z.ms(r.streak.to)) + '.' };
    if (r.ranked) c.ranked = { big: '+' + F(r.ranked.d), txt: 'points Classé' + since(r.ranked) + ', de ' + F(r.ranked.first) + ' à ' + F(r.ranked.last) + '.' };
    if (r.trophies) c.trophies = { big: '+' + F(r.trophies.d), txt: 'trophées gagnés' + since(r.trophies) + ', de ' + F(r.trophies.first) + ' à ' + F(r.trophies.last) + '.' };
    const keep = new Set(RANK.filter((k) => c[k]).slice(0, MAX)), out = ORDER.filter((k) => keep.has(k)).map((k) => Object.assign({ k }, c[k]));
    if (r.team) out.push({ k: 'team', big: F(r.team.n), txt: 'matchs joués ensemble' + (r.team.d >= 10 ? ', dont ' + pct(r.team) + ' gagnés.' : '.') });
    return out;
  }
  // Les chiffres de l'image : un très grand, puis quatre au plus.
  function figures(r, name = (x) => x) {
    const f = [], { s } = r, b = [F(s.n), 'combats joués'];
    if (s.d >= 10) f.push([pct(s), 'de victoires']);
    if (r.streak) f.push([F(r.streak.n), 'victoires d\'affilée']);
    if (r.brawler) f.push([pct(r.brawler), 'avec ' + name(r.brawler.brawler), r.brawler.bi]);
    if (r.map) f.push([pct(r.map), 'sur ' + r.map.map]);
    if (r.day) f.push([F(r.day.w), 'victoires en un jour']);
    if (r.ranked) f.push(['+' + F(r.ranked.d), 'points Classé' + since(r.ranked)]);
    if (r.session) f.push([dur(r.session.min), 'de séance record']);
    if (r.trophies) { f.unshift(b); return { hero: ['+' + F(r.trophies.d), 'trophées gagnés' + since(r.trophies)], rest: f.slice(0, 4) }; }
    return { hero: b, rest: f.slice(0, 4) };
  }

  // ==================== affichage ====================
  // Les vagues de l'icône (design/icon.svg), du fond vers l'avant : tracé, couleurs.
  const WAVES = [['M0 330C240 210 420 470 640 360C800 280 900 170 1024 190', '#7A121A', '#7A121A'], ['M0 470C220 340 420 600 640 480C820 390 910 290 1024 300', '#E93C28', '#A3161D'], ['M0 660C220 540 420 780 650 650C820 560 920 470 1024 470', '#FF7B32', '#E63A22'], ['M0 850C220 740 430 930 660 830C830 750 930 680 1024 670', '#FFC060', '#FF7A30']];
  const ZP = 'M286 286H738V372L452 652H738V738H286V652L572 372H286Z', INK = '#1B0B07';
  const HEAD = '"Manrope", "Inter", system-ui, sans-serif', SANS = '"Inter", system-ui, -apple-system, sans-serif';

  // Une image distante n'est dessinée que si elle arrive avec l'autorisation CORS : la toile reste toujours exportable.
  const remote = (src) => new Promise((ok) => { const i = new Image(), t = setTimeout(() => ok(null), 3000); i.crossOrigin = 'anonymous'; i.onload = () => { clearTimeout(t); ok(i); }; i.onerror = () => { clearTimeout(t); ok(null); }; i.src = src; });
  async function picture(r, who, api) {
    const fig = figures(r, api.name), bi = (fig.rest.find((f) => f[2]) || [])[2];
    const [face] = await Promise.all([bi ? remote(api.IMG.brawler(bi)) : null, ...['800 90px Manrope', '700 40px Manrope', '600 34px Inter'].map((f) => document.fonts.load(f).catch(() => {}))]);
    const W = 1080, H = 1920, P = 84, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const lin = (y0, y1, a, b) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }, sp = (v) => { try { x.letterSpacing = v + 'px'; } catch (_) {} };
    const text = (t, tx, ty, size, max, font, color, ls = 0) => { let z = size; do { x.font = font.replace('$', z + 'px'); sp(ls * z / size); if (x.measureText(t).width <= max) break; z -= 2; } while (z > 24); x.fillStyle = color; x.fillText(t, tx, ty); const m = x.measureText(t).width; sp(0); return m; };
    const B = '800 $ ' + HEAD, M = '700 $ ' + HEAD, S = '600 $ ' + SANS;
    x.fillStyle = lin(0, 1100, '#2A2B31', '#101013'); x.fillRect(0, 0, W, H);
    // vagues : [haut du tracé, début et fin du dégradé]
    [[640, 880, 1300], [700, 990, 1560], [1010, 1500, 1920], [1010, 1690, 1920]].forEach(([dy, a, b], n) => { const [d, ca, cb] = WAVES[n]; x.save(); x.fillStyle = lin(a - dy, b - dy, ca, cb); x.translate(0, dy); x.scale(W / 1024, 1); x.fill(new Path2D(d + 'V2000H0Z')); x.restore(); });
    // en-tête : le Z de l'icône et le nom du site
    x.save(); x.translate(P - 28, 72); x.scale(.1, .1); x.fillStyle = x.strokeStyle = '#fff'; x.lineWidth = 40; x.lineJoin = 'round'; const z = new Path2D(ZP); x.fill(z); x.stroke(z); x.restore();
    x.textBaseline = 'alphabetic'; text('ZTH Stats', P + 66, 138, 44, 500, M, '#fff', -.5);
    // qui, quand
    text('Bilan · ' + r.period.label, P, 322, 46, W - 2 * P, M, '#FF9A4D', -.5);
    text(who.name, P - 4, 446, 124, W - 2 * P, B, '#fff', -4);
    text(dates(r.from, r.to).replace(/^./, (l) => l.toUpperCase()), P, 512, 36, W - 2 * P, S, '#C9C9D0');
    // le grand chiffre
    text(fig.hero[0], P - 10, 800, 264, W - 2 * P + 10, B, '#fff', -10); text(fig.hero[1], P, 872, 50, W - 2 * P, M, '#fff', -.5);
    // les autres, posés sur la vague rouge
    const cw = (W - 2 * P - 48) / 2; fig.rest.forEach((f, i) => { const tx = P + (i % 2) * (cw + 48), ty = 1262 + (i > 1) * 218;
      const w = text(f[0], tx - 3, ty, 112, f[2] && face ? cw - 118 : cw, B, '#fff', -4); text(f[1], tx, ty + 52, 34, cw, S, '#fff');
      if (f[2] && face) { x.save(); x.beginPath(); const q = 96, a = tx + w + 18, e = ty - 88; x.moveTo(a + 24, e); x.arcTo(a + q, e, a + q, e + q, 24); x.arcTo(a + q, e + q, a, e + q, 24); x.arcTo(a, e + q, a, e, 24); x.arcTo(a, e, a + q, e, 24); x.closePath(); x.fillStyle = 'rgba(0,0,0,.25)'; x.fill(); x.clip(); x.drawImage(face, a, e, q, q); x.restore(); } });
    // bas de l'image, encre foncée sur la vague claire
    text('caloug.github.io/zth', P, 1828, 36, 560, M, INK, -.5); text('Contenu de fan, non affilié à Supercell', P, 1870, 26, W - 2 * P, S, INK);
    return new Promise((ok, ko) => c.toBlob((b) => b ? ok(b) : ko(new Error('toBlob')), 'image/png'));
  }

  function mount(api) {
    const { $, el, M } = api, NS = 'http://www.w3.org/2000/svg', KEY = 'cf-bilan-off';
    const svg = (box, cls) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', box); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); return s; };
    const btn = (cls, txt, fn, label) => { const b = el('button', cls, txt); b.type = 'button'; b.onclick = fn; if (label) b.setAttribute('aria-label', label); return b; };
    const short = (n) => String(n || '').replace(/^ZTH\s*\|\s*/i, '') || 'Joueur';
    const now = () => { const t = Date.parse((api.data() || {}).updatedAt); return Number.isFinite(t) ? t : Date.now(); };   // la date des données : hors ligne, on n'annonce pas des jours jamais relevés
    const all = () => merge(api.archive().list, (api.data() || {}).players);
    // Vagues : quatre couches ; dans la story elles sont trois fois plus larges que l'écran et glissent d'une carte à l'autre.
    let gid = 0; const waves = (cls, wide) => { const s = svg(wide ? '0 0 3000 1000' : '0 0 1024 1024', cls); WAVES.forEach(([d, a, b], n) => {
      const id = 'bilg' + gid++, g = document.createElementNS(NS, 'linearGradient'); g.id = id; g.setAttribute('x2', '0'); g.setAttribute('y2', '1'); [a, b].forEach((c, i) => { const o = document.createElementNS(NS, 'stop'); o.setAttribute('offset', i); o.setAttribute('stop-color', c); g.append(o); });
      if (wide) { d = 'M'; for (let x = 0; x <= 3000; x += 15) d += (x ? 'L' : '') + x + ' ' + Math.round(130 + n * 205 - 62 * Math.sin(x / 178 + n * .55) - 34 * Math.sin(x / 71 + n * .9 + 1)); }
      const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d + (wide ? 'V1000H0Z' : 'V1024H0Z')); p.setAttribute('fill', 'url(#' + id + ')'); s.append(g, p); }); return s; };

    // ---------- bandeau de l'Aperçu ----------
    let sig = '';
    const hidden = () => { try { return localStorage.getItem(KEY); } catch (_) { return null; } };
    let off = hidden();
    function draw() {
      const host = $('bilanCard'), d = api.data(); if (!host || !d) return; const a = api.archive(), p = api.player(), s = p.tag + p.name + a.ver + a.state + d.updatedAt + off; if (s === sig) return; sig = s;
      const l = all(), pe = periods(l, now())[0], wait = a.state === 'loading' || a.state === 'idle', r = compute({ all: l, points: [], tag: p.tag, now: now(), period: pe });
      host.hidden = off === pe.id || (!wait && (!r.ok || !a.list.length)); if (host.hidden) { host.replaceChildren(); return; }
      const t = el('span', 'bil-bt'); t.append(el('b', null, 'Bilan · ' + pe.label), el('small', null, 'Les meilleurs chiffres de ' + short(p.name))); const o = btn('bil-open', null, () => open(pe.k)); o.append(waves('bil-w'), t);
      host.replaceChildren(o, btn('bil-off', '✕', () => { off = pe.id; try { localStorage.setItem(KEY, off); } catch (_) {} host.hidden = true; host.replaceChildren(); const m = $('menuBtn'); if (m) m.focus({ preventScroll: true }); }, 'Masquer le bilan ' + pe.label));
    }

    // ---------- story ----------
    let live = null;
    async function open(k) {
      if (live || !api.data()) return; const back = document.activeElement, root = document.documentElement, me = api.player(), box = el('div', 'bil'); live = box;
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Bilan de ' + short(me.name)); box.tabIndex = -1;
      const fr = el('div', 'bil-f'), bars = el('div', 'bil-p'), head = el('div', 'bil-h'), who = el('div', 'bil-who'), nm = el('b'), dt = el('small'), seg = el('div', 'bil-s'), stage = el('div', 'bil-c'), foot = el('div', 'bil-a'), wv = waves('bil-w', true);
      stage.setAttribute('aria-live', 'polite'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Période'); bars.setAttribute('aria-hidden', 'true');
      const prev = btn('bil-z l', null, () => go(i - 1), 'Carte précédente'), next = btn('bil-z r', null, () => go(i + 1), 'Carte suivante'), ret = btn('bil-x', '‹', () => paint(), 'Retour aux cartes'), x = btn('bil-x', '✕', () => close(), 'Fermer le bilan');
      who.append(nm, dt); head.append(ret, who, x); fr.append(wv, prev, next, bars, head, seg, stage, foot); box.append(fr); document.body.append(box);
      const inert = [...document.body.children].filter((n) => n !== box && !n.inert && !/^(SCRIPT|STYLE)$/.test(n.tagName)); inert.forEach((n) => { n.inert = true; }); root.classList.add('md-lock');
      let i = 0, res = null, list = [], url = null, sharing = false, l = [], ps = [];
      const free = () => { if (url) URL.revokeObjectURL(url); url = null; };
      const close = () => { if (live !== box) return; live = null; free(); removeEventListener('popstate', pop); if (!popped && history.state && history.state.bilan) history.back(); document.removeEventListener('keydown', key, true); inert.forEach((n) => { n.inert = false; }); root.classList.remove('md-lock'); box.classList.add('out'); setTimeout(() => box.remove(), M.calm() ? 0 : 180); if (back && back.isConnected) back.focus({ preventScroll: true }); };
      const key = (e) => {
        if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight' && !sharing) go(i + 1); else if (e.key === 'ArrowLeft') sharing ? paint() : go(i - 1);
        else if (e.key === 'Tab') { const f = [...box.querySelectorAll('button, a[href]')].filter((n) => !n.disabled && n.offsetParent), a = f.indexOf(document.activeElement); if (e.shiftKey ? a > 0 : a >= 0 && a < f.length - 1) return; f[e.shiftKey ? f.length - 1 : 0].focus(); } else return;
        e.preventDefault(); e.stopPropagation();
      };
      document.addEventListener('keydown', key, true);
      // Le bouton retour ferme le bilan, sans changer la page derrière.
      const pop = () => { popped = true; close(); }; let popped = false; try { history.pushState({ bilan: 1 }, '', location.href); } catch (_) { popped = true; } addEventListener('popstate', pop);
      // Glisser : gauche et droite changent de carte, vers le bas ferme. Les gestes ne sortent pas de la story (sinon le menu glissant s'ouvre).
      let x0 = null, y0 = 0; ['touchstart', 'touchmove', 'touchend'].forEach((t) => box.addEventListener(t, (e) => { e.stopPropagation(); const q = e.changedTouches[0];
        if (t === 'touchstart') { x0 = e.touches.length === 1 ? q.clientX : null; y0 = q.clientY; } else if (t === 'touchend' && x0 != null) { const dx = q.clientX - x0, dy = q.clientY - y0; x0 = null; if (Math.abs(dy) > 110 && dy > 0 && Math.abs(dx) < dy / 2) close(); else if (!sharing && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) go(i + (dx < 0 ? 1 : -1)); } }, { passive: true }));

      const go = (n) => { if (sharing || !list.length || n < 0) return; if (n >= list.length) { close(); return; } i = n; paint(); };
      const say = (txt) => { const d = el('div', 'bil-t msg'); d.append(el('p', null, txt)); stage.replaceChildren(d); };
      const pic = (src) => { const m = el('img', 'bil-i'); m.alt = ''; m.decoding = 'async'; m.hidden = true; m.onload = () => { m.hidden = false; }; m.src = src; return m; };   // sans réseau, la carte reste complète sans image
      function paint() {
        const c = list[i], tm = c && c.k === 'team', was = sharing; sharing = false; free(); box.classList.remove('sharing'); ret.hidden = true;
        nm.textContent = tm ? 'L\'équipe ZTH' : short(me.name); dt.textContent = c ? dates(tm ? res.team.from : res.from, res.to).replace(/^./, (z) => z.toUpperCase()) : '';
        bars.replaceChildren(...list.map((_, n) => el('i', n <= i ? 'on' : ''))); prev.disabled = !i; next.hidden = prev.hidden = !list.length; next.setAttribute('aria-label', i === list.length - 1 ? 'Terminer le bilan' : 'Carte suivante');
        seg.replaceChildren(...ps.map((p) => { const b = btn(null, p.label, () => { k = p.k; i = 0; load(); const f = seg.querySelector('[aria-pressed="true"]'); if (f) f.focus({ preventScroll: true }); }); b.setAttribute('aria-pressed', String(p.k === k)); return b; }));
        foot.replaceChildren(); if (c) foot.append(btn('bil-go', 'Partager', share));
        fr.style.setProperty('--i', i); fr.style.setProperty('--up', c ? (i % 3) - 1 : 0);
        if (!c) { say('Pas assez de combats sur cette période pour un bilan.'); return; }
        const d = el('div', 'bil-t ' + c.k), b = el('b', null, c.big); b.style.setProperty('--n', c.big.length); if (c.bi) d.append(pic(api.IMG.brawler(c.bi))); else if (c.map) d.append(pic(api.IMG.map(c.map)));
        d.append(b, el('p', null, c.txt)); stage.replaceChildren(d); if (was) foot.firstChild.focus({ preventScroll: true });
      }
      function load() { const pe = ps.find((p) => p.k === k) || ps[0]; k = pe.k; res = compute({ all: l, points: (api.hist() || {}).points, tag: me.tag, now: now(), period: pe }); list = cards(res, api.name); paint(); }

      // Deux temps : on prépare l'image, puis un nouveau toucher la partage (sur iPhone, le partage doit suivre le toucher de près).
      async function share() {
        const mine = res; sharing = true; box.classList.add('sharing'); ret.hidden = false; dt.textContent = 'Image prête à poster'; nm.textContent = 'Partager'; next.hidden = prev.hidden = true; foot.replaceChildren(); say('Création de l\'image…'); ret.focus({ preventScroll: true });
        let blob; try { blob = await picture(mine, { name: short(me.name) }, api); } catch (e) { console.warn('bilan', e); if (sharing && live === box) say('Impossible de créer l\'image.'); return; }
        if (!sharing || live !== box || res !== mine) return; free(); url = URL.createObjectURL(blob);
        const name = 'zth-bilan-' + (short(me.name).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'joueur') + '-' + mine.period.id + '.png', file = new File([blob], name, { type: 'image/png' }), title = 'Bilan ' + mine.period.label + ' de ' + short(me.name);
        const im = el('img', 'bil-img'); im.alt = title + ', image à partager'; im.src = url; stage.replaceChildren(im);
        const save = el('a', 'bil-go', 'Enregistrer'); save.href = url; save.download = name; let can = !!(window.ZTHApp && ZTHApp.shareImage); try { can = can || !!(navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch (_) {}
        if (can) { save.classList.add('alt'); foot.append(btn('bil-go', 'Partager', async () => {
          try { if (window.ZTHApp && ZTHApp.shareImage) { const f = new FileReader(); f.onload = () => { try { ZTHApp.shareImage(String(f.result).split(',')[1], title); } catch (_) { M.toast('Partage impossible', 'bad'); } }; f.readAsDataURL(blob); } else await navigator.share({ files: [file], title }); } catch (e) { if (!e || e.name !== 'AbortError') save.click(); } })); }   // partage refusé : on enregistre
        foot.append(save); foot.firstChild.focus({ preventScroll: true });
      }

      box.focus({ preventScroll: true }); if (!api.archive().list.length) { ret.hidden = prev.hidden = next.hidden = true; nm.textContent = short(me.name); say('Préparation du bilan…'); try { await api.reloadArchive(); } catch (_) {} if (live !== box) return;
        if (!api.archive().list.length) { say('L\'archive des combats est indisponible. Réessaie plus tard.'); return; } }   // sans l'archive, 25 combats passeraient pour toute la période
      l = all(); ps = periods(l, now()); if (!ps.some((p) => p.k === k)) k = ps[0].k; load();
    }
    const nav = $('bilanBtn'); if (nav) nav.addEventListener('click', () => setTimeout(open, 0));   // après la fermeture du menu
    return { draw, open };
  }
  return { periods, merge, compute, cards, figures, dates, picture, mount };
});
