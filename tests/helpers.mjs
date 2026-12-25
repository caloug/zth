// Test helpers: a local fake Brawl Stars API + a runner for scripts/update.mjs (no real network, no secrets).
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, readFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export const ROOT = resolve(new URL('..', import.meta.url).pathname);
export const profile = (tag, name, tr = 1000) => ({ tag: '#' + tag, name, trophies: tr, highestTrophies: tr + 200, expLevel: 10, brawlers: [{ id: 1, name: 'SHELLY', power: 11, rank: 20, trophies: 500, highestTrophies: 600, starPowers: [], gadgets: [], gears: [] }] });
export const battle = (tag, time = '20261126T200837.000Z') => ({ battleTime: time, event: { id: 1, mode: 'gemGrab', map: 'Mine' }, battle: { mode: 'gemGrab', type: 'ranked', result: 'victory', trophyChange: 8, teams: [[{ tag: '#' + tag, name: 'x', brawler: { id: 1, name: 'SHELLY' } }], []] } });

// handler(req, n) -> { status, body, headers, delay, destroy } ; default = healthy API
export async function fakeApi(override) {
  const hits = [];
  const srv = http.createServer((req, res) => {
    const path = decodeURIComponent(req.url).replace(/^\/v1/, '');
    hits.push(path);
    const n = hits.filter((h) => h === path).length;
    let r = override && override(path, n);
    if (!r) {
      let body;
      const m = path.match(/^\/players\/#([A-Z0-9]+)(\/battlelog)?$/);
      if (path.startsWith('/brawlers')) body = { items: [{ id: 1, name: 'SHELLY', starPowers: [], gadgets: [] }] };
      else if (m && m[2]) body = { items: [battle(m[1])] };
      else if (m) body = { ...profile(m[1], 'P_' + m[1]), ...(m[1] === 'BBB222' ? { icon: { id: 28000001 } } : {}) };
      else { r = { status: 404, body: '{"reason":"notFound"}' }; }
      if (!r) r = { status: 200, body: JSON.stringify(body) };
    }
    const go = () => {
      if (r.destroy) return req.socket.destroy();
      res.writeHead(r.status, { 'content-type': 'application/json', ...(r.headers || {}) }); res.end(r.body ?? '');
    };
    r.delay ? setTimeout(go, r.delay) : go();
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${srv.address().port}/v1`, hits, close: () => srv.close() };
}

// Runs scripts/update.mjs in a temp dir with the given players and previous files.
export async function runUpdate({ api, players = ['AAA111', 'BBB222'], prevData, prevBattles, prevHistory, env = {} }) {
  const dir = await mkdtemp(join(tmpdir(), 'zth-'));
  await mkdir(join(dir, 'site'));
  await writeFile(join(dir, 'players.json'), JSON.stringify({ players }));
  const files = {};
  const put = async (name, obj) => { if (obj === undefined) return; const f = join(dir, name); await writeFile(f, typeof obj === 'string' ? obj : JSON.stringify(obj)); files[name] = f; };
  await put('prev-data.json', prevData); await put('prev-battles.json', prevBattles); await put('prev-history.json', prevHistory); await put('prev-wr.json', { points: [] });
  const e = { ...process.env, BS_API_KEY: 'test-key-not-secret', BS_API_BASE: api, OUT_FILE: join(dir, 'site/data.json'), BS_BACKOFF_MS: '1', STORE_BACKOFF_MS: '1', BS_TIMEOUT_MS: '2000',
    DATA_FILE: files['prev-data.json'] || join(dir, 'none1'), BATTLES_FILE: files['prev-battles.json'] || join(dir, 'none2'), HISTORY_FILE: files['prev-history.json'] || join(dir, 'none3'), WINRATE_FILE: files['prev-wr.json'],
    DISCORD_WEBHOOK: '', BOT_CONFIG_URL: '', ...env };
  // UPDATER_BIN = le binaire Rust ; sinon l'ancienne version Node
  const bin = e.UPDATER_BIN && resolve(ROOT, e.UPDATER_BIN);
  const child = bin ? spawn(bin, [], { cwd: dir, env: e }) : spawn(process.execPath, [join(ROOT, 'scripts/update.mjs')], { cwd: dir, env: e });
  let out = '', err = ''; child.stdout.on('data', (d) => out += d); child.stderr.on('data', (d) => err += d);
  const code = await new Promise((ok) => child.on('close', ok));
  const read = async (f) => { try { return JSON.parse(await readFile(join(dir, 'site', f), 'utf8')); } catch (_) { return null; } };
  return { code, out, err, dir, data: await read('data.json'), battles: await read('battles.json'), history: await read('history.json') };
}
