#!/usr/bin/env python3
"""« À jouer maintenant » et « Pause ? » dans un vrai navigateur. Usage : python3 tests/jouer_e2e.py   (CHROME=/chemin/chrome si besoin)"""
import copy, functools, http.server, json, os, re, shutil, subprocess, sys, tempfile, threading
from datetime import datetime, timedelta, timezone
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import rich_fixture
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SITE = os.path.join(tempfile.mkdtemp(prefix='zth-jouer-'), 'site'); shutil.copytree(os.path.join(ROOT, 'site'), SITE)
subprocess.run(['node', os.path.join(ROOT, 'tests/make-fixture.mjs'), SITE], check=True, stdout=subprocess.DEVNULL); DATA, BAT, _ = rich_fixture.build(SITE)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=SITE)); threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{srv.server_address[1]}/'
res = []
def check(n, ok, extra=''): res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + n + (f' -> {extra}' if not ok else ''), flush=True)
now = lambda: datetime.now(timezone.utc); ts = lambda d: d.strftime('%Y%m%dT%H%M%S.000Z')
def put(data=None, bat=None):
    d = copy.deepcopy(data or DATA); d['updatedAt'] = now().strftime('%Y-%m-%dT%H:%M:%S.000Z'); json.dump(d, open(SITE + '/data.json', 'w'))
    if bat is False: open(SITE + '/battles.json', 'w').write('oops')
    else: json.dump(dict(updatedAt=d['updatedAt'], battles=BAT if bat is None else bat), open(SITE + '/battles.json', 'w'))
def bare(rec=()):   # sans les derniers combats de data.json, pour ne tester que l'archive fabriquée
    d = copy.deepcopy(DATA)
    for p in d['players']: p['recent']['list'] = list(rec)
    return d
def seances(after_w, last):   # 40 séances « L L x W W », dont after_w avec x gagné, puis la séance en cours
    out, mk = [], lambda t, r: dict(g='AAA111', t=ts(t), m='gemGrab', mi=0, mp='Mine hard-rock', id=15000007, ty='ranked', r=r, k=None, tc=8, b='SHELLY', bi=16000000)
    for i in range(40):
        for j, r in enumerate(['loss', 'loss', 'win' if i < after_w else 'loss', 'win', 'win']): out.append(mk(now() - timedelta(days=i + 1) + timedelta(minutes=5 * j), r))
    return out + [mk(now() - timedelta(minutes=5 * (len(last) - i)), dict(W='win', L='loss')[c]) for i, c in enumerate(last)]
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    def page(tab='overview', w=390, h=844, wait=2300, tag='AAA111'):
        c = b.new_context(viewport={'width': w, 'height': h}, service_workers='block', has_touch=True); p = c.new_page(); p.errs = []
        p.on('pageerror', lambda e: p.errs.append(str(e))); p.on('console', lambda m: m.type in ('error', 'warning') and not re.search('ERR_|Failed to load|Service Worker|GL Driver', m.text) and p.errs.append(m.text)); p.goto(URL + f'?p={tag}#{tab}'); p.wait_for_timeout(wait); return c, p
    idea = lambda p: p.evaluate("[document.querySelector('#jnB .jn-b .m b').textContent, document.querySelector('#jnB .jn-b .m span').textContent.slice(4), document.querySelector('#jnB .jn-w').textContent]")
    put(); c, p = page(); seen = []
    check('J1 one answer, first in the tab', p.locator('#jnB .jn-b').count() == 1 and p.evaluate("[...document.querySelector('.pane.on').children].filter((e) => !e.hidden && e.id !== 'bilanCard')[0].id") == 'jnCard')
    check('J2 the mate is named with matches seen together', re.search(r'Avec ZTH\|\w+ : \d+ victoires? sur \d+ ensemble', p.inner_text('#jnB')), p.inner_text('#jnB'))
    t = p.inner_text('#jnTime'); p.wait_for_timeout(1300); check('J3 countdown runs', re.match(r'Map en ligne encore \d', t) and t != p.inner_text('#jnTime'), t)
    p.click('#jnWho [data-k=solo]'); check('J4 solo: no mate, first idea', 'Avec ' not in p.inner_text('#jnB') and p.inner_text('#jnPos').startswith('Idée 1'))
    for _ in range(int(p.inner_text('#jnPos').split()[-1])): seen.append(idea(p)); p.click('#jnMore')
    check('J5 « Autre idée » visits every idea once, then starts again', len({(x[0], x[1]) for x in seen}) == len(seen) > 1 and idea(p) == seen[0], seen)
    raw = [x for x in BAT if x['g'] == 'AAA111' and x['ty'] in ('ranked', 'soloRanked', 'teamRanked')]; bad = []
    for name, mp, why in seen:
        l = [x for x in raw if x['mp'] == mp and x['b'].lower() == name.lower()]; w, d = sum(x['r'] == 'win' for x in l), sum(x['r'] in ('win', 'loss') for x in l)
        if 'sur cette map.' in why and 'trop peu' not in why and not why.startswith((f'{w} victoires sur {d} ', f'{w} victoire sur {d} ')): bad.append((name, mp, why, w, d))
    check('J6 figures match the raw battles', not bad, bad)
    p.reload(); p.wait_for_timeout(2300); check('J7 the choice is remembered', p.get_attribute('#jnWho [data-k=solo]', 'aria-pressed') == 'true')
    p.click('#jnB .jn-b'); p.wait_for_timeout(400); check('J8 the brawler opens its sheet', p.locator('.modal').count() == 1); p.keyboard.press('Escape'); p.wait_for_timeout(500)
    p.evaluate("document.querySelector('.dock-btn[data-go=combats]').click()"); p.wait_for_timeout(900)
    p.click('.subnav [data-pg=conseils]'); p.wait_for_timeout(600)
    if p.is_visible('#brMore'): p.click('#brMore'); p.wait_for_timeout(300)
    br = dict(p.evaluate("[...document.querySelectorAll('#brB .br')].map((e) => [e.querySelector('.br-h .m b').textContent, e.querySelector('.br-c:not(.no) > small').textContent])")); first = {}
    for name, mp, _ in seen: first.setdefault(mp, name)
    check('J9 same brawler as the briefing on every map', all(br.get(m) == n for m, n in first.items()), (br, first))
    check('J10 « Pause ? » is in Combats > Forme, no error', p.evaluate("document.querySelector('#paCard').dataset.pg") == 'forme' and re.search(r'\d+ %.*\d+ %|Pas assez', p.inner_text('#paB')) and not p.errs, (p.inner_text('#paB'), p.errs)); c.close()
    d = copy.deepcopy(DATA); d['rotation'] = [dict(d['rotation'][0], end=ts(now() + timedelta(seconds=6)))]; put(d); c, p = page(wait=1800); a = p.locator('#jnMore, #jnB .jn-b').count(); p.wait_for_timeout(6500)
    check('J11 a map that ends leaves the card by itself', a and 'terminée' in p.inner_text('#jnB') and 'Ton meilleur mode' in p.inner_text('#jnB') and not p.is_visible('#jnTime') and not p.is_visible('#jnFoot'), p.inner_text('#jnB')); c.close()
    d['rotation'] = []; put(d); c, p = page(); check('J12 no rotation: said, with the best mode', 'ne sont pas disponibles' in p.inner_text('#jnB') and 'Ton meilleur mode' in p.inner_text('#jnB') and not p.errs, (p.inner_text('#jnB'), p.errs)); c.close()
    put(bat=False); c, p = page(); check('J13 archive down: still an honest answer', p.inner_text('#jnB') and not p.locator('#jnB .sk').count() and 'archive est indisponible' in p.inner_text('#jnB'), p.inner_text('#jnB')); c.close()
    put(bare(), []); c, p = page(); check('J14 no battle at all', 'au moins 5 combats' in p.inner_text('#jnB') and not p.errs, (p.inner_text('#jnB'), p.errs)); p.evaluate("document.querySelector('.dock-btn[data-go=combats]').click()"); p.wait_for_timeout(700); check('J15 pause: too little data is said', 'Pas assez de combats' in p.inner_text('#paB')); c.close()
    # 40 séances : après « L L », 4 victoires sur 40 puis (36 fois) une victoire de plus après la 3e défaite -> 40 sur 76 ; le reste 76 sur 120. Pas d'effet crédible.
    put(bare(), seances(4, 'WLLL')); c, p = page(); check('J16 three losses, effect not credible: no banner', not p.is_visible('#paNow')); c.close()
    hard = [x for x in seances(4, 'WLLL')]
    for i in range(40):   # la 4e partie de chaque séance devient une défaite aussi : 4 + 36 = 40 victoires sur 112 après deux défaites
        if i >= 4: hard[i * 5 + 3]['r'] = 'loss'
    put(bare(), hard); c, p = page(); t = p.inner_text('#paNow') if p.is_visible('#paNow') else ''
    # après : 4/40 + 0/36 + 36/36 + la 3e défaite de la séance en cours = 40/113 (35 %) ; le reste : 80 défaites, 4 + 4 victoires, puis W L L = 9/91 (10 %)
    check('J17 better after losses: no banner either', not t, t); p.evaluate("document.querySelector('.dock-btn[data-go=combats]').click()"); p.wait_for_timeout(700); check('J18 pause: hand-checked figures', 'plus souvent : 35 % (113 combats), contre 10 % le reste du temps (91 combats)' in p.inner_text('#paB'), p.inner_text('#paB')); c.close()
    wins = lambda now_: [dict(x, r=r) for i in range(40) for x, r in zip(seances(0, '')[i * 5:i * 5 + 5], ['win', 'win', 'loss', 'loss', 'loss'])] + seances(0, now_)[200:]
    # séances « W W L L L » : après deux défaites 0/40, le reste 80/160 ; la séance en cours W L L L ajoute 0/1 et 1/3 -> 0/41 et 81/163 (50 %)
    put(bare(), wins('WLLL')); c, p = page(); t = p.inner_text('#paNow') if p.is_visible('#paNow') else ''; check('J19 credible effect, three losses now: banner first, with the figures', '3 défaites de suite' in t and '0 %' in t and '(41)' in t and '50 %' in t and '(163)' in t and p.evaluate("document.querySelector('.pane.on').firstElementChild.id") == 'paNow', t)
    if len(sys.argv) > 1: p.evaluate("scrollTo({top: 480, behavior: 'instant'})"); p.wait_for_timeout(700); p.screenshot(path=sys.argv[1])
    c.close(); put(bare(), wins('WLLLW')); c, p = page(); check('J20 a win removes it', not p.is_visible('#paNow')); c.close(); put()
    for w in (320, 390, 768, 1280):
        c, p = page(w=w); o = p.evaluate("[document.documentElement.scrollWidth - innerWidth, [...document.querySelectorAll('#jnCard button')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).length]"); check(f'J21 {w}px: no overflow, buttons big enough', o[0] <= 0 and o[1] == 0 and not p.errs, (o, p.errs)); c.close()
    b.close()
print(f'\n{sum(res)}/{len(res)} passed'); sys.exit(0 if all(res) else 1)
