"""Jeu de données réaliste et toujours identique pour les tests de la V2 : 3 joueurs, 60 jours de combats, matchs joués ensemble, 90 jours d'historique.
Usage : python3 tests/rich_fixture.py <dossier du site>   (le dossier contient déjà un data.json produit par make-fixture.mjs)"""
import json, random, sys, os
from datetime import datetime, timedelta, timezone
def build(site, now=None):
    R = random.Random(7); now = now or datetime.now(timezone.utc); j = lambda f: os.path.join(site, f)
    ts = lambda d: d.strftime('%Y%m%dT%H%M%S.000Z'); iso = lambda d: d.strftime('%Y-%m-%dT%H:%M:%S.000Z')
    data = json.load(open(j('data.json'))); base = data['players'][0]
    P = [('AAA111', 'Alpha', 149447), ('BBB222', 'ZTH|Bravo_8', 61230), ('CCC333', 'ZTH|Charlie', 98010)]
    BR = [(16000000, 'SHELLY'), (16000001, 'COLT'), (16000002, 'BULL'), (16000003, 'BROCK'), (16000008, 'NITA'), (16000010, 'EL PRIMO'), (16000015, 'PIPER'), (16000032, 'MAX'), (16000067, 'LARRY & LAWRIE')]
    MP = [('gemGrab', 0, 15000007, 'Mine hard-rock'), ('gemGrab', 0, 15000010, 'Undermine'), ('brawlBall', 5, 15000024, 'Triple Dribble'), ('brawlBall', 5, 15000051, 'Center Stage'), ('heist', 2, 15000018, 'Safe Zone'),
          ('knockout', 20, 15000367, 'Belle’s Rock'), ('hotZone', 17, 15000292, 'Ring of Fire'), ('bounty', 3, 15000082, 'Shooting Star'), ('soloShowdown', 6, 15000005, 'Skull Creek'), ('duoShowdown', 9, 15000118, 'Cavern Churn')]
    bat = []
    for d in range(60):
        for s in range(R.randint(1, 3)):
            t = (now - timedelta(days=d)).replace(hour=R.choice([12, 16, 18, 20]), minute=R.randint(0, 30), second=0); squad = R.sample([p[0] for p in P], R.choice([1, 1, 2, 3]))
            for _ in range(R.randint(3, 14)):
                t += timedelta(minutes=R.randint(3, 9))
                if t > now - timedelta(minutes=6): break
                m, mi, i, mp = R.choice(MP); sd = 'Showdown' in m; ty = 'ranked' if sd else R.choice(['ranked', 'ranked', 'soloRanked', 'teamRanked']); win = R.random() < (.62 if d < 20 else .5)
                foes = [R.choice(BR)[0] for _ in range(3)] if d < 12 and not sd else None; mine = {g: R.choice(BR[:6] if g == 'AAA111' else BR) for g in squad}
                for g in squad:
                    if m == 'soloShowdown': win = R.random() < .5
                    b = mine[g]; r = 'win' if win else 'loss'
                    if not sd and R.random() < .02: r = 'draw'
                    bat.append(dict(g=g, t=ts(t), m=m, mi=mi, mp=mp, id=i, ty='friendly' if R.random() < .01 else ty, r=r, k=(R.randint(1, 4) if win else R.randint(5, 10)) if m == 'soloShowdown' else None, tc=(R.randint(5, 9) if win else -R.randint(3, 8)) if ty == 'ranked' else None, b=b[1], bi=b[0]))
                    if foes and R.random() > .1: bat[-1].update(a=([mine[x][0] for x in squad if x != g] + [16000032, 16000008])[:2], e=foes)
    bat.sort(key=lambda b: b['t']); pts = []
    for h in range(90 * 4, -1, -1):
        t = now - timedelta(hours=6 * h, minutes=2); f = 1 - h / 360; e = {}
        for n, (g, _, tr) in enumerate(P):
            if g == 'CCC333' and h > 160: continue
            e[g] = {'tr': round(tr - (1 - f) * [5200, 3100, 900][n] + R.randint(-40, 40)) if h else tr, 'elo': None if g == 'CCC333' else round([6500, 7400][n] - (1 - f) * [700, -300][n])}
        pts.append({'t': iso(t), 'p': e})
    pl = []
    for n, (g, name, tr) in enumerate(P):
        mine = [b for b in bat if b['g'] == g]; q = json.loads(json.dumps(base)); q.update(tag=g, name=name, trophies=tr, highestTrophies=tr + [0, 420, 1300][n], icon=28000000 + n, lastBattle=mine[-1]['t'], brawlersOwned=len(BR) - n, brawlersTotal=len(BR), wins3v3=20000 - n * 4000, soloWins=900, duoWins=700 + n)
        q['brawlers'] = [dict(id=i, name=nm, power=11 if k < 6 else 9, rank=30, trophies=1250 - 90 * k - n * 30, highestTrophies=1300 - 80 * k, prestige=1 if k == 0 else 0, streak=0, maxStreak=12 - k, sp=[dict(id=1, name='x')] * 2 if isinstance(base['brawlers'][0].get('sp'), list) else 2, gadgets=[dict(id=1, name='x')] if isinstance(base['brawlers'][0].get('gadgets'), list) else 1, gears=2 if not isinstance(base['brawlers'][0].get('gears'), list) else [], hc=k < 2) for k, (i, nm) in enumerate(BR[:len(BR) - n])]
        q['ranked'] = {} if g == 'CCC333' else dict(rankedRank=16 + n, rankedElo=6500 + 900 * n, highestSeasonRankedRank=17 + n, highestSeasonRankedElo=6900 + 700 * n, highestAllTimeRankedRank=18 + n, highestAllTimeRankedElo=7600 + 900 * n)
        q['recent']['list'] = [dict(time=b['t'], mode=b['m'], modeId=b['mi'], map=b['mp'], mapId=b['id'], type=b['ty'], result=b['r'], rank=b['k'], trophyChange=b['tc'], brawler=b['b'], brawlerId=b['bi']) for b in mine[-25:]]
        wk = [b for b in mine if b['t'] > ts(now - timedelta(days=7))]; w = sum(b['r'] == 'win' for b in wk); l = sum(b['r'] == 'loss' for b in wk)
        q['week'] = dict(q.get('week') or {}, battles=len(wk), wins=w, decided=w + l, winRate=round(100 * w / (w + l)) if w + l else None, trophies=[402, 240, -30][n], elo=None if g == 'CCC333' else [55, -20][n])
        pl.append(q)
    data.update(updatedAt=iso(now - timedelta(minutes=2)), players=pl, allBrawlers=[dict(id=i, name=nm) for i, nm in BR],
                rotation=[dict(start=ts(now - timedelta(hours=5)), end=ts(now + timedelta(hours=3 + n, minutes=20)) if n != 5 else ts(now - timedelta(minutes=1)), slot=n, mode=m, modeId=mi, map=mp, mapId=i) for n, (m, mi, i, mp) in enumerate(MP[:7] + [('brawlBall', 5, 15000999, 'Map toute neuve')])])
    for f, o in (('data.json', data), ('battles.json', dict(updatedAt=data['updatedAt'], battles=bat)), ('history.json', dict(updatedAt=data['updatedAt'], points=pts))): json.dump(o, open(j(f), 'w'))
    return data, bat, pts
if __name__ == '__main__': d, b, h = build(sys.argv[1]); print(len(b), 'combats,', len(h), 'relevés')
