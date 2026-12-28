// Le filtre « mes brawlers » et une aide d'écriture, sans rien d'affiché.

/**
 * Quels brawlers proposer pour notre pick.
 * `scope` : 'mine' (mes brawlers), 'all' (tous) ou 'auto' : mes brawlers tant
 * que notre équipe n'en a pris aucun, puis tous, car les picks suivants sont
 * ceux des coéquipiers. `mine` : mes identifiants ; `us` : nos picks ;
 * `free` : les fiches encore disponibles.
 */
export function scopeFilter({ scope, mine, us, free }) {
  const listed = mine.size > 0;
  const picked = us.some((id) => mine.has(id));
  const wanted = listed && (scope === 'mine' || (scope === 'auto' && !picked));
  const active = wanted && free.some((b) => mine.has(b.id));
  return {
    allow: active ? (b) => mine.has(b.id) : () => true,
    // Le filtre est demandé, appliqué, levé faute de brawler libre, ou levé parce que j'ai déjà choisi.
    wanted,
    active,
    fallback: wanted && !active,
    relaxed: listed && scope === 'auto' && picked,
  };
}

/** Minuscule en début de phrase, sauf si la phrase commence par un nom propre de `names`. */
export function lowerFirst(text, names) {
  const proper = names.some((n) => text.startsWith(n) && !/^\p{L}/u.test(text.slice(n.length)));
  return proper ? text : text.charAt(0).toLowerCase() + text.slice(1);
}
