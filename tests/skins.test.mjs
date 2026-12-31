import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
const module = { exports: {} }; new Function('module', readFileSync(join(ROOT, 'site/assets/js/skins.js'), 'utf8'))(module); const K = module.exports;
const REAL = JSON.parse(readFileSync(join(ROOT, 'site/skins.json'), 'utf8'));
const D = (asOf = '2026-12-28', o = {}) => ({ asOf, groups: [{ k: 'rare', label: 'Rare', price: 29, skins: [['A', o.A ?? 1], ['B', o.B ?? 0]] }, { k: 'epic', label: 'Épique', price: 149, skins: [['C', o.C ?? 0], ['D', o.D ?? 1]] }, { k: 'hyper', label: 'Hypercharge', price: 0, skins: [['E', 0]] }] });
const price = (g) => g.price, c = (n, o, d = '2026-12-30') => ({ n, o, d });

test('marking a skin stores only the difference; going back to the recorded state removes it', () => {
  let l = K.mark(D(), [], 'B', 1, '2026-12-30'); assert.deepEqual(l, [c('B', 1)]);
  l = K.mark(D(), l, 'A', 0, '2026-12-30'); assert.equal(l.length, 2); assert.deepEqual(K.mark(D(), l, 'B', 0, '2026-12-30'), [c('A', 0)]);
  assert.deepEqual(K.mark(D(), [], 'A', 1, '2026-12-30'), []); assert.deepEqual(K.mark(D(), [], 'nope', 1, '2026-12-30'), []);
});
test('totals follow the changes', () => {
  const t = (l) => { const x = K.totals(D(), K.ownedMap(D(), l), price); return [x.have, x.n, x.val, x.miss]; };
  assert.deepEqual(t([]), [2, 5, 178, 178]); assert.deepEqual(t([c('C', 1)]), [3, 5, 327, 29]); assert.deepEqual(t([c('A', 0)]), [1, 5, 149, 207]);
});
test('same recording: changes stay; junk in storage is ignored', () => {
  const r = K.reconcile({ asOf: '2026-12-28', changes: [c('B', 1), null, { n: 3 }, c('C', 5), c('C', 1, 'x')] }, D()); assert.deepEqual([r.changes, r.taken, r.dropped], [[c('B', 1)], [], []]);
  for (const s of [null, 'x', 4, {}, { changes: {} }]) assert.deepEqual(K.reconcile(s, D()).changes, []);
});
test('newer recording: it takes the changes it contains, wins over older ones, keeps those made after it', () => {
  const s = { asOf: '2026-12-28', changes: [c('B', 1), c('C', 1), c('A', 0, '2027-01-05'), c('Gone', 1)] }, r = K.reconcile(s, D('2027-01-02', { B: 1 }));
  assert.deepEqual([r.asOf, r.taken, r.dropped, r.changes], ['2027-01-02', ['B'], ['C', 'Gone'], [c('A', 0, '2027-01-05')]]);
});
test('an older offline copy never throws changes away nor rewinds the date', () => {
  const r = K.reconcile({ asOf: '2027-01-02', changes: [c('B', 1), c('A', 1)] }, D()); assert.deepEqual([r.asOf, r.changes.length, r.taken.length, r.dropped.length], ['2027-01-02', 2, 0, 0]);
});
test('the text to send lists names, rarity and dates', () => {
  assert.equal(K.report(D(), [c('B', 1), c('A', 0), c('C', 1)], '2026-12-31'), 'Skins de C.A : changements du 31.12.2026\nÀ reporter dans skins.json (relevé du 28.12.2026)\n\nAjoutés, je les ai (2) :\n+ B (Rare)\n+ C (Épique)\n\nRetirés, je ne les ai pas (1) :\n- A (Rare)');
});
test('brawler from the skin name: whole words, longest first, never a guess', () => {
  const m = K.matcher(['BO', 'BIBI', 'LARRY & LAWRIE', 'EL PRIMO', '8-BIT', 'MR. P', 'R-T', 'ROSA', 'DOUG', 'DRACO', 'SHADE', 'MANDY', 'JAE-YONG', 'LAWRIE', 'STARR NOVA', 'NOVA']);
  const w = { 'Bo Peep Bibi': 'BIBI', 'Warrior Bo': 'BO', 'Dark Angel Larry & Lawrie': 'LARRY & LAWRIE', 'All Might: El Primo': 'EL PRIMO', '8-Bit Classic': '8-BIT', 'Gym Rat Mr. P': 'MR. P', 'Patrol R-T': 'R-T', 'Draco Doug': 'DOUG', 'Mecha Shade Mandy': 'MANDY', 'Nano Jae-Yong': 'JAE-YONG', 'Gingerbread Starr Nova': 'STARR NOVA', Sunflowerosa: null, Bonnie: null, 'V8-Bit': null, 'Fortune Teller P': null, 'Draco Doug Club': null };
  for (const [s, b] of Object.entries(w)) assert.equal(m(s), b, s);
  assert.equal(K.matcher([])('Classic Shelly'), null);
});
test('groups by brawler: alphabetical, progress, unmatched ones last', () => {
  const X = { groups: [{ k: 'r', skins: [['Dark Bo', 1], ['Zombrock', 0], ['Big Bo', 0], ['Ash Boy', 1]] }] }, own = K.ownedMap(X, []), g = K.byBrawler(K.items(X), K.matcher(['BO', 'ASH']), own);
  assert.deepEqual(g.map((x) => [x.b, x.have, x.n]), [['ASH', 1, 1], ['BO', 1, 2], [null, 0, 1]]);
});
test('wishlist: missing skins only, cheapest first, no price last and not counted', () => {
  const w = K.wishlist(D(), K.ownedMap(D(), []), new Set(['E', 'C', 'B', 'A', 'zz']), price); assert.deepEqual([w.list.map((x) => x.n), w.sum, w.free], [['B', 'C', 'E'], 178, 1]);
  assert.deepEqual(K.wishlist(D(), K.ownedMap(D(), [c('B', 1)]), new Set(['B']), price).list, []);
});
test('real file: skin names are unique (they are the key of every change)', () => { const n = K.items(REAL).map((x) => x.n); assert.equal(new Set(n).size, n.length); });
