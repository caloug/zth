import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const V = createRequire(import.meta.url)('../site/assets/js/vitrine.js');
test('every model has a name, a Sketchfab id and an author, no id twice', () => {
  const ids = []; assert.ok(V.names.length >= 111);
  for (const n of V.names) { const m = V.models(n); assert.ok(m.length, n); for (const x of m) { assert.ok(x.label && x.by, n); assert.match(x.uid, /^[0-9a-f]{32}$/, n); ids.push(x.uid); } assert.equal(new Set(m.map((x) => x.label)).size, m.length, n); }
  assert.equal(new Set(ids).size, ids.length);
});
test('names as the game writes them find their model', () => {
  for (const n of ['EL PRIMO', 'MR. P', '8-BIT', 'R-T', 'JAE-YONG', 'LARRY & LAWRIE', 'STARR NOVA', 'THUNDER FROGS']) assert.ok(V.models(n).length, n);
  assert.deepEqual(V.models('NOUVEAU'), []); assert.deepEqual(V.models(null), []);
});
test('the viewer turns by itself unless animations are off', () => { assert.match(V.src('a', false), /autospin/); assert.doesNotMatch(V.src('a', true), /autospin/); });
