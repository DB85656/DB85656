# Outil de draft Brawl Stars — conception

## Intention

Aider à choisir ses brawlers **en direct pendant la draft classée**, en
raisonnant sur ce que chaque brawler sait faire (attaque, super, gadgets,
pouvoirs stars, hypercharge) plutôt que sur des taux de victoire. La draft
est traitée comme un jeu de logique : des faits sur les brawlers, des règles
qui en déduisent les contres.

## Objectifs

- Utilisable d'une main sur téléphone, quelques secondes par choix.
- À chaque tour, un classement des brawlers restants avec les raisons en clair.
- Suggestions de bans avec les mêmes règles.
- Signaler les manques de l'équipe (pas de tank, pas de casse-murs…).
- Fiches brawlers dans un fichier simple à corriger à la main.

## Hors périmètre

- Pas de taux de victoire, pas d'appel à un service externe, pas de compte.
- Pas d'images ni d'éléments graphiques du jeu : noms et texte uniquement.
- Pas de simulation de combat chiffrée : des règles qualitatives.

## À éviter absolument

- Une saisie lente (recherche obligatoire, plusieurs écrans) : inutilisable en direct.
- Un score sans explication : l'intérêt est de comprendre le pourquoi.

## Déroulé

1. Choisir le mode et la carte, indiquer quelle équipe pick en premier.
2. Bans : 3 par équipe, saisis dans n'importe quel ordre.
3. Picks dans l'ordre 1-2-2-1 ; l'outil sait à qui c'est le tour.
4. À tout moment : annuler le dernier geste, recommencer.

## Approches considérées

- **Règles sur des faits (retenue).** Chaque brawler est une fiche de faits ;
  les contres, synergies et adéquations carte/mode sont calculés par des règles
  générales. Explicable, cohérent avec la demande, facile à corriger.
- **Table de contres écrite à la main.** Plus rapide à faire, mais ~100×100
  paires à maintenir et aucune logique : contraire à la demande.
- **Statistiques de victoires.** Demande un service externe et n'explique rien.

## Comment c'est fait (mes choix)

- Site statique, sans dépendance ni étape de build : `index.html`, CSS, modules JS.
- `src/data/brawlers.js` : une fiche par brawler (PV, portée, type d'attaque,
  étiquettes de capacités).
- `src/data/maps.js` : modes et cartes décrits par des traits (ouverture, murs,
  buissons, eau) ; les modes ont leurs besoins.
- `src/engine.js` : fonctions pures — `matchup(a, b)`, `scorePick(état)`,
  `scoreBan(état)`, `teamGaps(équipe)` — qui renvoient un score **et** la liste
  des raisons. Testé avec `node --test`.
- `src/draft.js` : état de la draft (tours, annulation), pur et testé.
- `src/app.js` : affichage et gestes.

## Limite connue

Les PV, la portée et la liste des gadgets et pouvoirs stars viennent du wiki
Brawl Stars (`tools/fetch-wiki.mjs`). Les dégâts (1 à 5), les étiquettes et les
traits des cartes restent des estimations écrites à la main, et l'effet de
chaque gadget est déduit de sa description par mots-clés. Les poids des règles
sont des choix de conception : le journal des drafts sert à les confronter aux
vraies parties.

## Ajouts du 28 décembre 2026

Liste « mes brawlers », anticipation de la réponse adverse, duo pour deux
picks d'affilée, réponses préparées pendant le tour adverse, conseil de gadget
et de pouvoir star, journal des résultats.

## Ajustements d'après le journal (28 décembre 2026)

Quatre vraies drafts ont montré trois défauts, corrigés :

- Le bilan comptait plein la même chose répétée (un seul plongeur adverse
  pesait sur nos trois brawlers). Une règle ne compte désormais plein qu'une
  fois par auteur et par cible, puis moitié à chaque répétition, dans le bilan
  et dans les suggestions.
- Les bans ignoraient la méta. Le journal apprend les bans habituels du joueur
  et les propose en premier.
- Le journal ne disait pas si un pick suivait le conseil. Il garde maintenant
  le rang de chacun de nos picks.

Non traité : l'outil ne sait pas lequel de nos trois picks est celui du joueur.

## Logique revue (29 décembre 2026)

À la demande du joueur, les règles ne se règlent plus sur les résultats des
matchs, qui ne sont pas joués à la perfection : elles se corrigent par le
raisonnement.

- L'outil proposait des lanceurs face à Edgar (Barley gagnait même ce duel).
  Nouvelle règle : qui saute au contact bat un lanceur, quels que soient ses
  PV. Un ralentissement n'arrête plus un saut, un lanceur ne « tient pas à
  distance » une cible mobile, casser les murs ne gêne pas qui saute.
- Un tireur avec un dash ne plonge plus qu'à moitié sur une cible fragile.
- Un brawler nettement battu par un adversaire déjà choisi paie ce duel une
  fois et demie de plus : il sera pris pour cible.
- Les équilibrages et les sorties récentes sont lus dans l'historique du wiki.

## Méta, buffies et journal (29 décembre 2026, suite)

Décisions du joueur :

- La méta, c'est une tier list, pas un taux de victoire (qui compte aussi les
  parties à zéro trophée). Il a fourni la sienne en image (AshBS, décembre
  2026) : les 111 icônes ont été comparées aux portraits du wiki, puis relues
  rangée par rangée. Elle est la liste de départ, modifiable dans les réglages.
- La méta valorise, elle ne change pas la mécanique : c'est une raison de plus,
  ajoutée aux capacités. Elle pèse moitié plus sur un ban.
- Ses propres drafts sont de bas niveau : les bans habituels appris du journal
  sont retirés. Plus rien dans les conseils ne dépend du journal.
- Les buffies comptent : leur effet entre dans le conseil de gadget et de
  pouvoir star, et un brawler qui en a vaut un demi-point de plus quand
  aucune tier list ne juge déjà sa force.

Approches écartées : une tier list tirée des sites de statistiques (ils se
contredisent et reposent sur des taux de victoire) ; une tier list qui
remplacerait le classement par capacités.
