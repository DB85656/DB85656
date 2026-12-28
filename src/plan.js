// Voir un coup plus loin : la réponse adverse, nos deux picks d'affilée,
// et nos réponses prêtes pendant que l'adversaire choisit.
// Tout repose sur scorePick : aucune règle nouvelle sur les brawlers ici.

import { scorePick, tally, byScore } from './engine.js';

const without = (pool, b) => pool.filter((o) => o.id !== b.id);

/** Le meilleur pick d'un camp, sans regarder plus loin. */
const bestFor = (args) => scorePick({ ...args, enemyPicksLeft: 0 })[0] ?? null;

/**
 * Reclasse nos meilleurs candidats d'après ce que l'adversaire peut répondre.
 * Un pick paie la moitié de ce qu'il fait gagner à leur meilleure réponse ;
 * il est crédité s'il leur enlève ou affaiblit leur meilleur choix.
 * Cette réponse nommée remplace l'avertissement général « risque de contre ».
 */
export function anticipate({ ctx, allies, enemies, pool, ranked, depth = 15 }) {
  const before = bestFor({ ctx, allies: enemies, enemies: allies, pool });
  if (!before) return ranked;
  const head = ranked.slice(0, depth).map((entry) => {
    const c = entry.brawler;
    const reply = bestFor({ ctx, allies: enemies, enemies: [...allies, c], pool: without(pool, c) });
    const reasons = entry.reasons.filter((r) => r.rule !== 'exposure' && r.rule !== 'neutral');
    const swing = reply ? reply.score - before.score : 0;
    if (swing > 0) {
      reasons.push({ pts: -0.5 * swing, rule: 'reply', text: `Leur meilleure réponse : ${reply.brawler.name}` });
    } else if (swing < 0) {
      reasons.push({
        pts: -0.5 * swing,
        rule: 'deny',
        text: c.id === before.brawler.id ? 'Leur enlève leur meilleur choix' : `Rend leur meilleur choix, ${before.brawler.name}, moins intéressant`,
      });
    }
    return tally(c, reasons);
  });
  return [...head, ...ranked.slice(depth)].sort(byScore);
}

/**
 * Nos deux picks d'affilée, choisis ensemble : le second est noté avec le
 * premier déjà dans l'équipe. `allow` limite le choix (mes brawlers).
 */
export function bestPair({ ctx, allies, enemies, pool, enemyPicksLeft, ranked, depth = 10, allow = () => true }) {
  let best = null;
  for (const first of ranked.slice(0, depth)) {
    const second = scorePick({
      ctx, allies: [...allies, first.brawler], enemies, pool: without(pool, first.brawler), enemyPicksLeft,
    }).find((e) => allow(e.brawler));
    if (!second) continue;
    const score = first.score + second.score;
    if (!best || score > best.score + 1e-9) best = { pair: [first, second], score };
  }
  return best;
}

/**
 * Pendant leur tour : pour chacun de leurs picks probables (`likely`),
 * notre meilleure réponse, calculée d'avance.
 */
export function forecast({ ctx, us, them, pool, likely, theirPicksAfter, allow = () => true }) {
  return likely.map((pick) => ({
    pick,
    answer: scorePick({
      ctx, allies: us, enemies: [...them, pick.brawler], pool: without(pool, pick.brawler), enemyPicksLeft: theirPicksAfter,
    }).find((e) => allow(e.brawler)) ?? null,
  }));
}
