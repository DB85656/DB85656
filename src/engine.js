// Moteur de règles. Aucune règle ne cite un brawler : elles ne lisent que les
// fiches (hp, range, dmg, tags) et le contexte (mode, traits de la carte).
// Chaque fonction renvoie ses raisons : { pts, text, rule }.

const has = (b, ...tags) => tags.some((t) => b.tags.includes(t));
const sum = (reasons) => reasons.reduce((s, r) => s + r.pts, 0);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const isTank = (b) => b.hp >= 4 && b.range <= 2;
// « de Tick », mais « d'Edgar ».
const de = (name) => (/^[aeiouàâéèêîôû]/i.test(name) ? `d'${name}` : `de ${name}`);

const CONTROL = ['stun', 'knockback', 'slow'];
const MOBILITY = ['dash', 'fast', 'invis'];
// Ce qui arrête ou esquive un saut : un ralentissement n'y suffit pas.
const STOPS_A_JUMP = ['stun', 'knockback'];
const jumps = (b) => has(b, 'dash', 'invis');

// Un duel, même à sens unique, ne pèse jamais plus que cela dans un classement.
const DUEL_CAP = 3;
const DOMINANCE_CAP = 1;

// ——— Duels ————————————————————————————————————————————————————————————
// Chaque règle dit pourquoi `a` prend l'avantage sur `b`.
//   pts(a, b, map) → nombre de points, 0 si la règle ne s'applique pas
//   act(nomDeB)    → phrase quand c'est notre brawler qui l'applique
//   suffer(nomDeA) → phrase quand c'est lui qui la subit

const DUEL_RULES = [
  {
    rule: 'outrange',
    pts: (a, b, map) => {
      if (a.range - b.range < 2) return 0;
      // Des tirs en cloche, lents : une cible mobile les esquive en approchant.
      if (has(a, 'lob') && has(b, ...MOBILITY)) return 0;
      const base = 1 + 0.5 * map.open;
      return has(b, ...MOBILITY) ? base / 2 : base;
    },
    act: (y) => `tient ${y} à distance`,
    suffer: (x) => `Ne peut pas atteindre ${x}, qui tire de plus loin`,
  },
  {
    rule: 'dive',
    pts: (a, b) => {
      if (!jumps(a) || !(a.dmg >= 4 || has(a, 'burst'))) return 0;
      if (b.hp > 2 || b.range < 3 || has(b, 'lob')) return 0;
      const base = has(b, ...STOPS_A_JUMP, 'escape') ? 1 : 2;
      // Un tireur qui a un dash achève une cible fragile, mais ce n'est pas un assassin :
      // au contact il ne frappe pas plus fort. L'invisible, lui, arrive sans être vu.
      return a.range >= 3 && !has(a, 'invis') ? base / 2 : base;
    },
    act: (y) => `plonge sur ${y}, trop fragile`,
    suffer: (x) => `${x} lui saute dessus`,
  },
  {
    // Un lanceur tire lentement et en cloche : au contact il ne touche plus rien,
    // quels que soient ses PV. Il suffit d'arriver sur lui.
    rule: 'pounce',
    pts: (a, b) => {
      if (!has(b, 'lob') || !jumps(a) || !(a.range <= 2 || a.dmg >= 4 || has(a, 'burst'))) return 0;
      return has(b, ...STOPS_A_JUMP, 'escape', 'dash') ? 1.5 : 2.5;
    },
    act: (y) => `saute sur ${y}, sans défense de près`,
    suffer: (x) => `${x} lui saute dessus : sans défense de près`,
  },
  {
    rule: 'lob',
    pts: (a, b, map) => {
      if (!has(a, 'lob') || map.walls < 1) return 0;
      if (has(b, 'lob', 'dash', 'wallbreak', 'invis', 'bounce')) return 0;
      return 1 + 0.5 * map.walls;
    },
    act: (y) => `harcèle ${y} par-dessus les murs sans risque`,
    suffer: (x) => `Sans réponse aux tirs ${de(x)} par-dessus les murs`,
  },
  {
    rule: 'tankbuster',
    pts: (a, b) => {
      if (b.hp < 4) return 0;
      if (has(a, 'tankbuster')) return 2;
      return a.dmg >= 5 ? 1.5 : 0;
    },
    act: (y) => `fait fondre ${y}`,
    suffer: (x) => `Fond sous les dégâts ${de(x)}`,
  },
  {
    rule: 'tanky',
    pts: (a, b, map) => {
      if (!isTank(a) || map.open >= 2) return 0;
      if (b.dmg > 3 || b.hp > 3) return 0;
      if (has(b, ...CONTROL, 'tankbuster', ...MOBILITY, 'escape')) return 0;
      if (has(b, 'lob') && map.walls >= 1 && !has(a, 'dash')) return 0;
      return 1.5;
    },
    act: (y) => `trop solide pour ${y}`,
    suffer: (x) => `Pas assez de dégâts pour arrêter ${x}`,
  },
  {
    rule: 'peel',
    // Un ralentissement gêne celui qui marche, pas celui qui saute.
    pts: (a, b) => (b.range <= 2 && has(a, ...(jumps(b) ? STOPS_A_JUMP : CONTROL)) ? 1.5 : 0),
    act: (y) => `stoppe les approches ${de(y)}`,
    suffer: (x) => `${x} stoppe ses approches`,
  },
  {
    rule: 'summons',
    pts: (a, b) => (has(a, 'pierce', 'area') && has(b, 'summon') ? 1 : 0),
    act: (y) => `nettoie les invocations ${de(y)}`,
    suffer: (x) => `${x} nettoie ses invocations`,
  },
  {
    rule: 'antiheal',
    pts: (a, b) => (has(a, 'antiheal') && has(b, 'heal', 'selfheal') ? 1 : 0),
    act: (y) => `coupe les soins ${de(y)}`,
    suffer: (x) => `${x} coupe ses soins`,
  },
  {
    rule: 'reveal',
    pts: (a, b) => (has(a, 'reveal') && has(b, 'invis') ? 1.5 : 0),
    act: (y) => `révèle la position ${de(y)}`,
    suffer: (x) => `${x} révèle sa position`,
  },
  {
    rule: 'cover',
    pts: (a, b, map) => {
      if (!has(a, 'wallbreak')) return 0;
      // Celui qui saute au contact n'a pas besoin de murs pour approcher.
      return has(b, 'lob') || (b.range <= 2 && map.walls >= 1 && !jumps(b)) ? 1 : 0;
    },
    act: (y) => `casse les murs qui abritent ${y}`,
    suffer: (x) => `${x} casse ses abris`,
  },
  {
    rule: 'brawl',
    pts: (a, b) => (
      a.range <= 2 && a.dmg >= 4 && b.range <= 1 && a.hp >= b.hp - 1 && a.dmg >= b.dmg ? 1 : 0),
    act: (y) => `gagne le corps-à-corps contre ${y}`,
    suffer: (x) => `${x} gagne le corps-à-corps`,
  },
];

/** Pourquoi `a` prend l'avantage sur `b`. */
export function threat(a, b, ctx) {
  const out = [];
  for (const r of DUEL_RULES) {
    const pts = r.pts(a, b, ctx.map);
    if (pts > 0) out.push({ pts, rule: r.rule, text: cap(r.act(b.name)), against: cap(r.suffer(a.name)) });
  }
  return out;
}

// Un duel ne dépend que des deux fiches et de la carte : on ne le calcule qu'une fois.
// Les résultats sont partagés entre tous les classements, donc figés.
const duels = new WeakMap();

function remembered(a, b, map, compute) {
  let byA = duels.get(map);
  if (!byA) duels.set(map, byA = new WeakMap());
  let byB = byA.get(a);
  if (!byB) byA.set(a, byB = new WeakMap());
  let result = byB.get(b);
  if (!result) byB.set(b, result = compute());
  return result;
}

const frozen = (score, reasons) => Object.freeze({ score, reasons: Object.freeze(reasons.map(Object.freeze)) });

/** Bilan du duel vu par `a` : ce qu'il fait à `b`, moins ce que `b` lui fait. */
export function matchup(a, b, ctx) {
  return remembered(a, b, ctx.map, () => {
    const reasons = [
      // `vs` : l'adversaire dont parle la raison.
      ...threat(a, b, ctx).map(({ pts, rule, text }) => ({ pts, rule, text, vs: b.id })),
      ...threat(b, a, ctx).map(({ pts, rule, against }) => ({ pts: -pts, rule, text: against, vs: b.id })),
    ];
    const total = sum(reasons);
    if (Math.abs(total) <= DUEL_CAP) return frozen(total, reasons);
    const k = DUEL_CAP / Math.abs(total);
    return frozen(Math.sign(total) * DUEL_CAP, reasons.map((r) => ({ ...r, pts: r.pts * k })));
  });
}

// ——— Duels d'équipe ———————————————————————————————————————————————————

// Ce que vaut la même chose faite une fois de plus : la moitié.
const REPEAT = 0.5;

/**
 * Les duels de l'équipe `us` contre `them`, raison par raison, pour chacun des
 * nôtres. Une même règle ne compte plein qu'une fois par auteur et par cible :
 * un plongeur ne saute que sur une cible à la fois, et trois réponses au même
 * adversaire font double emploi. Chaque répétition vaut la moitié de la
 * précédente ; à points égaux, le premier de la liste passe devant.
 */
export function clash(us, them, ctx) {
  const cells = [];
  us.forEach((a, i) => them.forEach((e, j) => {
    for (const reason of matchup(a, e, ctx).reasons) {
      const ours = reason.pts > 0;
      const side = `${ours ? '+' : '-'}${reason.rule}:`;
      cells.push({
        i, reason, size: Math.abs(reason.pts), repeats: 0,
        byActor: side + (ours ? i : j), victimAt: ours ? j : i,
        byVictim: side + (ours ? j : i), actorAt: ours ? i : j,
      });
    }
  }));
  const rank = (key, at) => {
    const groups = new Map();
    for (const c of cells) {
      const g = groups.get(c[key]);
      if (g) g.push(c); else groups.set(c[key], [c]);
    }
    for (const g of groups.values()) {
      if (g.length === 1) continue;
      g.sort((x, y) => y.size - x.size || x[at] - y[at]).forEach((c, n) => { c.repeats += n; });
    }
  };
  rank('byActor', 'victimAt');
  rank('byVictim', 'actorAt');
  const out = us.map(() => []);
  for (const c of cells) out[c.i].push(c.repeats ? { ...c.reason, pts: c.reason.pts * REPEAT ** c.repeats } : c.reason);
  return out;
}

/**
 * Les duels d'un candidat qui rejoint `allies` face à `enemies` : la dernière
 * ligne de `clash([...allies, b], enemies, ctx)`, sans recalculer à chaque
 * candidat les duels des alliés déjà choisis.
 */
export function joining(allies, enemies, ctx) {
  // Ce que les alliés font déjà à chaque adversaire, et ce que chacun leur fait déjà.
  const done = new Map();
  allies.forEach((a) => enemies.forEach((e, j) => {
    for (const r of matchup(a, e, ctx).reasons) {
      const key = `${r.pts > 0 ? '+' : '-'}${r.rule}:${j}`;
      const sizes = done.get(key);
      if (sizes) sizes.push(Math.abs(r.pts)); else done.set(key, [Math.abs(r.pts)]);
    }
  }));
  return (b) => {
    const mine = [];
    enemies.forEach((e, j) => {
      for (const reason of matchup(b, e, ctx).reasons) mine.push({ reason, j, size: Math.abs(reason.pts), ours: reason.pts > 0 });
    });
    return mine.map((c) => {
      let repeats = 0;
      // La même règle déjà comptée pour ce candidat face à un autre adversaire.
      for (const o of mine) {
        if (o !== c && o.ours === c.ours && o.reason.rule === c.reason.rule && (o.size > c.size || (o.size === c.size && o.j < c.j))) repeats += 1;
      }
      // Les alliés passent devant le dernier arrivé, à points égaux aussi.
      for (const size of done.get(`${c.ours ? '+' : '-'}${c.reason.rule}:${c.j}`) ?? []) if (size >= c.size) repeats += 1;
      return repeats ? { ...c.reason, pts: c.reason.pts * REPEAT ** repeats } : c.reason;
    });
  };
}

// ——— Carte et mode ————————————————————————————————————————————————————

const MAP_RULES = [
  (b, map) => map.open === 2 && b.range >= 4 && [b.range === 5 ? 1.5 : 1, 'carte ouverte : sa portée domine'],
  (b, map) => map.open === 2 && b.range <= 2 && [has(b, ...MOBILITY) ? -1 : -1.5, "carte ouverte : du mal à arriver au contact"],
  (b, map) => map.open === 0 && b.range <= 2 && [1, 'carte fermée : approche à couvert'],
  (b, map) => map.walls >= 1 && has(b, 'lob') && [map.walls === 2 ? 1.5 : 0.5, 'des murs : tire par-dessus, à l’abri'],
  (b, map) => map.walls >= 1 && has(b, 'bounce') && [map.walls === 2 ? 1.5 : 0.5, 'des murs : ses tirs rebondissent derrière les abris'],
  (b, map) => map.walls === 0 && has(b, 'lob') && [-1, "peu de murs : aucun abri d'où lancer"],
  (b, map) => map.walls === 2 && b.range === 5 && !has(b, 'lob', 'wallbreak', 'bounce') && [-1, 'beaucoup de murs : lignes de tir bouchées'],
  (b, map) => map.walls === 2 && has(b, 'wallbreak') && [0.5, 'beaucoup de murs : peut ouvrir la carte'],
  (b, map) => map.bushes === 2 && (has(b, 'spread') || b.range <= 2) && [1, 'beaucoup de buissons : embuscades de près'],
  (b, map) => map.bushes === 2 && has(b, 'reveal') && [1, 'beaucoup de buissons : les révèle'],
  (b, map) => map.bushes === 2 && has(b, 'invis', 'area') && !has(b, 'reveal') && [0.5, 'beaucoup de buissons : les contrôle'],
];

const MODE_RULES = {
  gemGrab: [
    (b) => has(b, 'area', 'summon') && [1, 'Razzia : tient le centre'],
    (b) => b.hp >= 3 && b.range >= 3 && [0.5, 'Razzia : peut porter les gemmes'],
    (b) => has(b, 'heal') && [0.5, 'Razzia : garde le porteur en vie'],
  ],
  brawlBall: [
    (b) => has(b, 'wallbreak') && [1, 'Brawlball : ouvre le but'],
    (b) => b.hp >= 4 && [1, 'Brawlball : porte le ballon sous les tirs'],
    (b) => has(b, 'knockback', 'stun') && [0.5, 'Brawlball : arrête le porteur'],
    (b) => has(b, 'dash') && [0.5, 'Brawlball : perce avec le ballon'],
    (b) => b.range === 5 && b.hp <= 2 && [-1, 'Brawlball : trop fragile pour la mêlée du ballon'],
  ],
  heist: [
    (b) => has(b, 'safe') && [2, 'Braquage : vide vite le coffre'],
    (b) => !has(b, 'safe') && b.dmg >= 4 && [0.5, 'Braquage : bons dégâts sur le coffre'],
    (b) => b.dmg <= 2 && [-1.5, 'Braquage : trop peu de dégâts sur le coffre'],
  ],
  bounty: [
    (b) => b.range >= 4 && [1, "Prime : prend des étoiles sans s'exposer"],
    (b) => isTank(b) && [-1.5, "Prime : doit s'exposer et offre des étoiles"],
    (b) => has(b, 'heal') && [0.5, "Prime : garde l'équipe en vie"],
    (b) => has(b, 'escape') && [0.5, 'Prime : difficile à achever'],
  ],
  knockout: [
    (b) => b.range >= 4 && [0.5, 'Hors-jeu : pression sans risque'],
    (b) => has(b, 'heal') && [1, 'Hors-jeu : un soin vaut une vie'],
    (b) => has(b, 'burst') && [0.5, 'Hors-jeu : une élimination décide la manche'],
    (b) => isTank(b) && [-0.5, 'Hors-jeu : une approche ratée coûte la manche'],
  ],
  hotZone: [
    (b) => has(b, 'area') && [1.5, 'Zone réservée : tient la zone'],
    (b) => b.hp >= 4 && [1, 'Zone réservée : reste dans la zone'],
    (b) => has(b, 'lob') && [0.5, 'Zone réservée : déloge ceux qui tiennent la zone'],
    (b) => has(b, 'heal', 'summon') && [0.5, 'Zone réservée : aide à garder la zone'],
    (b) => b.range === 5 && !has(b, 'area') && [-0.5, 'Zone réservée : ne peut pas tenir la zone'],
  ],
};

/** Adéquation du brawler à la carte et au mode. */
export function fit(b, ctx) {
  const reasons = [];
  const apply = (rules, kind, arg) => {
    for (const rule of rules) {
      const hit = rule(b, arg);
      if (hit) reasons.push({ pts: hit[0], rule: kind, text: cap(hit[1]) });
    }
  };
  apply(MAP_RULES, 'map', ctx.map);
  apply(MODE_RULES[ctx.mode] ?? [], 'mode');
  return { score: sum(reasons), reasons };
}

// ——— Équipe ———————————————————————————————————————————————————————————

// Rôle occupé dans une équipe de trois ; deux brawlers du même rôle se gênent.
function role(b) {
  if (has(b, 'lob')) return 'lanceur';
  if (has(b, 'heal')) return 'soigneur';
  if (isTank(b)) return 'tank';
  if (b.range <= 1) return 'combattant de mêlée';
  return null;
}

/** Ce que le brawler gagne ou perd avec les alliés déjà choisis. */
export function synergy(b, allies, ctx) {
  const out = [];
  const mine = role(b);
  for (const ally of allies) {
    if (mine && role(ally) === mine) {
      out.push({ pts: -1, rule: 'syn-dup', text: `Déjà un ${mine} dans l'équipe : ${ally.name}` });
    }
    if ((has(b, 'heal') && isTank(ally)) || (isTank(b) && has(ally, 'heal'))) {
      out.push({ pts: 1, rule: 'syn-heal', text: has(b, 'heal') ? `Soigne ${ally.name} en première ligne` : `Reçoit les soins ${de(ally.name)} en première ligne` });
    }
    if ((has(b, 'wallbreak') && has(ally, 'lob')) || (has(b, 'lob') && has(ally, 'wallbreak'))) {
      out.push({ pts: -0.5, rule: 'syn-walls', text: has(b, 'wallbreak') ? `Casse les abris de ${ally.name}` : `${ally.name} casse ses abris` });
    }
    if (ctx.map.walls === 2 && has(b, 'wallbreak') && ally.range === 5 && !has(ally, 'lob')) {
      out.push({ pts: 0.5, rule: 'syn-open', text: `Ouvre des lignes de tir pour ${ally.name}` });
    }
  }
  return out;
}

/** Les manques de l'équipe, chacun avec le test qui dit si un brawler le comble. */
export function teamGaps(allies, enemies, ctx) {
  const { mode, map } = ctx;
  const none = (test) => !allies.some(test);
  const gaps = [];
  const add = (id, pts, text, fills, needed = true) => {
    if (needed && none(fills)) gaps.push({ id, pts, text, fills });
  };

  add('frontline', 1.5, 'pas de première ligne', (b) => b.hp >= 4, mode !== 'bounty' && map.open < 2);
  add('range', 1.5, 'pas de longue portée', (b) => b.range >= 4, map.open > 0);
  add('damage', 1, 'trop peu de dégâts', (b) => b.dmg >= 4);
  add('antitank', 1.5, "rien pour arrêter leur tank",
    (b) => has(b, 'tankbuster', ...CONTROL) || b.dmg >= 5, enemies.some(isTank));
  add('antilob', 1.5, "personne pour atteindre leur lanceur",
    (b) => has(b, 'dash', 'lob', 'wallbreak', 'invis', 'bounce'),
    map.walls >= 1 && enemies.some((e) => has(e, 'lob')));
  add('wallbreak', 1, 'pas de casse-murs pour ouvrir le but', (b) => has(b, 'wallbreak'),
    mode === 'brawlBall' && map.walls >= 1);
  add('safe', 1.5, 'personne pour vider le coffre', (b) => has(b, 'safe'), mode === 'heist');
  add('zone', 1, mode === 'hotZone' ? 'personne pour tenir la zone' : 'personne pour tenir le centre',
    (b) => has(b, 'area', 'summon'), mode === 'hotZone' || mode === 'gemGrab');
  return gaps;
}

// ——— Classements ——————————————————————————————————————————————————————

/** À quel point le brawler peut être contré par ce qui reste disponible. */
export function exposure(b, pool, ctx) {
  // Les trois pires duels, dans l'ordre du pool à égalité, sans trier tout le pool.
  const worst = [];
  for (const o of pool) {
    if (o.id === b.id) continue;
    const s = matchup(b, o, ctx).score;
    if (worst.length === 3 && s >= worst[2].s) continue;
    let i = worst.length;
    while (i > 0 && worst[i - 1].s > s) i -= 1;
    worst.splice(i, 0, { o, s });
    if (worst.length > 3) worst.pop();
  }
  if (worst.length === 0) return { score: 0, counters: [] };
  const mean = worst.reduce((sum, w) => sum + w.s, 0) / worst.length;
  return { score: Math.max(0, -mean), counters: worst.filter((w) => w.s < 0).map((w) => w.o) };
}

// ——— Équilibrages et sorties ———————————————————————————————————————————

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « 2026-11-03 » → « 3 novembre ». */
export const day = (date) => {
  const [, m, d] = date.split('-').map(Number);
  return `${d === 1 ? '1er' : d} ${MONTHS[m - 1]}`;
};
const many = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

// Ce que vaut chaque niveau de la tier list du joueur (`ctx.tiers` : id → niveau).
// Le niveau B est le milieu : il ne rapporte ni ne coûte rien.
const TIER_PTS = { S: 2, A: 1, B: 0, C: -0.5, D: -1 };

/**
 * Le niveau du brawler dans la tier list du joueur s'il en a rempli une ; sinon,
 * ce que le dernier équilibrage et une sortie récente disent du brawler
 * (`stats.patch` et `stats.released`, tirés de l'historique du wiki). Un buff
 * ou un nerf ne dit que le sens du changement, pas le niveau : le poids reste petit.
 */
export function form(b, ctx) {
  // Une tier list juge déjà les équilibrages et les sorties : elle seule compte alors.
  if (ctx?.tiers?.size) {
    const tier = ctx.tiers.get(b.id);
    const pts = TIER_PTS[tier] ?? 0;
    return pts ? [{ pts, rule: 'tier', text: `Tier ${tier} de ta tier list` }] : [];
  }
  const out = [];
  const p = b.stats?.patch;
  const net = p ? p.buffs - p.nerfs : 0;
  if (net !== 0) {
    const detail = [p.buffs && many(p.buffs, 'buff'), p.nerfs && many(p.nerfs, 'nerf')].filter(Boolean).join(', ');
    out.push({
      pts: Math.sign(net) * 0.5,
      rule: 'patch',
      text: `${net > 0 ? 'Renforcé' : 'Affaibli'} à l’équilibrage du ${day(p.date)} (${detail})`,
    });
  }
  if (b.stats?.released) {
    out.push({ pts: 0.5, rule: 'new', text: `Sorti le ${day(b.stats.released)} : un nouveau brawler sort souvent trop fort` });
  }
  return out;
}

// ——— Bans habituels ————————————————————————————————————————————————————

// Le moteur ne lit que des capacités : il ne sait pas qu'un brawler est trop fort
// en ce moment. Les bans des dernières drafts du joueur le lui disent
// (`ctx.usual` : id → { count, of }).
const HABIT_BAN = 3;
const HABIT_PICK = 2;

/**
 * La raison « ban habituel » du brawler, pesée par la part des drafts où il est
 * banni. Pour un ban, `behind` est son retard sur le meilleur ban selon la carte :
 * l'habitude le comble d'abord, car un brawler banni partout passe avant.
 */
function habit(b, ctx, behind = null) {
  const seen = ctx.usual?.get(b.id);
  if (!seen) return [];
  const { count, of } = seen;
  const all = count === of;
  if (behind === null) {
    const text = all ? `Libre, alors que tes ${of} dernières drafts le bannissaient toutes` : `Libre, alors que ${count} de tes ${of} dernières drafts le bannissaient`;
    return [{ pts: HABIT_PICK * count / of, rule: 'habit', text }];
  }
  const text = all ? `Banni dans chacune de tes ${of} dernières drafts` : `Banni dans ${count} de tes ${of} dernières drafts`;
  return [{ pts: (HABIT_BAN + behind) * count / of, rule: 'habit', text }];
}

// En dessous, une raison s'afficherait « 0,0 » : elle ne dit rien.
const SHOWN = 0.05;

const NEUTRAL = { pts: 0, rule: 'neutral', text: 'Ni atout ni défaut marqué ici' };

// Un duel perdu d'au moins autant face à un adversaire déjà choisi : il nous prendra pour cible.
const CLEARLY_LOST = -1.5;
const TARGET = 0.75;

/** Ce que coûte de choisir un brawler qu'un adversaire déjà en face bat nettement. */
function hunted(b, enemies, ctx) {
  let worst = null;
  for (const e of enemies) {
    const s = matchup(b, e, ctx).score;
    if (s <= CLEARLY_LOST && (!worst || s < worst.s)) worst = { e, s };
  }
  return worst ? [{ pts: TARGET * worst.s, rule: 'target', text: `Cible toute trouvée pour ${worst.e.name}, déjà dans leur équipe`, vs: worst.e.id }] : [];
}

/** Une ligne de classement : les raisons qui comptent, triées, et leur somme. */
export function tally(brawler, reasons) {
  const kept = reasons.filter((r) => Math.abs(r.pts) >= SHOWN).sort((x, y) => Math.abs(y.pts) - Math.abs(x.pts));
  return { brawler, score: sum(kept), reasons: kept.length ? kept : [NEUTRAL] };
}

export const byScore = (x, y) => y.score - x.score || x.brawler.name.localeCompare(y.brawler.name);
const names = (list) => list.map((b) => b.name).join(', ');

/**
 * Classe les brawlers de `pool` pour le camp `allies` face à `enemies`.
 * `enemyPicksLeft` : nombre de picks que l'adversaire peut encore faire après le nôtre.
 */
export function scorePick({ ctx, allies, enemies, pool, enemyPicksLeft }) {
  const gaps = teamGaps(allies, enemies, ctx);
  const gapScale = allies.length / 2;
  const duels = joining(allies, enemies, ctx);
  return pool.map((b) => {
    const reasons = [...fit(b, ctx).reasons, ...form(b, ctx), ...synergy(b, allies, ctx), ...habit(b, ctx)];
    reasons.push(...duels(b), ...hunted(b, enemies, ctx));
    for (const g of gaps) {
      if (g.fills(b)) reasons.push({ pts: g.pts * gapScale, rule: 'gap', text: `Comble un manque : ${g.text}` });
    }
    if (enemyPicksLeft > 0) {
      const e = exposure(b, pool, ctx);
      if (e.score > 0) {
        reasons.push({ pts: -0.5 * e.score, rule: 'exposure', text: `Risque de contre : ${names(e.counters)} encore disponibles` });
      }
    }
    return tally(b, reasons);
  }).sort(byScore);
}

/**
 * Classe les brawlers à bannir : forts sur cette carte et difficiles à contrer.
 * `firstPick` ('us' ou 'them') : le meilleur brawler se garde si on choisit en
 * premier, et se bannit d'autant plus si c'est l'adversaire. `prize` désigne
 * ce brawler quand l'appelant le connaît mieux (son propre classement de pick).
 */
export function scoreBan({ ctx, pool, firstPick, prize: given }) {
  const prize = !firstPick ? null
    : given !== undefined ? given
      : scorePick({ ctx, allies: [], enemies: [], pool, enemyPicksLeft: 3 })[0]?.brawler.id;
  const lines = pool.map((b) => {
    const others = pool.filter((o) => o.id !== b.id);
    const reasons = [...fit(b, ctx).reasons, ...form(b, ctx)];
    if (others.length) {
      const mean = others.reduce((s, o) => s + matchup(b, o, ctx).score, 0) / others.length;
      // Plafonné : la carte et le mode doivent rester le premier critère d'un ban.
      const dom = Math.max(-DOMINANCE_CAP, Math.min(DOMINANCE_CAP, 3 * mean));
      reasons.push({ pts: dom, rule: 'dominance', text: dom > 0 ? 'Gagne plus de duels qu’il n’en perd parmi les brawlers restants' : 'Perd plus de duels qu’il n’en gagne parmi les brawlers restants' });
      const e = exposure(b, others, ctx);
      if (e.score > 0) reasons.push({ pts: -0.5 * e.score, rule: 'exposure', text: `Se contre avec ${names(e.counters)}` });
      else reasons.push({ pts: 0.5, rule: 'exposure', text: 'Aucun vrai contre disponible' });
    }
    if (b.id === prize) {
      reasons.push(firstPick === 'us'
        ? { pts: -1.5, rule: 'first', text: 'On choisit en premier : à prendre plutôt qu’à bannir' }
        : { pts: 1, rule: 'first', text: 'Ils choisissent en premier : ils le prendraient' });
    }
    return reasons;
  });
  const best = Math.max(0, ...lines.map(sum));
  return pool.map((b, i) => tally(b, [...lines[i], ...habit(b, ctx, best - sum(lines[i]))])).sort(byScore);
}

/**
 * Bilan d'une draft terminée : les duels de chacun de nos brawlers face à leur
 * équipe. Les deux équipes sont lues dans le même ordre quel que soit le camp :
 * le bilan vu d'en face est exactement l'opposé.
 */
export function verdict({ ctx, us, them }) {
  const sorted = (team) => [...team].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  const ours = sorted(us);
  const lines = clash(ours, sorted(them), ctx);
  const duels = us.map((b) => {
    const reasons = [...lines[ours.indexOf(b)]].sort((x, y) => Math.abs(y.pts) - Math.abs(x.pts));
    return { brawler: b, score: sum(reasons), reasons };
  });
  return { total: duels.reduce((s, d) => s + d.score, 0), duels };
}
