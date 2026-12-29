// La tier list du joueur : le niveau de chaque brawler dans la méta du moment,
// tel qu'il le recopie d'une tier list à laquelle il se fie. L'outil ne la
// devine pas : sans tier list, il s'en tient aux capacités.

/** Les niveaux, du meilleur au moins bon. */
export const TIERS = ['S', 'A', 'B', 'C', 'D', 'F'];

// « S+ » se range avec S : l'outil pèse six niveaux.
const LEVEL = { 'S+': 'S', S: 'S', A: 'A', B: 'B', C: 'C', D: 'D', F: 'F' };
// « S : … », « Tier S — … », « S+ tier - … », ou le niveau seul sur sa ligne.
const HEADING = /^\s*(?:tier\s*)?(S\+|[SABCDF])(?:\s*-?\s*tier)?\s*(?:[:=\-–—]\s*(.*))?$/i;
// Ce qui accompagne souvent un nom sans en faire partie.
const NOISE = new Set(['new', 'nouveau', 'buff', 'nerf', 'up', 'down']);

/** Un nom réduit à ses lettres et chiffres : « Mr. P » et « mr p » se valent. */
const bare = (s) => s.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

/**
 * Lit une tier list collée : un niveau par ligne suivi de ses brawlers, ou le
 * niveau seul puis les noms sur les lignes suivantes. Rend `tiers` (id →
 * niveau) et `unknown`, les mots qui ne sont le nom d'aucun brawler.
 */
export function parseTiers(text, brawlers) {
  const byName = new Map(brawlers.map((b) => [bare(b.name), b.id]));
  const longest = Math.max(1, ...brawlers.map((b) => b.name.split(/\s+/).length));
  const tiers = new Map();
  const unknown = [];
  let level = null;

  const read = (chunk) => {
    const words = chunk.split(/\s+/).filter((w) => bare(w) && !NOISE.has(bare(w)));
    for (let i = 0; i < words.length;) {
      let n = Math.min(longest, words.length - i);
      while (n > 0 && !byName.has(bare(words.slice(i, i + n).join('')))) n -= 1;
      if (n === 0) { unknown.push(words[i].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')); i += 1; continue; }
      const id = byName.get(bare(words.slice(i, i + n).join('')));
      if (!tiers.has(id)) tiers.set(id, level);
      i += n;
    }
  };

  for (const line of String(text ?? '').split(/\r?\n/)) {
    const heading = line.match(HEADING);
    let names = line;
    if (heading) {
      level = LEVEL[heading[1].toUpperCase()];
      names = heading[2] ?? '';
    }
    if (!level) continue;
    for (const chunk of names.split(/[,;|/·•()]+/)) read(chunk.replace(/&/g, ' '));
  }
  return { tiers, unknown };
}

/** La liste avec `id` placé au niveau `tier`, ou retiré si `tier` est vide. */
export function place(tiers, id, tier) {
  const next = new Map(tiers);
  if (tier) next.set(id, tier); else next.delete(id);
  return next;
}

/** Combien de brawlers à chaque niveau, du meilleur au moins bon, sans les niveaux vides. */
export function counts(tiers) {
  const placed = [...tiers.values()];
  return TIERS.map((t) => [t, placed.filter((x) => x === t).length]).filter(([, n]) => n > 0);
}

export const saveTiers = ({ at, tiers }) => JSON.stringify({ at, list: [...tiers] });

/** La tier list sauvegardée, réduite aux brawlers et aux niveaux connus. */
export function loadTiers(raw, brawlerIds) {
  const empty = { at: null, tiers: new Map() };
  let data;
  try { data = JSON.parse(raw); } catch { return empty; }
  if (!data || typeof data !== 'object' || !Array.isArray(data.list) || typeof data.at !== 'string') return empty;
  const kept = data.list.filter((e) => Array.isArray(e) && brawlerIds.has(e[0]) && TIERS.includes(e[1]));
  return { at: data.at, tiers: new Map(kept.map(([id, tier]) => [id, tier])) };
}
