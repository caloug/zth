// Fetches every player in players.json from the official Brawl Stars API
// (through the RoyaleAPI proxy, so it works from GitHub's changing IPs)
// and writes site/data.json for the website.
//
// Needs the env var BS_API_KEY: a key from https://developer.brawlstars.com
// created for the IP 45.79.218.79.
// Set BS_API_BASE to use another server (default: RoyaleAPI proxy).

// WHAT THIS FILE IS: the heart of the project. GitHub runs it every few minutes.
// Order of work (see main() near the bottom):
//   1. download what the previous run published (history, battles, players)
//   2. ask the Brawl Stars API for each player in players.json
//   3. compute win rates, maps, streaks, "what is missing", leaderboards
//   4. write data.json, history.json, battles.json, winrate.json into site/
// The website never talks to the official API itself: it only reads these files.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { notify } from './notify.mjs';
const DUMP = process.env.BS_DUMP_DIR; // when set, save every raw API answer there (for offline tests)

// Settings. "process.env.X || default" means: use the environment variable X if set
// (tests do that), otherwise the normal value.
const API = process.env.BS_API_BASE || 'https://bsproxy.royaleapi.dev/v1';
const KEY = process.env.BS_API_KEY;
const OUT = process.env.OUT_FILE || 'site/data.json';
const HIST_OUT = process.env.HISTORY_OUT || OUT.replace(/[^/]+$/, 'history.json');
const HIST_URL = process.env.HISTORY_URL || 'https://caloug.github.io/zth/history.json';
const DATA_URL = process.env.DATA_URL || 'https://caloug.github.io/zth/data.json';
const BAT_OUT = OUT.replace(/[^/]+$/, 'battles.json');
const BAT_URL = process.env.BATTLES_URL || 'https://caloug.github.io/zth/battles.json';
const WR_OUT = OUT.replace(/[^/]+$/, 'winrate.json');
const WR_URL = process.env.WINRATE_URL || 'https://caloug.github.io/zth/winrate.json';
const BAT_DAYS = 60;

if (!KEY && !process.env.BS_MOCK_DIR) {
  console.error('Missing BS_API_KEY secret.');
  process.exit(1);
}

// ---- API client: timeout, retries with exponential backoff, 429/Retry-After, 5xx; 400/401/403/404 are permanent ----
// How long to wait for one request, how many tries, and the pause between tries.
const TIMEOUT_MS = Number(process.env.BS_TIMEOUT_MS) || 15000;
const MAX_ATTEMPTS = Number(process.env.BS_MAX_ATTEMPTS) || 4;
const BACKOFF_MS = process.env.BS_BACKOFF_MS != null ? Number(process.env.BS_BACKOFF_MS) : 1000;
const MAX_WAIT_MS = Number(process.env.BS_MAX_WAIT_MS) || 30000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// When the API says "too many requests" it can say how long to wait (Retry-After).
// This converts that header to milliseconds.
function retryAfterMs(res) {
  const h = res.headers.get('retry-after'); if (!h) return null;
  if (/^\d+(\.\d+)?$/.test(h.trim())) return Math.round(Number(h) * 1000);
  const t = Date.parse(h); return Number.isFinite(t) ? Math.max(0, t - Date.now()) : null;
}
// Makes an Error with a "permanent" flag: permanent = retrying would be pointless.
const fail = (msg, permanent) => Object.assign(new Error(msg), { permanent: !!permanent });
// The only function that calls the Brawl Stars API. Returns the parsed JSON.
// Temporary problems (timeout, 429, 5xx) are retried, waiting 1 s, 2 s, 4 s...
async function api(path) {
  if (process.env.BS_MOCK_DIR) {
    // Offline test mode: read <mockdir>/<path with / replaced>.json
    const file = `${process.env.BS_MOCK_DIR}/${path.replace(/[\/%]/g, '_')}.json`;
    return JSON.parse(await readFile(file, 'utf8'));
  }
  let last;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let wait = Math.min(MAX_WAIT_MS, BACKOFF_MS * 2 ** (attempt - 1));
    try {
      const res = await fetch(API + path, { headers: { Authorization: `Bearer ${KEY}`, Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.ok) {
        let j; try { j = await res.json(); } catch (e) { throw fail(`invalid JSON from ${path}`); }
        if (j == null || typeof j !== 'object') throw fail(`unexpected answer for ${path}`);
        if (DUMP) { await mkdir(DUMP, { recursive: true }); await writeFile(`${DUMP}/${path.replace(/[\/%]/g, '_')}.json`, JSON.stringify(j)); }
        return j;
      }
      const body = (await res.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160);
      if (res.status === 404) throw fail(`Not found: ${path}`, true);
      if (res.status === 403) throw fail(`Access denied (check the API key and its IP 45.79.218.79): ${body}`, true);
      if (res.status === 400 || res.status === 401) throw fail(`API ${res.status} for ${path}: ${body}`, true);
      if (res.status === 429) {
        const ra = retryAfterMs(res);
        if (ra != null && ra > MAX_WAIT_MS) throw fail(`API 429 for ${path}: Retry-After ${Math.round(ra / 1000)}s is too long, giving up`, true);
        if (ra != null) wait = ra;
      }
      throw fail(`API ${res.status} for ${path}: ${body}`, !(res.status === 429 || res.status === 408 || res.status >= 500));
    } catch (e) {
      if (e.permanent) throw e;
      last = e.name === 'TimeoutError' ? new Error(`timeout after ${TIMEOUT_MS} ms for ${path}`) : e;
      if (attempt < MAX_ATTEMPTS) { console.warn(`retry ${attempt}/${MAX_ATTEMPTS - 1} for ${path} in ${wait} ms: ${last.message}`); await sleep(wait); }
    }
  }
  throw new Error(`${last.message} (gave up after ${MAX_ATTEMPTS} attempts)`);
}

// The API gives colours as "0xAARRGGBB"; CSS wants "#RRGGBB".
const color = (c) => typeof c === 'string' && /^0x[0-9a-f]{8}$/i.test(c) ? '#' + c.slice(4) : null;
// "Optional" request: on failure it returns null instead of stopping the run.
const opt = async (path) => { try { return await api(path); } catch (e) { console.warn(`optional ${path}: ${e.message}`); return null; } };
// A tag in a URL must start with "#", encoded as %23.
const enc = (tag) => encodeURIComponent('#' + tag.replace(/^#/, '').toUpperCase());

// A showdown counts as a win when the player finishes in the top half
// (solo: rank 1-4, duo: rank 1-2, trio: rank 1-2 teams) — same as the game's trophy gain.
// Turns one battle-log entry into 'win', 'loss', 'draw' or 'other'.
function battleResult(item, tag) {
  const b = item.battle || {};
  if (b.result) return b.result === 'victory' ? 'win' : b.result === 'defeat' ? 'loss' : 'draw';
  if (typeof b.rank === 'number') {
    const mode = (b.mode || item.event?.mode || '').toLowerCase();
    const cut = mode.includes('duo') || mode.includes('trio') ? 2 : 4;
    return b.rank <= cut ? 'win' : 'loss';
  }
  return 'other';
}

// Finds our player among everyone in the battle (teams or a flat list).
function findMe(item, tag) {
  const b = item.battle || {};
  const want = '#' + tag;
  const people = [
    ...(b.teams || []).flat(),
    ...(b.players || []),
  ];
  return people.find((p) => (p.tag || '').toUpperCase() === want);
}

// ---- history: download the published copy, add a point, thin it out ----
// Download a store (history.json / battles.json) that the previous run published.
// Any error except 404 stops the run, so a bad download never wipes the saved data.
// There is no database: the published JSON files ARE the database.
// Order tried: test file, then the GitHub Actions cache, then the live site.
async function loadStore(url, key, fileEnv) {
  if (process.env.BS_MOCK_DIR || process.env[fileEnv]) {
    if (!process.env[fileEnv]) return [];
    try { return JSON.parse(await readFile(process.env[fileEnv], 'utf8'))[key] || []; }
    catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  }
  // Le workflow restaure (via actions/cache) la copie que CE run a lui-même publiée la fois
  // précédente : si elle est là et lisible, on l'utilise directement et on évite complètement
  // le CDN de GitHub Pages — donc aussi la course avec son propre déploiement qui, de temps en
  // temps, renvoyait une réponse tronquée même après plusieurs essais. Cache froid ou fichier
  // abîmé ? on retombe sur le téléchargement ci-dessous, exactement comme avant.
  if (process.env.STORE_CACHE_DIR) {
    try {
      const j = JSON.parse(await readFile(join(process.env.STORE_CACHE_DIR, basename(url)), 'utf8'));
      if (Array.isArray(j[key])) return j[key];
    } catch { /* pas de cache ou fichier corrompu : on retente via le réseau plus bas */ }
  }
  let lastErr;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(url + '?t=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(20000) });
      if (res.status === 404) { console.log(`No ${key} yet at ${url}, starting fresh.`); return []; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      if (!Array.isArray(j[key])) throw new Error(`no ${key} array`);
      return j[key];
    } catch (e) { lastErr = e; await sleep((process.env.STORE_BACKOFF_MS != null ? Number(process.env.STORE_BACKOFF_MS) : 2000) * attempt); }
  }
  throw new Error(`Could not download ${url} (${lastErr.message}); stopping so it is not wiped.`);
}
// history.json = trophies and ranked points over time.
const loadHistory = () => loadStore(HIST_URL, 'points', 'HISTORY_FILE');

// ---- battle store → per-map win rates and the weekly summary ----
// Date helpers in Swiss time, so that "today" and "this week" are correct
// even though the GitHub server runs in another time zone.
const zurHourFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', hour: '2-digit', hour12: false });
const zurHour = (s) => { const h = parseInt(zurHourFmt.format(bDateRaw(s)), 10); return Number.isFinite(h) ? h % 24 : -1; };
const zurPartsFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' });
const zurYMD = (s) => { const pp = zurPartsFmt.formatToParts(bDateRaw(s)); const g = (t) => pp.find((x) => x.type === t).value; return { y: g('year'), m: g('month'), d: g('day'), wd: g('weekday') }; };
const dayKey = (s) => { const z = zurYMD(s); return `${z.y}-${z.m}-${z.d}`; };
const monthKey = (s) => { const z = zurYMD(s); return `${z.y}-${z.m}-01`; };
const WD = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
const weekKey = (s) => { const z = zurYMD(s); const dt = new Date(Date.UTC(+z.y, +z.m - 1, +z.d)); dt.setUTCDate(dt.getUTCDate() - (WD[z.wd] || 0)); return dt.toISOString().slice(0, 10); };
// "soloRanked"/"teamRanked" = Ranked mode. "ranked" (API's name) = normal trophy games.
const isRanked = (t) => t === 'soloRanked' || t === 'teamRanked';
const isLadder = (t) => t === 'ranked';
// Counts wins and losses per day, week or month (keyFn decides which).
// rw/rl = ranked wins/losses, lw/ll = ladder (trophy) wins/losses.
function wrBuckets(mine, keyFn) {
  const m = new Map();
  for (const b of mine) { if (b.r !== 'win' && b.r !== 'loss') continue; const R = isRanked(b.ty), L = isLadder(b.ty); if (!R && !L) continue; const k = keyFn(b.t); const o = m.get(k) || { k, rw: 0, rl: 0, lw: 0, ll: 0 }; if (R) b.r === 'win' ? o.rw++ : o.rl++; else b.r === 'win' ? o.lw++ : o.ll++; m.set(k, o); }
  return [...m.values()].sort((a, z) => a.k < z.k ? -1 : 1);
}
// Battle times look like 20261223T140400.000Z; this makes them readable by Date.
const bDateRaw = (s) => new Date(/^\d{8}T/.test(s) ? s.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)/, '$1-$2-$3T$4:$5:$6') : s);
// (Same code as bDateRaw: a leftover duplicate, harmless.)
const bDate = (s) => new Date(/^\d{8}T/.test(s) ? s.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)/, '$1-$2-$3T$4:$5:$6') : s);
// Games, wins, losses and win rate for every map, most played first.
function mapStats(bs) {
  const m = new Map();
  for (const b of bs) {
    if (!b.id && !b.mp) continue;
    const k = b.id || b.mp; const x = m.get(k) || { mapId: b.id || null, map: b.mp, mode: b.m, modeId: b.mi ?? null, n: 0, w: 0, l: 0 };
    x.n++; if (b.r === 'win') x.w++; else if (b.r === 'loss') x.l++; m.set(k, x);
  }
  return [...m.values()].map((x) => ({ ...x, wr: x.w + x.l ? Math.round(x.w / (x.w + x.l) * 100) : null })).sort((a, z) => z.n - a.n);
}
// The "last 7 days" summary of one player (used by the site and by Discord).
function weekSummary(tag, bs, history, now) {
  const from = now - 7 * 864e5;
  const wk = bs.filter((b) => bDate(b.t).getTime() >= from);
  const dec = wk.filter((b) => b.r === 'win' || b.r === 'loss'); const wins = dec.filter((b) => b.r === 'win').length;
  const pts = history.filter((q) => q.p[tag] && new Date(q.t).getTime() >= from).sort((a, z) => new Date(a.t) - new Date(z.t));
  const first = pts[0], last = pts.at(-1);
  const delta = (k) => first && last && first.p[tag][k] != null && last.p[tag][k] != null ? last.p[tag][k] - first.p[tag][k] : null;
  const br = new Map(); for (const b of wk) if (b.b) { const x = br.get(b.b) || { name: b.b, id: b.bi, n: 0, w: 0 }; x.n++; if (b.r === 'win') x.w++; br.set(b.b, x); }
  const topB = [...br.values()].sort((a, z) => z.n - a.n || z.w - a.w)[0] || null;
  const maps = mapStats(wk).filter((x) => x.wr != null && x.w + x.l >= 3).sort((a, z) => z.wr - a.wr || z.n - a.n);
  const tc = wk.filter((b) => typeof b.tc === 'number').reduce((s, b) => s + b.tc, 0);
  return { since: first ? first.t : null, battles: wk.length, wins, decided: dec.length, winRate: dec.length ? Math.round(wins / dec.length * 100) : null,
    ranked: wk.filter((b) => b.ty === 'soloRanked' || b.ty === 'teamRanked').length, trophies: delta('tr') ?? (wk.length ? tc : null), elo: delta('elo'),
    brawler: topB, bestMap: maps[0] || null, days: new Set(wk.map((b) => dayKey(b.t))).size };
}

// Keep every point from the last 48 h, the last point of each hour up to 30 days,
// the last point of each day after that, and nothing older than 400 days.
// Keeps history.json small: the older the data, the fewer points we keep.
function thin(points, now = Date.now()) {
  const H = 3600e3, D = 24 * H;
  const sorted = [...points].sort((a, b) => new Date(a.t) - new Date(b.t));
  const keep = new Map();
  for (const pt of sorted) {
    const age = now - new Date(pt.t);
    if (age > 400 * D) continue;
    const key = age <= 48 * H ? 'r' + pt.t : age <= 30 * D ? 'h' + pt.t.slice(0, 13) : 'd' + pt.t.slice(0, 10);
    keep.set(key, pt); // later points overwrite earlier ones in the same bucket
  }
  return [...keep.values()].sort((a, b) => new Date(a.t) - new Date(b.t));
}


// ---- merge a player's secondary account(s) into the main one ----
// The three functions below add a second account into the main one
// (see "alts" in players.json). Numbers like trophies are summed,
// levels take the highest, unlocked items are combined.
const uniqById = (a, b) => { const m = new Map(); for (const x of [...(a || []), ...(b || [])]) if (x && !m.has(x.id)) m.set(x.id, x); return [...m.values()]; };
function mergeBrawlers(a, b) {
  const m = new Map((a || []).map((x) => [x.id, { ...x }]));
  for (const y of b || []) {
    const x = m.get(y.id);
    if (!x) { m.set(y.id, { ...y }); continue; }
    m.set(y.id, { ...x, power: Math.max(x.power || 0, y.power || 0), rank: Math.max(x.rank || 0, y.rank || 0), trophies: (x.trophies || 0) + (y.trophies || 0),
      highestTrophies: (x.highestTrophies || 0) + (y.highestTrophies || 0), prestigeLevel: (x.prestigeLevel || 0) + (y.prestigeLevel || 0),
      currentWinStreak: Math.max(x.currentWinStreak || 0, y.currentWinStreak || 0), maxWinStreak: Math.max(x.maxWinStreak || 0, y.maxWinStreak || 0),
      starPowers: uniqById(x.starPowers, y.starPowers), gadgets: uniqById(x.gadgets, y.gadgets), gears: uniqById(x.gears, y.gears), hyperCharges: uniqById(x.hyperCharges, y.hyperCharges) });
  }
  return [...m.values()];
}
function mergeProfiles(main, alts) {
  const sum = (k) => [main, ...alts].reduce((t, q) => t + (typeof q[k] === 'number' ? q[k] : 0), 0);
  const has = (k) => [main, ...alts].some((q) => typeof q[k] === 'number');
  const out = { ...main, brawlers: alts.reduce((acc, q) => mergeBrawlers(acc, q.brawlers), main.brawlers || []) };
  for (const k of ['trophies', 'highestTrophies', '3vs3Victories', 'soloVictories', 'duoVictories', 'expPoints', 'totalPrestigeLevel']) if (has(k)) out[k] = sum(k);
  out.expLevel = Math.max(main.expLevel || 0, ...alts.map((q) => q.expLevel || 0));
  return out; // ranked fields (ELO is per account and not additive) and identity stay those of the main account
}

// ---------------- MAIN PROGRAM ----------------
async function main() {
  const history = await loadHistory();
  const oldBattles = await loadStore(BAT_URL, 'battles', 'BATTLES_FILE');
  const prevPlayers = await loadStore(DATA_URL, 'players', 'DATA_FILE');
  const newBattles = [];
  const { players: tags, alts: altCfg = {} } = JSON.parse(await readFile('players.json', 'utf8'));
  const normTag = (t) => t.replace(/^#/, '').toUpperCase();
  // secondary accounts that were merged in the last published data but are no longer in players.json
  const removedAlts = {};
  for (const q of prevPlayers) {
    const kept = (altCfg[q.tag] || altCfg['#' + q.tag] || []).map(normTag);
    const gone = (q.alts || []).filter((a) => !kept.includes(a.tag));
    if (gone.length) removedAlts[q.tag] = gone;
  }
  // The list of every brawler in the game, needed to know what a player is missing.
  const catalog = await api('/brawlers?limit=200');
  const all = catalog.items || [];
  const totalSP = all.reduce((s, b) => s + (b.starPowers || []).length, 0);
  const totalGadgets = all.reduce((s, b) => s + (b.gadgets || []).length, 0);

  const players = [];
  const failed = [];      // tags that could not be refreshed this run
  const failures = [];    // { tag, error } for the site
  const noFallback = [];  // failed AND no previous profile: publishing would silently drop them
  // One pass per player.
  for (const raw of tags) {
    const tag = raw.replace(/^#/, '').toUpperCase();
    try {
      const p0 = await api(`/players/${enc(tag)}`);
      let log = { items: [] };
      let incomplete = false, mainLogFailed = false;
      try { log = await api(`/players/${enc(tag)}/battlelog`); } catch (e) { incomplete = true; mainLogFailed = true; console.warn(`battlelog ${tag}: ${e.message}`); }
      log = { ...log, items: (log.items || []).map((it) => ({ ...it, _tag: tag })) };
      // secondary accounts: fetched strictly (a failure fails this player, so merged totals never silently drop)
      const altProfiles = [];
      for (const rawAlt of altCfg[tag] || altCfg['#' + tag] || []) {
        const at = normTag(rawAlt);
        const ap = await api(`/players/${enc(at)}`);
        let al = { items: [] };
        try { al = await api(`/players/${enc(at)}/battlelog`); } catch (e) { incomplete = true; console.warn(`battlelog ${at}: ${e.message}`); }
        altProfiles.push({ tag: at, name: ap.name, trophies: ap.trophies ?? 0, highestTrophies: ap.highestTrophies ?? 0, p: ap });
        log.items.push(...(al.items || []).map((it) => ({ ...it, _tag: tag, _alt: at })));
      }
      log.items.sort((a, z) => (bDate(z.battleTime) - bDate(a.battleTime)) || 0);
      const p = altProfiles.length ? mergeProfiles(p0, altProfiles.map((x) => x.p)) : p0;

      // ---- recent battles ----
      // Simplify each raw battle into the few fields the site needs.
      const battles = (log.items || []).map((it) => {
        const me = findMe(it, it._alt || tag);
        return {
          time: it.battleTime,
          mode: it.event?.mode || it.battle?.mode || 'unknown',
          map: it.event?.map || null,
          type: it.battle?.type || null,
          mapId: it.event?.id || null,
          modeId: typeof it.event?.modeId === 'number' ? it.event.modeId : null,
          rank: typeof it.battle?.rank === 'number' ? it.battle.rank : null,
          brawlerId: me?.brawler?.id || me?.brawlers?.[0]?.id || null,
          result: battleResult(it, it._alt || tag),
          trophyChange: typeof it.battle?.trophyChange === 'number' ? it.battle.trophyChange : null,
          brawler: me?.brawler?.name || (me?.brawlers?.[0]?.name) || null,
        };
      });
      for (const b of battles) newBattles.push({ g: tag, t: b.time, m: b.mode, mi: b.modeId, mp: b.map, id: b.mapId, ty: b.type, r: b.result, k: b.rank, tc: b.trophyChange, b: b.brawler, bi: b.brawlerId });
      const count = (arr, key) => Object.entries(arr.reduce((m, x) => { if (x[key]) m[x[key]] = (m[x[key]] || 0) + 1; return m; }, {}))
        .map(([k, n]) => ({ name: k, battles: n })).sort((a, b) => b.battles - a.battles);
      const decided = battles.filter((b) => b.result === 'win' || b.result === 'loss');
      // Current streak: +3 means 3 wins in a row, -2 means 2 losses in a row.
      let streak = 0; // signed: +N win streak, -N loss streak (from the most recent games)
      for (const b of battles) { if (b.result !== 'win' && b.result !== 'loss') continue; const w = b.result === 'win'; if (streak === 0) streak = w ? 1 : -1; else if ((streak > 0) === w) streak += w ? 1 : -1; else break; }
      const wins = decided.filter((b) => b.result === 'win').length;
      const tc = battles.filter((b) => b.trophyChange != null);

      // ---- what's missing (by name) ----
      // Compare the player's brawlers with the full list to find what is missing.
      const owned = new Map((p.brawlers || []).map((b) => [b.id, b]));
      const missingSP = [], missingGadgets = [], missingBrawlers = [], missingIds = [];
      for (const b of all) {
        const mine = owned.get(b.id);
        if (!mine) { missingBrawlers.push(b.name); missingIds.push(b.id); continue; }
        const haveSP = new Set((mine.starPowers || []).map((x) => x.id));
        const haveG = new Set((mine.gadgets || []).map((x) => x.id));
        for (const sp of b.starPowers || []) if (!haveSP.has(sp.id)) missingSP.push({ brawler: b.name, name: sp.name, power: mine.power, id: sp.id, bid: b.id });
        for (const g of b.gadgets || []) if (!haveG.has(g.id)) missingGadgets.push({ brawler: b.name, name: g.name, power: mine.power, id: g.id, bid: b.id });
      }
      const myBrawlers = p.brawlers || [];
      const top = [...myBrawlers].sort((a, b) => (b.trophies || 0) - (a.trophies || 0))[0];

      // Any ranked-looking numbers the API gives (field names vary between API versions).
      const ranked = {};
      for (const [k, v] of Object.entries(p)) if (/rank/i.test(k) && (typeof v === 'number' || typeof v === 'string')) ranked[k] = v;

      const prev = prevPlayers.find((q) => q.tag === tag);
      const keepOld = mainLogFailed && prev && prev.recent && !removedAlts[tag]; // battle log failed: keep the last known recent battles instead of publishing zeros
      // Everything the website knows about this player is built here.
      players.push({
        tag,
        name: p.name,
        nameColor: color(p.nameColor),
        icon: p.icon?.id || null,
        club: p.club?.name || null,
        clubTag: p.club?.tag || null,
        prestige: p.totalPrestigeLevel ?? null,
        fame: p.fame ?? null,
        fameTier: p.fameTierName || null,
        expPoints: p.expPoints ?? null,
        bestStreak: (() => { const b = [...(p.brawlers || [])].sort((a, z) => (z.maxWinStreak || 0) - (a.maxWinStreak || 0))[0]; return b && b.maxWinStreak ? { n: b.maxWinStreak, brawler: b.name, id: b.id } : null; })(),
        brawlers: (p.brawlers || []).map((b) => ({ id: b.id, name: b.name, power: b.power, rank: b.rank ?? null, trophies: b.trophies, highestTrophies: b.highestTrophies,
          prestige: b.prestigeLevel ?? 0, streak: b.currentWinStreak ?? 0, maxStreak: b.maxWinStreak ?? 0,
          sp: (b.starPowers || []).length, gadgets: (b.gadgets || []).length, gears: (b.gears || []).length, hc: (b.hyperCharges || []).length }))
          .sort((a, z) => z.trophies - a.trophies),
        trophies: p.trophies,
        highestTrophies: p.highestTrophies,
        expLevel: p.expLevel,
        wins3v3: p['3vs3Victories'] ?? null,
        soloWins: p.soloVictories ?? null,
        duoWins: p.duoVictories ?? null,
        brawlersOwned: myBrawlers.length,
        brawlersTotal: all.length,
        maxPower: myBrawlers.filter((b) => b.power === 11).length,
        topBrawler: top ? { name: top.name, trophies: top.trophies, id: top.id } : null,
        lastBattle: keepOld ? prev.lastBattle ?? null : battles[0]?.time || null,
        currentStreak: keepOld ? prev.currentStreak ?? 0 : streak,
        fetchedAt: new Date().toISOString(),
        recentStale: keepOld ? (prev.recentStale || prev.fetchedAt || true) : undefined,
        recent: keepOld ? prev.recent : {
          battles: battles.length,
          decided: decided.length,
          wins,
          winRate: decided.length ? Math.round(wins / decided.length * 100) : null,
          trophyChange: tc.reduce((s, b) => s + b.trophyChange, 0),
          modes: count(battles, 'mode'),
          brawlers: count(battles, 'brawler').slice(0, 10),
          list: battles.slice(0, 25).reverse().map((b) => ({ time: b.time, mode: b.mode, modeId: b.modeId, map: b.map, mapId: b.mapId, type: b.type, result: b.result, rank: b.rank, trophyChange: b.trophyChange, brawler: b.brawler, brawlerId: b.brawlerId })),
        },
        brawlerTrophies: myBrawlers.map((b) => b.trophies || 0),
        powerLevels: Array.from({ length: 11 }, (_, i) => myBrawlers.filter((b) => b.power === i + 1).length),
        progress: {
          starPowers: { owned: myBrawlers.reduce((s, b) => s + (b.starPowers || []).length, 0), total: totalSP },
          gadgets: { owned: myBrawlers.reduce((s, b) => s + (b.gadgets || []).length, 0), total: totalGadgets },
          maxPower: { owned: myBrawlers.filter((b) => b.power === 11).length, total: all.length },
          brawlers: { owned: myBrawlers.length, total: all.length },
        },
        missing: { starPowers: missingSP, gadgets: missingGadgets, brawlers: missingBrawlers, brawlerIds: missingIds },
        ranked,
        incomplete: incomplete || undefined,
        alts: altProfiles.length ? altProfiles.map((x) => ({ tag: x.tag, name: x.name, trophies: x.trophies, highestTrophies: x.highestTrophies })) : undefined,
      });
      console.log(`OK ${tag} ${p.name}: ${p.trophies} trophies`);
    // This player failed: reuse their previous data, marked "stale".
    } catch (e) {
      console.error(`FAILED ${tag}: ${e.message}`);
      failed.push(tag); failures.push({ tag, error: String(e.message).slice(0, 200) });
      const prev = prevPlayers.find((q) => q.tag === tag);
      if (prev) players.push({ ...prev, stale: true, staleSince: prev.staleSince || prev.fetchedAt || null, staleReason: String(e.message).slice(0, 200) });
      else noFallback.push(tag);
    }
  }

  // A run that would silently drop a player, or republish only old copies, must not be published.
  // Safety net: exit with an error rather than publish broken or old-only data.
  if (noFallback.length) { console.error(`Unsafe to publish: no previous profile for ${noFallback.join(', ')}. Stopping so the site keeps the last good data.`); process.exit(1); }
  if (!players.some((x) => !x.stale)) { console.error('No player could be refreshed, keeping the old data.'); process.exit(1); }

  // ---- extras (all optional: a failure here never breaks the update) ----
  // Extras: club, current maps (rotation) and leaderboards.
  const clubs = {};
  for (const t of [...new Set(players.map((x) => x.clubTag).filter(Boolean))]) {
    const c = await opt(`/clubs/${encodeURIComponent(t)}`); if (!c) continue;
    const members = (c.members || []).sort((a, z) => z.trophies - a.trophies);
    clubs[t] = { tag: t, name: c.name, badgeId: c.badgeId || null, type: c.type, trophies: c.trophies, requiredTrophies: c.requiredTrophies, description: c.description || '',
      count: members.length, members: members.map((m, i) => ({ pos: i + 1, tag: m.tag.replace('#', ''), name: m.name, role: m.role, trophies: m.trophies, nameColor: color(m.nameColor), icon: m.icon?.id || null })) };
  }
  const rot = await opt('/events/rotation');
  const rotation = Array.isArray(rot) ? rot.map((r) => ({ start: r.startTime, end: r.endTime, slot: r.slotId, mode: r.event?.mode, modeId: r.event?.modeId ?? null, map: r.event?.map, mapId: r.event?.id })) : [];
  const boards = {};
  for (const loc of ['CH', 'global']) {
    const r = await opt(`/rankings/${loc}/players?limit=200`); if (!r) continue;
    const items = r.items || []; boards[loc] = { min: items.at(-1)?.trophies ?? null, top: items[0] ? { name: items[0].name, trophies: items[0].trophies } : null,
      mine: Object.fromEntries(items.filter((x) => players.some((pl) => '#' + pl.tag === x.tag)).map((x) => [x.tag.replace('#', ''), x.rank])) };
  }
  // Swiss brawler leaderboards: check each player's best brawlers (max 24 unique boards per run)
  const want = new Map();
  for (const pl of players) for (const b of pl.brawlers.slice(0, 8)) if (b.trophies >= 1000) want.set(b.id, b.name);
  const brawlerBoards = {};
  for (const [id, name] of [...want].slice(0, 24)) {
    const r = await opt(`/rankings/CH/brawlers/${id}?limit=200`); if (!r) continue;
    const items = r.items || [];
    brawlerBoards[id] = { name, min: items.at(-1)?.trophies ?? null, n: items.length };
    for (const x of items) { const pl = players.find((q) => '#' + q.tag === x.tag); if (pl) (pl.chBrawlers ||= []).push({ id, name, rank: x.rank, trophies: x.trophies }); }
  }
  players.forEach((pl) => pl.chBrawlers && pl.chBrawlers.sort((a, z) => a.rank - z.rank));
  const allBrawlers = all.map((b) => ({ id: b.id, name: b.name }));

  // ---- un-merge removed secondary accounts (happens once: the next run no longer lists them) ----
  const notTheirs = new Set(); // "player + time" of saved battles that came from a removed account
  for (const pl of players) {
    const gone = !pl.stale && removedAlts[pl.tag];
    if (!gone) continue;
    for (const a of gone) {
      // saved battles don't say which account they came from: only those still in its battle log can be found
      try { for (const it of (await api(`/players/${enc(a.tag)}/battlelog`)).items || []) notTheirs.add(pl.tag + it.battleTime); }
      catch (e) { if (!e.permanent) throw e; console.warn(`removed account ${a.tag}: ${e.message}`); }
    }
    // history points flagged m include the removed account's trophies: take them out
    const extra = gone.reduce((t, a) => t + (a.trophies || 0), 0);
    for (const q of history) { const e = q.p && q.p[pl.tag]; if (e && e.m && typeof e.tr === 'number') { e.tr -= extra; if (!pl.alts) delete e.m; } }
    console.log(`Un-merged ${gone.map((a) => a.tag).join(', ')} from ${pl.tag} (-${extra} trophies in history)`);
  }

  // ---- battle store: merge, dedupe, keep BAT_DAYS days ----
  // Battle archive: the API only returns the last few battles, so we add the new
  // ones to the saved ones. Key "player + time" removes duplicates.
  const nowMs = process.env.ZTH_NOW ? Date.parse(process.env.ZTH_NOW) : Date.now(); const seen = new Set(); const store = [];
  for (const b of [...newBattles, ...oldBattles]) { const k = b.g + b.t; if (notTheirs.has(k) || seen.has(k) || !b.t || nowMs - bDate(b.t).getTime() > BAT_DAYS * 864e5) continue; seen.add(k); store.push(b); }
  store.sort((a, z) => bDate(a.t) - bDate(z.t));
  const tracked = store.length ? store[0].t : null;
  // Stats computed from that archive.
  const team = { maps: mapStats(store).slice(0, 40) };
  for (const pl of players) {
    const mine = store.filter((b) => b.g === pl.tag);
    pl.maps = mapStats(mine).slice(0, 40);
    pl.mapBattles = mine.length;
    pl.playHours = Array(24).fill(0);
    for (const b of mine) { const h = zurHour(b.t); if (h >= 0) pl.playHours[h]++; }
    let curL = 0, maxL = 0;
    for (const b of mine) { if (b.r === 'loss') { curL++; if (curL > maxL) maxL = curL; } else curL = 0; }
    pl.worstStreak = maxL;
    // best brawler per map (min 3 decided games on that map)
    const byMap = new Map();
    for (const b of mine) { if (!b.b) continue; const key = b.id || b.mp; if (!key) continue;
      const mm = byMap.get(key) || { map: b.mp, mapId: b.id || null, mode: b.m, modeId: b.mi ?? null, n: 0, br: new Map() };
      mm.n++; const br = mm.br.get(b.b) || { name: b.b, id: b.bi, w: 0, l: 0 }; if (b.r === 'win') br.w++; else if (b.r === 'loss') br.l++; mm.br.set(b.b, br); byMap.set(key, mm); }
    pl.mapBrawler = [...byMap.values()].map((mm) => { const best = [...mm.br.values()].filter((v) => v.w + v.l >= 3).map((v) => ({ ...v, wr: Math.round(v.w / (v.w + v.l) * 100), g: v.w + v.l })).sort((a, b) => b.wr - a.wr || b.g - a.g)[0];
      return best ? { map: mm.map, mapId: mm.mapId, mode: mm.mode, modeId: mm.modeId, n: mm.n, brawler: best.name, brawlerId: best.id, wr: best.wr, games: best.g } : null; }).filter(Boolean).sort((a, b) => b.n - a.n).slice(0, 12);
    // win rate split: ranked (classé) vs ladder (trophées)
    const rate = (arr) => { const w = arr.filter((b) => b.r === 'win').length, l = arr.filter((b) => b.r === 'loss').length; return { w, l, rate: w + l ? Math.round(w / (w + l) * 100) : null }; };
    pl.wr = { ranked: rate(mine.filter((b) => isRanked(b.ty))), ladder: rate(mine.filter((b) => isLadder(b.ty))) };
    pl.wrLog = { day: wrBuckets(mine, dayKey).slice(-62), week: wrBuckets(mine, weekKey).slice(-12), month: wrBuckets(mine, monthKey) };
    pl.mapsRanked = mapStats(mine.filter((b) => isRanked(b.ty))).slice(0, 40);
    pl.mapsLadder = mapStats(mine.filter((b) => isLadder(b.ty))).slice(0, 40);
  }
  // persist monthly win rate so it survives beyond the 60-day battle window
  // Monthly win rates are saved separately so they outlive the 60-day archive.
  const wrOld = await loadStore(WR_URL, 'points', 'WINRATE_FILE');
  const wrMap = new Map(wrOld.map((x) => [x.k, x.p]));
  const monthsNow = {};
  for (const pl of players) for (const mb of pl.wrLog.month) { (monthsNow[mb.k] ||= {})[pl.tag] = { rw: mb.rw, rl: mb.rl, lw: mb.lw, ll: mb.ll }; }
  for (const k in monthsNow) wrMap.set(k, monthsNow[k]);
  const wrPoints = [...wrMap.entries()].map(([k, pp]) => ({ k, p: pp })).sort((a, z) => a.k < z.k ? -1 : 1).slice(-24);
  for (const pl of players) pl.wrLog.month = wrPoints.map((x) => ({ k: x.k, ...(x.p[pl.tag] || { rw: 0, rl: 0, lw: 0, ll: 0 }) })).filter((mb) => mb.rw + mb.rl + mb.lw + mb.ll > 0);

  // Write the result files.
  const out = { updatedAt: new Date().toISOString(), players, failed, failures, partial: failed.length > 0 || undefined, clubs, rotation, boards, brawlerBoards, allBrawlers, team, tracked };
  await mkdir(OUT.replace(/\/[^/]+$/, ''), { recursive: true });
  await writeFile(OUT, JSON.stringify(out, null, 1));
  const pt = { t: out.updatedAt, p: {} };
  for (const pl of players) pt.p[pl.tag] = { tr: pl.trophies, elo: typeof pl.ranked?.rankedElo === 'number' ? pl.ranked.rankedElo : null, ...(pl.alts ? { m: 1 } : {}) };
  // one-off: older points of a freshly merged player only hold the main account, so add the secondary
  // account's current trophies to them (once, flagged with m) to avoid a fake jump in the curves
  for (const pl of players) if (pl.alts) { const add = pl.alts.reduce((t, x) => t + (x.trophies || 0), 0); for (const q of history) { const e = q.p && q.p[pl.tag]; if (e && !e.m && typeof e.tr === 'number') { e.tr += add; e.m = 1; } } }
  const points = thin([...history, pt]);
  for (const pl of players) pl.week = weekSummary(pl.tag, store.filter((b) => b.g === pl.tag), points, nowMs);
  await writeFile(OUT, JSON.stringify(out, null, 1));
  await writeFile(BAT_OUT, JSON.stringify({ updatedAt: out.updatedAt, battles: store }));
  console.log(`Battles: ${store.length} saved (${newBattles.length} in this run's logs)`);
  // Discord messages (see notify.mjs). A failure there never stops the update.
  try { await notify(out, points); } catch (e) { console.warn('notify failed (ignored): ' + e.message); }
  await writeFile(HIST_OUT, JSON.stringify({ updatedAt: out.updatedAt, points }));
  await writeFile(WR_OUT, JSON.stringify({ updatedAt: out.updatedAt, points: wrPoints }));
  console.log(`History: ${points.length} points`);
  console.log(`Wrote ${OUT} with ${players.length} players${failed.length ? `, failed: ${failed.join(', ')}` : ''}`);
}

main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
