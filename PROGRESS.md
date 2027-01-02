# ZTH Stats V2 — où on en est

Dernière mise à jour : 2 janvier 2027, version v68.

## Fait
- **Combats** : explorateur (recherche, map, mode, brawler, 7/30/60 jours, tri), détail en feuille avec les autres joueurs ZTH du match, séances de jeu, évolution entre deux périodes, performance par map × brawler, analyse Classé.
- **Brawlers** : recherche, tris et filtres par performance, fiche par brawler (maps, modes, équipe).
- **Équipe** : analyse sans doublon de match, records officiels ou observés, face-à-face dans le temps.
- **Accueil** : carte joueur plus courte, quatre tuiles égales, plus de décor sans information.
- **Guides** : quatre catégories, brawlers reliés aux statistiques du joueur.
- **Monde** : recherche, heure de chargement, joueurs ZTH signalés, bouton Réessayer.
- **Rois suisses** : classement des couronnes, un roi par brawler avec son avance, top 10 en feuille.
- **Fiabilité** : état des données (à jour < 10 min, en retard ≤ 20, anciennes ensuite, hors ligne), archive gardée si une requête échoue.

- **V3** : briefing du jour (maps en ligne et meilleur brawler de chacun), salle de draft (Guides), carnet des adversaires, deux équipes dans le détail d'un combat.
- **Conseils** : classés par borne basse de Wilson (80 %), pour que 20 victoires sur 25 passent devant 3 sur 3. Le taux affiché reste le vrai taux.

- **Skins de C.A** : section de l'app (`site/skins.json`, relevé à la main ; images dans `site/skins/`). `skins.html` ne fait que rediriger. Filtre « Exclusifs » : clé `excl` (skins qu'on ne peut plus obtenir, d'après des sites de fans ; à revoir à la main).
- **Skins modifiables** (v66) : mode Modifier (annuler, copier les changements), envies, vue par brawler. Tout reste sur l'appareil ; pour changer la vraie liste, mettre à jour `skins.json`.
- **Sous-pages** (v66) : `data-pg` sur chaque carte de Combats et d'Équipe, adresses `#combats/maps`, `#equipe/duels`… Une carte sans `data-pg` apparaît sur toutes les sous-pages.
- **Couleur braise** (v66) : l'accent est défini une seule fois, dans `app.css`. Texte posé dessus : `var(--on-accent)`, jamais du blanc.
- **Bilan** (v66) : story et image 1080 × 1920 à partager, sur 60 jours au plus.
- **À jouer maintenant** et **Pause ?** (v66) : un effet des défaites n'est annoncé que si l'écart a peu de chances d'être dû au hasard (|z| ≥ 1,96).
- **Vitrine 3D** (v68) : modèles animés marqués « |~ », plein écran, lecteur officiel de Sketchfab, un modèle ou plus par brawler, liste dans `vitrine.js`. Rien n'est copié dans le dépôt. Nouveau brawler : ajouter une ligne.
- **Règle** : toute nouvelle page est une section de l'app (menu, couleurs et composants de `v2.css`), jamais une page HTML à part.

## Fichiers
- `site/assets/js/stats.js` : calculs purs, testés par `tests/stats.test.mjs`.
- `site/assets/js/v2.js` : les cartes de la V2. `site/assets/css/v2.css` : leur style, chargé avant ceux des modules.
- Un module = un fichier JS et un CSS : `skins`, `bilan`, `jouer` ; `structure.css` pour les sous-pages. Tests : `tests/<module>.test.mjs` et `tests/<module>_e2e.py`.
- `tests/v2_e2e.py` : tests dans un vrai navigateur, sur les données de `tests/rich_fixture.py`.

## Limites des données (ne rien inventer)
- L'archive garde 60 jours et les brawlers seulement : pas de dégâts ni d'éliminations.
- Les deux équipes (`a` alliés, `e` adversaires, en ids de brawler) sont gardées depuis le 26 décembre 2026, pour les matchs à deux équipes complètes. Les noms et tags des inconnus ne sont jamais enregistrés : le site est public.
- Pas d'historique de trophées par brawler. Pas d'historique des classements mondiaux.

## À faire un jour
- Fusionner les anciennes feuilles CSS (`styles`, `chrome`, `bars`, `clean`, `kiln`, `noir`) : elles se corrigent entre elles.
