// Recherche d'un brawler par son nom, tolérante : ni la casse, ni les accents,
// ni les espaces, ni la ponctuation ne comptent (« 8bit », « mr p », « elprimo »).

export const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Les éléments dont le nom contient la recherche ; ceux qui commencent par elle d'abord. */
export function filterByName(list, query) {
  const q = fold(query);
  if (!q) return list;
  const starts = [], contains = [];
  for (const item of list) {
    const name = fold(item.name);
    if (name.startsWith(q)) starts.push(item);
    else if (name.includes(q)) contains.push(item);
  }
  return [...starts, ...contains];
}
