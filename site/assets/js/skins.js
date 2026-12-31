// ZTH Stats — section « Skins de C.A ». skins.json est relevé à la main dans le Catalogue du jeu (l'API ne donne pas les skins).
// Les changements faits sur le site ne modifient jamais ce fichier : seules les différences sont gardées sur l'appareil, avec la date du relevé.
// En haut : fonctions pures, testées dans tests/skins.test.mjs. En bas : card(ui), l'affichage, appelé par v2.js.
(function (root, make) { const K = make(); if (typeof module === 'object' && module.exports) module.exports = K; else root.ZSkins = K; })(typeof self !== 'undefined' ? self : this, () => {
  const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(), words = (s) => ' ' + norm(s).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const items = (D) => D.groups.flatMap((g) => g.skins.map((x, i) => ({ n: x[0], base: x[1] ? 1 : 0, i, g })));
  const baseOf = (D) => new Map(items(D).map((x) => [x.n, x.base]));

  // ---------- changements : [{ n: nom, o: 1 possédé | 0 non, d: jour du changement }] ----------
  const clean = (l) => (Array.isArray(l) ? l : []).filter((c) => c && typeof c.n === 'string' && (c.o === 0 || c.o === 1) && /^\d{4}-\d\d-\d\d$/.test(c.d)).map(({ n, o, d }) => ({ n, o, d }));
  // Relu avec le fichier du site. Même relevé : rien ne bouge. Relevé plus récent : il gagne, sauf sur un changement fait après lui.
  // Relevé plus ancien (copie hors ligne) : on garde tout, sans revenir en arrière. taken = repris par le relevé, dropped = contredits par lui.
  function reconcile(store, D) {
    const s = store && typeof store === 'object' ? store : {}, l = clean(s.changes), out = { asOf: D.asOf, changes: [], taken: [], dropped: [] }, base = baseOf(D);
    if (typeof s.asOf === 'string' && s.asOf > D.asOf) return { ...out, asOf: s.asOf, changes: l.filter((c) => base.has(c.n)) };
    const newer = typeof s.asOf === 'string' && s.asOf < D.asOf;
    l.forEach((c) => { if (base.get(c.n) === c.o) out.taken.push(c.n); else if (!base.has(c.n) || (newer && c.d <= D.asOf)) out.dropped.push(c.n); else out.changes.push(c); });
    return out;
  }
  // Marque un skin. Revenir à l'état du relevé efface le changement au lieu d'en ajouter un.
  const mark = (D, changes, n, o, d) => { const b = baseOf(D), l = changes.filter((c) => c.n !== n); return b.has(n) && b.get(n) !== o ? l.concat({ n, o, d }) : l; };
  const ownedMap = (D, changes) => { const m = baseOf(D); changes.forEach((c) => { if (m.has(c.n)) m.set(c.n, c.o); }); return m; };
  const totals = (D, own, price) => {
    const by = D.groups.map((g) => { const have = g.skins.filter((x) => own.get(x[0])).length, p = price(g); return { k: g.k, have, n: g.skins.length, val: have * p, miss: (g.skins.length - have) * p }; }), sum = (k) => by.reduce((a, x) => a + x[k], 0);
    return { by, have: sum('have'), n: sum('n'), val: sum('val'), miss: sum('miss') };
  };
  const day = (s) => s.split('-').reverse().join('.');
  // Le texte à envoyer à Claude pour mettre le vrai fichier à jour.
  function report(D, changes, today) {
    const g = new Map(items(D).map((x) => [x.n, x.g.label])), part = (o, title, sign) => { const l = changes.filter((c) => c.o === o); return l.length ? ['', title + ' (' + l.length + ') :', ...l.map((c) => sign + ' ' + c.n + ' (' + g.get(c.n) + ')')] : []; };
    return ['Skins de C.A : changements du ' + day(today), 'À reporter dans skins.json (relevé du ' + day(D.asOf) + ')', ...part(1, 'Ajoutés, je les ai', '+'), ...part(0, 'Retirés, je ne les ai pas', '-')].join('\n');
  }

  // ---------- brawler d'un skin, d'après son nom ----------
  // Mots entiers seulement, nom le plus long d'abord (« Larry & Lawrie » avant « Lawrie »). Deux brawlers dans le nom (« Draco Doug ») :
  // celui qui termine le nom, comme le jeu les écrit ; sinon, ou si rien ne correspond : null (« Autres »). On ne devine jamais.
  const matcher = (names) => {
    const L = [...new Set(names)].map((b) => [b, words(b)]).filter((x) => x[1].trim()).sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1));
    return (skin) => { let w = words(skin); const hit = [], end = w; L.forEach(([b, k]) => { if (w.includes(k)) { hit.push([b, k]); w = w.split(k).join(' | '); } }); return hit.length < 2 ? (hit[0] || [null])[0] : (hit.find((x) => end.endsWith(x[1])) || [null])[0]; };
  };
  // Un groupe par brawler, par ordre alphabétique, « Autres » (b: null) à la fin.
  function byBrawler(list, of, own) {
    const m = new Map(); list.forEach((x) => { const b = of(x.n), g = m.get(b) || { b, n: 0, have: 0, items: [] }; g.n++; if (own.get(x.n)) g.have++; g.items.push(x); m.set(b, g); });
    return [...m.values()].sort((a, b) => (a.b == null) - (b.b == null) || norm(a.b).localeCompare(norm(b.b)));
  }
  // Envies : seulement les skins encore manquants, du moins cher au plus cher, ceux sans prix à la fin.
  function wishlist(D, own, wish, price) {
    const l = items(D).filter((x) => wish.has(x.n) && !own.get(x.n)).map((x) => ({ ...x, p: price(x.g) })).sort((a, b) => !a.p - !b.p || a.p - b.p || norm(a.n).localeCompare(norm(b.n)));
    return { list: l, sum: l.reduce((a, x) => a + x.p, 0), free: l.filter((x) => !x.p).length };
  }

  // ==================== affichage ====================
  function card({ api, btn, flt, stat, sheet, empty, sk, plural, draw }) {
    const { $, el, F, IMG, img, M, name: nice } = api, S = { f: 'all', r: null, q: '', v: 'r', all: new Set(), open: new Set(), gem: false, edit: false };
    const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } }, put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } };
    const price = (g) => { const p = (get('prices') || {})[g.k]; return Number.isFinite(p) && p >= 0 ? p : g.price; }, today = () => { const d = new Date(), z = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); };
    const redraw = () => draw('skCard'), gems = (p) => p ? '≈ ' + F(p) + ' gemmes' : 'Sans prix estimé';
    let D = null, state = 'idle', asOf = '', changes = [], undo = [], wish = new Set(), own, ex, all = [], news = '', saved = true, heads = [], names = null, of = null;
    const touched = new Set(), seen = new Set();   // touched : en modification, un skin qu'on vient de toucher reste sous le doigt même si le filtre ne le veut plus
    const see = 'IntersectionObserver' in window ? new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('see'); seen.add(e.target.dataset.k); see.unobserve(e.target); } }), { rootMargin: '500px' }) : null;   // les planches d'images ne se chargent qu'à l'approche

    function restore() {
      const r = reconcile(get('zth-skins'), D), w = get('zth-skins-wish'), some = (l) => l.slice(0, 3).join(', ') + (l.length > 3 ? '…' : ''); asOf = r.asOf; changes = r.changes; own = ownedMap(D, changes); wish = new Set(Array.isArray(w) ? w.filter((n) => typeof n === 'string') : []); undo = [];
      news = [r.taken.length ? plural(r.taken.length, 'changement repris', 'changements repris') + ' par le relevé du ' + day(D.asOf) + '.' : '', r.dropped.length ? plural(r.dropped.length, 'changement remplacé', 'changements remplacés') + ' par ce relevé plus récent\u00a0: ' + some(r.dropped) + '.' : ''].filter(Boolean).join(' ');
      if (news) put('zth-skins', { asOf, changes });
    }
    async function load() { state = 'loading'; try { const r = await fetch('skins.json'); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); if (!Array.isArray(j.groups)) throw new Error('JSON invalide'); D = j; all = items(D); ex = new Set(D.excl ? D.excl.own : []); restore(); state = 'ok'; } catch (_) { D = null; state = 'error'; } redraw(); }
    addEventListener('storage', (e) => { if (D && (e.key === 'zth-skins' || e.key === 'zth-skins-wish')) { restore(); redraw(); } });   // même site ouvert dans un autre onglet

    // Pose une nouvelle liste de changements. Les images à l'écran sont corrigées sur place : la page ne bouge pas sous le doigt.
    function apply(next, keep) {
      const old = own; if (keep !== false) undo.push(changes); changes = next; own = ownedMap(D, changes); saved = put('zth-skins', { asOf, changes });
      const diff = all.filter((x) => old.get(x.n) !== own.get(x.n)).map((x) => x.n), figs = new Map([...$('skB').querySelectorAll('figure')].map((f) => [f.dataset.n, f]));
      if (diff.every((n) => figs.has(n))) { diff.forEach((n) => { touched.add(n); figs.get(n).paint(); }); heads.forEach((f) => f()); head(); } else redraw();
    }
    const toggle = (n) => apply(mark(D, changes, n, own.get(n) ? 0 : 1, today()));
    const back = () => { if (undo.length) apply(undo.pop(), false); else if (changes.length) apply(changes.slice(0, -1), false); };
    const setEdit = (on) => { const had = $('skBar').contains(document.activeElement); S.edit = on; touched.clear(); redraw(); if (had && !on) $('skEd').focus({ preventScroll: true }); };
    function setWish(n) { if (wish.has(n)) wish.delete(n); else wish.add(n); if (!put('zth-skins-wish', [...wish])) M.toast('Impossible d\'enregistrer tes envies sur cet appareil.', 'bad'); if (S.f === 'w') redraw(); else { const f = [...$('skB').querySelectorAll('figure')].find((x) => x.dataset.n === n); if (f) f.paint(); } }
    function clearAll() {
      const b = el('p', null, 'La page reviendra au relevé du ' + day(D.asOf) + '. Tes envies restent.'); let close;
      close = sheet('Annuler ' + plural(changes.length, 'changement') + '\u00a0?', b, [btn('btn', 'Garder', () => close()), btn('btn pri', 'Tout annuler', () => { close(); apply([]); M.toast('Changements annulés', 'ok'); })]);
    }
    async function copy() {
      const txt = report(D, changes, today()); let ok = false; try { await navigator.clipboard.writeText(txt); ok = true; } catch (_) {}
      if (ok) { M.toast('Changements copiés. Colle-les dans ta discussion avec Claude.', 'ok'); return; }
      const w = el('div'), ta = el('textarea', 'sk-ta'); ta.readOnly = true; ta.value = txt; ta.rows = 9; ta.setAttribute('aria-label', 'Mes changements'); w.append(el('p', 'note', 'La copie automatique ne marche pas ici. Sélectionne le texte et copie-le à la main.'), ta); sheet('Copier mes changements', w); ta.focus({ preventScroll: true }); ta.select();
    }

    // ---------- fiche d'un skin ----------
    const image = (x) => { const d = el('span', 'sk-im'); d.style.backgroundPosition = x.i % 10 * 100 / 9 + '% ' + (x.g.rows > 1 ? Math.floor(x.i / 10) * 100 / (x.g.rows - 1) : 0) + '%'; d.style.backgroundSize = '1000% ' + x.g.rows * 100 + '%'; return d; };
    const cls = (x) => 's-' + x.g.k + (own.get(x.n) ? '' : ' no') + (own.get(x.n) !== x.base ? ' chg' + (own.get(x.n) ? '' : ' out') : '');
    function detail(x) {
      const w = el('div', 'sk-one'), f = el('div', 'sk-big see ' + cls(x)), o = own.get(x.n), dl = el('dl', 'sk-d'), b = of(x.n), p = price(x.g), line = (a, v) => dl.append(el('dt', null, a), el('dd', null, v)); f.append(image(x)); w.append(f);
      if (b) line('Brawler', nice(b)); line('Rareté', x.g.label); line('Prix (estimation)', gems(p)); line('C.A l\'a', (o ? 'Oui' : 'Non') + (o !== x.base ? ' (changé sur cet appareil)' : '')); w.append(dl);
      if (ex.has(x.n)) w.append(el('p', 'note', 'Skin exclusif : on ne peut plus l\'obtenir, d\'après des sites de fans le ' + day(D.excl.asOf) + '. Supercell peut toujours le remettre en vente.'));
      const act = o ? [] : [btn('btn pri', null, () => { setWish(x.n); txt(); })], txt = () => { act[0].textContent = wish.has(x.n) ? 'Retirer de mes envies' : 'Ajouter à mes envies'; }; if (!o) txt(); sheet(x.n, w, act);
    }
    function tile(x, sub) {
      const f = el('figure'), t = btn('sk-t', null, () => S.edit ? toggle(x.n) : detail(x)), c = el('figcaption', null, x.n), s = el('small'), st = btn('sk-w', '★', () => setWish(x.n)); f.dataset.n = x.n; t.append(image(x)); c.append(s); f.append(t, st, c);
      f.paint = () => { const o = own.get(x.n), ch = o !== x.base, w = wish.has(x.n); f.className = cls(x); st.hidden = !!o || S.edit; st.setAttribute('aria-pressed', String(w)); st.setAttribute('aria-label', (w ? 'Retirer des envies : ' : 'Ajouter aux envies : ') + x.n);
        s.textContent = ch && S.edit ? (o ? 'Ajouté' : 'Retiré') : !o ? sub || 'Manquant' : ex.has(x.n) ? 'Exclusif' : ''; s.className = o && ex.has(x.n) && !(ch && S.edit) ? 'sk-x' : ''; s.hidden = !s.textContent;
        t.setAttribute('aria-label', x.n + ', ' + (o ? 'possédé' : 'manquant')); if (S.edit) t.setAttribute('aria-pressed', String(!!o)); };
      f.paint(); return f;
    }
    const grid = (key, l, sub) => { const g = el('div', 'sk-g'); g.dataset.k = key; if (!see || seen.has(key)) g.classList.add('see'); else see.observe(g); g.append(...l.map((x) => tile(x, sub && sub(x)))); return g; };

    // ---------- haut de la carte : chiffres, valeur, raretés, état des changements ----------
    function head() {
      const T = totals(D, own, price), st = el('div', 'sts'), box = el('details', 'v2-more'), form = el('div', 'sk-price'), bars = el('div', 'sk-r'), n = changes.length; box.open = S.gem; box.ontoggle = () => { S.gem = box.open; };
      st.append(stat('Skins possédés', F(T.have), 'sur ' + F(T.n)), stat('Il en manque', F(T.n - T.have)), stat('Icônes de joueur', F(D.icons[0]), 'sur ' + F(D.icons[1])));
      D.groups.forEach((g) => { const l = el('label'), i = el('input'); i.type = 'number'; i.min = 0; i.inputMode = 'numeric'; i.value = price(g); i.onchange = () => { put('prices', { ...get('prices'), [g.k]: Math.max(0, +i.value || 0) }); redraw(); }; l.append(el('span', null, g.label), i); form.append(l); });
      box.append(el('summary', null, 'Valeur estimée : ' + F(T.val) + ' gemmes'), el('p', 'note', 'Nombre de skins × un prix habituel par rareté, que tu peux changer. Les skins manquants coûteraient environ ' + F(T.miss) + ' gemmes. C\'est une estimation, pas une valeur de revente.'), form);
      D.groups.forEach((g, k) => { const h = T.by[k].have, on = S.r === g.k, b = btn('sk-b' + (on ? ' on' : ''), null, () => { S.r = on ? null : g.k; S.all.clear(); touched.clear(); redraw(); }, g.label + ' : ' + h + ' sur ' + g.skins.length), i = el('i'), u = el('u'); u.style.cssText = 'width:' + 100 * h / g.skins.length + '%;background:' + g.col; i.append(u); b.setAttribute('aria-pressed', String(on)); b.append(el('span', null, g.label), el('b', null, h + ' / ' + g.skins.length), i); bars.append(b); });
      $('skTop').replaceChildren(st, box, bars);
      const ed = $('skEd'), P = $('skP'), bar = $('skBar'); ed.hidden = false; ed.textContent = S.edit ? 'Terminer' : 'Modifier'; ed.setAttribute('aria-pressed', String(S.edit)); ed.onclick = () => setEdit(!S.edit); $('skCard').classList.toggle('edit', S.edit);
      P.hidden = !(S.edit || n || news); const act = el('div', 'sk-act'), cp = btn('btn', 'Copier mes changements', copy), ca = btn('btn', 'Tout annuler', clearAll); cp.disabled = ca.disabled = !n; act.append(cp, ca);
      const say = S.edit ? 'Touche un skin pour dire si tu l\'as ou non. Tes changements restent seulement sur cet appareil : les autres ne les voient pas. Pour mettre à jour le site, copie-les et envoie-les à Claude.' : n ? plural(n, 'changement') + ' sur cet appareil seulement. Le site des autres montre encore le relevé du ' + day(D.asOf) + '.' : '';
      P.replaceChildren(...[news, say].filter(Boolean).map((t) => el('p', null, t)), ...(S.edit || n ? [act] : []));
      bar.hidden = !S.edit; if (S.edit) { const c = el('span', null, plural(n, 'changement')), un = btn('btn', 'Annuler', back, 'Annuler le dernier changement'), focus = bar.contains(document.activeElement); c.setAttribute('role', 'status'); if (!saved) c.append(el('small', null, 'Non enregistré : cet appareil refuse')); un.disabled = !undo.length && !n; bar.replaceChildren(c, un, btn('btn pri', 'Terminer', () => setEdit(false))); if (focus) (un.disabled ? bar.lastChild : un).focus({ preventScroll: true }); }
      $('skN').textContent = 'Compte principal, relevé dans le Catalogue du jeu le ' + day(D.asOf) + (n ? ', plus ' + plural(n, 'changement') + ' sur cet appareil' : '') + '. Ces données ne se mettent pas à jour toutes seules : l\'API ne donne pas les skins.';
    }

    function render() {
      const top = $('skTop'), box = $('skB'); if (!D) { if (state === 'error') { top.replaceChildren(); box.replaceChildren(empty('La collection n\'a pas pu être chargée.', 'Réessayer', load)); } else { top.replaceChildren(...sk(3, 'line')); box.replaceChildren(); if (state === 'idle') load(); } return; }
      const L = ((api.data() || {}).allBrawlers || []).map((b) => b.name), key = L.join('|'); if (names !== key) { names = key; const m = matcher(L), memo = new Map(); of = (n) => { if (!memo.has(n)) memo.set(n, m(n)); return memo.get(n); }; }
      head(); const X = D.excl, xv = S.f === 'x', wv = S.f === 'w'; $('skV').disabled = xv || wv;
      flt($('skF'), [['all', 'Tous'], ['0', 'Manquants'], ['1', 'Possédés'], ...(X ? [['x', 'Exclusifs']] : []), ['w', 'Envies']], S.f, (k) => { S.f = k; if (k === 'x' || k === 'w') S.r = null; S.all.clear(); touched.clear(); redraw(); }, 'Filtre');
      const q = norm(S.q), inR = (x) => !S.r || S.r === x.g.k, find = (x) => !q || norm(x.n).includes(q) || norm(of(x.n) || '').includes(q), out = []; heads = [];
      const pass = all.filter((x) => inR(x) && find(x) && (S.f === 'all' || touched.has(x.n) && !xv && !wv || (xv ? ex.has(x.n) && (own.get(x.n) || touched.has(x.n)) : String(own.get(x.n)) === S.f)));
      if (wv) {
        const W = wishlist(D, own, wish, price), l = W.list.filter((x) => inR(x) && find(x)), sum = l.reduce((a, x) => a + x.p, 0), free = l.filter((x) => !x.p).length;
        if (!W.list.length) out.push(empty('Aucune envie pour l\'instant. Touche l\'étoile d\'un skin manquant pour l\'ajouter ici.', 'Voir les manquants', () => { S.f = '0'; redraw(); }));
        else if (l.length) { const s = el('div', 'duo-st'); s.append(stat(l.length > 1 ? 'Envies' : 'Envie', F(l.length)), stat('Gemmes (estimation)', '≈ ' + F(sum), free ? free + ' sans prix, non ' + (free > 1 ? 'comptés' : 'compté') : '')); out.push(s, el('h3', 'sub', 'Du moins cher au plus cher'), grid('w', l, (x) => gems(x.p))); }
      } else if (xv) {   // exclusifs : skins qu'on ne peut plus obtenir ; ceux que C.A n'a pas sont absents du Catalogue, donc sans image ni rareté
        const M0 = S.r ? [] : X.missing.map(([t, l]) => [t, l.filter((x) => !q || norm(x).includes(q) || norm(t).includes(q))]).filter((x) => x[1].length), dl = el('dl', 'sk-l');
        if (pass.length) { const h = el('h3', 'sub'), f = () => { h.textContent = 'C.A les a · ' + pass.filter((x) => own.get(x.n)).length; }; f(); heads.push(f); out.push(h, grid('x', pass)); }
        if (M0.length) { M0.forEach(([t, l]) => { const d = el('dt', null, t); d.append(el('span', null, String(l.length))); dl.append(d, el('dd', null, l.join(', '))); }); out.push(el('h3', 'sub', 'C.A ne les a pas · ' + M0.reduce((a, x) => a + x[1].length, 0)), dl); }
        if (out.length) out.push(el('p', 'note', 'Skins qu\'on ne peut plus obtenir, d\'après des sites de fans le ' + day(X.asOf) + '. Supercell n\'a pas de liste officielle et peut toujours en remettre un en vente. Ceux que C.A n\'a pas sont cachés dans le Catalogue du jeu : ils ne comptent pas dans les skins manquants.'));
      } else if (S.v === 'b') {   // par brawler : l'avancement compte toujours tous ses skins (de la rareté choisie), même avec un filtre
        const ids = new Map(((api.data() || {}).allBrawlers || []).map((b) => [b.name, b.id])), show = new Set(pass.map((x) => x.n));
        byBrawler(all.filter(inR), of, own).forEach((g) => {
          const l = g.items.filter((x) => show.has(x.n)); if (!l.length) return; const k = g.b || '', on = S.open.has(k) || !!q, w = el('div', 'sk-br' + (on ? ' open' : '')), h = btn('sk-h', null, () => { if (S.open.has(k)) S.open.delete(k); else S.open.add(k); redraw(); const b = [...box.querySelectorAll('.sk-h')].find((e) => e.dataset.b === k); if (b) b.focus({ preventScroll: true }); }), m = el('span', 'm'), c = el('small'), i = el('i'), u = el('u');
          h.dataset.b = k; h.setAttribute('aria-expanded', String(on)); const f = () => { const n = g.items.filter((x) => own.get(x.n)).length; c.textContent = n + ' sur ' + g.n; u.style.width = 100 * n / g.n + '%'; }; f(); heads.push(f); i.append(u); m.append(el('b', null, g.b ? nice(g.b) : 'Autres'), c, i); h.append(g.b ? img(IMG.brawler(ids.get(g.b)), null, '') : el('span', 'sk-o', '?'), m); w.append(h); if (on) w.append(grid('b' + k, l)); out.push(w);
        });
        if (out.length) out.push(el('p', 'note', '« Autres » : skins dont le nom ne contient pas celui d\'un brawler.'));
      } else D.groups.forEach((g) => {
        const l = pass.filter((x) => x.g === g); if (!l.length) return; const full = S.all.has(g.k) || S.r === g.k || !!q; out.push(el('h3', 'sub', g.label + ' · ' + F(l.length)), grid(g.k, full ? l : l.slice(0, 9)));
        if (!full && l.length > 9) out.push(btn('btn more', 'Afficher les ' + l.length, () => { S.all.add(g.k); redraw(); }, 'Afficher les ' + l.length + ' skins ' + g.label));
      });
      box.replaceChildren(...(out.length ? out : [empty('Aucun skin ne correspond.')]));
    }
    { let t; $('skQ').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { S.q = e.target.value; touched.clear(); redraw(); }, 120); }); $('skV').addEventListener('change', (e) => { S.v = e.target.value; touched.clear(); redraw(); }); }
    return render;
  }
  return { norm, items, reconcile, mark, ownedMap, totals, report, matcher, byBrawler, wishlist, card };
});
