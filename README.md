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

Autour de la draft :

- **Mes brawlers** (écran de départ) : coche ceux que tu joues, tes conseils de
  pick se limitent à eux. Le bouton « Tous » les élargit pour un coéquipier.
- **Pendant leur tour** : sous chacun de leurs trois picks probables, ta réponse
  est déjà prête (un duo si deux de nos picks suivent).
- **Deux picks d'affilée** : le meilleur duo est proposé, pas deux picks isolés.
- **Fiche** d'un brawler : ses vrais chiffres, ses gadgets et pouvoirs stars,
  et celui à prendre face à leur équipe.
- **Journal** : note victoire ou défaite en fin de draft et signale un conseil
  qui te paraît faux. Le journal se copie en texte pour faire ajuster les règles.
  Un second appui sur le résultat le retire. Ouverte comme artifact Claude, la
  page en garde une copie dans son magasin de données (`src/sync.js`) : le
  journal suit d'un appareil à l'autre et Claude peut le relire sur demande.
  Chaque ligne garde le rang que l'outil donnait à nos picks : on voit si une
  défaite vient d'un conseil suivi ou d'un pick pris ailleurs.
- **La tier list** (réglages, « Méta ») : elle valorise les brawlers forts en
  ce moment sans rien changer à leurs capacités. Celle de départ est dans
  `src/data/tierlist.js` ; on la corrige en choisissant un niveau puis en
  touchant les brawlers, ou en collant une tier list en texte.

## Corriger ou compléter les données

| Fichier | Contenu |
|---|---|
| `src/data/brawlers.js` | une ligne par brawler : PV, portée, dégâts (de 1 à 5) et étiquettes. `_` = note calculée depuis les vrais chiffres ; un chiffre = fixé à la main |
| `src/data/stats.js` | **généré** : PV, portée en cases, dégâts, recharge, gadgets et pouvoirs stars relevés sur le wiki |
| `src/data/tags.js` | la liste des étiquettes et des effets de gadgets, et leur sens |
| `src/data/maps.js` | les cartes : ouverture, murs, buissons (de 0 à 2), et la rotation classée en cours (`R`) |

La liste compte les 111 brawlers sortis jusqu'à décembre 2026.

Après un équilibrage, ou après avoir ajouté un brawler dans `brawlers.js` :

```
node tools/fetch-wiki.mjs   # relit le wiki Brawl Stars et réécrit src/data/stats.js
npm test                    # vérifie que les fiches sont bien formées
```

Les chiffres viennent du [wiki Brawl Stars](https://brawlstars.fandom.com)
(contenu sous licence CC BY-SA), au niveau 1. L'effet de chaque gadget et
pouvoir star est déduit de sa description par mots-clés (`tools/wiki.js`) :
c'est fiable dans l'ensemble, pas à 100 %. Les dégâts (de 1 à 5) et les
étiquettes restent écrits à la main.

## Comment il raisonne

- **Duels** (`src/engine.js`, `DUEL_RULES`) : douze règles du type « tient à
  distance », « plonge sur un fragile », « fait fondre les tanks ». Un duel
  vaut au plus 3 points. Un lanceur est sans défense face à qui lui saute
  dessus ; un ralentissement n'arrête pas un saut ; un tireur qui a un dash
  n'est pas un assassin.
- **Un contre déjà en face** : un brawler qu'un adversaire déjà choisi bat
  nettement est sa cible toute trouvée, et le paie en plus du duel.
- **Méta** (`form`, `src/tiers.js`) : six niveaux, S +2, A +1, B 0, C −0,5,
  D −1, F −1,5 pour un pick, moitié plus pour un ban. La tier list s'ajoute
  aux capacités, elle ne les remplace pas.
- **Sans tier list** : l'historique du wiki donne les buffs et nerfs du dernier
  équilibrage, les sorties de moins de deux mois et les brawlers qui ont des
  buffies ; chacun pèse un demi-point. La fiche cite toujours les changements.
- **Buffies** : le wiki donne le Buffie de chaque gadget et pouvoir star. Son
  effet s'ajoute à l'option qu'il améliore dans le conseil de gadget et de
  pouvoir star, et la fiche en cite le texte.
- **Duels d'équipe** (`clash`) : une même règle ne compte plein qu'une fois par
  auteur et par cible. Un plongeur ne saute que sur une cible à la fois, trois
  réponses au même adversaire font double emploi : chaque répétition vaut la
  moitié de la précédente, dans le bilan final comme dans les suggestions.
- **Le journal ne règle rien** : ni les résultats, ni les picks, ni les bans
  des drafts notées n'entrent dans les conseils. C'est un carnet ; les règles
  se corrigent par le raisonnement.
- **Carte et mode** : la portée domine sur carte ouverte, les lanceurs aiment
  les murs, le Braquage veut des dégâts sur le coffre, etc.
- **Équipe** : un manque comblé rapporte des points, un rôle en double en coûte un et demi.
- **Un coup d'avance** (`src/plan.js`) : chacun de nos meilleurs candidats paie
  la moitié de ce qu'il fait gagner à la meilleure réponse adverse, nommée
  quand elle pèse plus que le risque de contre général ; il est crédité s'il
  leur enlève leur meilleur choix. Avec le premier pick, le meilleur brawler
  n'est plus proposé en ban : on le prend. Le duo et les réponses prêtes sont
  lus dans le classement de l'état suivant : ce qui est annoncé est ce qui
  s'affichera au geste d'après.
- **Mes brawlers** (`src/scope.js`) : le filtre s'applique jusqu'à ce que notre
  équipe ait pris l'un d'eux, puis se lève pour les picks des coéquipiers.
- **Équipement** (`src/loadout.js`) : chaque menace adverse (plongeur, portée
  supérieure, tank, invisible, lanceur derrière des murs) donne des points aux
  effets qui y répondent ; l'option qui en réunit nettement le plus est conseillée.
  Rien n'est conseillé quand l'effet de l'autre option n'a pas pu être lu.

Les poids sont des choix de conception : ajuste-les dans `src/engine.js` si un
classement te paraît faux.
