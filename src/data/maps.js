// Modes et cartes. Une carte est décrite par trois traits, de 0 à 2 :
//   open    0 fermée · 1 mixte · 2 très ouverte
//   walls   0 peu de murs · 2 beaucoup de murs
//   bushes  0 peu de buissons · 2 beaucoup
// Les traits sont des estimations. Quand la carte du jour n'est pas listée,
// les trois profils génériques de chaque mode la remplacent.

export const MODES = [
  { id: 'gemGrab', name: 'Razzia de gemmes' },
  { id: 'brawlBall', name: 'Brawlball' },
  { id: 'heist', name: 'Braquage' },
  { id: 'bounty', name: 'Prime' },
  { id: 'knockout', name: 'Hors-jeu' },
  { id: 'hotZone', name: 'Zone réservée' },
];

const generic = MODES.flatMap((m) => [
  { id: `${m.id}-open`, name: 'Carte ouverte', mode: m.id, open: 2, walls: 0, bushes: 1, generic: true },
  { id: `${m.id}-mixed`, name: 'Carte mixte', mode: m.id, open: 1, walls: 1, bushes: 1, generic: true },
  { id: `${m.id}-closed`, name: 'Carte fermée', mode: m.id, open: 0, walls: 2, bushes: 1, generic: true },
]);

// La rotation du mode classé change à chaque saison : pour la mettre à jour,
// change cette date et déplace le `R` sur les quatre cartes de chaque mode.
export const RANKED_SEASON = 'décembre 2026';
const R = true;

const m = (mode, name, open, walls, bushes, ranked = false) => ({
  id: `${mode}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '')}`, name, mode, open, walls, bushes, ranked,
});

const named = [
  m('gemGrab', 'Hard Rock Mine', 1, 2, 1, R),
  m('gemGrab', 'Double Swoosh', 1, 1, 2, R),
  m('gemGrab', 'Gem Fort', 1, 2, 1, R),
  m('gemGrab', 'Undermine', 0, 2, 1, R),
  m('gemGrab', 'Open Space', 2, 0, 1),

  m('brawlBall', 'Super Beach', 1, 1, 1),
  m('brawlBall', 'Sneaky Fields', 1, 0, 2, R),
  m('brawlBall', 'Pinball Dreams', 0, 2, 1, R),
  m('brawlBall', 'Triple Dribble', 0, 2, 1, R),
  m('brawlBall', 'Center Stage', 1, 1, 1, R),
  m('brawlBall', 'Backyard Bowl', 2, 0, 1),

  m('heist', 'Safe Zone', 0, 2, 1, R),
  m('heist', 'Hot Potato', 1, 1, 1, R),
  m('heist', 'Kaboom Canyon', 1, 1, 1, R),
  m('heist', 'Bridge Too Far', 2, 1, 0, R),
  m('heist', 'Pit Stop', 0, 2, 0),

  m('bounty', 'Shooting Star', 2, 0, 1, R),
  m('bounty', 'Canal Grande', 2, 1, 0),
  m('bounty', 'Hideout', 2, 0, 1, R),
  m('bounty', 'Layer Cake', 1, 1, 2, R),
  m('bounty', 'Dry Season', 2, 1, 1, R),

  m('knockout', "Belle's Rock", 1, 1, 1, R),
  m('knockout', 'Out in the Open', 2, 0, 1, R),
  m('knockout', 'Goldarm Gulch', 1, 1, 1),
  m('knockout', 'Flaring Phoenix', 2, 1, 1, R),
  m('knockout', 'New Horizons', 2, 0, 2, R),

  m('hotZone', 'Dueling Beetles', 1, 1, 1, R),
  m('hotZone', 'Ring of Fire', 0, 1, 2, R),
  m('hotZone', 'Open Business', 1, 1, 1, R),
  m('hotZone', 'Parallel Plays', 0, 2, 1, R),
];

export const MAPS = [...generic, ...named];
export const MAP_BY_ID = new Map(MAPS.map((x) => [x.id, x]));
