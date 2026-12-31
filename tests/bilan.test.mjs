import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
const req = (f) => { const module = { exports: {} }; new Function('module', readFileSync(join(ROOT, 'site/assets/js/' + f), 'utf8'))(module); return module.exports; };
const Z = req('stats.js'), B = req('bilan.js')(Z);

const NOW = Date.parse('2026-12-31T12:00:00Z'), at = (iso) => new Date(iso).toISOString().replace(/[-:]/g, '');
const b = (iso, r = 'win', o = {}) => ({ g: 'A', t: at(iso), m: 'gemGrab', mi: 0, mp: 'Mine', id: 1, ty: 'ranked', r, tc: 8, b: 'SHELLY', bi: 1, ...o });
const mn = (day, h, k) => `2026-12-${String(day).padStart(2, '0')}T${String(h).padStart(2, '0')}:${String(k).padStart(2, '0')}:00Z`;
const run = (day, h, res, o) => [...res].map((c, i) => b(mn(day, h, i * 5), c === 'w' ? 'win' : 'loss', o));
// 1er déc. : 10 combats COLT sur Étang (8 V, 2 D) ; 10 déc. : 12 combats SHELLY sur Mine (6 V, 6 D) ; 30 déc. : 3 combats BO (3 V) et un amical perdu.
const ALL = [...run(1, 19, 'wwwwlwwwwl', { b: 'COLT', bi: 2, mp: 'Étang', id: 2 }), ...run(10, 19, 'wlwlwlwlwlwl'), ...run(30, 9, 'www', { b: 'BO', bi: 3, mp: 'Lac', id: 3 }), b(mn(30, 9, 20), 'loss', { ty: 'friendly', b: 'BO', bi: 3 })];
const PTS = [['2026-11-01', 900, 100], ['2026-12-01T20:00:00Z', 1000, 200], ['2026-12-20', 1300, 150], ['2026-12-31', 1250, 190]].map(([t, tr, elo]) => ({ t: new Date(t).toISOString(), p: { A: { tr, elo } } }));
const P = (k, now = NOW, all = ALL) => B.periods(all, now).find((p) => p.k === k), go = (k, o = {}) => B.compute({ all: ALL, points: PTS, tag: 'A', now: NOW, period: P(k), ...o });
const nb = (s) => s.replace(/\u00a0/g, ' ');

test('« Fin 2026 »: every number matches a count made by hand', () => {
  const r = go('fin'); assert.deepEqual([r.s.n, r.s.w, r.s.l, r.s.wr], [26, 17, 8, 68]);                       // l'amical compte comme combat, pas dans le taux
  assert.deepEqual([r.brawler.brawler, r.brawler.wr, r.brawler.d], ['COLT', 80, 10]); assert.equal(r.map.map, 'Étang');  // BO : 3 sur 3, trop peu
  assert.deepEqual([r.fav.brawler, r.fav.n], ['SHELLY', 12]); assert.equal(r.streak.n, 4); assert.equal(r.day.w, 8);
  assert.deepEqual([r.session.n, r.session.min], [12, 55]); assert.deepEqual(r.hour, { h: 20, n: 22 });           // 19 h UTC = 20 h en Suisse
  assert.deepEqual([r.trophies.d, r.trophies.first, r.trophies.last], [250, 1000, 1250]); assert.equal(r.ranked, null);   // une baisse n'est pas affichée comme un gain
  assert.equal(nb(B.dates(r.from, r.to)), 'du 1er au 31 décembre 2026');
});
test('7 and 30 days cut the battles, and small samples give no best brawler', () => {
  const r = go('7'); assert.equal(r.s.n, 4); assert.equal(r.ok, false); assert.deepEqual(B.cards(r), []); assert.equal(nb(B.dates(r.from, r.to)), 'du 24 au 31 décembre 2026');
  assert.equal(go('30').s.n, 26); const late = go('30', { now: Date.parse('2026-12-31T21:00:00Z') }); assert.equal(late.s.n, 16); assert.equal(late.brawler.brawler, 'SHELLY');   // la soirée du 1er sort des 30 jours
});
test('« Fin 2026 » stops at midnight in Switzerland and disappears when the archive no longer covers it', () => {
  const jan = Date.parse('2027-01-10T12:00:00Z'), all = [...ALL, b('2026-12-31T22:59:00Z'), b('2026-12-31T23:01:00Z')], p = P('fin', jan, all); assert.equal(p.label, 'Fin 2026');
  const r = B.compute({ all, points: [...PTS, { t: '2027-01-05T00:00:00Z', p: { A: { tr: 9999 } } }], tag: 'A', now: jan, period: p }); assert.equal(r.s.n, 27); assert.equal(r.trophies.last, 1250); assert.equal(nb(B.dates(r.from, r.to)), 'du 1er au 31 décembre 2026');
  assert.equal(P('fin', Date.parse('2027-02-20T12:00:00Z'), ALL.slice(-4)), undefined); assert.equal(P('fin', Date.parse('2027-06-01T12:00:00Z')), undefined); assert.equal(P('fin', Date.parse('2027-12-05T12:00:00Z')).label, 'Fin 2027');
});
test('team card: a match played together counts once, solo never counts as together', () => {
  const duo = run(12, 18, 'wwwllw'), all = [...duo, ...duo.map((x) => ({ ...x, g: 'B' })), ...['A', 'B'].map((g) => b(mn(13, 18, 0), 'win', { g, m: 'soloShowdown' }))];
  const r = go('fin', { all }); assert.deepEqual([r.team.n, r.team.w, r.team.l], [6, 4, 2]); assert.equal(go('fin').team, null);
});
test('cards: at most 6 for the player, one number and one sentence each; the picture has at most 4 more figures', () => {
  const c = B.cards(go('fin')); assert.ok(c.length >= 5 && c.length <= 6); assert.equal(new Set(c.map((x) => x.k)).size, c.length); assert.ok(c.every((x) => x.big && x.txt.endsWith('.')));
  assert.equal(nb(c.find((x) => x.k === 'trophies').big), '+250'); const f = B.figures(go('fin')); assert.deepEqual([nb(f.hero[0]), f.rest.length], ['+250', 4]);
});
test('no history, no battle, or a broken date: nothing is invented', () => {
  const r = go('fin', { points: undefined }); assert.equal(r.trophies, null); assert.equal(B.figures(r).hero[1], 'combats joués');
  const e = B.compute({ all: [b('2026-12-01', 'win', { t: 'x' })], points: [], tag: 'A', now: NOW, period: P('fin') }); assert.deepEqual([e.ok, e.from, e.s.n], [false, null, 0]);
});
test('history starting later than the battles is said in the sentence', () => {
  const r = go('fin', { points: PTS.slice(2).concat({ t: '2026-12-31T06:00:00Z', p: { A: { tr: 1400 } } }) }); assert.match(nb(B.cards(r).find((c) => c.k === 'trophies').txt), /depuis le 20 décembre/);
});
test('the last 25 battles complete the archive without duplicates', () => {
  const rec = [{ time: ALL[0].t, brawler: 'X' }, { time: at('2026-12-31T10:00:00Z'), brawler: 'BO', type: 'ranked', result: 'win' }]; assert.equal(B.merge(ALL, [{ tag: 'A', recent: { list: rec } }]).length, ALL.length + 1); assert.equal(B.merge([], null).length, 0);
});
