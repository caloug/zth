import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
const src = (f) => readFileSync(join(ROOT, 'site/assets/js', f), 'utf8'), module = { exports: {} }; new Function('module', src('stats.js'))(module);
const win = { ZStats: module.exports }; new Function('window', src('jouer.js'))(win); const Z = win.ZStats, J = win.ZJouer;

const NOW = Date.parse('2026-12-25T12:00:00Z'), MIN = 6e4, H = 60 * MIN, D = 24 * H;
const T = (ago) => new Date(NOW - ago).toISOString().replace(/[-:]/g, ''), near = (a, b, e = 0.001) => assert.ok(Math.abs(a - b) < e, a + ' ≠ ' + b);
let uid = 0; const B = (o = {}) => ({ g: 'A', t: T(D + ++uid * H), m: 'gemGrab', mi: 0, mp: 'Mine', id: 1, ty: 'ranked', r: 'win', b: 'SHELLY', bi: 1, ...o });
const many = (w, l, o = {}) => [...Array(w + l)].map((_, i) => B({ r: i < w ? 'win' : 'loss', ...o }));
const ev = (map, o = {}) => ({ map, mode: 'gemGrab', modeId: 0, start: T(H), end: T(-H), ...o });
const run = (list, evs, o = {}) => J.ideas({ list: list.filter((b) => b.g === 'A'), all: list, own: ['SHELLY', 'COLT'], evs, tag: 'A', tags: ['A', 'M', 'X'], team: false, now: NOW, ...o });
// Une séance écrite en lettres : W victoire, L défaite, D égalité, F amical perdu ; 5 minutes entre deux combats.
const session = (txt, endAgo) => [...txt].map((c, i) => B({ t: T(endAgo + (txt.length - 1 - i) * 5 * MIN), r: c === 'W' ? 'win' : c === 'D' ? 'draw' : 'loss', ty: c === 'F' ? 'friendly' : 'ranked' }));

test('blend: 4 of 5 on the map, 14 of 25 in the mode -> the 20 others weigh 5 battles', () => {
  const b = J.blend({ w: 4, d: 5 }, { w: 14, d: 25 }); near(b.d, 10); near(b.w, 6.5);        // 4 + 10 × 5/20
  assert.deepEqual(J.blend({ w: 9, d: 12 }, { w: 9, d: 40 }), { w: 9, d: 12 });               // 10 sur la map : elle compte seule
  assert.deepEqual(J.blend({ w: 2, d: 3 }, { w: 2, d: 3 }), { w: 2, d: 3 });                  // rien d'autre dans le mode
  assert.deepEqual(J.blend({ w: 0, d: 0 }, { w: 40, d: 50 }), { w: 8, d: 10 });
});
test('online: ended, future and nameless events are out, a map in two slots appears once', () => {
  const l = J.online([ev('Mine'), ev('Mine', { end: T(-2 * H) }), ev('Old', { end: T(1) }), ev('Soon', { start: T(-1000) }), ev(null)], NOW);
  assert.deepEqual(l.map((e) => [e.map, e.end]), [['Mine', T(-2 * H)]]); assert.deepEqual(J.online(undefined, NOW), []); assert.deepEqual(J.online([ev('Mine')], NOW + H), []);
});
test('ideas: solid sample first, and on each map the first brawler is the briefing one', () => {
  const l = [...many(3, 0, { mp: 'Mine' }), ...many(16, 4, { mp: 'Cave', m: 'brawlBall', b: 'COLT' }), ...many(4, 2, { mp: 'Cave', m: 'brawlBall' })], evs = [ev('Mine'), ev('Cave', { mode: 'brawlBall' })];
  const out = run(l, evs); assert.deepEqual(out.map((x) => [x.e.map, x.g.k, x.g.w, x.g.d]), [['Cave', 'COLT', 16, 20], ['Mine', 'SHELLY', 3, 3], ['Cave', 'SHELLY', 4, 6]]);
  for (const e of evs) assert.equal(out.find((x) => x.e === e).g.k, Z.picks(l, ['SHELLY', 'COLT'], { m: e.mode, mp: e.map }).list[0].k);
});
test('ideas: mode result when the map was barely played, never a losing brawler, never an unowned one', () => {
  const [x] = run(many(8, 4, { mp: 'Other' }), [ev('Mine')]); assert.deepEqual([x.g.on, x.g.w, x.g.d], ['mode', 8, 12]);
  assert.equal(run(many(1, 3), [ev('Mine')]).length, 0); assert.equal(run(many(9, 0, { b: 'PIPER' }), [ev('Mine')]).length, 0); assert.equal(run(many(2, 0), [ev('Mine')]).length, 0);
});
test('ideas: a map that ends in less than 3 minutes goes last; no rotation, no idea', () => {
  const l = [...many(18, 2), ...many(6, 4, { mp: 'Cave', m: 'heist' })], cave = ev('Cave', { mode: 'heist' });
  assert.equal(run(l, [ev('Mine'), cave])[0].e.map, 'Mine'); assert.equal(run(l, [ev('Mine', { end: T(-2 * MIN) }), cave])[0].e.map, 'Cave'); assert.equal(run(l, [ev('Mine', { end: T(-2 * MIN) })])[0].e.map, 'Mine');
  assert.deepEqual(run(l, []), []);
});
test('team: matches seen in both archives, solo modes left out, the mate with the best proof', () => {
  const both = (w, l, g, o) => many(w, l, o).flatMap((b) => [b, { ...b, g, b: 'COLT' }]), l = [...both(5, 1, 'M'), ...both(2, 2, 'X'), ...many(20, 0, { m: 'soloShowdown', mp: 'Skull' })];
  const evs = [ev('Mine'), ev('Skull', { mode: 'soloShowdown' })], [x, ...r] = run(l, evs, { team: true });
  assert.deepEqual([x.e.map, x.mate.tag, x.mate.w, x.mate.d, x.mate.on], ['Mine', 'M', 5, 6, 'map']); assert.ok(r.every((y) => y.e.map !== 'Skull')); assert.equal(run(l, evs)[0].e.map, 'Skull');
  assert.equal(run(many(9, 1), [ev('Mine')], { team: true })[0].mate, null);
  assert.equal(J.mate(Z.teamMatches(both(1, 4, 'M')), 'A', ev('Mine'), ['A', 'M']), null);   // perdre ensemble n'est pas un conseil
});
test('best mode: 5 battles at least, online modes first', () => {
  const l = [...many(9, 1, { m: 'heist' }), ...many(3, 3), ...many(4, 0, { m: 'bounty' })];
  assert.deepEqual([J.bestMode(l, []).k, J.bestMode(l, []).live], ['heist', false]); assert.deepEqual([J.bestMode(l, [ev('Mine')]).k, J.bestMode(l, [ev('Mine')]).live], ['gemGrab', true]); assert.equal(J.bestMode(many(4, 0), []), null);
});

test('tilt: who is counted after two losses (draw breaks the run, friendly ignored, new session starts over)', () => {
  const t = J.tilt([...session('WLLWLLLW', 3 * D), ...session('LLDW', 2 * D), ...session('LFLW', D), ...session('LL', 20 * H), ...session('W', 10 * H)]);
  assert.deepEqual([t.after.w, t.after.d], [3, 4]);   // W, puis L et W, puis W après « LFL »
  assert.deepEqual([t.rest.w, t.rest.d], [3, 13]);    // 5 + 3 + 2 + 2 + 1 ; victoires : W initial, W après l'égalité, W seul
  assert.equal(t.k, 'few');
});
test('compare: real effect, no effect, better, too little data', () => {
  const real = J.compare({ w: 30, d: 100 }, { w: 60, d: 100 }); assert.equal(real.k, 'worse'); near(real.z, -4.264);   // p = 0,45 ; erreur type 0,07036
  const no = J.compare({ w: 48, d: 100 }, { w: 52, d: 100 }); assert.equal(no.k, 'none'); near(no.z, -0.566);           // 0,04 / 0,07071
  assert.equal(J.compare({ w: 60, d: 100 }, { w: 30, d: 100 }).k, 'better');
  assert.equal(J.compare({ w: 0, d: 29 }, { w: 400, d: 500 }).k, 'few'); assert.equal(J.compare({ w: 0, d: 30 }, { w: 400, d: 500 }).k, 'worse'); assert.equal(J.compare({ w: 40, d: 40 }, { w: 40, d: 40 }).k, 'none'); assert.equal(J.compare({ w: 0, d: 0 }, { w: 0, d: 0 }).after, undefined);
});
test('losing: only inside the current session, from the last result', () => {
  assert.equal(J.losing(session('WLLL', 29 * MIN), NOW).n, 3); assert.equal(J.losing(session('WLLL', 30 * MIN), NOW).n, 0); assert.equal(J.losing(session('LLLW', MIN), NOW).n, 0); assert.equal(J.losing(session('LDLL', MIN), NOW).n, 2);
  assert.equal(J.losing([...session('LL', 2 * H), ...session('LL', MIN)], NOW).n, 2); assert.equal(J.losing([], NOW).n, 0);
});
test('time left', () => { assert.deepEqual([2 * H + 5 * MIN + 7000, 5 * MIN + 7000, 42000, 0, NaN].map(J.left), ['encore 2 h 05 min 07 s', 'encore 5 min 07 s', 'encore 42 s', 'terminé', 'terminé']); });
