// Sauvegarde et relecture d'une draft. Une sauvegarde qui ne correspond plus
// aux données (brawler ou carte disparus, contenu abîmé) donne `null` : la
// page repart alors d'une draft neuve plutôt que d'un état incohérent.

import { createDraft, ban, startPicks, pick } from './draft.js';

// Un brawler absent de la liste peut quand même être saisi : il reçoit un
// identifiant de remplacement et une fiche neutre.
const PLACEHOLDER = /^inconnu-\d+$/;
export const placeholderId = (n) => `inconnu-${n}`;
export const isPlaceholder = (id) => PLACEHOLDER.test(id);

/** Les identifiants de vrais brawlers : seuls ceux-là entrent dans les calculs. */
export const onlyListed = (ids) => ids.filter((id) => !isPlaceholder(id));

/** La draft à proposer en reprise : la plus récente qui contient au moins un geste. */
export const keepPrevious = (previous, current) => (current && current.log.length > 0 ? current : previous);

export function serialize(d) {
  return JSON.stringify({ mode: d.mode, mapId: d.mapId, firstPick: d.firstPick, log: d.log });
}

const APPLY = {
  ban: (d, a) => ban(d, a.id),
  pick: (d, a) => pick(d, a.id),
  start: (d) => startPicks(d),
};

export function loadDraft(raw, { brawlerIds, mapIds, mapModes }) {
  let data;
  try { data = JSON.parse(raw); } catch { return null; }
  if (!data || typeof data !== 'object' || !Array.isArray(data.log)) return null;
  if (!mapIds.has(data.mapId) || !['us', 'them'].includes(data.firstPick)) return null;
  if (mapModes && mapModes.get(data.mapId) !== data.mode) return null;

  let d = createDraft({ mode: data.mode, mapId: data.mapId, firstPick: data.firstPick });
  for (const action of data.log) {
    const apply = action && APPLY[action.t];
    if (!apply) return null;
    if (action.t !== 'start' && !brawlerIds.has(action.id) && !isPlaceholder(action.id)) return null;
    const next = apply(d, action);
    if (next === d) return null;
    d = next;
  }
  return d;
}

/** Les brawlers que je joue : la liste sauvegardée, réduite aux brawlers qui existent encore. */
export function loadPool(raw, brawlerIds) {
  let data;
  try { data = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(data)) return [];
  return [...new Set(data.filter((id) => brawlerIds.has(id)))];
}
