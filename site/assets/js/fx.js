/* fx.js — lumière générée côté navigateur : rubans WebGL, animations de tuiles, champ spectral, titre glyphe par glyphe,
   révélations au défilement et dock à effet de loupe (ressort). Tout est coupé si le mouvement est réduit. */
(function () {
  'use strict';
  // ZFX = the visual effects, made available to app.js. Nothing here touches the data.
  const Z = window.ZFX = { introUntil: 0 };
  const calm = () => { try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return true; return localStorage.getItem('cf-motion') === 'off'; } catch (_) { return false; } };

  // boucle d'animation d'un canvas : ne tourne que lorsqu'il est visible, à l'arrêt si le mouvement est réduit (une image fixe est dessinée)
  function loop(cv, draw, o) {
    o = o || {}; let vis = false, raf = 0; const t0 = performance.now();
    const fit = () => { const r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, o.dpr || 2), w = Math.round(r.width * d), h = Math.round(r.height * d); if (!w || !h) return false; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } return d; };
    const run = () => { raf = 0; if (!vis || document.hidden || calm()) return; const d = fit(); if (d) draw((performance.now() - t0) / 1000, cv.width, cv.height, d); raf = requestAnimationFrame(run); };
    const still = () => { const d = fit(); if (d) draw(o.still == null ? 2.6 : o.still, cv.width, cv.height, d); };
    if (!('IntersectionObserver' in window)) { still(); return; }
    new IntersectionObserver((es) => { vis = es[0].isIntersecting; if (!vis) return; if (calm()) still(); else if (!raf) raf = requestAnimationFrame(run); }).observe(cv);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && vis && !raf && !calm()) raf = requestAnimationFrame(run); });
    window.addEventListener('resize', () => { if (vis && calm()) still(); });
  }

  // ---------- rubans additifs (WebGL) avec repli canvas 2D ----------
  // A "shader": a tiny program run by the graphics card for every pixel.
  // This one draws the three moving red ribbons at the top of the page.
  const FS = 'precision mediump float; uniform vec2 r; uniform float t;' +
    'float rb(vec2 u,float off,float f1,float f2,float ph,float w){float y=.5+off+.16*sin(u.x*f1+t*.35+ph)+.09*sin(u.x*f2-t*.22+ph*1.7);return smoothstep(w,0.,abs(u.y-y));}' +
    'void main(){vec2 u=gl_FragCoord.xy/r;float a=rb(u,.06,3.1,7.3,0.,.11),b=rb(u,-.04,2.3,5.9,2.1,.13),c=rb(u,0.,3.9,8.1,4.2,.09);' +
    'vec3 col=a*vec3(.937,.137,.235)+b*vec3(.560,.050,.150)+c*vec3(.980,.380,.220);' +
    'col+=.12*exp(-pow(length((u-.5)*vec2(1.,1.6)),2.)*4.)*vec3(.90,.15,.22);' +
    'float al=clamp(max(max(col.r,col.g),col.b),0.,1.);gl_FragColor=vec4(col,al);}';
  // Same ribbons drawn the slow way, for devices without WebGL.
  function ribbons2d(cv) {
    const c = cv.getContext('2d'), cols = ['rgba(239,35,60,.5)', 'rgba(143,13,38,.45)', 'rgba(250,97,56,.36)'], P = [[.06, 3.1, 7.3, 0], [-.04, 2.3, 5.9, 2.1], [0, 3.9, 8.1, 4.2]];
    loop(cv, (t, w, h) => { c.clearRect(0, 0, w, h); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = h * .07;
      P.forEach(([off, f1, f2, ph], i) => { c.strokeStyle = cols[i]; c.beginPath(); for (let x = 0; x <= w; x += 8) { const u = x / w, y = .5 + off + .16 * Math.sin(u * f1 + t * .35 + ph) + .09 * Math.sin(u * f2 - t * .22 + ph * 1.7); x ? c.lineTo(x, h * (1 - y)) : c.moveTo(x, h * (1 - y)); } c.stroke(); }); });
  }
  Z.ribbons = (cv) => {
    if (!cv) return;
    let gl = null; try { gl = cv.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true }); } catch (_) {}
    if (!gl) { ribbons2d(cv); return; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    const vs = sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'), fs = sh(gl.FRAGMENT_SHADER, FS), pr = gl.createProgram();
    if (!vs || !fs) { ribbons2d(cv); return; }
    gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { ribbons2d(cv); return; }
    gl.useProgram(pr); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const ur = gl.getUniformLocation(pr, 'r'), ut = gl.getUniformLocation(pr, 't'); gl.clearColor(0, 0, 0, 0);
    loop(cv, (t, w, h) => { gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(ur, w, h); gl.uniform1f(ut, t); gl.drawArrays(gl.TRIANGLES, 0, 3); }, { dpr: 1.25, still: 3.4 });
  };

  // ---------- quatre animations de tuiles, chacune illustre sa tuile ----------
  const W = (a) => 'rgba(255,255,255,' + a + ')';
  // One drawing function per small animated card. t = time, w and h = size.
  const TILE = {
    wave(c, t, w, h) { c.lineWidth = 1.5; c.strokeStyle = W(.7); c.beginPath(); for (let x = 0; x <= w; x += 3) { const u = x / w, y = h / 2 + Math.sin(u * 22 - t * 3) * h * .34 * (.35 + .65 * Math.sin(u * 5 + t * .8) ** 2); x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); },
    grid(c, t, w, h) { const cols = 14, rows = 2, g = 3, cw = (w - g * (cols - 1)) / cols, ch = (h - g) / rows; for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) { c.fillStyle = W(.12 + .5 * (.5 + .5 * Math.sin(t * 2 + k * .7 + r * 1.9))); c.fillRect(k * (cw + g), r * (ch + g), cw, ch); } },
    stems(c, t, w, h) { c.lineWidth = 1.4; for (let i = 0; i < 4; i++) { c.strokeStyle = W(.25 + i * .2); c.beginPath(); const y0 = h * (.14 + i * .24); for (let x = 0; x <= w; x += 3) { const y = y0 + Math.sin(x / w * (6 + i * 3) + t * (1 + i * .5)) * h * .08; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); } },
    ring(c, t, w, h) { const r = Math.min(w, h) * .38, x = w / 2, y = h / 2; c.lineWidth = 1.4; c.strokeStyle = W(.22); c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.strokeStyle = W(.85); c.beginPath(); c.arc(x, y, r, t * 2.2, t * 2.2 + 1.5); c.stroke(); c.fillStyle = W(.85); c.beginPath(); c.arc(x, y, 2.4, 0, 7); c.fill(); }
  };
  Z.tiles = () => document.querySelectorAll('canvas[data-fx]').forEach((cv) => { const f = TILE[cv.dataset.fx], c = cv.getContext('2d'); if (f && c) loop(cv, (t, w, h, d) => { c.clearRect(0, 0, w, h); c.save(); c.scale(d, d); f(c, t, w / d, h / d); c.restore(); }); });

  // ---------- champ spectral : une barre par heure, la meilleure plage en indigo dans un cadre ----------
  // The "activity per hour" bar chart drawn on a canvas.
  Z.spectrum = (cv, bins, best, capEl, hzEl) => {
    if (!cv) return; const c = cv.getContext('2d'), max = Math.max(1, ...bins.map((b) => b.n)); let prog = calm() ? 1 : 0, hover = -1, t0 = 0, raf = 0;
    const acc = () => getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#6366F1', fg = () => document.body.classList.contains('light') ? '10,10,10' : '255,255,255';
    const defCap = 'Meilleure plage · ' + best.n + ' combats', defHz = best.a + 'h–' + (best.b + 1) + 'h · ' + best.wr + ' %';
    const setTxt = () => { if (hover >= 0) { const b = bins[hover]; capEl.textContent = hover + 'h · ' + b.n + ' combat' + (b.n > 1 ? 's' : ''); hzEl.textContent = b.n ? Math.round(100 * b.w / b.n) + ' %' : '—'; } else { capEl.textContent = defCap; hzEl.textContent = defHz; } };
    const draw = () => {
      const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), W2 = Math.round(r.width * d), H2 = Math.round(r.height * d); if (!W2 || !H2) return false;
      if (cv.width !== W2 || cv.height !== H2) { cv.width = W2; cv.height = H2; }
      c.setTransform(d, 0, 0, d, 0, 0); const w = r.width, h = r.height, top = 16, bot = 40, ph = h - top - bot, n = bins.length, slot = w / n, bw = slot * .62; c.clearRect(0, 0, w, h);
      const e = 1 - Math.pow(1 - prog, 3);
      for (let i = 0; i < n; i++) {
        const sel = i >= best.a && i <= best.b; let v = bins[i].n / max; if (sel) v = Math.max(v, .38); v = Math.max(v, bins[i].n ? .03 : .015);
        const bh = v * ph * e, x = i * slot + (slot - bw) / 2; c.fillStyle = sel ? acc() : (i === hover ? 'rgba(' + fg() + ',.5)' : 'rgba(' + fg() + ',.16)'); c.fillRect(x, top + ph - bh, bw, bh);
      }
      c.strokeStyle = acc(); c.lineWidth = 1; c.strokeRect(best.a * slot + .5, top - 6 + .5, (best.b - best.a + 1) * slot - 1, ph + 6 - 1);
      return prog < 1;
    };
    const frame = (now) => { raf = 0; if (!t0) t0 = now; prog = Math.min(1, (now - t0) / 900); if (draw()) raf = requestAnimationFrame(frame); };
    const kick = () => { if (raf) return; if (calm()) { prog = 1; draw(); } else raf = requestAnimationFrame(frame); };
    setTxt(); if (cv._io) cv._io.disconnect();
    cv._io = new IntersectionObserver((es) => { if (es[0].isIntersecting) { if (prog < 1) { t0 = 0; kick(); } else draw(); } }); cv._io.observe(cv);
    if (!cv._bound) { cv._bound = true;
      const at = (ev) => { const r = cv.getBoundingClientRect(); return Math.max(0, Math.min(bins.length - 1, Math.floor((ev.clientX - r.left) / r.width * bins.length))); };
      cv.addEventListener('pointermove', (ev) => { const i = at(ev); if (i !== hover) { hover = i; setTxt(); if (!raf) draw(); } });
      cv.addEventListener('pointerleave', () => { hover = -1; setTxt(); if (!raf) draw(); });
      window.addEventListener('resize', () => { if (!raf) draw(); });
    }
  };

  // ---------- titre : chaque glyphe monte de .32em avec 42 ms de décalage, une fois l'intro terminée ----------
  // Player name appearing letter by letter.
  Z.glyphs = (el, txt) => {
    if (!el) return; el.setAttribute('aria-label', txt); el.classList.remove('go'); el.replaceChildren();
    [...txt].forEach((ch, i) => { const s = document.createElement('span'); s.className = 'zg'; s.setAttribute('aria-hidden', 'true'); s.style.setProperty('--i', i); s.textContent = ch; el.append(s); });
    const wait = calm() ? 0 : Math.max(0, Z.introUntil - Date.now()); setTimeout(() => requestAnimationFrame(() => el.classList.add('go')), wait + 30);
  };

  // ---------- révélations : monte de 20 px et apparaît une seule fois ----------
  // Cards fade in when you scroll to them.
  Z.reveal = () => {
    const els = document.querySelectorAll('.pane > .card, .pane > .two, .pane > .grid, .pane > section'); if (!els.length) return;
    if (!('IntersectionObserver' in window) || calm()) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0, rootMargin: '0px 0px -8% 0px' });
    els.forEach((e) => { e.classList.add('rv'); io.observe(e); });
  };

  // ---------- dock : les icônes grossissent vers le pointeur (ressort : masse .1, raideur 150, amortissement 12) ----------
  // The bottom menu icons grow near your finger, with a spring simulation.
  Z.dock = (dock) => {
    if (!dock || !window.PointerEvent) return; const btns = [...dock.querySelectorAll('.dock-btn')], icons = btns.map((b) => b.querySelector('.dk-ic svg')); if (!btns.length || icons.some((i) => !i)) return;
    const MAG = 1.5, DIST = 120, K = 150, C = 12, M = .1, st = btns.map(() => ({ x: 1, v: 0 })); let px = Infinity, raf = 0, last = 0;
    const target = (i) => { if (!isFinite(px)) return 1; const r = btns[i].getBoundingClientRect(), d = Math.abs(px - (r.left + r.width / 2)); return d >= DIST ? 1 : 1 + (MAG - 1) * (1 - d / DIST); };
    const step = (now) => { raf = 0; const dt = Math.min(.032, (now - (last || now)) / 1000); last = now; let busy = false;
      st.forEach((s, i) => { const tg = target(i); for (let k = 0; k < 4; k++) { const h = dt / 4, a = (-K * (s.x - tg) - C * s.v) / M; s.v += a * h; s.x += s.v * h; } if (Math.abs(s.x - tg) > .002 || Math.abs(s.v) > .01) busy = true; else { s.x = tg; s.v = 0; }
        icons[i].style.setProperty('--mag', s.x.toFixed(3)); icons[i].style.setProperty('--ty', (-(s.x - 1) * 6).toFixed(2) + 'px'); });
      if (busy || isFinite(px)) raf = requestAnimationFrame(step); else last = 0; };
    const go = () => { if (!raf) raf = requestAnimationFrame(step); };
    const set = (v) => { if (calm()) { px = Infinity; return; } px = v; go(); };
    dock.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch' && !e.buttons) return; set(e.clientX); });
    dock.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') set(e.clientX); });
    ['pointerleave', 'pointerup', 'pointercancel'].forEach((n) => dock.addEventListener(n, () => set(Infinity)));
    dock.addEventListener('focusin', (e) => { const b = e.target.closest && e.target.closest('.dock-btn'); if (b && b.matches(':focus-visible')) { const r = b.getBoundingClientRect(); set(r.left + r.width / 2); } });
    dock.addEventListener('focusout', () => set(Infinity));
  };
})();
