# Aide à la draft Brawl Stars

Une page pour téléphone qui t'accompagne pendant la draft classée. Tu touches
les bans et les picks au fur et à mesure ; elle classe les brawlers restants
et dit pourquoi.

Aucun taux de victoire : chaque conseil vient de règles appliquées à ce que
les brawlers savent faire. Outil de fan, sans lien avec Supercell.

## L'utiliser

Ouvre `index.html` depuis un serveur de fichiers, par exemple :

```
npm start        # puis http://localhost:8080
```

1. Choisis le mode, la carte (ou son profil : ouverte, mixte, fermée) et qui pick en premier.
2. Touche chaque brawler banni, puis « Bans terminés ».
3. Touche chaque pick. L'ordre 1-2-2-1 est suivi tout seul.

« Annuler le dernier » revient d'un geste en arrière. La draft est gardée si tu
changes d'application.

## Corriger ou compléter les données

| Fichier | Contenu |
|---|---|
| `src/data/brawlers.js` | une ligne par brawler : PV, portée, dégâts (de 1 à 5) et étiquettes |
| `src/data/tags.js` | la liste des étiquettes et leur sens |
| `src/data/maps.js` | les cartes : ouverture, murs, buissons (de 0 à 2), et la rotation classée en cours (`R`) |

La liste compte les 111 brawlers sortis jusqu'à décembre 2026. Les fiches
marquées `check` (brawlers récents) viennent de guides en ligne et sont les
moins sûres : vérifie-les en jeu.
Après une modification, `npm test` vérifie que les fiches sont bien formées.

## Comment il raisonne

- **Duels** (`src/engine.js`, `DUEL_RULES`) : onze règles du type « tient à
  distance », « plonge sur un fragile », « fait fondre les tanks ». Un duel
  vaut au plus 3 points.
- **Carte et mode** : la portée domine sur carte ouverte, les lanceurs aiment
  les murs, le Braquage veut des dégâts sur le coffre, etc.
- **Équipe** : un manque comblé rapporte des points, un rôle en double en coûte.
- **Risque de contre** : tant que l'adversaire a encore des picks, un brawler
  facile à contrer avec ce qui reste est pénalisé.

Les poids sont des choix de conception : ajuste-les dans `src/engine.js` si un
classement te paraît faux.
