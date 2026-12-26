import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
const module = { exports: {} }; new Function('module', readFileSync(join(ROOT, 'site/assets/js/stats.js'), 'utf8'))(module); const Z = module.exports;

const NOW = Date.parse('2026-12-25T12:00:00Z');
const T = (msAgo) => new Date(NOW - msAgo).toISOString().replace(/[-:]/g, '');
const H = 36e5, D = 24 * H;
const B = (o = {}) => ({ g: 'A', t: T(H), m: 'gemGrab', mi: 0, mp: 'Mine', id: 1, ty: 'ranked', r: 'win', k: null, tc: 8, b: 'SHELLY', bi: 1, ...o });
const many = (w, l, o = {}) => [...Array(w)].map((_, i) => B({ t: T((i + 1) * H), ...o })).concat([...Array(l)].map((_, i) => B({ t: T((i + 1) * H + 6e4), r: 'loss', tc: -8, ...o })));

test('win rate = wins / (wins + losses); draws and friendlies stay out of the denominator', () => {
  const s = Z.summary([...many(3, 1), B({ r: 'draw' }), B({ ty: 'friendly', r: 'win' })]);
  assert.deepEqual([s.n, s.w, s.l, s.o, s.d, s.wr], [6, 3, 1, 2, 4, 75]);
  assert.equal(Z.summary([]).wr, null); assert.equal(Z.summary([B({ r: null })]).wr, null);
});
test('sample size labels change at 3, 10 and 20', () => {
  assert.deepEqual([0, 2, 3, 9, 10, 19, 20].map((n) => Z.confidence(n).k), ['none', 'none', 'low', 'low', 'ok', 'ok', 'high']);
});
test('ranked and trophy battles are never mixed (the API calls trophy battles « ranked »)', () => {
  const l = [B(), B({ ty: 'soloRanked' }), B({ ty: 'teamRanked' }), B({ ty: 'friendly' })];
  assert.equal(Z.select(l, { kind: 'trophy' }, NOW).length, 1); assert.equal(Z.select(l, { kind: 'ranked' }, NOW).length, 2); assert.equal(Z.select(l, { kind: 'all' }, NOW).length, 4);
  assert.equal(Z.select(l, { kind: 'all', comp: true }, NOW).length, 3);
});
test('filters work alone and together, dates included', () => {
  const l = [B({ t: T(2 * D) }), B({ t: T(8 * D), mp: 'Étang', b: 'BO' }), B({ t: T(40 * D), m: 'heist' }), B({ g: 'X' }), B({ t: 'not a date' }), B({ t: null })];
  assert.equal(Z.select(l, { tag: 'A' }, NOW).length, 3);
  assert.equal(Z.select(l, { tag: 'A', days: 7 }, NOW).length, 1); assert.equal(Z.select(l, { tag: 'A', days: 30 }, NOW).length, 2);
  assert.equal(Z.select(l, { tag: 'A', q: 'etang' }, NOW).length, 1); assert.equal(Z.select(l, { tag: 'A', q: 'bo etang' }, NOW).length, 1); assert.equal(Z.select(l, { tag: 'A', q: 'bo mine' }, NOW).length, 0);
  assert.equal(Z.select(l, { tag: 'A', days: 60, mode: 'heist', brawler: 'SHELLY', map: 'heist|Mine' }, NOW).length, 1);
  assert.equal(Z.select(l, { tag: 'A', map: 'gemGrab|Étang', brawler: 'SHELLY' }, NOW).length, 0);
  assert.equal(Z.ms(Z.select(l, { tag: 'A', sort: 'old' }, NOW)[0].t), Z.ms(l[2].t));
});
test('map × brawler: nobody is recommended under 3 decided battles, and more battles win at the same rate', () => {
  const [m] = Z.matrix([...many(2, 0, { b: 'BO' }), ...many(3, 1), ...many(1, 3, { b: 'COLT' })]);
  assert.equal(m.n, 10); assert.equal(m.wr, 60); assert.deepEqual(m.best.map((x) => x.brawler), ['SHELLY']); assert.equal(m.brawlers.at(-1).brawler, 'BO');
  assert.deepEqual(Z.matrix(many(2, 0))[0].best, []);
  assert.deepEqual(Z.matrix([...many(4, 4), ...many(2, 2, { b: 'BO' })])[0].best.map((x) => x.brawler), ['SHELLY']);
  assert.deepEqual(Z.matrix([...many(3, 0, { b: 'BO' }), ...many(20, 5)])[0].best.map((x) => x.brawler), ['SHELLY'], '20 wins out of 25 beat 3 out of 3');
  assert.deepEqual(Z.matrix([...many(4, 1), ...many(4, 1, { b: 'BO' })])[0].best.length, 2, 'perfect tie: both');
  assert.equal(Z.matrix([B(), B({ m: 'heist' })]).length, 2, 'same map name in two modes stays separate'); assert.equal(Z.matrix([B({ mp: null })]).length, 0);
});
test('sessions: 30 minutes keep a session open, 31 start a new one, trophies only from trophy battles', () => {
  const M = 6e4, l = [B({ t: T(100 * M) }), B({ t: T(70 * M), r: 'loss', tc: -6 }), B({ t: T(39 * M), ty: 'soloRanked', tc: 50 }), B({ t: 'bad' })];
  const s = Z.sessions(l); assert.equal(s.length, 2); assert.equal(s[0].n, 1); assert.equal(s[0].tc, null); assert.equal(s[1].n, 2); assert.equal(s[1].tc, 2); assert.equal(s[1].wr, 50);
});
test('team: one match played together counts once, face-to-face and solo matches do not merge', () => {
  const t = T(H);
  assert.equal(Z.teamMatches([B({ t }), B({ t, g: 'B' }), B({ t, g: 'C' })]).length, 1); assert.deepEqual(Z.teamMatches([B({ t }), B({ t, g: 'B' })])[0].tags, ['A', 'B']);
  assert.equal(Z.teamMatches([B({ t }), B({ t })]).length, 1, 'duplicate record of the same player'); assert.deepEqual(Z.teamMatches([B({ t }), B({ t })])[0].tags, ['A']);
  assert.equal(Z.teamMatches([B({ t }), B({ t, g: 'B', r: 'loss' })]).length, 2); assert.equal(Z.teamMatches([B({ t, m: 'soloShowdown' }), B({ t, g: 'B', m: 'soloShowdown' })]).length, 2);
  assert.deepEqual(Z.mates([B({ t }), B({ t, g: 'B' }), B({ t, g: 'C', mp: 'Autre' })], B({ t })).map((x) => x.g), ['B']);
});
test('trend compares two equal periods and stays silent under 10 decided battles', () => {
  const old = (w, l) => many(w, l).map((b, i) => ({ ...b, t: T(8 * D + i * H) }));
  assert.equal(Z.trend([...many(8, 2), ...old(5, 5)], 7, NOW).k, 'up'); assert.equal(Z.trend([...many(8, 2), ...old(5, 5)], 7, NOW).delta, 30);
  assert.equal(Z.trend([...many(5, 5), ...old(8, 2)], 7, NOW).k, 'down'); assert.equal(Z.trend([...many(5, 5), ...old(5, 5)], 7, NOW).k, 'flat');
  const few = Z.trend([...many(9, 0), ...old(5, 5)], 7, NOW); assert.equal(few.k, 'none'); assert.equal(few.delta, null);
});
test('history: missing values stay missing, a skipped day is not a one-day record', () => {
  const pt = (t, tr, elo) => ({ t, p: { A: { tr, elo } } });
  const h = [pt('2026-12-20T10:00:00Z', 100, null), pt('2026-12-21T10:00:00Z', 150, 3000), { t: '2026-12-21T12:00:00Z', p: {} }, pt('2026-12-24T10:00:00Z', 900, 3100)];
  assert.equal(Z.series(h, 'A', 'tr').length, 3); assert.equal(Z.series(h, 'A', 'elo').length, 2); assert.equal(Z.change(h, 'A', 'tr').d, 800); assert.equal(Z.change(h, 'A', 'elo').d, 100);
  assert.equal(Z.change(h, 'A', 'tr', Date.parse('2026-12-23T00:00:00Z')), null); assert.equal(Z.change(null, 'A', 'tr'), null);
  assert.deepEqual(Z.bestDay(h, 'A', (d) => d.toISOString().slice(0, 10)), { d: 50, day: '2026-12-21' }); assert.equal(Z.highest(Z.series(h, 'A', 'tr'))[1], 900);
});
test('win streak ignores draws and breaks on a loss', () => {
  const l = ['win', 'win', 'draw', 'win', 'loss', 'win'].map((r, i) => B({ r, t: T((10 - i) * H) })); assert.equal(Z.streak(l).n, 3); assert.equal(Z.streak([]), null);
});
test('freshness: 10 and 20 minutes, offline wins, a bad date is never « fresh »', () => {
  const f = (m, off) => Z.freshness(new Date(NOW - m * 6e4).toISOString(), NOW, off).k;
  assert.deepEqual([f(0), f(9), f(10), f(20), f(21), f(1, true)], ['fresh', 'fresh', 'late', 'late', 'stale', 'offline']); assert.equal(Z.freshness('x', NOW).k, 'none');
});

test('picks: only owned brawlers, map first, then the mode (labelled), never under the minimum', () => {
  const l = [...many(5, 1), ...many(6, 0, { b: 'BO' }), ...many(2, 0, { b: 'COLT' }), ...many(6, 2, { b: 'MAX', mp: 'Autre' }), ...many(4, 0, { b: 'NITA', mp: 'Autre' }), ...many(9, 0, { b: 'BULL', m: 'heist' })];
  const p = Z.picks(l, ['SHELLY', 'COLT', 'MAX', 'NITA', 'BULL'], { m: 'gemGrab', mp: 'Mine' });
  assert.deepEqual(p.list.map((x) => [x.k, x.on]), [['SHELLY', 'map'], ['MAX', 'mode']]); assert.equal(p.all.d, 14); assert.deepEqual(Z.picks([], null, { m: 'x', mp: 'y' }).list, []);
});
test('opponents: old battles without teams are ignored, a doubled brawler counts once, one match = one count for the team', () => {
  const t = T(H), e = { a: [2, 3], e: [7, 7, 8] }, l = [B({ t, ...e }), B({ t, g: 'B', ...e }), B({ t: T(2 * H), r: 'loss', a: [2, 3], e: [8, 9, 9] }), B({ t: T(3 * H) }), B({ e: 'x' }), B({ e: [] })];
  const f = Object.fromEntries(Z.faced(Z.unique(l)).map((x) => [x.k, [x.n, x.w, x.l]])); assert.deepEqual(f, { 7: [1, 1, 0], 8: [2, 1, 1], 9: [1, 0, 1] });
  assert.equal(Z.unique([B({ t }), B({ t, g: 'B', ...e })])[0].e.length, 3, 'keeps the copy that knows the teams');
  assert.deepEqual(Z.faced(l.slice(0, 1), 'a').map((x) => x.k), [2, 3]);
  const c = Z.comp(l, [3, 1, 2]); assert.deepEqual([c.w, c.l], [1, 1]); assert.equal(Z.comp(l, [1, 2, 9]).d, 0);
});
