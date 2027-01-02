#!/usr/bin/env python3
"""Tests de la V2 dans un vrai navigateur, sur le jeu de données de rich_fixture.py. Les taux affichés sont recalculés ici, en Python, à partir des combats bruts.
Usage : python3 tests/v2_e2e.py      (CHROME=/chemin/chrome si besoin)"""
import functools, http.server, json, os, re, shutil, subprocess, sys, tempfile, threading
from datetime import datetime, timedelta, timezone
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import rich_fixture
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SITE = os.path.join(tempfile.mkdtemp(prefix='zth-v2-'), 'site'); shutil.copytree(os.path.join(ROOT, 'site'), SITE)
subprocess.run(['node', os.path.join(ROOT, 'tests/make-fixture.mjs'), SITE], check=True, stdout=subprocess.DEVNULL); NOW = datetime.now(timezone.utc); DATA, BAT, HIST = rich_fixture.build(SITE, NOW)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=SITE)); threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{srv.server_address[1]}/'
res = []
def check(n, ok, extra=''): res.append((n, bool(ok))); print(('PASS ' if ok else 'FAIL ') + n + (f' -> {extra}' if not ok else ''), flush=True)
T = lambda b: datetime.strptime(b['t'][:15], '%Y%m%dT%H%M%S').replace(tzinfo=timezone.utc)
RK = ('soloRanked', 'teamRanked'); COMP = RK + ('ranked',)
def sel(tag='AAA111', days=30, **f): return [b for b in BAT if b['g'] == tag and T(b) >= NOW - timedelta(days=days) and all(b[k] == v for k, v in f.items())]
def wl(l): l = [b for b in l if b['ty'] in COMP]; return sum(b['r'] == 'win' for b in l), sum(b['r'] == 'loss' for b in l)
def pc(w, l): return int(100 * w / (w + l) + .5) if w + l else None
def wilson(w, l, z=1.28): n = w + l; p = w / n; return (p + z * z / (2 * n) - z * (p * (1 - p) / n + z * z / (4 * n * n)) ** .5) / (1 + z * z / n)
num = lambda s: int(re.sub(r'\D', '', s) or -1)
IGN = lambda m: 'ERR_' in m or 'Failed to load' in m or 'Service Worker' in m or 'GL Driver' in m
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    def page(q='?p=AAA111#combats', **kw):
        c = b.new_context(**{'viewport': {'width': 390, 'height': 844}, 'service_workers': 'block', 'has_touch': True, **kw}); p = c.new_page(); p.errs = []
        p.on('pageerror', lambda e: p.errs.append(str(e))); p.on('console', lambda m: m.type in ('error', 'warning') and not IGN(m.text) and p.errs.append(m.text)); return c, p
    def go(p, q='?p=AAA111#combats', ms=2600): p.goto(URL + q); p.wait_for_timeout(ms)
    tiles = lambda p, s='#exSum': p.evaluate("s => [...document.querySelectorAll(s + ' .st b')].map((e) => e.textContent)", s)
    def pg(p, name): p.evaluate("n => document.querySelector('.pane.on .subnav [data-pg=' + n + ']').click()", name); p.wait_for_timeout(500)   # ouvre une sous-page de Combats ou d'Équipe
    # ---------- phase 1 : combats ----------
    c, p = page(); go(p); l = sel(); w, d = wl(l); t = tiles(p)
    check('P1.1 battle count, wins and rate match the raw battles', [num(t[0]), num(t[1]), num(t[2])] == [len(l), w, pc(w, d)], (t, len(l), w, pc(w, d)))
    p.click('#exDays button:nth-child(1)'); p.wait_for_timeout(300); l = sel(days=7); w, d = wl(l); t = tiles(p); check('P1.2 7 days', [num(x) for x in t] == [len(l), w, pc(w, d)], t)
    p.click('#exDays button:nth-child(3)'); p.wait_for_timeout(200); p.fill('#exQ', 'colt hard-rock'); p.wait_for_timeout(400); l = sel(days=60, b='COLT', mp='Mine hard-rock'); check('P1.3 search on brawler + map', num(tiles(p)[0]) == len(l) > 0, (tiles(p), len(l)))
    p.click('#exClear'); p.wait_for_timeout(300); check('P1.4 clear search', p.input_value('#exQ') == '' and num(tiles(p)[0]) == len(sel(days=60)))
    p.click('#cSeg [data-sub=ranked]'); p.wait_for_timeout(600); l = [x for x in sel(days=60) if x['ty'] in RK]; check('P1.5 Classé only', num(tiles(p)[0]) == len(l), (tiles(p), len(l)))
    p.click('#exChips .fchip:nth-child(3)'); p.wait_for_timeout(400); p.click('.modal .v2-row >> text=Bull'); p.wait_for_timeout(500); l = [x for x in l if x['b'] == 'BULL']; w, d = wl(l); t = tiles(p); check('P1.6 filters combine', [num(t[0]), num(t[2])] == [len(l), pc(w, d)], (t, len(l)))
    p.click('#exChips .fchip.on'); p.wait_for_timeout(300); check('P1.7 tapping an active filter removes it', p.locator('#exChips .fchip.on').count() == 0)
    p.fill('#exQ', 'zzzz'); p.wait_for_timeout(400); check('P1.8 empty state', 'Aucun combat ne correspond' in p.inner_text('#batL')); p.click('#batL .btn'); p.wait_for_timeout(600); check('P1.9 reset filters', num(tiles(p)[0]) == len(sel(days=60)), tiles(p))
    p.evaluate("document.querySelector('#batL .bt:nth-child(4)').scrollIntoView({block: 'center'})"); p.wait_for_timeout(300); y = p.evaluate('scrollY')
    n = p.locator('#batL .bt').count(); ok = 0
    for i in range(n): p.evaluate(f"document.querySelectorAll('#batL .bt')[{i}].click()"); p.wait_for_timeout(60); ok += p.is_visible('.modal .bd'); p.keyboard.press('Escape'); p.wait_for_timeout(230)
    check('P1.10 every displayed battle opens and closes', ok == n and p.locator('.modal').count() == 0, (ok, n)); check('P1.11 scroll position is kept', abs(p.evaluate('scrollY') - y) < 3, (y, p.evaluate('scrollY')))
    grp = {}; [grp.setdefault((x['t'], x['mp']), set()).add(x['g']) for x in BAT]
    p.evaluate("document.querySelector('#batL .bt').click()"); p.wait_for_timeout(500); f = sel(days=60)[-1]; mates = len([x for x in BAT if x['t'] == f['t'] and x['mp'] == f['mp'] and x['m'] == f['m'] and x['r'] == f['r'] and x['ty'] == f['ty'] and x['g'] != 'AAA111' and x['m'] != 'soloShowdown'])
    check('P1.12 ZTH players of the match', p.locator('.modal .v2-row').count() == mates, (p.locator('.modal .v2-row').count(), mates)); check('P1.13 background is locked, focus is inside', p.evaluate("getComputedStyle(document.documentElement).overflow === 'hidden' && !!document.activeElement.closest('.modal')"))
    p.mouse.click(195, 20); p.wait_for_timeout(400); check('P1.14 tapping outside closes', p.locator('.modal').count() == 0)
    k = [x for x in sel(days=60) if x['ty'] == 'ranked']; by = {}; [by.setdefault((x['m'], x['mp']), []).append(x) for x in k]
    def best(l): g = {}; [g.setdefault(x['b'], []).append(x) for x in l]; g = {a: wl(v) for a, v in g.items() if sum(wl(v)) >= 3}; v = max(g.values(), key=lambda v: wilson(*v), default=None); return v and v[0] / sum(v)
    pg(p, 'maps'); p.evaluate("document.querySelector('#mxMore').click()"); p.wait_for_timeout(300); rows = p.evaluate("[...document.querySelectorAll('#mxL .mx')].map((e) => [e.querySelector('.m b').textContent, e.querySelector('.v b').textContent, e.querySelector('.mx-best > span').textContent])"); bad = []
    for name, wr, bt in rows: v = next(x for (m, mp), x in by.items() if mp == name); bb = best(v); num(wr) == pc(*wl(v)) and (bb is None or f'{int(100 * bb + .5)} %' in bt) or bad.append((name, wr, bt, bb))
    check('P1.15 every map rate and best brawler match a manual count', len(rows) == len(by) and not bad, bad)
    p.click('#mxL .mx-h'); p.wait_for_timeout(300); r = p.evaluate("(() => { const m = document.querySelector('#mxL .mx'), r = m.querySelector('.mx-d .v2-row'); return [m.querySelector('.m b').textContent, r.querySelector('.m b').textContent, r.querySelector('.v small').textContent]; })()"); p.click('#mxL .mx-d .v2-row'); p.wait_for_timeout(900)
    check('P1.16 tapping a brawler opens the matching battles', num(tiles(p)[0]) == num(r[2]) and p.locator('#exChips .fchip.on').count() == 2, (r, tiles(p)))
    p.evaluate("[...document.querySelectorAll('.chip')].find((e) => /Bravo/.test(e.textContent)).click()"); p.wait_for_timeout(1200); check('P1.17 changing player updates battles and clears map filters', p.locator('#exChips .fchip.on').count() == 0 and 'Bravo' in p.inner_text('#batT'))
    check('P1.18 no error', not p.errs, p.errs); c.close()
    c, p = page(); st = {'ok': False}; p.route('**/battles.json*', lambda r: r.continue_() if st['ok'] else r.fulfill(status=500, body='x')); go(p)
    check('P1.19 archive down: the last 25 battles stay, with a message', num(tiles(p)[0]) == 25 and 'Impossible de charger' in p.inner_text('#exNote'), (tiles(p), p.inner_text('#exNote'))); st['ok'] = True; p.click('#exNote .lnk'); p.wait_for_timeout(1200); check('P1.20 retry brings everything back', p.is_hidden('#exNote') and num(tiles(p)[0]) == len(sel()), tiles(p)); c.close()
    # ---------- phase 2 : séances, évolution, équipe ----------
    c, p = page(); go(p); comp = [x for x in sel(days=60)]; ses = []; last = None
    for x in comp:
        if last is None or T(x) - last > timedelta(minutes=30): ses.append([])
        ses[-1].append(x); last = T(x)
    s0 = ses[-1]; w, d = wl(s0); tr = [x['tc'] for x in s0 if x['ty'] == 'ranked' and x['tc'] is not None]; got = p.inner_text('#seL .mx-h .v')
    check('P2.1 latest session: wins, losses and trophies', f'{w} V · {d} D' in got and (not tr or num(got.split('\n')[0]) == abs(sum(tr))), (got, w, d, sum(tr)))
    p.evaluate("document.querySelector('#seL .mx-h').click()"); p.wait_for_timeout(300); check('P2.2 the session unfolds every battle', p.locator('#seL .se.open .bt').count() == len(s0), len(s0))
    pg(p, 'forme')
    for _ in range(3):   # la page compte 7 jours depuis maintenant, pas depuis le début des tests : même instant des deux côtés
        now = datetime.now(timezone.utc); mine = [x for x in BAT if x['g'] == 'AAA111']; a = wl([x for x in mine if T(x) >= now - timedelta(days=7)]); z = wl([x for x in mine if now - timedelta(days=14) <= T(x) < now - timedelta(days=7)]); r = (a[0] / sum(a) - z[0] / sum(z)) * 100
        p.evaluate("document.querySelector('#reload').click()"); p.wait_for_timeout(2500); got = p.inner_text('#trB'); ok = f'{pc(*a)} %' in got and (sum(z) < 10 or f'{abs(r):.1f}'.rstrip('0').rstrip('.').replace('.', ',') in got)
        if ok: break
    check('P2.3 trend: rate and difference between two equal periods', ok, (got[:120], r))
    p.evaluate("document.querySelector('.dr-item[data-nav=equipe]').click()"); p.wait_for_timeout(1200); solo = ('soloShowdown', 'duels')
    uni = {(x['t'], x['m'], x['mp'], x['ty'], x['r'], x['g'] if x['m'] in solo else ''): x for x in BAT if x['ty'] in COMP and T(x) >= NOW - timedelta(days=30)}; w, d = wl(uni.values()); t = tiles(p, '#tmB .sts')
    check('P2.4 team: every match counted once', [num(x) for x in t] == [len(uni), w, pc(w, d)], (t, len(uni), w))
    p.click('#tmB .flt button:nth-child(2)'); p.wait_for_timeout(300); g = {}; [g.setdefault(k[1], []).append(v) for k, v in uni.items()]; top = max(g.values(), key=len); check('P2.5 team modes', num(p.inner_text('#tmB .v2-row .m small')) == len(top), len(top))
    p.click('#tmB .flt button:nth-child(1)'); p.wait_for_timeout(300); n = p.inner_text('#tmB .v2-row .m b'); p.click('#tmB .v2-row'); p.wait_for_timeout(900); check('P2.6 tapping a player opens the profile', p.evaluate("document.body.dataset.tab") == 'overview' and n in name_of(p) if (name_of := lambda q: q.evaluate("document.getElementById('hName').textContent")) else 0)
    # ---------- phase 3 : records, face-à-face, brawlers ----------
    p.evaluate("[...document.querySelectorAll('.chip')].find((e) => /Alpha/.test(e.textContent)).click()"); p.evaluate("document.querySelector('.dr-item[data-nav=equipe]').click()"); p.wait_for_timeout(1300); pg(p, 'records'); txt = p.inner_text('#reB'); hi = max(q['p']['AAA111']['tr'] for q in HIST)
    check('P3.1 records: official and observed are told apart', 'Officiel' in txt and 'Plus haut observé' in txt and f'{hi}' in re.sub(r'\s', '', txt), txt[:200])
    p.click('#reC button:nth-child(3)'); p.wait_for_timeout(300); best = n = 0
    for x in [x for x in sel(days=60) if x['ty'] in COMP and x['r'] in ('win', 'loss')]: n = n + 1 if x['r'] == 'win' else 0; best = max(best, n)
    check('P3.2 longest observed streak', f'{best} V' in p.inner_text('#reB'), (best, p.inner_text('#reB')[:200]))
    pg(p, 'duels'); fr = [q for q in HIST if datetime.fromisoformat(q['t'].replace('Z', '+00:00')) >= NOW - timedelta(days=30)]; d = [fr[-1]['p'][g]['tr'] - fr[0]['p'][g]['tr'] for g in ('AAA111', 'BBB222')]; got = [num(x) for x in p.evaluate("[...document.querySelectorAll('#vsB .vs-r:first-child b')].map((e) => e.textContent)")]; check('P3.3 head-to-head gains use the same period', got == [abs(x) for x in d], (got, d))
    p.select_option('#hB', 'AAA111'); p.wait_for_timeout(500); check('P3.4 the same player cannot be picked twice', p.input_value('#hA') != p.input_value('#hB'))
    p.select_option('#hB', 'CCC333') if p.input_value('#hA') != 'CCC333' else None; p.wait_for_timeout(500); check('P3.5 missing Classé data shows a dash, not zero', '—' in p.evaluate("[...document.querySelectorAll('#vsB .vs-r')][1].textContent"))
    p.evaluate("document.querySelector('.dr-item[data-nav=brawlers]').click()"); p.wait_for_timeout(1000); p.fill('#bgQ', 'bro'); p.wait_for_timeout(400); check('P3.6 brawler search', p.locator('#bg .bc').count() == 1 and 'Brock' in p.inner_text('#bg'))
    l = [x for x in sel(days=60, b='BROCK') if x['ty'] in COMP]; check('P3.7 brawler rate', f'{pc(*wl(l))} %' in p.inner_text('#bg .bc-w'), p.inner_text('#bg .bc-w'))
    p.click('#bg .bc'); p.wait_for_timeout(500); check('P3.8 brawler sheet', p.is_visible('.modal .bs-h') and f'{len(l)} combats' in p.inner_text('.modal-act')); p.click('.modal-act .btn'); p.wait_for_timeout(1000); check('P3.9 from the sheet to the battles', num(tiles(p)[0]) == len(sel(days=60, b='BROCK')) and p.locator('.modal').count() == 0, tiles(p))
    # ---------- phase 4 : Classé, état des données, menu ----------
    p.click('#cSeg [data-sub=ranked]'); p.wait_for_timeout(700); l = [x for x in sel() if x['ty'] in RK]; pg(p, 'forme'); t = tiles(p, '#rkB .sts'); check('P4.1 Classé analysis only counts ranked battles', [num(x) for x in t] == [len(l), wl(l)[0], pc(*wl(l))], (t, len(l)))
    p.click('#tbStatus'); p.wait_for_timeout(400); check('P4.2 data status sheet', 'Données à jour' in p.inner_text('.modal')); p.keyboard.press('Escape'); p.wait_for_timeout(300)
    p.click('#menuBtn'); p.wait_for_timeout(500); ins = []
    for _ in range(16): p.keyboard.press('Tab'); ins.append(p.evaluate("!!document.activeElement.closest('#drawer')"))
    p.keyboard.press('Escape'); p.wait_for_timeout(400); check('P4.3 menu keeps keyboard focus, then gives it back', all(ins) and p.evaluate("document.activeElement.id") == 'menuBtn')
    check('P4.4 no error', not p.errs, p.errs); c.close()
    c, p = page(); K = [{'id': 16000000 + k, 'name': n, 'top': [{'rank': i + 1, 'name': f'J{(i + k // 2) % 4}', 'tag': f'T{(i + k // 2) % 4}', 'club': 'C', 'trophies': 2000 - 50 * i} for i in range(3)]} for k, n in enumerate(['SHELLY', 'COLT', 'BULL'])]; ok = {'v': False}; cors = {'access-control-allow-origin': '*'}
    p.route('**/kings*', lambda r: r.fulfill(status=200, content_type='application/json', headers=cors, body=json.dumps({'total': 3, 'updatedAt': '2026-12-25T20:00:00Z', 'brawlers': K})) if ok['v'] else r.abort()); p.route('**/rankings*', lambda r: r.fulfill(status=200, content_type='application/json', headers=cors, body=json.dumps({'items': [{'tag': f'#T{i}', 'name': f'Joueur {i}', 'rank': i + 1, 'trophies': 9000 - i} for i in range(50)]})) if ok['v'] else r.abort())
    go(p, '?p=AAA111#kings'); check('P4.5 live rankings down: clear message and retry, the rest of the site works', 'pas pu' in p.inner_text('#kgState') and p.is_visible('#kgState .btn')); ok['v'] = True; p.click('#kgState .btn'); p.wait_for_timeout(800)
    check('P4.6 crowns are counted from the real rankings', p.inner_text('#kgTop .v2-row .m b') == 'J0' and num(p.inner_text('#kgTop .v2-row .v')) == 2, p.inner_text('#kgTop')); p.click('#kgGrid .v2-row'); p.wait_for_timeout(400); check('P4.7 brawler top 10 sheet', p.locator('.modal .v2-row').count() == 3); p.keyboard.press('Escape'); p.wait_for_timeout(300)
    p.evaluate("document.querySelector('.dr-item[data-nav=monde]').click()"); p.wait_for_timeout(900); p.fill('#wdFind', 'joueur 42'); p.wait_for_timeout(300); check('P4.8 search in the world ranking', p.locator('#wdList .cm:visible').count() == 1 and '#43' in p.inner_text('#wdList'))
    p.evaluate("document.querySelector('.dr-item[data-nav=tierlist]').click()"); p.wait_for_timeout(700); check('P4.8b the draft room opens first in Guides', p.is_visible('#dfCard')); p.click('#gdSeg [data-k=modes]'); p.wait_for_timeout(200); p.click('.gd-b'); p.wait_for_timeout(400); check('P4.9 a guide brawler opens my stats', p.is_visible('.modal .bs-h')); check('P4.10 no error', not p.errs, p.errs); c.close()
    # ---------- V3 : briefing, draft, carnet ----------
    c, p = page(); go(p); live = [e for e in DATA['rotation'] if datetime.strptime(e['end'][:15], '%Y%m%dT%H%M%S').replace(tzinfo=timezone.utc) > NOW]
    pg(p, 'conseils')
    if p.is_visible('#brMore'): p.evaluate("document.querySelector('#brMore').click()"); p.wait_for_timeout(300)
    names = p.evaluate("[...document.querySelectorAll('#brB .br-h b')].map((e) => e.textContent)"); check('V3.1 briefing: only the maps online now, a finished event never shows', sorted(names) == sorted(e['map'] for e in live) and len(live) == len(DATA['rotation']) - 1, names)
    own = {q['tag']: {b['name'] for b in q['brawlers']} for q in DATA['players']}; tags = [q['tag'] for q in DATA['players']]
    def pick(tag, m, mp):
        l = [x for x in sel(tag, 60) if x['ty'] in COMP and x['m'] == m and x['b'] in own[tag]]
        for ok, k in ((lambda x: x['mp'] == mp, 3), (lambda x: True, 5)):
            g = {}; [g.setdefault(x['b'], []).append(x) for x in l if ok(x)]; g = {n: wl(v) for n, v in g.items() if sum(wl(v)) >= k}
            if g: n = max(g, key=lambda n: (wilson(*g[n]), sum(g[n]))); return pc(*g[n]), sum(g[n])
    got = p.evaluate("[...document.querySelectorAll('#brB .br')].map((c) => [c.querySelector('.br-h b').textContent, [...c.querySelectorAll('.br-c')].map((x) => [x.querySelector('.n b')?.textContent, x.querySelector('small:last-child').textContent])])"); bad = []
    for mp, cs in got: ev = next(e for e in live if e['map'] == mp); [bad.append((mp, t, x, pick(t, ev['mode'], mp))) for t, x in zip(tags, cs) if (num(x[0]), num(x[1])) != pick(t, ev['mode'], mp)]
    check('V3.2 briefing: every advice matches an independent count, for the 3 players', len(got) == 7 and all(len(x[1]) == 3 for x in got) and not bad, bad[:4]); check('V3.3 a map never played says « mode »', all('mode' in x[1] for x in next(g for g in got if g[0] == 'Map toute neuve')[1]))
    p.evaluate("[...document.querySelectorAll('#brB .br-h')].find((e) => /Triple/.test(e.textContent)).click()"); p.wait_for_timeout(900); check('V3.4 a map opens the draft room on that map', p.is_visible('#dfCard') and 'Triple Dribble' in p.inner_text('.df-map') and p.evaluate('document.body.dataset.tab') == 'tierlist')
    for i in range(3): p.evaluate(f"document.querySelectorAll('#dfB .df-r')[{i}].querySelector('.df-c').click()"); p.wait_for_timeout(120)
    check('V3.5 one brawler per player', p.locator('.df-c.on').count() == 3 and 'À choisir' not in p.inner_text('.df-slots')); p.evaluate("document.querySelector('.df-c.on').click()"); p.wait_for_timeout(150); check('V3.6 tapping again removes it', p.locator('.df-c.on').count() == 2)
    p.evaluate("document.querySelectorAll('#dfB .df-r')[2].querySelector('.df-c.more').click()"); p.wait_for_timeout(400); r = p.evaluate("[...document.querySelectorAll('.modal .v2-row .m b')].map((e) => e.textContent.toUpperCase())"); check('V3.7 only brawlers the player owns', sorted(r) == sorted(own[tags[2]]), r)
    p.click('.modal .v2-row >> text=Nita'); p.wait_for_timeout(500); p.evaluate("document.querySelectorAll('#dfB .df-r')[1].querySelector('.df-c.more').click()"); p.wait_for_timeout(400); p.click('.modal .v2-row >> text=Nita'); p.wait_for_timeout(500); check('V3.8 the same brawler twice is pointed out', 'Nita' in p.inner_text('.df-s .warn'), p.inner_text('.df-s'))
    p.evaluate("[...document.querySelectorAll('.df-a .btn')].find((e) => /initialiser/.test(e.textContent)).click()"); p.wait_for_timeout(200); check('V3.9 reset', p.locator('.df-c.on').count() == 0)
    p.click('.df-map'); p.wait_for_timeout(400); p.click('.modal .v2-row >> text=Shooting Star'); p.wait_for_timeout(500); check('V3.10 a map that is not online is allowed and says so', 'pas en ligne' in p.inner_text('.df-map'))
    p.evaluate("document.querySelector('.dr-item[data-nav=combats]').click()"); p.wait_for_timeout(1200); E = [x for x in sel(days=60) if x.get('e') and x['ty'] in COMP]; g = {}; [g.setdefault(i, []).append(x) for x in E for i in set(x['e'])]
    def foes(): return p.evaluate("[...document.querySelectorAll('#cnB .v2-list .v2-row')].map((e) => [e.querySelector('.m b').textContent, e.querySelector('.m small').textContent, e.querySelector('.v small').textContent])")
    pg(p, 'maps'); p.click('#cnMore'); p.wait_for_timeout(300); nm = {b['id']: b['name'] for b in DATA['allBrawlers']}; exp = {nm[i]: (len(v), '%d V · %d D' % wl(v)) for i, v in g.items()}; f = foes(); check('V3.11 opponents match an independent count', num(tiles(p, '#cnB .duo-st')[0]) == len(E) and len(f) >= 8 and all(exp[n.upper()] == (num(a.split(' ')[0]), b) for n, a, b in f), f[:3])
    p.click('#cnW .fchip'); p.wait_for_timeout(400); p.click('.modal .v2-row >> text=Équipe ZTH'); p.wait_for_timeout(500); u = {(x['t'], x['mp'], x['m'], x['ty'], x['r']) for x in BAT if x.get('e') and x['ty'] in COMP}; check('V3.12 team: a match played together counts once', num(tiles(p, '#cnB .duo-st')[0]) == len(u), (tiles(p, '#cnB .duo-st'), len(u)))
    p.click('#cnB .v2-list .v2-row'); p.wait_for_timeout(400); check('V3.13 opponent sheet', 'Sur quelles maps' in p.inner_text('.modal')); p.keyboard.press('Escape'); p.wait_for_timeout(300)
    pg(p, 'list'); p.evaluate("document.querySelector('#exDays button:nth-child(3)').click()"); k = next(i for i, x in enumerate(reversed(sel(days=60))) if x.get('e')); p.wait_for_timeout(300)
    if k < 10: p.evaluate(f"document.querySelectorAll('#batL .bt')[{k}].click()"); p.wait_for_timeout(400); check('V3.14 battle detail shows both teams', p.locator('.lineup .r').nth(0).locator('img').count() == 3 and p.locator('.lineup .r').nth(1).locator('img').count() == 3)
    check('V3.15 no error', not p.errs, p.errs); c.close()
    c, p = page(); p.route('**/data.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({**DATA, 'rotation': []}))); p.route('**/battles.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'updatedAt': DATA['updatedAt'], 'battles': [{k: v for k, v in x.items() if k not in 'ae'} for x in BAT]}))); go(p); n = num(tiles(p)[0]); pg(p, 'maps'); hid = p.is_hidden('#cnCard') and p.is_visible('#mxCard'); pg(p, 'conseils')
    check('V3.16 no events: clear message; no teams saved: the opponents card is not shown empty; nothing breaks', 'ne sont pas disponibles' in p.inner_text('#brB') and hid and n == len(sel()) and not p.errs, (p.inner_text('#brB'), p.errs)); c.close()
    # ---------- skins ----------
    c, p = page(); st = {'ok': False}; p.route('**/skins.json*', lambda r: r.continue_() if st['ok'] else r.fulfill(status=500, body='x')); go(p, 'skins.html'); SK = json.load(open(os.path.join(SITE, 'skins.json')))['groups']
    check('K1 the old address opens the section inside the app', p.evaluate("document.body.dataset.tab") == 'skins' and p.is_visible('#menuBtn') and p.is_visible('#tabs'), p.url); check('K2 loading fails: message and retry', p.is_visible('#skB .btn')); st['ok'] = True; p.click('#skB .btn'); p.wait_for_timeout(700)
    own = sum(x[1] for g in SK for x in g['skins']); t = tiles(p, '#skTop'); check('K3 owned and missing skins', [num(t[0]), num(t[1])] == [own, sum(len(g['skins']) for g in SK) - own], t)
    p.click('.sk-b:nth-child(5)'); p.wait_for_timeout(200); p.click('#skF button:nth-child(2)'); p.wait_for_timeout(300); check('K4 rarity and missing filters', p.locator('#skB figure').count() == sum(1 - x[1] for x in SK[4]['skins'])); p.fill('#skQ', 'zzz'); p.wait_for_timeout(300); check('K5 empty search', 'Aucun skin' in p.inner_text('#skB'))
    p.fill('#skQ', ''); p.wait_for_timeout(300); p.click('#skF button:nth-child(4)'); p.wait_for_timeout(300); XC = json.load(open(os.path.join(SITE, 'skins.json')))['excl']; ow = {x[0] for g in SK for x in g['skins'] if x[1]}
    check('K8 exclusive filter: every owned one with its badge, then the others by family', p.locator('#skB figure').count() == p.locator('#skB .sk-x').count() == len(XC['own']) == len(ow & set(XC['own'])) and p.locator('#skB dt').count() == len(XC['missing']) and str(sum(len(x[1]) for x in XC['missing'])) in p.inner_text('#skB h3:nth-of-type(2)'), p.inner_text('#skB')[:300])
    p.fill('#skQ', 'star shelly'); p.wait_for_timeout(300); check('K9 search also finds an exclusive skin he does not own', 'Star Shelly' in p.inner_text('#skB dd') and p.locator('#skB figure').count() == 0)
    p.click('#moreBtn'); p.wait_for_timeout(300); check('K6 still in the actions menu', p.is_visible('#skinsBtn')); check('K7 no error', not p.errs, p.errs); c.close()
    # ---------- toutes les tailles ----------
    for wd, h in ((375, 812), (390, 844), (430, 932), (768, 1024), (1440, 900)):
        c, p = page(viewport={'width': wd, 'height': h}); go(p, ms=2000)
        for tab in ('overview', 'combats', 'combats/maps', 'combats/forme', 'combats/conseils', 'brawlers', 'equipe', 'equipe/rangs', 'equipe/duels', 'equipe/records', 'tierlist', 'monde', 'kings', 'vitrine', 'skins'):
            if '/' in tab: pg(p, tab.split('/')[1])
            else: p.evaluate(f"document.querySelector('.dr-item[data-nav={tab}]').click()"); p.wait_for_timeout(600)
            out = p.evaluate("[document.documentElement.scrollWidth - innerWidth, [...document.querySelectorAll('.pane.on .card *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !e.closest('.scroll, .tablewrap, .chips, .waves, .vi-v, svg'); }).slice(0, 3).map((e) => e.className)]")
            small = [] if not tab.startswith('combats') else p.evaluate("[...document.querySelectorAll('#exCard button, #mxCard button, #exCard input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height < 40; }).map((e) => e.className + ':' + e.textContent.slice(0, 15))")
            check(f'S {wd}px {tab}: nothing overflows, no tiny button', out[0] <= 1 and not out[1] and not small, (out, small))
        c.close()
    c, p = page(reduced_motion='reduce'); go(p); p.evaluate("document.querySelector('#batL .bt').click()"); p.wait_for_timeout(80); check('R1 reduced motion: no sheet animation', p.evaluate("getComputedStyle(document.querySelector('.modal')).animationName") == 'none' and not p.errs, p.errs); c.close(); b.close()
bad = [n for n, ok in res if not ok]; print(f'\n{len(res) - len(bad)}/{len(res)} passed'); sys.exit(1 if bad else 0)
