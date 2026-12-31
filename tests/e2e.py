#!/usr/bin/env python3
"""End-to-end tests of the rendered site in a real browser (Playwright for Python: pip install playwright && playwright install chromium).
Usage: python3 tests/e2e.py        (needs node: it builds a fixture with the real pipeline)"""
import json, os, shutil, subprocess, sys, tempfile, threading, functools, http.server, time, re
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = tempfile.mkdtemp(prefix='zth-e2e-'); SITE = os.path.join(TMP, 'site')
shutil.copytree(os.path.join(ROOT, 'site'), SITE)
subprocess.run(['node', os.path.join(ROOT, 'tests/make-fixture.mjs'), SITE], check=True, stdout=subprocess.DEVNULL)
GOOD = json.load(open(os.path.join(SITE, 'data.json')))
from PIL import Image, ImageDraw   # a blue profile icon served from the local /cdn path (the site uses /cdn on localhost)
os.makedirs(os.path.join(SITE, 'cdn/profile-icons/regular'), exist_ok=True)
ic = Image.new('RGBA', (96, 96), (12, 20, 40, 255)); dr = ImageDraw.Draw(ic); dr.ellipse((12, 12, 84, 84), fill=(30, 110, 255, 255)); dr.rectangle((36, 36, 60, 60), fill=(255, 255, 255, 255))
ic.save(os.path.join(SITE, 'cdn/profile-icons/regular/28000001.png'))

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Cache-Control', 'max-age=600'); super().end_headers()   # like GitHub Pages: tests that stale HTTP cache is not used
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=SITE)); PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/'
results = []
def check(name, cond, extra=''):
    results.append((name, bool(cond))); print(('PASS ' if cond else 'FAIL ') + name + (' -> ' + str(extra) if not cond and extra != '' else ''), flush=True)
def ignorable(m): return '/cdn/' in m or 'ERR_' in m or 'Failed to load resource' in m or '404' in m or '503' in m or '500' in m
def ctx(b, **kw): return b.new_context(viewport={'width': 390, 'height': 844}, **kw)
def settle(p, ms=2600): p.wait_for_timeout(ms)
def name_of(p): return p.evaluate("document.getElementById('hName').textContent")

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    # ---- A. normal load, no console errors, deep link ----
    c = ctx(b, service_workers='block'); p = c.new_page(); errs = []; p.clock.set_fixed_time('2026-11-26T12:00:00Z')   # the fixture's battles are from that month
    p.on('pageerror', lambda e: errs.append(str(e))); p.on('console', lambda m: m.type == 'error' and not ignorable(m.text) and errs.append(m.text))
    p.goto(URL + '?p=BBB222#combats'); settle(p)
    check('A1 page renders the selected player from ?p=', 'P_BBB222' in name_of(p), name_of(p))
    check('A2 #combats opens the Combats tab', p.evaluate("(document.querySelector('.pane.on') || {dataset: {}}).dataset.pane") == 'combats')
    check('A3 no JS/console errors', not errs, errs)
    check('A4 error banner hidden on success', p.is_hidden('#loadErr'))
    p.evaluate("[...document.querySelectorAll('.seg button')].find((b) => b.dataset.sub === 'ranked').click()"); settle(p, 600); p.evaluate("document.querySelector('.pane.on .subnav [data-pg=forme]').click()"); settle(p, 900)
    cal = p.evaluate("(() => { const g = document.querySelector('#wrCal .cal-grid'), c = [...g.querySelectorAll('.cal-cell.g')], R = g.parentElement.getBoundingClientRect().right + 1; return { wins: c.length, visible: c.filter((e) => getComputedStyle(e).opacity === '1' && e.getBoundingClientRect().width > 0).length, overflow: [...g.children].filter((e) => e.getBoundingClientRect().right > R).length }; })()")
    check('A5 Ranked calendar: days >= 50% are visible and all 7 columns fit in the card (regressions: .g glyph class, 1fr overflow)', cal['wins'] > 0 and cal['visible'] == cal['wins'] and cal['overflow'] == 0, cal)
    p.evaluate("[...document.querySelectorAll('.seg button')].find((b) => /tout/i.test(b.textContent)).click()"); settle(p, 500)
    p.evaluate("document.getElementById('moreBtn').click()"); settle(p, 400); p.evaluate("document.getElementById('card').click()"); settle(p, 2500)
    im = p.evaluate("(() => { const i = document.querySelector('.card-prev'); return i ? [i.naturalWidth, i.naturalHeight] : null; })()")
    check('A6 shareable card: 1080x1350 PNG preview opens', im == [1080, 1350], im)
    with p.expect_download(timeout=15000) as dl:
        p.evaluate("[...document.querySelectorAll('.modal-act .btn')].find((b) => /HD/.test(b.textContent)).click()")
    path = dl.value.path(); import struct; hdr = open(path, 'rb').read(24); wh = struct.unpack('>II', hdr[16:24])
    check('A7 shareable card: HD download is a 2160x2700 PNG', hdr[:8] == b'\x89PNG\r\n\x1a\n' and wh == (2160, 2700), wh)
    open(os.path.join(TMP, 'card.png'), 'wb').write(p.evaluate("fetch(document.querySelector('.card-prev').src).then(r => r.arrayBuffer()).then(b => Array.from(new Uint8Array(b)))") and bytes(p.evaluate("fetch(document.querySelector('.card-prev').src).then(r => r.arrayBuffer()).then(b => Array.from(new Uint8Array(b)))")))
    p.keyboard.press('Escape'); settle(p, 500)
    p.evaluate("document.querySelector('.pane.on .subnav [data-pg=maps]').click()"); settle(p, 500)
    for vw in (1440, 390):
        p.set_viewport_size({'width': vw, 'height': 900}); settle(p, 500)
        xs = p.evaluate("[...document.querySelectorAll('#mxL .mx-h .m')].map((e) => Math.round(e.getBoundingClientRect().left))")
        check(f'A8 performance per map: names aligned on every row at {vw}px', len(xs) > 1 and len(set(xs)) == 1, xs)
    p.set_viewport_size({'width': 390, 'height': 844}); settle(p, 400)
    def accent(): return p.evaluate("(() => { const v = getComputedStyle(document.body).getPropertyValue('--accent').trim(); const m = v.match(/^#(..)(..)(..)$/); if (!m) return [v, null]; const [r, g, b] = m.slice(1).map((h) => parseInt(h, 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [v, Math.round((h * 60 + 360) % 360)]; })()")
    settle(p, 800); a1 = accent()
    check('A9 the accent is the ember of the icon', a1[0].upper() == '#FF5A2C', a1)
    p.evaluate("[...document.querySelectorAll('.chip')].find((e) => /P_AAA/.test(e.textContent)).click()"); settle(p, 1500)
    check('A10 the accent stays the same for every player', accent() == a1 and 'P_AAA111' in name_of(p), accent())
    p.evaluate("[...document.querySelectorAll('.chip')].find((e) => /P_BBB/.test(e.textContent)).click()"); settle(p, 1500)
    # ---- J. navigation back / forward ----
    p.click('.dock-btn[data-go=brawlers]'); settle(p, 600)
    check('J1 tab click updates the hash', p.evaluate('location.hash') == '#brawlers')
    p.go_back(); settle(p, 700)
    check('J2 browser back returns to the previous tab', p.evaluate("(document.querySelector('.pane.on') || {dataset: {}}).dataset.pane") == 'combats', p.evaluate('location.hash'))
    p.go_forward(); settle(p, 700)
    check('J3 browser forward works', p.evaluate("(document.querySelector('.pane.on') || {dataset: {}}).dataset.pane") == 'brawlers')
    check('J4 the ?p= parameter survives tab navigation', 'p=BBB222' in p.evaluate('location.search'))
    # ---- B/C/D/E: failure injection (service worker blocked so page.route sees every request) ----
    state = {'mode': 'ok', 'hits': 0, 'data': GOOD}
    def handler(route):
        state['hits'] += 1; m = state['mode']
        if m == 'ok': return route.fulfill(status=200, content_type='application/json', body=json.dumps(state['data']))
        if m == 'slow': time.sleep(0.8); return route.fulfill(status=200, content_type='application/json', body=json.dumps(state['data']))
        if m == '500': return route.fulfill(status=500, body='boom')
        if m == 'bad': return route.fulfill(status=200, content_type='application/json', body='{"players": [')
        if m == 'missing-fields': return route.fulfill(status=200, content_type='application/json', body=json.dumps({'updatedAt': GOOD['updatedAt'], 'players': [{'tag': 'X', 'name': 'Y'}]}))
        if m == 'empty': return route.fulfill(status=200, content_type='application/json', body='{}')
        if m == 'abort': return route.abort()
    c2 = ctx(b, service_workers='block'); q = c2.new_page(); e2 = []
    q.on('pageerror', lambda e: e2.append(str(e))); q.route('**/data.json*', handler)
    state['mode'] = '500'; q.goto(URL + '?p=AAA111'); settle(q, 1800)
    check('B1 first load fails: error banner shown, not stuck on loading', q.is_visible('#loadErr') and not q.evaluate("document.body.classList.contains('loading')"))
    check('B2 error message explains the failure', 'Impossible' in q.inner_text('#loadErrMsg'))
    state['mode'] = 'ok'; q.click('#retry'); settle(q, 1800)
    check('B3 retry button recovers and renders', q.is_hidden('#loadErr') and 'P_' in name_of(q), name_of(q))
    state['mode'] = 'bad'; q.evaluate("window.dispatchEvent(new Event('online'))"); settle(q, 800)
    check('C1 malformed JSON: error shown and last good data kept', q.is_visible('#loadErr') and 'P_' in name_of(q))
    for mode in ('missing-fields', 'empty', 'abort', '500'):
        state['mode'] = mode; q.evaluate("window.dispatchEvent(new Event('online'))"); settle(q, 700)
        check(f'C2 [{mode}] never replaces good data with broken data', q.is_visible('#loadErr') and 'P_' in name_of(q), name_of(q))
    state['mode'] = 'ok'; q.evaluate("window.dispatchEvent(new Event('online'))"); settle(q, 700)
    check('C3 recovery hides the banner again', q.is_hidden('#loadErr'))
    # D. overlapping refreshes share one request
    state['mode'] = 'slow'; state['hits'] = 0
    q.evaluate("for (let i = 0; i < 5; i++) window.dispatchEvent(new Event('online'))"); settle(q, 1500)
    check('D1 five simultaneous refreshes make a single request', state['hits'] == 1, state['hits'])
    # E. older data must not replace newer data
    state['mode'] = 'ok'; old = json.loads(json.dumps(GOOD)); old['updatedAt'] = '2026-01-01T00:00:00.000Z'; old['players'][0]['name'] = 'P_OLDER'; state['data'] = old
    q.evaluate("window.dispatchEvent(new Event('online'))"); settle(q, 800)
    check('E1 an older data.json does not overwrite newer data', 'P_OLDER' not in name_of(q) and 'P_' in name_of(q), name_of(q))
    # partial failure shown
    part = json.loads(json.dumps(GOOD)); part['updatedAt'] = '2099-01-01T00:00:00.000Z'; part['players'][1]['stale'] = True; part['players'][1]['staleSince'] = '2026-11-20T10:00:00.000Z'; part['failed'] = [part['players'][1]['tag']]; part['partial'] = True; state['data'] = part
    q.evaluate("window.dispatchEvent(new Event('online'))"); settle(q, 900)
    check('F1 partial update is announced in the banner', q.is_visible('#staleBar') and 'partielle' in q.inner_text('#staleBar'), q.inner_text('#staleBar'))
    q.evaluate(f"document.querySelectorAll('#tabs, .chips, [data-tag]').length"); 
    check('E2 no uncaught errors during failure scenarios', not e2, e2)
    c2.close()
    # ---- G/H/F: real service worker ----
    c3 = ctx(b); s = c3.new_page(); s.goto(URL + '?p=AAA111'); settle(s, 3200)
    s.reload(); settle(s, 2200)
    check('G0 service worker controls the page', s.evaluate('!!navigator.serviceWorker.controller'))
    for i in range(3): s.evaluate("fetch('data.json?t=' + Date.now() + Math.random())"); s.wait_for_timeout(200)
    keys = s.evaluate("caches.open('zth-data').then(c => c.keys()).then(k => k.map(r => r.url))")
    check('G1 JSON cache keys ignore the ?t= timestamp (one entry per file)', len([k for k in keys if k.endswith('/data.json')]) == 1 and all('?' not in k for k in keys), keys)
    c3.set_offline(True)
    r = s.evaluate("fetch('data.json?t=' + Date.now()).then(async r => [r.status, r.headers.get('x-zth-cache'), (await r.json()).players.length])")
    check('F2 offline: latest cached JSON is served', r[0] == 200 and r[1] == '1' and r[2] >= 1, r)
    r = s.evaluate("fetch('never-cached.json').then(async r => [r.status, r.headers.get('content-type'), await r.text()])")
    check('F3 offline + not cached: meaningful JSON error, never index.html', r[0] == 503 and 'json' in r[1] and '"error"' in r[2] and '<html' not in r[2].lower(), r)
    s.reload(); settle(s, 2600)
    check('F4 offline reload still shows the saved statistics', 'P_' in name_of(s), name_of(s))
    check('F5 offline reload announces offline mode', 'Hors ligne' in s.inner_text('#staleBar'), s.inner_text('#staleBar'))
    c3.set_offline(False)
    # server answers with an error / garbage: cache is not overwritten
    good_txt = open(os.path.join(SITE, 'data.json')).read()
    open(os.path.join(SITE, 'data.json'), 'w').write('{broken')
    r = s.evaluate("fetch('data.json?t=' + Date.now()).then(async r => [r.status, r.headers.get('x-zth-cache'), (await r.json()).players.length])")
    check('G2 garbage from the server is not cached and the last good copy is served', r[0] == 200 and r[1] == '1', r)
    os.remove(os.path.join(SITE, 'data.json'))
    r = s.evaluate("fetch('data.json?t=' + Date.now()).then(async r => [r.status, r.headers.get('x-zth-cache')])")
    check('G3 missing JSON file (404) falls back to the cached copy, not index.html', r[0] == 200 and r[1] == '1', r)
    open(os.path.join(SITE, 'data.json'), 'w').write(good_txt)
    # ---- H. new deployment replaces the old app ----
    cur_build = re.search(r"BUILD = '([^']+)'", open(os.path.join(SITE, 'sw.js')).read()).group(1)
    for f in ('sw.js', 'assets/js/app.js'):
        pth = os.path.join(SITE, f); t = open(pth).read(); open(pth, 'w').write(t.replace(f"BUILD = '{cur_build}'", "BUILD = 'v99'"))
    s.evaluate("navigator.serviceWorker.getRegistration().then(r => r.update())"); settle(s, 4500)
    names = s.evaluate("caches.keys()")
    check('H1 new deployment: old shell cache deleted, new one created, data cache kept', 'zth-shell-v99' in names and f'zth-shell-{cur_build}' not in names and 'zth-data' in names, names)
    check('H2 page now runs the new version', 'Version v99' in s.inner_text('.foot'), s.inner_text('.foot')[-40:])
    c3.close()
    # ---- I. timezone independence ----
    snap = {}
    for tz in ('Europe/Zurich', 'America/Los_Angeles', 'Pacific/Kiritimati'):
        cz = ctx(b, timezone_id=tz, service_workers='block'); z = cz.new_page(); z.goto(URL + '?p=AAA111#combats'); settle(z, 2800)
        z.evaluate("document.querySelector('.bt[data-b]').click()"); settle(z, 900)
        snap[tz] = (z.evaluate("(document.querySelector('#specCap')||{}).textContent || ''"), re.sub(r'\s+', ' ', z.evaluate("(document.querySelector('.bd-grid')||{}).textContent || ''")))
        cz.close()
    vals = set(snap.values())
    check('I1 hour-based statistics and battle times are identical in every visitor timezone', len(vals) == 1 and all(v[1] for v in vals), snap)
    # ---- K. responsive: no horizontal overflow on any tab ----
    for (w, h) in ((320, 640), (390, 844), (768, 1024), (1280, 800), (844, 390)):
        cr = b.new_context(viewport={'width': w, 'height': h}, service_workers='block'); r = cr.new_page(); r.goto(URL + '?p=AAA111'); settle(r, 2000)
        for tab in ('overview', 'combats', 'brawlers', 'equipe', 'tierlist', 'monde', 'kings'):
            r.evaluate(f"document.querySelector('.dr-item[data-nav={tab}]').click()"); r.wait_for_timeout(500)
            sw = r.evaluate('document.documentElement.scrollWidth - innerWidth')
            check(f'K {w}x{h} {tab}: no horizontal overflow', sw <= 1, sw)
        cr.close()
    # ---- L. home screen (squad picker) on a fresh visit ----
    c4 = ctx(b, service_workers='block'); h = c4.new_page(); h.goto(URL); settle(h, 2600)
    check('L1 fresh visit (no ?p=) shows the home screen, app hidden', h.is_visible('#homeScreen') and not h.is_visible('.hero'))
    check('L2 home screen lists every squad player', h.evaluate("document.querySelectorAll('#homeGrid .sq-card').length") == len(GOOD['players']))
    h.evaluate("document.querySelector('#homeGrid .sq-card[aria-current=\"false\"], #homeGrid .sq-card').click()"); settle(h, 1200)
    check('L3 picking a player enters the app and hides the home screen', h.is_hidden('#homeScreen') and h.is_visible('.hero') and 'P_' in name_of(h))
    h.reload(); settle(h, 2400)
    check('L4 reloading after entering does not show the home screen again', h.is_hidden('#homeScreen') and h.is_visible('.hero'))
    h.click('#brandHome'); settle(h, 600)
    check('L5 clicking the logo returns to the home screen', h.is_visible('#homeScreen') and not h.is_visible('.hero'))
    c4.close()
    c5 = ctx(b, service_workers='block'); h2 = c5.new_page(); h2.goto(URL + '?p=BBB222'); settle(h2, 2400)
    check('L6 a direct ?p= link skips the home screen', h2.is_hidden('#homeScreen') and 'P_BBB222' in name_of(h2))
    c5.close()
    # ---- M. new home screen: cinematic nav + sections ----
    c6 = ctx(b, service_workers='block'); m = c6.new_page(); m.goto(URL); settle(m, 2600)
    check('M1 home screen shows the hero title and team section', m.is_visible('.home-title') and m.is_visible('#homeTeam'))
    m.click('#homeEnter'); settle(m, 1200)
    check('M2 the main button enters the app on the overview tab', m.is_hidden('#homeScreen') and m.is_visible('.hero') and '#overview' in m.url)
    m.click('#brandHome'); settle(m, 600); m.click('#menuBtn'); settle(m, 500); m.click('.dr-item[data-nav=tierlist]'); settle(m, 1200)
    check('M3 "Guides" in the menu enters the app on the guides tab', m.is_hidden('#homeScreen') and '#tierlist' in m.url, m.url)
    c6.close()
    b.close()
bad = [n for n, ok in results if not ok]
print(f'\n{len(results) - len(bad)}/{len(results)} passed'); sys.exit(1 if bad else 0)
