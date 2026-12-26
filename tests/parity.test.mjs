// La version Rust doit produire les mêmes fichiers que l'ancienne version Node, sur les mêmes données.
// Ignoré si UPDATER_BIN n'est pas défini.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fakeApi, runUpdate } from './helpers.mjs';

const BIN = process.env.UPDATER_BIN;
const NOW = Date.now();
const stamp = (h) => new Date(NOW - h * 3600e3).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z/, '.000Z');
const iso = (h) => new Date(NOW - h * 3600e3).toISOString();

// pseudo-hasard reproductible
let seed = 7; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
const BRAWLERS = Array.from({ length: 30 }, (_, i) => ({ id: 16000000 + i, name: 'B' + i, starPowers: [{ id: 2000 + i * 2, name: 'SP' + i }, { id: 2001 + i * 2, name: 'SQ' + i }], gadgets: [{ id: 5000 + i, name: 'G' + i }] }));
const TAGS = ['AAA111', 'BBB222', 'CCC333', 'DDD444'];
function profile(tag) {
  const k = tag.charCodeAt(0);
  const brawlers = BRAWLERS.filter((_, i) => (i + k) % 5).map((b, i) => ({ id: b.id, name: b.name, power: 1 + ((i + k) % 11), rank: (i + k) % 3 ? 20 + i : undefined, trophies: 700 + ((i * 97 + k * 13) % 900), highestTrophies: 1700,
    prestigeLevel: i % 3, currentWinStreak: i % 4, maxWinStreak: (i * 7 + k) % 9, starPowers: b.starPowers.slice(0, i % 3), gadgets: i % 2 ? b.gadgets : [], gears: i % 4 ? [] : [{ id: 1 }], hyperCharges: [] }));
  return { tag: '#' + tag, name: 'P_' + tag, nameColor: '0xffff8afb', icon: { id: 28000000 + k }, club: { tag: '#CLUB1', name: 'ZTH' }, trophies: 20000 + k, highestTrophies: 30000, expLevel: k, expPoints: 1000 * k,
    '3vs3Victories': 100 + k, soloVictories: k, duoVictories: 2 * k, totalPrestigeLevel: 3, fameTierName: '', rankedRank: 7, rankedElo: 3000 + k, highestAllTimeRankedRank: 12, highestAllTimeRankedElo: 4000, brawlers };
}
const other = (n) => ({ tag: '#STRANGER' + n, name: 'Stranger ' + n, brawler: { id: 16000010 + n, name: 'X' + n } });
function battles(tag) {
  return Array.from({ length: 25 }, (_, n) => {
    const b = BRAWLERS[rnd(6)], map = rnd(4), me = { tag: '#' + tag, name: 'x', brawler: { id: b.id, name: b.name } }, kind = rnd(3);
    const event = { id: rnd(10) ? 100 + map : 0, mode: ['gemGrab', 'brawlBall', 'soloShowdown', 'duoShowdown'][map], map: 'Map' + map, modeId: map };
    const battle = map >= 2 ? { mode: event.mode, type: ['ranked', 'soloRanked', 'friendly'][kind], rank: 1 + rnd(8), trophyChange: rnd(17) - 8, players: [me] }
      : { mode: event.mode, type: ['ranked', 'soloRanked', 'teamRanked'][kind], result: ['victory', 'defeat', 'draw', 'victory'][rnd(4)], trophyChange: kind ? undefined : rnd(17) - 8, teams: [[rnd(3) ? other(0) : me, me, other(1)].filter((p, i, l) => l.indexOf(p) === i).slice(0, 3), [other(2), other(3), rnd(5) ? other(4) : { tag: '#NOID', name: 'x' }]] };
    return { battleTime: stamp(n * (2 + rnd(9)) + rnd(5) + 0.1), event, battle };
  });
}
function answers() {
  seed = 7;
  const map = new Map([['/brawlers?limit=200', { items: BRAWLERS }]]);
  for (const t of [...TAGS, 'ALT999', 'OLD888']) { map.set(`/players/#${t}`, profile(t)); map.set(`/players/#${t}/battlelog`, { items: battles(t) }); }
  map.set('/clubs/#CLUB1', { name: 'ZTH', badgeId: 8000000, type: 'open', trophies: 1, requiredTrophies: 0, members: [{ tag: '#AAA111', name: 'a', role: 'president', trophies: 5, nameColor: '0xffffffff', icon: { id: 1 } }, { tag: '#ZZZ', name: 'z', role: 'member', trophies: 900 }] });
  map.set('/events/rotation', [{ startTime: stamp(2), endTime: stamp(-2), slotId: 1, event: { id: 100, mode: 'gemGrab', map: 'Map0' } }]);
  for (const l of ['CH', 'global']) map.set(`/rankings/${l}/players?limit=200`, { items: [{ tag: '#QQQ', name: 'top', trophies: 99, rank: 1 }, { tag: '#BBB222', name: 'b', trophies: 50, rank: 2 }] });
  for (const b of BRAWLERS) map.set(`/rankings/CH/brawlers/${b.id}?limit=200`, { items: [{ tag: '#CCC333', rank: 1 + (b.id % 5), trophies: 1500 }, { tag: '#YYY', rank: 9, trophies: 900 }] });
  return map;
}
const prevPlayer = (tag, extra) => ({ tag, name: 'OLD_' + tag, trophies: 100, brawlers: [], progress: {}, fetchedAt: iso(30), currentStreak: -2, lastBattle: stamp(31), ranked: { rankedRank: 4 }, recent: { battles: 0, list: [], modes: [] }, ...extra });
function inputs() {
  seed = 99;
  const stored = [];
  for (let i = 0; i < 600; i++) { const b = BRAWLERS[rnd(5)], m = rnd(4); stored.push({ g: TAGS[rnd(4)], t: stamp(30 + i * 3 + rnd(3)), m: 'gemGrab', mi: m, mp: 'Map' + m, id: 100 + m, ty: ['ranked', 'soloRanked'][rnd(2)], r: ['win', 'loss', 'draw'][rnd(3)], k: null, tc: rnd(2) ? 8 : null, b: b.name, bi: b.id }); }
  const points = [500 * 24, 90 * 24, 20 * 24, 72, 30, 3].map((h) => ({ t: iso(h), p: Object.fromEntries(TAGS.map((t) => [t, { tr: 19000, elo: h > 100 ? null : 2900 }])) }));
  return {
    prevData: { players: [prevPlayer('AAA111', { alts: [{ tag: 'OLD888', trophies: 50 }] }), prevPlayer('BBB222'), prevPlayer('CCC333'), prevPlayer('DDD444')] },
    prevBattles: { battles: stored }, prevHistory: { points },
  };
}

// L'heure du run change d'une exécution à l'autre : on l'efface avant de comparer.
const strip = (o, run) => JSON.parse(JSON.stringify(o, (k, v) => (k === 'updatedAt' || k === 'fetchedAt' || (k === 't' && v === run) ? undefined : v)));

async function both(override, extraEnv = {}) {
  const map = answers();
  const api = await fakeApi((p, n) => override?.(p, n) || (map.has(p) ? { status: 200, body: JSON.stringify(map.get(p)) } : { status: 404, body: '{}' }));
  const sent = [];
  const hook = http.createServer((req, res) => { let b = ''; req.on('data', (d) => b += d); req.on('end', () => { sent.push(JSON.parse(b)); res.end('ok'); }); });
  await new Promise((ok) => hook.listen(0, '127.0.0.1', ok));
  const results = [];
  for (const bin of ['', BIN]) {
    sent.length = 0;
    const inp = inputs();
    const dirState = join((await import('node:os')).tmpdir(), `zth-state-${process.pid}-${results.length}.json`);
    await writeFile(dirState, JSON.stringify({ players: Object.fromEntries(TAGS.map((t) => [t, { rank: 4, mile: 15000 }])), dailyDay: '2000-01-01', weeklyDay: '2000-01-01' }));
    const r = await runUpdate({ api: api.url, players: TAGS, ...inp, env: { UPDATER_BIN: bin, ZTH_NOW: new Date(NOW).toISOString(), NOTIFY_STATE_FILE: dirState, NOTIFY_STATE_OUT: dirState, DISCORD_WEBHOOK: `http://127.0.0.1:${hook.address().port}/`, ...extraEnv } });
    assert.equal(r.code, 0, r.err);
    const wr = JSON.parse(await readFile(join(r.dir, 'site/winrate.json'), 'utf8'));
    const run = r.data.updatedAt;
    results.push({ data: strip(r.data, run), battles: strip(r.battles, run), history: strip(r.history, run), winrate: strip(wr, run), messages: [...sent], state: strip(JSON.parse(await readFile(dirState, 'utf8')), run) });
  }
  api.close(); hook.close();
  return results;
}
const same = ([node, rust]) => { for (const k of Object.keys(node)) assert.deepStrictEqual(rust[k], node[k], k); };

test('parité : run complet (combats, clubs, classements, défusion, historique, notifications)', { skip: !BIN }, async () => {
  const r = await both((p) => p === '/players/#AAA111' ? null : null, { BOT_CONFIG_URL: '' });
  same(r);
  const full = r[1].battles.battles.filter((b) => b.e); assert.ok(full.length > 5, 'des équipes complètes doivent être enregistrées'); assert.ok(full.every((b) => b.a.length === 2 && b.e.length === 3));
  assert.ok(!JSON.stringify(r[1].battles).includes('STRANGER') && !JSON.stringify(r[1].data).includes('Stranger'), 'aucun nom ni tag d\'inconnu');
  assert.ok(r[0].messages.length > 0, 'des messages Discord doivent être comparés');
  assert.ok(r[0].data.players[2].chBrawlers.length > 0);
});

test('parité : profil en panne, combats en panne, classement absent', { skip: !BIN }, async () => {
  same(await both((p) => p === '/players/#BBB222' || p === '/players/#DDD444/battlelog' || p.startsWith('/rankings/CH/players') ? { status: 500, body: 'boom' } : null, { BS_MAX_ATTEMPTS: '2' }));
});
