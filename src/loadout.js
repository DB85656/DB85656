// Quel gadget et quel pouvoir star prendre face à leur équipe.
// Même principe que le moteur : on ne lit que les fiches. Chaque besoin créé
// par un adversaire ou par la carte donne des points aux effets qui y
// répondent ; l'option qui en réunit le plus est conseillée, avec sa raison.

const has = (b, ...tags) => tags.some((t) => b.tags.includes(t));
const isTank = (b) => b.hp >= 4 && b.range <= 2;

// Besoins créés par un adversaire précis.
const FOE_NEEDS = [
  {
    when: (b, e) => has(e, 'dash', 'invis') && (e.dmg >= 4 || has(e, 'burst')) && b.hp <= 3 && b.range >= 3,
    fx: { control: 2, shield: 1.5, mobility: 1, heal: 1 },
    why: (e) => `${e.name} peut te sauter dessus`,
  },
  {
    when: (b, e) => e.range - b.range >= 2,
    fx: { mobility: 2, range: 2, shield: 1, stealth: 1, cover: 1 },
    why: (e) => `${e.name} tire de plus loin que toi`,
  },
  {
    when: (b, e) => isTank(e),
    fx: { control: 1.5, damage: 1.5 },
    why: (e) => `il faut arrêter ${e.name}`,
  },
  {
    when: (b, e) => has(e, 'invis'),
    fx: { vision: 2 },
    why: (e) => `${e.name} se rend invisible`,
  },
  {
    when: (b, e) => has(e, 'heal', 'selfheal'),
    fx: { antiheal: 1.5 },
    why: (e) => (has(e, 'heal') ? `${e.name} soigne son équipe` : `${e.name} se soigne`),
  },
  {
    when: (b, e, ctx) => has(e, 'lob') && ctx.map.walls >= 1,
    fx: { wallbreak: 1.5, walls: 1, mobility: 0.5 },
    why: (e) => `${e.name} s'abrite derrière les murs`,
  },
];

// Besoins créés par la carte ou le mode.
const SETTING_NEEDS = [
  { when: (ctx) => ctx.map.bushes === 2, fx: { vision: 2 }, why: 'beaucoup de buissons à surveiller' },
  { when: (ctx) => ctx.mode === 'brawlBall' && ctx.map.walls >= 1, fx: { wallbreak: 1.5 }, why: 'ouvre le but' },
  { when: (ctx) => ctx.mode === 'heist', fx: { damage: 1.5, reload: 1 }, why: 'plus de dégâts sur le coffre' },
  { when: (ctx) => ctx.mode === 'hotZone', fx: { heal: 0.5, control: 0.5 }, why: 'aide à tenir la zone' },
];

// Écart minimal pour conseiller une option plutôt que l'autre : un petit plus
// lié au mode ne suffit pas, il faut une vraie réponse à une menace.
const MARGIN = 1;

function choose(options = [], needs) {
  if (options.length === 0) return { options: [], pick: null, why: null, unread: false };
  const scored = options.map((o) => {
    // Le Buffie d'une option lui ajoute ses effets : `buffie` dit lesquels sont nouveaux.
    const buffie = (o.buffie?.fx ?? []).filter((fx) => !o.fx.includes(fx));
    const fx = [...o.fx, ...buffie];
    const hits = needs.map((need) => ({ need, pts: Math.max(0, ...fx.map((f) => need.fx[f] ?? 0)) })).filter((h) => h.pts > 0);
    return { name: o.name, fx, buffie, score: hits.reduce((s, h) => s + h.pts, 0), hits };
  });
  const ranked = [...scored].sort((x, y) => y.score - x.score);
  const lead = ranked[0].score - (ranked[1]?.score ?? 0);
  // Une option dont l'effet n'a pas été reconnu ne peut pas être écartée : on ne tranche pas.
  const allRead = scored.every((o) => o.fx.length > 0);
  const clear = allRead && ranked[0].score > 0 && lead >= MARGIN;
  const main = clear ? ranked[0].hits.sort((x, y) => y.pts - x.pts)[0] : null;
  return {
    options: scored.map(({ name, fx, buffie, score }) => ({ name, fx, buffie, score })),
    pick: clear ? ranked[0].name : null,
    why: main ? main.need.text : null,
    // Vrai quand l'effet d'une option n'a pas été reconnu : pas d'avis, plutôt qu'un choix libre.
    unread: !allRead,
  };
}

/**
 * Le gadget et le pouvoir star conseillés pour `b` face à `enemies`.
 * `pick` vaut null quand aucune option ne répond mieux que l'autre.
 * Renvoie null pour un brawler dont les capacités ne sont pas enregistrées.
 */
export function loadout(b, enemies, ctx) {
  const kit = b.stats;
  if (!kit || !(kit.gadgets?.length || kit.starPowers?.length)) return null;
  const needs = [];
  for (const e of enemies) {
    for (const need of FOE_NEEDS) if (need.when(b, e, ctx)) needs.push({ fx: need.fx, text: need.why(e) });
  }
  for (const need of SETTING_NEEDS) if (need.when(ctx)) needs.push({ fx: need.fx, text: need.why });
  return { gadget: choose(kit.gadgets, needs), starPower: choose(kit.starPowers, needs) };
}
