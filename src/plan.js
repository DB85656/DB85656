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
 * La réponse nommée remplace l'avertissement général « risque de contre »
 * quand elle coûte plus cher que lui ; sinon l'avertissement reste. Jamais les deux :
 * ce serait compter deux fois le même danger.
 */
export function anticipate({ ctx, allies, enemies, pool, ranked, depth = 10 }) {
  const before = bestFor({ ctx, allies: enemies, enemies: allies, pool });
  if (!before) return ranked;
  const head = ranked.slice(0, depth).map((entry) => {
    const c = entry.brawler;
    const reply = bestFor({ ctx, allies: enemies, enemies: [...allies, c], pool: without(pool, c) });
    const swing = reply ? reply.score - before.score : 0;
    const warning = entry.reasons.find((r) => r.rule === 'exposure');
    const named = swing > 0 ? { pts: -0.5 * swing, rule: 'reply', text: `Leur meilleure réponse : ${reply.brawler.name}` } : null;
    const useNamed = named && (!warning || named.pts < warning.pts);
    const reasons = entry.reasons.filter((r) => r.rule !== 'neutral' && !(useNamed && r === warning));
    if (useNamed) reasons.push(named);
    if (swing < 0) {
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
 * Nos deux picks d'affilée, choisis ensemble. `ranked` : notre classement
 * maintenant. `next(b)` : le classement que la page montrera une fois `b`
 * pris ; le partenaire en est la tête, pour que le duo annoncé et le
 * classement suivant disent la même chose.
 */
export function bestPair({ ranked, next, depth = 4 }) {
  let best = null;
  for (const first of ranked.slice(0, depth)) {
    const second = next(first.brawler)[0];
    if (!second) continue;
    const score = first.score + second.score;
    if (!best || score > best.score + 1e-9) best = { pair: [first, second], score };
  }
  return best;
}

/**
 * Pendant leur tour : pour chacun de leurs picks probables (`likely`), notre
 * meilleure réponse, calculée d'avance. `rank(b)` : le classement que la page
 * nous montrera s'ils prennent `b`. `pair(b)` : le duo (résultat de bestPair)
 * que la page annoncera si deux de nos picks suivent, sinon null ; la réponse
 * est alors ce duo. `why` : la raison de la réponse qui parle de leur pick,
 * s'il y en a une.
 */
export function forecast({ likely, rank, pair = () => null }) {
  return likely.map((pick) => {
    const duo = pair(pick.brawler);
    const answer = duo ? duo.pair[0] : rank(pick.brawler)[0] ?? null;
    const about = answer?.reasons.find((r) => r.pts > 0 && r.vs === pick.brawler.id);
    return { pick, answer, partner: duo ? duo.pair[1] : null, why: about?.text ?? null };
  });
}
