// Les étiquettes décrivent ce qu'un brawler sait faire. Les règles du moteur
// ne lisent que ces étiquettes et les trois valeurs chiffrées de la fiche.
export const TAGS = {
  lob: 'tire par-dessus les murs',
  pierce: 'traverse les ennemis',
  bounce: 'rebondit sur les murs',
  wallbreak: 'casse les murs',
  dash: 'fonce sur sa cible',
  escape: "s'échappe facilement",
  fast: 'se déplace vite',
  stun: 'immobilise (étourdit, attire, réduit au silence)',
  knockback: 'repousse',
  slow: 'ralentit',
  heal: 'soigne ses alliés',
  selfheal: 'se soigne',
  shield: 'se protège ou protège',
  summon: 'invoque (tourelle, créature)',
  area: 'contrôle une zone au sol',
  spread: 'tir en éventail',
  reveal: 'révèle les buissons',
  invis: 'devient invisible',
  antiheal: 'empêche les soins',
  tankbuster: 'dégâts selon les PV de la cible',
  burst: 'gros dégâts instantanés',
  safe: 'vide vite un coffre',
};

// Ce qu'apporte un gadget ou un pouvoir star (champ `fx` de stats.js).
export const FX = {
  mobility: 'mobilité',
  heal: 'soin',
  shield: 'protection',
  control: 'contrôle',
  vision: 'vision',
  stealth: 'discrétion',
  wallbreak: 'casse-murs',
  walls: 'passe les murs',
  cover: 'abri',
  damage: 'dégâts',
  range: 'portée',
  reload: 'recharge',
  super: 'charge du super',
  summon: 'invocation',
};
