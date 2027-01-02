#!/usr/bin/env python3
"""Page « Vitrine 3D » dans un vrai navigateur. Sketchfab est remplacé par une fausse page : le vrai lecteur n'est pas testé ici.
Usage : python3 tests/vitrine_e2e.py [dossier des images]      (CHROME=/chemin/chrome si besoin)"""
import functools, http.server, json, os, re, shutil, subprocess, sys, tempfile, threading
from datetime import datetime, timezone
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import rich_fixture
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SITE = os.path.join(tempfile.mkdtemp(prefix='zth-vi-'), 'site'); shutil.copytree(os.path.join(ROOT, 'site'), SITE); PIC = sys.argv[1] if len(sys.argv) > 1 else None
subprocess.run(['node', os.path.join(ROOT, 'tests/make-fixture.mjs'), SITE], check=True, stdout=subprocess.DEVNULL); rich_fixture.build(SITE, datetime.now(timezone.utc))
B = 'SHELLY|COLT|BULL|BROCK|RICO|SPIKE|BARLEY|JESSIE|NITA|DYNAMIKE|EL PRIMO|MORTIS|CROW|POCO|BO|PIPER|PAM|TARA|DARRYL|PENNY|FRANK|GENE|TICK|LEON|ROSA|CARL|BIBI|8-BIT|SANDY|BEA|EMZ|MR. P|MAX|JACKY|GALE|LARRY & LAWRIE|TOUT NOUVEAU'.split('|')
f = os.path.join(SITE, 'data.json'); J = json.load(open(f)); J['allBrawlers'] = [{'id': 1 if n == 'SHELLY' else 16000000 + i, 'name': n} for i, n in enumerate(B)]; json.dump(J, open(f, 'w'))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=SITE)); threading.Thread(target=srv.serve_forever, daemon=True).start(); BASE = f'http://127.0.0.1:{srv.server_address[1]}/?p=AAA111'
res = []
def check(n, ok, extra=''): res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + n + (f' -> {extra}' if not ok else ''), flush=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    def page(h='#vitrine', gone=(), init=None, **kw):
        c = b.new_context(**{'viewport': {'width': 390, 'height': 844}, 'service_workers': 'block', 'has_touch': True, **kw}); p = c.new_page(); p.errs = []
        if init: p.add_init_script(init)
        p.on('pageerror', lambda e: p.errs.append(str(e)))
        p.route('https://sketchfab.com/**', lambda r: r.fulfill(content_type='text/html', body='<body style="margin:0;background:transparent"><svg width=100% height=100% viewBox="0 0 100 100"><circle cx=50 cy=28 r=12 fill=#bbb /><rect x=38 y=42 width=24 height=40 rx=8 fill=#999 /></svg></body>'))
        p.route('https://api.sketchfab.com/**', lambda r: r.fulfill(status=404 if r.request.url.split('/')[-1] in gone else 200, content_type='application/json', headers={'access-control-allow-origin': '*'}, body='{}'))
        p.goto(BASE + h); p.wait_for_timeout(2600); return c, p
    fr = lambda p: p.evaluate("[...document.querySelectorAll('#viBox iframe')].map((f) => f.src)"); w = lambda p, ms=300: p.wait_for_timeout(ms)
    pick = lambda p, n: (p.click(f'#viG button[data-b="{n}"]'), w(p, 700))
    c, p = page(); check('T1 the address opens the page with the best brawler and one viewer', p.inner_text('#viT') == 'Shelly' and len(fr(p)) == 1 and '3e697ade285f4fa6985d4354fde96f90' in fr(p)[0], (p.inner_text('#viT'), fr(p)))
    check('T2 trophies of the chosen player', 'Alpha' in p.inner_text('#viS') and 'trophées' in p.inner_text('#viS'), p.inner_text('#viS')); check('T3 loading message goes away', p.locator('.vi-wait').count() == 0)
    check('T4 a brawler with no model is shown, not clickable, and counted', p.is_disabled('#viG button[data-b="TOUT NOUVEAU"]') and '36 brawlers sur 37' in p.inner_text('#viN'), p.inner_text('#viN'))
    if PIC: p.screenshot(path=os.path.join(PIC, 'vi-390.png'))
    u = fr(p)[0]; p.evaluate("dispatchEvent(new Event('resize'))"); p.evaluate("document.querySelector('#reload').click()"); w(p, 1800); p.evaluate('window.k = document.querySelector("#viBox iframe")'); p.evaluate("document.querySelector('#reload').click()"); w(p, 1800); check('T5 a data refresh does not restart the viewer', p.evaluate('window.k === document.querySelector("#viBox iframe")') and fr(p) == [u])
    p.click('#viV button:nth-child(2)'); w(p, 700); check('T6 another version', '66ea68a1d6d642119299c2dd4fe3afbd' in fr(p)[0] and p.get_attribute('#viV button:nth-child(2)', 'aria-pressed') == 'true' and '66ea68a1' in p.get_attribute('#viBy a', 'href') and '3dbyrenato' in p.inner_text('#viBy'))
    p.click('#viNext'); w(p, 700); n1 = p.inner_text('#viT'); p.click('#viPrev'); w(p, 700); check('T7 next and previous in alphabetical order', n1 == 'Spike' and p.inner_text('#viT') == 'Shelly', n1)
    p.fill('#viQ', 'primo'); w(p); check('T8 search', p.locator('#viG button').count() == 1); pick(p, 'EL PRIMO'); check('T9 choosing opens it at the top', p.inner_text('#viT') == 'El Primo' and p.evaluate('scrollY') < 5 and len(fr(p)) == 1)
    p.fill('#viQ', 'zzz'); w(p); check('T10 nothing found', 'Aucun brawler' in p.inner_text('#viG')); p.fill('#viQ', '')
    p.evaluate("location.hash = '#combats'"); w(p, 700); check('T11 the viewer is removed on another page', fr(p) == []); p.go_back(); w(p, 900); check('T12 and comes back', len(fr(p)) == 1 and p.inner_text('#viT') == 'El Primo'); check('T13 no error', not p.errs, p.errs); c.close()
    c, p = page(); p.evaluate('window.k = document.querySelector("#viBox iframe")'); p.click('#viFull'); w(p); r = p.evaluate("(({x, y, width, height}) => [x, y, width, height])(document.querySelector('#viStage').getBoundingClientRect())"); hit = p.evaluate("!!document.elementFromPoint(195, 780).closest('#viStage')")
    check('T21 full screen covers everything and keeps the same viewer', r == [0, 0, 390, 844] and hit and p.evaluate('window.k === document.querySelector("#viBox iframe")'), (r, hit)); PIC and p.screenshot(path=os.path.join(PIC, 'vi-full.png')); p.click('#viNext'); w(p, 600); check('T22 next works there', p.inner_text('#viT') == 'Spike')
    p.go_back(); w(p); check('T23 back leaves full screen, not the page', p.locator('.full').count() == 0 and p.evaluate('location.hash') == '#vitrine' and not p.evaluate("document.querySelectorAll('[inert]').length - document.querySelectorAll('.drawer[inert]').length"), p.url); p.click('#viFull'); w(p); p.keyboard.press('Escape'); w(p, 500); check('T24 Escape too', p.locator('.full').count() == 0 and p.evaluate('location.hash') == '#vitrine')
    p.click('#viF button:nth-child(2)'); w(p); check('T25 animated only', p.locator('#viG button').count() == p.locator('#viG button.mv').count() > 10); check('T26 no error', not p.errs, p.errs); c.close()
    c, p = page(gone=('3e697ade285f4fa6985d4354fde96f90',)); check('T14 a removed model is replaced by the next version', '66ea68a1' in fr(p)[0] and p.is_disabled('#viV button:nth-child(1)'), fr(p)); pick(p, 'BO'); c.close()
    c, p = page(gone=('de73a54e69314b23b36a529b1ef807d5',)); pick(p, 'BO'); check('T15 nothing left: says so', 'retiré' in p.inner_text('#viBox') and fr(p) == []); pick(p, 'COLT'); check('T16 the next brawler works', len(fr(p)) == 1); c.close()
    c, p = page('#overview'); p.evaluate("location.hash = '#brawlers'"); w(p, 600); p.locator('#bg .bc').first.click(); w(p, 500); p.go_back(); w(p, 600); check('T27 back closes an open sheet and stays on the page', p.locator('.modal').count() == 0 and p.evaluate("document.body.dataset.tab + location.hash") == 'brawlers#brawlers', p.url); p.go_back(); w(p, 600); check('T28 the next back changes page', p.evaluate('document.body.dataset.tab') == 'overview', p.url); c.close()
    c, p = page('#brawlers'); p.locator('#bg .bc').first.click(); w(p, 500); p.click('.modal >> text=Voir en 3D'); w(p, 900); check('T17 from the brawler sheet', p.evaluate("document.body.dataset.tab") == 'vitrine' and p.locator('.modal').count() == 0 and len(fr(p)) == 1, p.url); c.close()
    c, p = page(init="Storage.prototype.setItem = () => { throw new Error('x'); }; Storage.prototype.getItem = () => { throw new Error('x'); };", reduced_motion='reduce'); pick(p, 'COLT'); check('T18 storage refused, reduced motion: no turning by itself', not p.errs and 'autospin' not in fr(p)[0], (p.errs, fr(p))); c.close()
    c, p = page('#overview'); p.click('#menuBtn'); w(p, 400); p.click('.dr-item[data-nav=vitrine]'); w(p, 900); check('T19 from the menu', len(fr(p)) == 1 and p.evaluate('location.hash') == '#vitrine'); c.close()
    for wd in (320, 390, 768, 1280):
        for light in (False, True):
            c, p = page(viewport={'width': wd, 'height': 800}); light and p.evaluate("document.body.classList.add('light')"); w(p)
            small = p.evaluate("[...document.querySelectorAll('#viCard button, #viQ')].filter((e) => e.offsetParent && (e.getBoundingClientRect().height < 43.5 || e.getBoundingClientRect().width < 43.5)).length"); over = p.evaluate('document.documentElement.scrollWidth - innerWidth')
            check(f'T20 {wd} px {"light" if light else "dark"}: no overflow, finger-sized', over <= 0 and not small, (over, small)); PIC and p.screenshot(path=os.path.join(PIC, f'vi-{wd}-{"l" if light else "d"}.png')); c.close()
    b.close()
print(f'{sum(res)}/{len(res)} passed'); sys.exit(0 if all(res) else 1)
