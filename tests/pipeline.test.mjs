// Checks update.mjs when things go wrong: API errors, timeouts, bad answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeApi, runUpdate, profile, battle } from './helpers.mjs';

const prevPlayer = (tag, extra = {}) => ({ ...profile(tag, 'OLD_' + tag, 777), tag, name: 'OLD_' + tag, trophies: 777, brawlers: [], progress: {}, fetchedAt: '2026-11-20T10:00:00.000Z',
  currentStreak: 3, lastBattle: '20261120T090000.000Z', recent: { battles: 5, decided: 5, wins: 4, winRate: 80, trophyChange: 12, modes: [], brawlers: [], list: [] }, ...extra });
const prevData = { updatedAt: '2026-11-20T10:00:00.000Z', players: [prevPlayer('AAA111'), prevPlayer('BBB222')] };

test('1. every request succeeds: all players refreshed, nothing stale', async () => {
  const api = await fakeApi(); const r = await runUpdate({ api: api.url, prevData }); api.close();
  assert.equal(r.code, 0, r.err); assert.equal(r.data.players.length, 2);
  assert.ok(r.data.players.every((p) => !p.stale && p.fetchedAt && p.name.startsWith('P_')));
  assert.deepEqual(r.data.failed, []); assert.equal(r.data.partial, undefined);
});

test('2a. a profile request fails: last known profile is kept, flagged stale, failure recorded', async () => {
  const api = await fakeApi((p) => p === '/players/#BBB222' ? { status: 500, body: 'boom' } : null); const r = await runUpdate({ api: api.url, prevData }); api.close();
  assert.equal(r.code, 0, r.err); assert.equal(r.data.players.length, 2, 'player must not disappear');
  const b = r.data.players.find((p) => p.tag === 'BBB222'), a = r.data.players.find((p) => p.tag === 'AAA111');
  assert.equal(b.stale, true); assert.equal(b.name, 'OLD_BBB222'); assert.equal(b.staleSince, '2026-11-20T10:00:00.000Z'); assert.match(b.staleReason, /500/);
  assert.equal(a.stale, undefined); assert.deepEqual(r.data.failed, ['BBB222']); assert.equal(r.data.failures[0].tag, 'BBB222'); assert.equal(r.data.partial, true);
});

test('2b. a profile fails and no previous profile exists: the run fails instead of dropping the player', async () => {
  const api = await fakeApi((p) => p === '/players/#BBB222' ? { status: 500, body: 'boom' } : null); const r = await runUpdate({ api: api.url }); api.close();
  assert.equal(r.code, 1); assert.match(r.err, /Unsafe to publish/); assert.equal(r.data, null);
});

test('2c. nobody can be refreshed: the run fails (never republishes old copies as fresh)', async () => {
  const api = await fakeApi((p) => p.startsWith('/players') ? { status: 500, body: 'x' } : null); const r = await runUpdate({ api: api.url, prevData }); api.close();
  assert.equal(r.code, 1); assert.equal(r.data, null);
});

test('3. a battle-log request fails: previous recent battles are kept and flagged', async () => {
  const api = await fakeApi((p) => p === '/players/#AAA111/battlelog' ? { status: 503, body: 'x' } : null); const r = await runUpdate({ api: api.url, prevData }); api.close();
  assert.equal(r.code, 0, r.err); const a = r.data.players.find((p) => p.tag === 'AAA111');
  assert.equal(a.incomplete, true); assert.ok(a.recentStale); assert.equal(a.recent.winRate, 80); assert.equal(a.currentStreak, 3); assert.equal(a.lastBattle, '20261120T090000.000Z');
  const b = r.data.players.find((p) => p.tag === 'BBB222'); assert.equal(b.incomplete, undefined); assert.equal(b.recent.battles, 1);
});

test('3b. a battle-log fails, no previous data: flagged incomplete, never a fake clean record', async () => {
  const api = await fakeApi((p) => p === '/players/#AAA111/battlelog' ? { status: 500, body: 'x' } : null); const r = await runUpdate({ api: api.url }); api.close();
  assert.equal(r.code, 0, r.err); const a = r.data.players.find((p) => p.tag === 'AAA111'); assert.equal(a.incomplete, true); assert.equal(a.recentStale, undefined);
});

test('3c. a battle-log failure does not erase the saved battle archive', async () => {
  const old = [{ g: 'AAA111', t: '20261125T100000.000Z', m: 'gemGrab', mp: 'Mine', id: 1, ty: 'ranked', r: 'win', b: 'SHELLY', bi: 1 }];
  const api = await fakeApi((p) => p.endsWith('/battlelog') ? { status: 500, body: 'x' } : null);
  const r = await runUpdate({ api: api.url, prevData, prevBattles: { battles: old }, env: { ZTH_NOW: '2026-11-26T12:00:00Z' } }); api.close();
  assert.equal(r.code, 0, r.err); assert.equal(r.battles.battles.length, 1);
});

test('4a. HTTP 429 with Retry-After is honoured, then succeeds', async () => {
  const api = await fakeApi((p, n) => p === '/players/#AAA111' && n === 1 ? { status: 429, body: 'slow down', headers: { 'retry-after': '0' } } : null); const r = await runUpdate({ api: api.url }); api.close();
  assert.equal(r.code, 0, r.err); assert.equal(api.hits.filter((h) => h === '/players/#AAA111').length, 2);
});

test('4b. HTTP 429 with a huge Retry-After gives up immediately (no endless waiting)', async () => {
  const api = await fakeApi((p) => p === '/players/#AAA111' ? { status: 429, body: 'x', headers: { 'retry-after': '3600' } } : null); const r = await runUpdate({ api: api.url, prevData }); api.close();
  assert.equal(api.hits.filter((h) => h === '/players/#AAA111').length, 1); assert.match(r.data.players.find((p) => p.tag === 'AAA111').staleReason, /Retry-After/);
});

test('5. HTTP 500 is retried a limited number of times then reported', async () => {
  const api = await fakeApi((p) => p === '/players/#AAA111' ? { status: 500, body: 'x' } : null); const r = await runUpdate({ api: api.url, prevData, env: { BS_MAX_ATTEMPTS: '3' } }); api.close();
  assert.equal(api.hits.filter((h) => h === '/players/#AAA111').length, 3); assert.equal(r.data.players.find((p) => p.tag === 'AAA111').stale, true);
});

test('6. a network exception (connection reset) is retried', async () => {
  const api = await fakeApi((p, n) => p === '/players/#AAA111' && n === 1 ? { destroy: true } : null); const r = await runUpdate({ api: api.url }); api.close();
  assert.equal(r.code, 0, r.err); assert.equal(api.hits.filter((h) => h === '/players/#AAA111').length, 2);
});

test('6b. a request that hangs times out instead of blocking forever', async () => {
  const api = await fakeApi((p) => p === '/players/#AAA111' ? { status: 200, body: '{}', delay: 1500 } : null);
  const t0 = Date.now(); const r = await runUpdate({ api: api.url, prevData, env: { BS_TIMEOUT_MS: '100', BS_MAX_ATTEMPTS: '2' } }); api.close();
  assert.ok(Date.now() - t0 < 8000); assert.match(r.data.players.find((p) => p.tag === 'AAA111').staleReason, /timeout/);
});

test('7. an invalid JSON answer is an error, not data', async () => {
  const api = await fakeApi((p) => p === '/players/#AAA111' ? { status: 200, body: '<html>nope' } : null); const r = await runUpdate({ api: api.url, prevData, env: { BS_MAX_ATTEMPTS: '2' } }); api.close();
  assert.equal(r.data.players.find((p) => p.tag === 'AAA111').stale, true);
});

test('8. 403 and 404 are permanent: one request, no retries, no key in the logs', async () => {
  for (const status of [403, 404]) {
    const api = await fakeApi((p) => p === '/players/#AAA111' ? { status, body: 'no' } : null); const r = await runUpdate({ api: api.url, prevData }); api.close();
    assert.equal(api.hits.filter((h) => h === '/players/#AAA111').length, 1, 'status ' + status); assert.ok(!(r.out + r.err).includes('test-key-not-secret'));
  }
});

test('9. a failed refresh never changes the published data files (no output on failure)', async () => {
  const api = await fakeApi((p) => p.startsWith('/brawlers') ? { status: 500, body: 'x' } : null); const r = await runUpdate({ api: api.url, prevData, env: { BS_MAX_ATTEMPTS: '2' } }); api.close();
  assert.equal(r.code, 1); assert.equal(r.data, null); assert.equal(r.history, null);
});

test('15/14. Swiss days and hours around midnight and both DST changes, whatever the process timezone', async () => {
  const mk = (t) => ({ g: 'AAA111', t, m: 'gemGrab', mp: 'Mine', id: 1, ty: 'soloRanked', r: 'win', b: 'SHELLY', bi: 1 });
  const autumn = ['20261024T223000.000Z', '20261025T003000.000Z', '20261025T013000.000Z', '20261025T225900.000Z', '20261025T230000.000Z'].map(mk);
  for (const tz of ['Europe/Zurich', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
    const api = await fakeApi(); const r = await runUpdate({ api: api.url, players: ['AAA111'], prevBattles: { battles: autumn }, env: { TZ: tz, ZTH_NOW: '2026-10-26T12:00:00Z', BS_MOCK_DIR: '' } }); api.close();
    assert.equal(r.code, 0, r.err); const p = r.data.players[0];
    const day = Object.fromEntries(p.wrLog.day.map((d) => [d.k, d.rw]));
    assert.equal(day['2026-10-25'] , 4, tz + ' ' + JSON.stringify(day)); assert.equal(day['2026-10-26'], 1, tz);
    assert.equal(p.playHours[0], 2, tz + ' hour 0 (00:30 CEST and 00:00 CET)'); assert.equal(p.playHours[2], 2, tz + ' hour 2 twice (02:30 CEST and 02:30 CET)'); assert.equal(p.playHours[23], 1, tz);
  }
  const spring = ['20260328T233000.000Z', '20260329T003000.000Z', '20260329T013000.000Z'].map(mk);
  const api = await fakeApi((p) => p.endsWith('/battlelog') ? { status: 200, body: '{"items":[]}' } : null); const r = await runUpdate({ api: api.url, players: ['AAA111'], prevBattles: { battles: spring }, env: { TZ: 'Asia/Tokyo', ZTH_NOW: '2026-03-30T12:00:00Z' } }); api.close();
  const p = r.data.players[0]; assert.equal(p.playHours[0], 1); assert.equal(p.playHours[1], 1); assert.equal(p.playHours[3], 1); assert.equal(p.playHours[2], 0, 'hour 02 does not exist on the spring change');
  assert.equal(p.week.days, 1, 'week day count uses Zurich days');
});

test('removing a secondary account un-merges its trophies and recent battles', async () => {
  const api = await fakeApi();
  const prev = { ...prevData, players: [prevPlayer('AAA111', { alts: [{ tag: 'ALT999', trophies: 300 }] }), prevPlayer('BBB222')] };
  const at = (h) => new Date(Date.now() - h * 3600e3).toISOString();
  const prevHistory = { points: [{ t: at(3), p: { AAA111: { tr: 1300, m: 1 }, BBB222: { tr: 1000 } } }] };
  const prevBattles = { battles: [{ g: 'AAA111', t: '20261126T200837.000Z', r: 'win' }, { g: 'AAA111', t: at(5), r: 'win' }] };
  const r = await runUpdate({ api: api.url, prevData: prev, prevHistory, prevBattles, env: { ZTH_NOW: at(0) } }); api.close();
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.history.points[0].p.AAA111, { tr: 1000 });
  assert.equal(r.data.players[0].alts, undefined);
  assert.ok(api.hits.includes('/players/#ALT999/battlelog'));
});
