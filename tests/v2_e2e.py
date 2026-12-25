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
num = lambda s: int(re.sub(r'\D', '', s) or -1)
IGN = lambda m: 'ERR_' in m or 'Failed to load' in m or 'Service Worker' in m
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    def page(q='?p=AAA111#combats', **kw):
        c = b.new_context(**{'viewport': {'width': 390, 'height': 844}, 'service_workers': 'block', 'has_touch': True, **kw}); p = c.new_page(); p.errs = []
        p.on('pageerror', lambda e: p.errs.append(str(e))); p.on('console', lambda m: m.type in ('error', 'warning') and not IGN(m.text) and p.errs.append(m.text)); return c, p
    def go(p, q='?p=AAA111#combats', ms=2600): p.goto(URL + q); p.wait_for_timeout(ms)
    tiles = lambda p, s='#exSum': p.evaluate("s => [...document.querySelectorAll(s + ' .st b')].map((e) => e.textContent)", s)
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
    def best(l): g = {}; [g.setdefault(x['b'], []).append(x) for x in l]; g = {a: wl(v) for a, v in g.items() if sum(wl(v)) >= 3}; return max((v[0] / sum(v) for v in g.values()), default=None)
    p.evaluate("document.querySelector('#mxMore').click()"); p.wait_for_timeout(300); rows = p.evaluate("[...document.querySelectorAll('#mxL .mx')].map((e) => [e.querySelector('.m b').textContent, e.querySelector('.v b').textContent, e.querySelector('.mx-best > span').textContent])"); bad = []
    for name, wr, bt in rows: v = next(x for (m, mp), x in by.items() if mp == name); bb = best(v); num(wr) == pc(*wl(v)) and (bb is None or f'{int(100 * bb + .5)} %' in bt) or bad.append((name, wr, bt, bb))
    check('P1.15 every map rate and best brawler match a manual count', len(rows) == len(by) and not bad, bad)
    p.click('#mxL .mx-h'); p.wait_for_timeout(300); r = p.evaluate("(() => { const m = document.querySelector('#mxL .mx'), r = m.querySelector('.mx-d .v2-row'); return [m.querySelector('.m b').textContent, r.querySelector('.m b').textContent, r.querySelector('.v small').textContent]; })()"); p.click('#mxL .mx-d .v2-row'); p.wait_for_timeout(900)
    check('P1.16 tapping a brawler opens the matching battles', num(tiles(p)[0]) == num(r[2]) and p.locator('#exChips .fchip.on').count() == 2, (r, tiles(p)))
    p.evaluate("[...document.querySelectorAll('.chip')].find((e) => /Bravo/.test(e.textContent)).click()"); p.wait_for_timeout(1200); check('P1.17 changing player updates battles and clears map filters', p.locator('#exChips .fchip.on').count() == 0 and 'Bravo' in p.inner_text('#batT'))
    check('P1.18 no error', not p.errs, p.errs); c.close()
    c, p = page(); st = {'ok': False}; p.route('**/battles.json*', lambda r: r.continue_() if st['ok'] else r.fulfill(status=500, body='x')); go(p)
    check('P1.19 archive down: the last 25 battles stay, with a message', num(tiles(p)[0]) == 25 and 'Impossible de charger' in p.inner_text('#exNote'), (tiles(p), p.inner_text('#exNote'))); st['ok'] = True; p.click('#exNote .lnk'); p.wait_for_timeout(1200); check('P1.20 retry brings everything back', p.is_hidden('#exNote') and num(tiles(p)[0]) == len(sel()), tiles(p)); c.close()
    #PHASE2
    # ---------- toutes les tailles ----------
    for wd, h in ((375, 812), (390, 844), (430, 932), (768, 1024), (1440, 900)):
        c, p = page(viewport={'width': wd, 'height': h}); go(p, ms=2000)
        for tab in ('overview', 'combats', 'brawlers', 'equipe'):
            p.evaluate(f"document.querySelector('.dr-item[data-nav={tab}]').click()"); p.wait_for_timeout(600)
            out = p.evaluate("[document.documentElement.scrollWidth - innerWidth, [...document.querySelectorAll('.pane.on .card *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !e.closest('.scroll, .tablewrap, .chips, svg'); }).slice(0, 3).map((e) => e.className)]")
            small = [] if tab != 'combats' else p.evaluate("[...document.querySelectorAll('#exCard button, #mxCard button, #exCard input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height < 40; }).map((e) => e.className + ':' + e.textContent.slice(0, 15))")
            check(f'S {wd}px {tab}: nothing overflows, no tiny button', out[0] <= 1 and not out[1] and not small, (out, small))
        c.close()
    c, p = page(reduced_motion='reduce'); go(p); p.evaluate("document.querySelector('#batL .bt').click()"); p.wait_for_timeout(80); check('R1 reduced motion: no sheet animation', p.evaluate("getComputedStyle(document.querySelector('.modal')).animationName") == 'none' and not p.errs, p.errs); c.close(); b.close()
bad = [n for n, ok in res if not ok]; print(f'\n{len(res) - len(bad)}/{len(res)} passed'); sys.exit(1 if bad else 0)
