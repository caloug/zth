#!/usr/bin/env python3
"""Le Bilan dans un vrai navigateur : bandeau, story, image 1080×1920. Usage : python3 tests/bilan_e2e.py   (CHROME=/chemin/chrome si besoin)"""
import functools, http.server, io, os, re, shutil, struct, subprocess, sys, tempfile, threading
from datetime import datetime, timezone
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import rich_fixture
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SITE = os.path.join(tempfile.mkdtemp(prefix='zth-bilan-'), 'site'); shutil.copytree(os.path.join(ROOT, 'site'), SITE)
subprocess.run(['node', os.path.join(ROOT, 'tests/make-fixture.mjs'), SITE], check=True, stdout=subprocess.DEVNULL); NOW = datetime(2026, 12, 31, 12, tzinfo=timezone.utc); DATA, BAT, HIST = rich_fixture.build(SITE, NOW)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=SITE)); threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{srv.server_address[1]}/'
res = []
def check(n, ok, extra=''): res.append((n, bool(ok))); print(('PASS ' if ok else 'FAIL ') + n + (f' -> {extra}' if not ok else ''), flush=True)
IGN = lambda m: 'ERR_' in m or 'Failed to load' in m or 'Service Worker' in m or 'GL Driver' in m
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    def page(w=390, h=844, init='', q='?p=AAA111#overview', **kw):
        c = b.new_context(viewport={'width': w, 'height': h}, service_workers='block', has_touch=True, accept_downloads=True, **kw); p = c.new_page(); p.errs = []; p.clock.set_fixed_time(NOW)
        if init: p.add_init_script(init)
        p.on('pageerror', lambda e: p.errs.append(str(e))); p.on('console', lambda m: m.type in ('error', 'warning') and not IGN(m.text) and p.errs.append(m.text)); p.goto(URL + q); p.wait_for_timeout(2600); return c, p
    big = lambda p: p.inner_text('.bil-t > b'); on = lambda p: p.locator('.bil-p .on').count()
    c, p = page(); check('B1 banner on the overview', p.is_visible('.bil-open') and 'Fin 2026' in p.inner_text('#bilanCard')); p.click('.bil-open'); p.wait_for_timeout(500)
    n = sum(x['g'] == 'AAA111' for x in BAT); check('B2 first card = battles counted by hand', int(re.sub(r'\D', '', big(p))) == n, (big(p), n)); check('B3 exact dates, never the whole year', re.search(r'novembre au 31\sdécembre 2026', p.inner_text('.bil-who')), p.inner_text('.bil-who'))
    total = p.locator('.bil-p i').count(); check('B4 5 or 6 cards, then the team', total in (6, 7), total); check('B5 the page behind is locked', p.evaluate("document.querySelector('.wrap').inert && getComputedStyle(document.documentElement).overflow === 'hidden'"))
    p.touchscreen.tap(330, 400); p.wait_for_timeout(200); a = on(p); p.touchscreen.tap(40, 400); p.wait_for_timeout(200); check('B6 tap right and left', (a, on(p)) == (2, 1), (a, on(p)))
    swipe = """([a, b]) => { const n = document.querySelector('.bil-c'), f = (t, x) => { const o = new Touch({ identifier: 1, target: n, clientX: x, clientY: 400 }); n.dispatchEvent(new TouchEvent(t, { bubbles: true, touches: t === 'touchend' ? [] : [o], changedTouches: [o] })); }; f('touchstart', a); f('touchend', b); }"""
    p.evaluate(swipe, [300, 100]); a = on(p); p.evaluate(swipe, [10, 250]); check('B7 swipe, and the side menu stays closed', (a, on(p)) == (2, 1) and p.locator('.drawer.open').count() == 0, (a, on(p)))
    for _ in range(total - 1): p.keyboard.press('ArrowRight')
    check('B8 arrows reach the team card', on(p) == total and 'équipe' in p.inner_text('.bil-who')); p.click('.bil-s button:nth-child(3)'); p.wait_for_timeout(200); check('B9 7 days', on(p) == 1 and '24 au 31' in p.inner_text('.bil-who'), p.inner_text('.bil-who'))
    for _ in range(12): p.keyboard.press('Tab')
    check('B10 focus stays inside', p.evaluate("!!document.activeElement.closest('.bil')")); p.keyboard.press('Escape'); p.wait_for_timeout(400); check('B11 Escape closes and unlocks', p.locator('.bil').count() == 0 and not p.evaluate("document.querySelector('.wrap').inert || document.documentElement.classList.contains('md-lock')"))
    p.click('#menuBtn'); p.wait_for_timeout(400); p.click('#bilanBtn'); p.wait_for_timeout(600); check('B12 menu entry', p.is_visible('.bil')); p.click('.bil-go'); p.wait_for_selector('.bil-img', timeout=9000)
    png = bytes(p.evaluate("fetch(document.querySelector('.bil-img').src).then((r) => r.arrayBuffer()).then((a) => [...new Uint8Array(a)])")); check('B13 PNG 1080×1920', png[:4] == b'\x89PNG' and struct.unpack('>II', png[16:24]) == (1080, 1920))
    with p.expect_download() as d: p.click('.bil-a a')
    check('B14 saving downloads the picture', d.value.suggested_filename == 'zth-bilan-Alpha-fin2026.png', d.value.suggested_filename)
    p.click('[aria-label="Fermer le bilan"]'); p.wait_for_timeout(400); p.click('.bil-off'); p.reload(); p.wait_for_timeout(2600); check('B15 dismissed banner stays away', p.is_hidden('#bilanCard')); check('B16 no error', not p.errs, p.errs); c.close()
    # partage natif ; image distante sans autorisation CORS : laissée de côté, la toile reste exportable
    c, p = page(init="navigator.canShare = () => true; navigator.share = async (o) => { window.__s = [o.files.length, o.files[0].type, o.files[0].size]; }")
    p.route('**/cdn/brawlers/**', lambda r: r.fulfill(status=302, headers={'location': 'http://localhost:%d/icon-192.png' % srv.server_address[1]})); p.click('.bil-open'); p.click('.bil-go'); p.wait_for_selector('.bil-img', timeout=9000); p.click('.bil-a button'); p.wait_for_timeout(200)
    s = p.evaluate('window.__s'); check('B17 native share gets a real PNG file, canvas never tainted', s and s[:2] == [1, 'image/png'] and s[2] > 20000 and p.locator('.bil-a a').count() == 1, s); c.close()
    c, p = page(init="Object.defineProperty(window, 'localStorage', { get() { throw new Error('no'); } })"); p.click('.bil-off'); check('B18 no storage: dismissing still works', p.is_hidden('#bilanCard'), p.errs); c.close()
    for w, h in ((320, 568), (768, 1024), (1280, 800)):
        c, p = page(w, h, reduced_motion='reduce'); p.click('.bil-open'); bad = []
        for i in range(p.locator('.bil-p i').count()):
            o = p.evaluate("(() => { const f = document.querySelector('.bil-f').getBoundingClientRect(), t = [...document.querySelectorAll('.bil-t > *')].filter((e) => !e.hidden).map((e) => { const r = document.createRange(); r.selectNodeContents(e); return e.tagName === 'IMG' ? e.getBoundingClientRect() : r.getBoundingClientRect(); }), s = document.querySelector('.bil-s').getBoundingClientRect(), a = document.querySelector('.bil-a').getBoundingClientRect(); return t.every((r) => r.left >= f.left && r.right <= f.right - 8 && r.top >= s.bottom - 14 && r.bottom <= a.top); })()"); o or bad.append(big(p)); p.keyboard.press('ArrowRight') if i < p.locator('.bil-p i').count() - 1 else None
        check(f'B19 {w}px: every card fits', not bad and p.evaluate('document.documentElement.scrollWidth <= innerWidth + 1') and not p.errs, (bad, p.errs)); c.close()
    b.close()
bad = [n for n, ok in res if not ok]; print(f'\n{len(res) - len(bad)}/{len(res)} passed'); sys.exit(1 if bad else 0)
