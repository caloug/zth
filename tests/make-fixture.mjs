// Builds a realistic site fixture (data/history/battles/winrate JSON) by running the real pipeline against the fake API.
// Usage: node tests/make-fixture.mjs <outdir>
// Creates invented but realistic data so the site can be tested.
import { fakeApi, runUpdate } from './helpers.mjs';
import { cp, mkdir } from 'node:fs/promises';
const out = process.argv[2]; if (!out) { console.error('usage: make-fixture.mjs <outdir>'); process.exit(2); }
const api = await fakeApi();
const now = Date.parse('2026-11-26T12:00:00Z');
const old = []; const ty = ['soloRanked', 'ranked', 'teamRanked'];
for (let i = 0; i < 160; i++) for (const g of ['AAA111', 'BBB222']) { const t = new Date(now - (i * 5.5 + (g === 'BBB222' ? 1 : 0)) * 3600e3).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z/, '.000Z'); old.push({ g, t, m: 'gemGrab', mi: 1, mp: 'Mine' + (i % 4), id: 100 + (i % 4), ty: ty[i % 3], r: i % 3 === 0 ? 'loss' : 'win', k: null, tc: ty[i % 3] === 'ranked' ? (i % 3 === 0 ? -8 : 8) : null, b: 'SHELLY', bi: 1 }); }
// a few maps with < 10 games: their row shows the longer « tendance provisoire » text
for (const g of ['AAA111', 'BBB222']) for (let i = 0; i < 4; i++) { const t = new Date(now - (3 + i * 7) * 3600e3).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z/, '.000Z').replace('00.000Z', '30.000Z'); old.push({ g, t, m: 'brawlBall', mi: 2, mp: 'Rare Field', id: 200, ty: 'soloRanked', r: i ? 'win' : 'loss', k: null, tc: null, b: 'LARRY & LAWRIE', bi: 2 }); }
const r = await runUpdate({ api: api.url, players: ['AAA111', 'BBB222'], prevBattles: { battles: old }, env: { ZTH_NOW: new Date(now).toISOString() } });
api.close(); if (r.code !== 0) { console.error(r.err); process.exit(1); }
await mkdir(out, { recursive: true });
for (const f of ['data.json', 'history.json', 'battles.json', 'winrate.json']) await cp(`${r.dir}/site/${f}`, `${out}/${f}`);
console.log('fixture written to', out);
