#!/usr/bin/env python3
"""Tests des sous-pages de Combats et d'Équipe, et des cartes fusionnées, dans un vrai navigateur. Les nombres affichés sont recalculés ici à partir des fichiers bruts.
Usage : python3 tests/structure_e2e.py      (CHROME=/chemin/chrome si besoin)"""
import functools, http.server, json, os, re, shutil, subprocess, sys, tempfile, threading
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import rich_fixture
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SITE = os.path.join(tempfile.mkdtemp(prefix='zth-st-'), 'site'); shutil.copytree(os.path.join(ROOT, 'site'), SITE)
subprocess.run(['node', os.path.join(ROOT, 'tests/make-fixture.mjs'), SITE], check=True, stdout=subprocess.DEVNULL); NOW = datetime.now(timezone.utc); DATA, BAT, HIST = rich_fixture.build(SITE, NOW)
ZH = ZoneInfo('Europe/Zurich'); T = lambda b: datetime.strptime(b['t'][:15], '%Y%m%dT%H%M%S').replace(tzinfo=timezone.utc); COMP = ('ranked', 'soloRanked', 'teamRanked')
# journal des taux de victoire recalculé sur les combats de la fixture, avec un mois en cours et un mois précédent connus
for p in DATA['players']:
    d = {}
    for b in BAT:
        if b['g'] == p['tag'] and b['ty'] in COMP and b['r'] in ('win', 'loss'): k = T(b).astimezone(ZH).strftime('%Y-%m-%d'); o = d.setdefault(k, dict(k=k, rw=0, rl=0, lw=0, ll=0)); o[('l' if b['ty'] == 'ranked' else 'r') + b['r'][0]] += 1
    p['wrLog']['day'] = [d[k] for k in sorted(d)]
json.dump(DATA, open(os.path.join(SITE, 'data.json'), 'w'))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=SITE)); threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{srv.server_address[1]}/'
res = []
def check(n, ok, extra=''): res.append((n, bool(ok))); print(('PASS ' if ok else 'FAIL ') + n + (f' -> {extra}' if not ok else ''), flush=True)
num = lambda s: int(re.sub(r'\D', '', s) or -1); IGN = lambda m: 'ERR_' in m or 'Failed to load' in m or 'Service Worker' in m or 'GL Driver' in m
PAGES = {'combats': ['list', 'maps', 'forme', 'conseils'], 'equipe': ['semaine', 'rangs', 'duels', 'records']}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    def page(**kw):
        c = b.new_context(**{'viewport': {'width': 390, 'height': 844}, 'service_workers': 'block', 'has_touch': True, **kw}); p = c.new_page(); p.errs = []
        p.on('pageerror', lambda e: p.errs.append(str(e))); p.on('console', lambda m: m.type in ('error', 'warning') and not IGN(m.text) and p.errs.append(m.text)); return c, p
    def go(p, q, ms=2300): p.goto('about:blank'); p.goto(URL + q); p.wait_for_timeout(ms)
    pg = lambda p, n: (p.click(f'.pane.on .subnav [data-pg={n}]'), p.wait_for_timeout(600))
    at = lambda p: p.evaluate("(() => { const n = document.querySelector('.pane.on'); return [n.dataset.pane, n.dataset.pg || '', location.hash]; })()")
    tiles = lambda p, s: p.evaluate("s => [...document.querySelectorAll(s + ' .st b')].map((e) => e.textContent)", s)
    # ---------- adresse, mémoire, retour ----------
    c, p = page()
    for q, want in (('#combats', ['combats', 'list', '#combats']), ('#equipe', ['equipe', 'semaine', '#equipe']), ('#equipe/duels', ['equipe', 'duels', '#equipe/duels']), ('#combats/nimporte', ['combats', 'list', '#combats']), ('#overview', ['overview', '', '#overview']), ('#kings', ['kings', '', '#kings']), ('#skins', ['skins', '', '#skins']), ('#classe', ['equipe', 'rangs', '#equipe/rangs'])):
        go(p, '?p=AAA111' + q, 900); check(f'N1 {q} opens the right place', at(p) == want, at(p))
    go(p, '?p=AAA111#combats'); pg(p, 'forme'); check('N2 a sub-page is written in the address', at(p)[2] == '#combats/forme' and 'p=AAA111' in p.url)
    p.reload(); p.wait_for_timeout(1500); check('N3 reload keeps the sub-page', at(p)[1] == 'forme')
    p.click('.dock-btn[data-go=brawlers]'); p.wait_for_timeout(600); p.click('.dock-btn[data-go=combats]'); p.wait_for_timeout(600); check('N4 coming back to the tab finds the same sub-page', at(p)[1] == 'forme')
    p.go_back(); p.wait_for_timeout(500); a = at(p)[0]; p.go_back(); p.wait_for_timeout(500); x = at(p)[1]; p.go_back(); p.wait_for_timeout(500); check('N5 back: brawlers, then Forme, then Combats', (a, x, at(p)[1]) == ('brawlers', 'forme', 'list'), (a, x, at(p)))
    pg(p, 'maps'); p.click('#mxL .mx-h'); p.wait_for_timeout(300); p.click('#mxL .mx-d .v2-row'); p.wait_for_timeout(900); ok = at(p)[1] == 'list' and p.locator('#exChips .fchip.on').count() == 2; p.go_back(); p.wait_for_timeout(600); check('N6 a map opens the battle list, back returns to Maps', ok and at(p)[1] == 'maps', at(p))
    p.evaluate('scrollTo(0, 1200)'); p.wait_for_timeout(300); r = p.evaluate("(() => { const a = document.querySelector('.pane.on .subnav').getBoundingClientRect(), h = document.querySelector('.topbar').getBoundingClientRect(); return [a.top, a.bottom, h.bottom]; })()"); check('N7 the bar stays visible under the header while scrolling', r[0] >= r[2] - 1 and r[1] < 200, r)
    p.evaluate("document.querySelector('.dr-item[data-nav=overview]').click()"); p.wait_for_timeout(600); p.click('#homeAll'); p.wait_for_timeout(600); check('N8 « Tout voir » opens the battle list', at(p)[1] == 'list'); p.evaluate("document.querySelector('.dr-item[data-nav=overview]').click()"); p.wait_for_timeout(500); p.click('#wkAll'); p.wait_for_timeout(600); check('N9 « Toute l\'équipe » opens the podium', at(p)[:2] == ['equipe', 'semaine'])
    # ---------- hauteur, cartes vides ----------
    go(p, '?p=AAA111#combats')
    for tab, l in PAGES.items():
        p.evaluate(f"document.querySelector('.dr-item[data-nav={tab}]').click()"); p.wait_for_timeout(500)
        for n in l:
            pg(p, n); p.wait_for_timeout(500); h = p.evaluate('document.documentElement.scrollHeight'); bad = p.evaluate("[...document.querySelectorAll('.pane.on .card')].filter((e) => e.offsetParent && e.innerText.trim().split('\\n').length < 3).map((e) => e.id)"); small = p.evaluate("[...document.querySelectorAll('.pane.on .subnav button')].filter((e) => e.getBoundingClientRect().height < 44).length")
            check(f'H {tab}/{n}: short page ({h} px), no empty card', h <= 2650 and not bad and not small, (h, bad, small))
    # ---------- nombres des cartes nouvelles ou fusionnées ----------
    go(p, '?p=AAA111#overview'); mine = [x for x in BAT if x['g'] == 'AAA111' and x['ty'] in COMP]; day = [x for x in mine if T(x).astimezone(ZH).date() == NOW.astimezone(ZH).date()]
    if not day:
        day = [mine[-1]]
        for x in reversed(mine[:-1]):
            if T(day[0]) - T(x) > timedelta(minutes=30): break
            day.insert(0, x)
        ttl = 'Dernière séance'
    else: ttl = 'Aujourd\'hui'
    t = tiles(p, '#tdB'); tc = [x['tc'] for x in day if x['ty'] == 'ranked' and x['tc'] is not None]; check('C1 today (or the last session): battles, wins, trophies', p.inner_text('#tdT') == ttl and num(t[0]) == len(day) and num(t[1]) == sum(x['r'] == 'win' for x in day) and (num(t[2]) == abs(sum(tc)) if tc else t[2] == '—'), (t, len(day), sum(tc)))
    o = p.evaluate("['tdCard', 'homeBat', 'wkCard', 'gTroCard'].map((i) => document.getElementById(i).getBoundingClientRect().top)"); check('C2 order: today, last battles, week, trend', o == sorted(o) and len(set(o)) == 4, o)
    w = DATA['players'][0]['week']; t = tiles(p, '#wkC'); check('C3 week of the player', [num(x) for x in t] == [w['trophies'], w['elo'], w['battles'], w['winRate']], t)
    go(p, '?p=AAA111#equipe'); r = p.evaluate("[...document.querySelectorAll('#podium .pod')].map((e) => [e.querySelector('.pod-n b').textContent, e.querySelector('.pod-v').textContent, e.querySelector('.pod-n small').textContent])"); k = sorted(DATA['players'], key=lambda q: -q['week']['trophies']); check('C4 podium: order, trophies, battles', [x[0] for x in r] == [q['name'] for q in k] and all(num(x[1]) == abs(q['week']['trophies']) and num(x[2].split('·')[0]) == q['week']['battles'] for x, q in zip(r, k)), r)
    p.click('#podium .pod:nth-child(2) .pod-row'); p.wait_for_timeout(300); check('C5 a podium row unfolds the week', num(tiles(p, '#podium .pod:nth-child(2)')[-1]) == k[1]['week']['winRate'])
    pg(p, 'duels'); p.click('#cmpMore'); p.wait_for_timeout(200); tb = dict(p.evaluate("[...document.querySelectorAll('#cmp tbody tr')].map((r) => [r.querySelector('th').firstChild.textContent, [r.querySelector('th small')?.textContent || '', ...[...r.querySelectorAll('td')].map((d) => d.firstChild.textContent + (d.className === 'win' ? '*' : ''))]])")); P = DATA['players']
    for lab, f, tot in (('Trophées', lambda q: q['trophies'], 1), ('Record', lambda q: q['highestTrophies'], 0), ('Points Classé', lambda q: q['ranked'].get('rankedElo'), 0), ('Record Classé', lambda q: q['ranked'].get('highestAllTimeRankedElo'), 0), ('Victoires 3c3', lambda q: q['wins3v3'], 1), ('Survivant', lambda q: q['soloWins'] + q['duoWins'], 1), ('Survivant solo', lambda q: q['soloWins'], 0), ('Survivant duo', lambda q: q['duoWins'], 0), ('Taux récent', lambda q: q['recent']['winRate'], 0), ('Taux en Classé', lambda q: q['wr']['ranked']['rate'], 0), ('Taux en trophées', lambda q: q['wr']['ladder']['rate'], 0), ('Brawlers', lambda q: q['brawlersOwned'], 0), ('Niveau 11', lambda q: q['maxPower'], 0)):
        v = [f(q) for q in P]; g = tb[lab]; mx = max(x for x in v if x is not None); check(f'C6 table « {lab} »', [num(x) if '—' not in x else None for x in g[1:]] == v and (not tot or num(g[0]) == sum(v)) and all(('*' in x) == (y == mx and len({z for z in v if z is not None}) > 1) for x, y in zip(g[1:], v)), (g, v))
    p.click('#cmp thead button >> nth=1'); p.wait_for_timeout(900); check('C7 a name in the table opens that player', at(p)[0] == 'overview' and 'p=BBB222' in p.url)
    go(p, '?p=AAA111#equipe/rangs'); t = p.inner_text('#race'); check('C8 ranked race: points, season and best records of everyone', all(str(q['ranked'][k]) in re.sub(r'\s', '', t) for q in P if q['ranked'] for k in ('rankedElo', 'highestSeasonRankedElo', 'highestAllTimeRankedElo')), t)
    # ---------- un seul calendrier, trois filtres ----------
    go(p, '?p=AAA111#combats/forme'); L = {d['k']: d for d in P[0]['wrLog']['day']}; mo = NOW.astimezone(ZH).strftime('%Y-%m'); prev = (NOW.astimezone(ZH).replace(day=1) - timedelta(days=1)).strftime('%Y-%m'); start = mo if any(k.startswith(mo) for k in L) else prev
    for kind, f in (('all', lambda d: (d['rw'] + d['lw'], d['rl'] + d['ll'])), ('trophy', lambda d: (d['lw'], d['ll'])), ('ranked', lambda d: (d['rw'], d['rl']))):
        p.click(f'#cSeg [data-sub={kind}]'); p.wait_for_timeout(500); got = dict(p.evaluate("[...document.querySelectorAll('#wrCal .cal-cell .cal-wr')].map((e) => [e.previousSibling.textContent, e.textContent])")); m = start if any(k.startswith(start) and sum(f(d)) for k, d in L.items()) else prev; exp = {str(int(k[8:])): int(100 * f(d)[0] / sum(f(d)) + .5) for k, d in L.items() if k.startswith(m) and sum(f(d))}
        check(f'C9 calendar « {kind} » matches the daily log', {k: num(v) for k, v in got.items()} == exp and len(exp) > 0, (got, exp))
    p.click('#cSeg [data-sub=all]'); p.wait_for_timeout(300)
    if start == mo: p.click('#wrCal .cal-nav >> nth=0'); p.wait_for_timeout(200); check('C10 previous month', p.locator('#wrCal .cal-wr').count() == sum(k.startswith(prev) and d['rw'] + d['lw'] + d['rl'] + d['ll'] > 0 for k, d in L.items()))
    p.click('#wrView button >> nth=2'); p.wait_for_timeout(300); check('C11 the curve replaces the calendar', p.is_visible('#gWR svg') and p.is_hidden('#wrCal')); p.click('#dayV button >> nth=1'); p.wait_for_timeout(300); check('C12 the last 25 battles are one tap away', p.is_visible('#gBat svg') and p.locator('#gBatSq span').count() == 25 and p.is_hidden('#dayA'))
    check('C13 no error', not p.errs, p.errs); c.close()
    # ---------- joueur presque sans données, archive et historique en panne ----------
    c, p = page(); D = json.loads(json.dumps(DATA)); q = D['players'][0]; q['recent'].update(list=[], battles=0, decided=0, wins=0, winRate=None, trophyChange=None, modes=[], brawlers=[]); q.update(week=None, wrLog=None, wr=None, bestStreak=None, topBrawler=None, ranked={}, brawlerTrophies=[], powerLevels=[]); D.update(boards=None, brawlerBoards=None, clubs=None)
    p.route('**/data.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(D))); [p.route(f'**/{f}.json*', lambda r: r.fulfill(status=500, body='x')) for f in ('battles', 'history')]
    go(p, '?p=AAA111#overview'); vis = p.evaluate("[...document.querySelectorAll('.pane.on .card')].filter((e) => e.offsetParent).map((e) => e.id || e.querySelector('.lbl').textContent)"); check('E1 overview: no card without content', not {'tdCard', 'homeBat', 'wkCard', 'gTroCard'} & set(vis) and 'Meilleure série' not in vis, vis)
    for tab, l in PAGES.items():
        p.evaluate(f"document.querySelector('.dr-item[data-nav={tab}]').click()"); p.wait_for_timeout(400)
        for n in l: pg(p, n); v = p.evaluate("[...document.querySelectorAll('.pane.on .card')].filter((e) => e.offsetParent).map((e) => e.id)"); check(f'E2 {tab}/{n}: something to read, no empty chart', v and not {'gDayCard', 'wrCard', 'gEloCard', 'chCard', 'clubCard', 'cnCard'} & set(v), v)
    check('E3 no error', not p.errs, p.errs); c.close()
    for wd in (320, 390, 768, 1280):
        c, p = page(viewport={'width': wd, 'height': 844}); go(p, '?p=AAA111#combats', 1800)
        for tab, l in PAGES.items():
            p.evaluate(f"document.querySelector('.dr-item[data-nav={tab}]').click()"); p.wait_for_timeout(400); out = []
            for n in l: pg(p, n); out.append(p.evaluate('document.documentElement.scrollWidth - innerWidth'))
            check(f'S {wd}px {tab}: nothing overflows', max(out) <= 1, out)
        c.close()
    b.close()
bad = [n for n, ok in res if not ok]; print(f'\n{len(res) - len(bad)}/{len(res)} passed'); sys.exit(1 if bad else 0)
