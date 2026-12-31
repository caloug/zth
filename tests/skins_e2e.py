#!/usr/bin/env python3
"""Section « Skins de C.A » dans un vrai navigateur : modification, envies, copie, brawlers, relevé plus récent.
Usage : python3 tests/skins_e2e.py [dossier des images]      (CHROME=/chemin/chrome si besoin)"""
import functools, http.server, json, os, re, shutil, subprocess, sys, tempfile, threading
from datetime import datetime, timezone
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import rich_fixture
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SITE = os.path.join(tempfile.mkdtemp(prefix='zth-sk-'), 'site'); shutil.copytree(os.path.join(ROOT, 'site'), SITE); PIC = sys.argv[1] if len(sys.argv) > 1 else None
subprocess.run(['node', os.path.join(ROOT, 'tests/make-fixture.mjs'), SITE], check=True, stdout=subprocess.DEVNULL); rich_fixture.build(SITE, datetime.now(timezone.utc))
B = 'SHELLY|COLT|BULL|BROCK|RICO|SPIKE|BARLEY|JESSIE|NITA|DYNAMIKE|EL PRIMO|MORTIS|CROW|POCO|BO|PIPER|PAM|TARA|DARRYL|PENNY|FRANK|GENE|TICK|LEON|ROSA|CARL|BIBI|8-BIT|SANDY|BEA|EMZ|MR. P|MAX|JACKY|GALE|LARRY & LAWRIE'.split('|')
f = os.path.join(SITE, 'data.json'); J = json.load(open(f)); J['allBrawlers'] = [{'id': 16000000 + i, 'name': n} for i, n in enumerate(B)]; json.dump(J, open(f, 'w'))
SK = json.load(open(os.path.join(SITE, 'skins.json'))); G = SK['groups']; ALL = {x[0]: (x[1], g) for g in G for x in g['skins']}; OWN = sum(o for o, _ in ALL.values()); VAL = sum(o * g['price'] for o, g in ALL.values())
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=SITE)); threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{srv.server_address[1]}/?p=AAA111#skins'
res = []; num = lambda s: int(re.sub(r'\D', '', s) or -1)
def check(n, ok, extra=''): res.append((n, bool(ok))); print(('PASS ' if ok else 'FAIL ') + n + (f' -> {extra}' if not ok else ''), flush=True)
IGN = lambda m: 'ERR_' in m or 'Failed to load' in m or 'Service Worker' in m or 'GL Driver' in m
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    def page(init=None, light=False, **kw):
        c = b.new_context(**{'viewport': {'width': 390, 'height': 844}, 'service_workers': 'block', 'has_touch': True, **kw}); p = c.new_page(); p.errs = []
        if init: p.add_init_script(init)
        p.on('pageerror', lambda e: p.errs.append(str(e))); p.on('console', lambda m: m.type in ('error', 'warning') and not IGN(m.text) and p.errs.append(m.text)); go(p)
        if light: p.evaluate("document.body.classList.add('light')")
        return c, p
    def go(p): p.goto('about:blank'); p.goto(URL); p.wait_for_selector('#skB figure'); p.wait_for_timeout(2300)
    own = lambda p: num(p.inner_text('#skTop .st b')); val = lambda p: num(p.inner_text('#skTop summary')); fig = lambda n: f'#skB figure[data-n="{n}"]'
    def w(p, ms=250): p.wait_for_timeout(ms)
    def shot(p, n):
        if PIC: p.screenshot(path=os.path.join(PIC, n + '.png'))
    MISS, HAVE = 'Nano Nori', 'Amazing Charlie'
    c, p = page(); check('E1 a visitor sees the recorded page, no edit controls', own(p) == OWN and val(p) == VAL and p.is_hidden('#skP') and p.is_hidden('#skBar') and p.inner_text('#skEd') == 'Modifier'); shot(p, '1-top')
    p.click(fig(HAVE) + ' .sk-t'); w(p, 400); t = p.inner_text('.modal'); check('E2 sheet of an owned skin: rarity, estimated price, owned, no wish button', all(x in t for x in (HAVE, 'Rare', '29 gemmes', 'estimation', 'Oui')) and p.locator('.modal-act .btn:visible').count() == 0, t); shot(p, '2-sheet-own'); p.keyboard.press('Escape'); w(p, 400)
    p.click('#skEd'); w(p); check('E3 edit mode says that changes stay on this device', 'seulement sur cet appareil' in p.inner_text('#skP') and p.is_visible('#skBar') and p.is_disabled('#skBar .btn'))
    p.click('#skB .btn.more'); w(p); p.evaluate("s => document.querySelector(s).scrollIntoView({block: 'center'})", fig(HAVE)); w(p); y = p.evaluate('scrollY'); p.click(fig(HAVE) + ' .sk-t'); w(p); check('E4 tapping removes an owned skin, totals and value follow, the page does not move', own(p) == OWN - 1 and val(p) == VAL - 29 and '1 changement' in p.inner_text('#skBar') and abs(p.evaluate('scrollY') - y) < 2, (own(p), val(p), y, p.evaluate('scrollY'))); shot(p, '3-edit')
    p.locator(fig(MISS)).scroll_into_view_if_needed(); p.click(fig(MISS) + ' .sk-t'); w(p); r = G[0]; h = sum(x[1] for x in r['skins']); check('E5 a second change, bar of the rarity', own(p) == OWN and '2 changements' in p.inner_text('#skBar') and p.inner_text('.sk-b b') == f"{h} / {len(r['skins'])}")
    p.click('#skBar .btn'); w(p); check('E6 « Annuler » undoes the last one only', own(p) == OWN - 1 and '1 changement' in p.inner_text('#skBar') and 'no' in p.get_attribute(fig(MISS), 'class')); p.click(fig(MISS) + ' .sk-t'); w(p)
    p.click('#skBar .pri'); w(p); check('E7 outside edit mode the changes are still announced', '2 changements sur cet appareil' in p.inner_text('#skP') and p.is_hidden('#skBar')); go(p); check('E8 changes survive a reload', own(p) == OWN and '2 changements' in p.inner_text('#skP')); shot(p, '4-changed')
    raw = p.evaluate("JSON.parse(localStorage.getItem('zth-skins'))"); check('E9 only the differences are stored, with the recording date', raw['asOf'] == SK['asOf'] and len(raw['changes']) == 2, raw)
    p.evaluate("Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: async (t) => { window.copied = t; }}})"); p.click('#skP .btn'); w(p); t = p.evaluate('window.copied'); check('E10 copied text', '+ Nano Nori (Rare)' in t and '- Amazing Charlie (Rare)' in t and any('copiés' in x.lower() for x in p.locator('.toast').all_inner_texts()), (t, p.locator('.toast').all_inner_texts()))
    p.evaluate("Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: async () => { throw new Error('no'); }}})"); p.click('#skP .btn'); w(p, 400); check('E11 clipboard refused: the text is shown, selected', p.input_value('.modal textarea') == t and p.evaluate("document.activeElement.selectionEnd") == len(t)); shot(p, '5-copy'); p.keyboard.press('Escape'); w(p, 400)
    p.click('#skP .btn >> text=Tout annuler'); w(p, 400); shot(p, '6-confirm'); p.click('.modal-act .btn >> text=Garder'); w(p, 400); check('E12 « Tout annuler » asks first', '2 changements' in p.inner_text('#skP')); p.click('#skP .btn >> text=Tout annuler'); w(p, 400); p.click('.modal-act .pri'); w(p, 500); check('E13 then goes back to the recording', own(p) == OWN and p.is_hidden('#skP') and p.evaluate("JSON.parse(localStorage.getItem('zth-skins')).changes.length") == 0)
    # envies
    p.click('#skF button:last-child'); w(p); check('E14 empty wishlist explains the star', 'étoile' in p.inner_text('#skB')); shot(p, '7-empty'); p.click('#skB .btn'); w(p)
    ch = [next(x[0] for x in G[i]['skins'] if not x[1]) for i in (5, 3, 0, 2)]; 
    for n in ch: p.locator(fig(n)).scroll_into_view_if_needed(); p.click(fig(n) + ' .sk-w'); w(p, 80)
    shot(p, '8-missing'); check('E15 star pressed', p.get_attribute(fig(ch[0]) + ' .sk-w', 'aria-pressed') == 'true'); p.click('#skF button:last-child'); w(p); got = p.evaluate("[...document.querySelectorAll('#skB figure')].map((f) => f.dataset.n)")
    check('E16 wishes sorted by price, total without the one that has no price', got == sorted(ch, key=lambda n: ALL[n][1]['price'] or 9e9) and num(p.inner_text('#skB .st:nth-child(2) b')) == sum(ALL[n][1]['price'] for n in ch) and '1 sans prix' in p.inner_text('#skB'), got); shot(p, '9-wish')
    p.click(fig(ch[1]) + ' .sk-t'); w(p, 400); shot(p, '10-sheet-miss'); p.click('.modal-act .pri'); w(p); check('E17 wish removed from the sheet', p.locator('#skB figure').count() == 3); p.keyboard.press('Escape'); w(p, 400)
    # brawlers
    p.click('#skF button:first-child'); w(p); p.select_option('#skV', 'b'); w(p); l = [n for n in ALL if re.search(r'\bShelly\b', n)]; row = p.locator('.sk-h[data-b="SHELLY"]'); check('E18 progress per brawler', f'{sum(ALL[n][0] for n in l)} sur {len(l)}' in row.inner_text() and p.locator('.sk-h').last.get_attribute('data-b') == '', row.inner_text()); p.evaluate("document.querySelector('#skF').scrollIntoView()"); shot(p, '11-brawlers')
    row.click(); w(p); check('E19 a brawler unfolds all its skins', p.locator('.sk-br.open figure').count() == len(l) and p.evaluate("document.activeElement.dataset.b") == 'SHELLY'); row.scroll_into_view_if_needed(); w(p, 400); shot(p, '12-shelly')
    p.click('#skEd'); w(p); n = next(x for x in l if not ALL[x][0]); p.locator(fig(n)).scroll_into_view_if_needed(); p.click(fig(n) + ' .sk-t'); w(p); check('E20 brawler progress follows a change', f'{sum(ALL[x][0] for x in l) + 1} sur {len(l)}' in row.inner_text()); check('E21 no error', not p.errs, p.errs); c.close()
    # relevé plus récent, stockage refusé
    old = json.dumps({'asOf': '2026-01-01', 'changes': [{'n': HAVE, 'o': 1, 'd': '2026-01-02'}, {'n': MISS, 'o': 1, 'd': '2026-01-02'}]}); c, p = page(f"if (!localStorage.getItem('zth-skins')) localStorage.setItem('zth-skins', {json.dumps(old)})"); t = p.inner_text('#skP'); check('E22 a newer recording wins and says so', own(p) == OWN and '1 changement repris' in t and MISS in t, t); shot(p, '13-news'); go(p); check('E23 said once', p.is_hidden('#skP'), (p.inner_text('#skP'), p.evaluate("localStorage.getItem('zth-skins')"))); c.close()
    c, p = page("Storage.prototype.setItem = () => { throw new Error('full'); }; Storage.prototype.getItem = () => { throw new Error('no'); };"); p.click('#skEd'); w(p); p.click(fig(HAVE) + ' .sk-t'); w(p); check('E24 storage refused: it still works and says it is not saved', own(p) == OWN - 1 and 'Non enregistré' in p.inner_text('#skBar') and not p.errs, p.errs); c.close()
    for wd in (320, 390, 768, 1280):
        for light in (False, True):
            c, p = page(light=light, viewport={'width': wd, 'height': 700}); p.click('#skEd'); w(p); p.click(fig(HAVE) + ' .sk-t'); w(p); bad = []
            for v in ('r', 'b'):
                p.select_option('#skV', v); w(p); p.click('.sk-h') if v == 'b' else None; w(p); bad += p.evaluate("[document.documentElement.scrollWidth - innerWidth > 0 && 'page', ...[...document.querySelectorAll('#skCard *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || e.matches('button, summary') && r.height < 43); }).map((e) => e.className + e.textContent.slice(0, 20)), ...[...document.querySelectorAll('#skF button, #skP .btn, #skBar .btn')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)].filter(Boolean)"); shot(p, f'w{wd}{"l" if light else "d"}{v}')
                p.evaluate("document.querySelector('#skQ').scrollIntoView()"); w(p); shot(p, f'w{wd}{"l" if light else "d"}{v}2')
            check(f'W {wd}px {"light" if light else "dark"}: no overflow, 44px targets, no cut label', not bad and not p.errs, (bad[:5], p.errs)); c.close()
    b.close()
bad = [n for n, ok in res if not ok]; print(f'\n{len(res) - len(bad)}/{len(res)} passed'); sys.exit(1 if bad else 0)
