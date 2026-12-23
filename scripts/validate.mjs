// Validates the generated JSON files before they are published. Exit 1 = do not deploy.
// Usage: node scripts/validate.mjs [dir]   (default: site)
import { readFile } from 'node:fs/promises';
// Last check before publishing: if a file is missing or has the wrong shape,
// this script fails and the old website stays online.
const dir = process.argv[2] || 'site';
const errs = [];
const load = async (f) => { try { return JSON.parse(await readFile(`${dir}/${f}`, 'utf8')); } catch (e) { errs.push(`${f}: ${e.code === 'ENOENT' ? 'missing' : 'invalid JSON (' + e.message + ')'}`); return null; } };
const isTime = (t) => typeof t === 'string' && Number.isFinite(Date.parse(t));
const d = await load('data.json'), h = await load('history.json'), b = await load('battles.json'), w = await load('winrate.json');
if (d) {
  if (!isTime(d.updatedAt)) errs.push('data.json: bad updatedAt');
  if (!Array.isArray(d.players) || !d.players.length) errs.push('data.json: no players');
  else for (const p of d.players) {
    const id = `data.json player ${p && p.tag}`;
    if (!p || typeof p.tag !== 'string' || typeof p.name !== 'string') { errs.push(`${id}: tag/name missing`); continue; }
    if (typeof p.trophies !== 'number') errs.push(`${id}: trophies is not a number`);
    if (!p.recent || !Array.isArray(p.recent.list)) errs.push(`${id}: recent.list missing`);
    if (!Array.isArray(p.brawlers) || !p.progress) errs.push(`${id}: brawlers/progress missing`);
  }
  if (d.failed && !Array.isArray(d.failed)) errs.push('data.json: failed must be an array');
}
if (h && (!isTime(h.updatedAt) || !Array.isArray(h.points) || !h.points.length)) errs.push('history.json: bad shape');
if (h && Array.isArray(h.points) && h.points.some((q) => !isTime(q.t) || !q.p || typeof q.p !== 'object')) errs.push('history.json: bad point');
if (b && (!Array.isArray(b.battles) || b.battles.some((x) => !x.g || !x.t))) errs.push('battles.json: bad shape');
if (w && !Array.isArray(w.points)) errs.push('winrate.json: bad shape');
if (errs.length) { console.error('VALIDATION FAILED:\n - ' + errs.join('\n - ')); process.exit(1); }
console.log(`Validation OK (${d.players.length} players, ${b.battles.length} battles, ${h.points.length} history points)${d.partial ? ' — partial: ' + d.failed.join(', ') + ' stale' : ''}`);
