import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';

const read = (f) => readFile(join(ROOT, f), 'utf8');

test('16. service-worker BUILD equals the BUILD shown by the app (a deployment can always replace old files)', async () => {
  const sw = (await read('site/sw.js')).match(/const BUILD = '([^']+)'/)[1], app = (await read('site/assets/js/app.js')).match(/const BUILD = '([^']+)'/)[1];
  assert.equal(sw, app);
});

test('every file the service worker precaches exists (a missing one would break installation)', async () => {
  const sw = await read('site/sw.js'); const list = sw.match(/const SHELL = \[([\s\S]*?)\];/)[1].match(/'([^']+)'/g).map((x) => x.slice(1, -1));
  for (const f of list) { if (f === './') continue; await access(join(ROOT, 'site', f)); }
});

test('every stylesheet/script linked from index.html is precached', async () => {
  const html = await read('site/index.html'), sw = await read('site/sw.js');
  for (const m of html.matchAll(/(?:href|src)="(assets\/[^"]+)"/g)) assert.ok(sw.includes('./' + m[1]), m[1] + ' missing from SHELL');
});

test('the workflow no longer uses Node 20 actions', async () => {
  const y = await read('.github/workflows/update.yml');
  assert.ok(!/@v4\b|@v3\b/.test(y.replace(/deploy-pages@v4|upload-pages-artifact@v4/g, '')), 'old action version left'); assert.match(y, /node-version: 22/);
  assert.match(y, /cancel-in-progress: false/); const fetchAt = y.search(/run: updater\/target\/release\/zth-updater\n/), checkAt = y.indexOf('zth-updater validate site');
  assert.ok(fetchAt > 0 && checkAt > fetchAt && checkAt < y.indexOf('upload-pages-artifact'));
});

const validate = async (files) => {
  const dir = await mkdtemp(join(tmpdir(), 'zth-v-'));
  for (const [k, v] of Object.entries(files)) await writeFile(join(dir, k), typeof v === 'string' ? v : JSON.stringify(v));
  const bin = process.env.UPDATER_BIN;
  return bin ? spawnSync(join(ROOT, bin), ['validate', dir], { encoding: 'utf8' }) : spawnSync(process.execPath, [join(ROOT, 'scripts/validate.mjs'), dir], { encoding: 'utf8' });
};
const goodPlayer = { tag: 'A', name: 'A', trophies: 1, brawlers: [], progress: {}, recent: { list: [], modes: [] } };
const good = () => ({ 'data.json': { updatedAt: '2026-11-01T00:00:00Z', players: [goodPlayer] }, 'history.json': { updatedAt: '2026-11-01T00:00:00Z', points: [{ t: '2026-11-01T00:00:00Z', p: {} }] }, 'battles.json': { battles: [] }, 'winrate.json': { points: [] } });

test('7/8/9. validate.mjs accepts good files and rejects missing, malformed or incomplete JSON', async () => {
  assert.equal((await validate(good())).status, 0);
  const missing = good(); delete missing['data.json']; assert.equal((await validate(missing)).status, 1);
  assert.equal((await validate({ ...good(), 'data.json': '{"players": [' })).status, 1);
  assert.equal((await validate({ ...good(), 'data.json': { updatedAt: 'nope', players: [goodPlayer] } })).status, 1);
  assert.equal((await validate({ ...good(), 'data.json': { updatedAt: '2026-11-01T00:00:00Z', players: [{ tag: 'A', name: 'A' }] } })).status, 1);
  assert.equal((await validate({ ...good(), 'data.json': { updatedAt: '2026-11-01T00:00:00Z', players: [] } })).status, 1);
  assert.equal((await validate({ ...good(), 'battles.json': { battles: 'x' } })).status, 1);
});
