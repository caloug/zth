# ZTH Stats V2 — où on en est

Dernière mise à jour : 25 décembre 2026, version v58.

## Fait
- **Combats** : explorateur (recherche, map, mode, brawler, 7/30/60 jours, tri), détail en feuille avec les autres joueurs ZTH du match, séances de jeu, évolution entre deux périodes, performance par map × brawler, analyse Classé.
- **Brawlers** : recherche, tris et filtres par performance, fiche par brawler (maps, modes, équipe).
- **Équipe** : analyse sans doublon de match, records officiels ou observés, face-à-face dans le temps.
- **Accueil** : carte joueur plus courte, quatre tuiles égales, plus de décor sans information.
- **Guides** : quatre catégories, brawlers reliés aux statistiques du joueur.
- **Monde** : recherche, heure de chargement, joueurs ZTH signalés, bouton Réessayer.
- **Rois suisses** : classement des couronnes, un roi par brawler avec son avance, top 10 en feuille.
- **Fiabilité** : état des données (à jour < 10 min, en retard ≤ 20, anciennes ensuite, hors ligne), archive gardée si une requête échoue.

## Fichiers
- `site/assets/js/stats.js` : calculs purs, testés par `tests/stats.test.mjs`.
- `site/assets/js/v2.js` : les cartes de la V2. `site/assets/css/v2.css` : leur style, chargé en dernier.
- `tests/v2_e2e.py` : tests dans un vrai navigateur, sur les données de `tests/rich_fixture.py`.

## Limites des données (ne rien inventer)
- L'archive garde 60 jours et seulement le brawler du joueur : pas d'adversaires, pas d'équipes complètes, pas de dégâts ni d'éliminations.
- Pas d'historique de trophées par brawler. Pas d'historique des classements mondiaux.

## À faire un jour
- Fusionner les anciennes feuilles CSS (`styles`, `chrome`, `bars`, `clean`, `kiln`, `noir`) : elles se corrigent entre elles.
