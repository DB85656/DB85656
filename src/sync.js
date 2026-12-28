// Copie du journal dans le magasin de données de la page, pour qu'il suive
// d'un appareil à l'autre et puisse être relu en dehors du navigateur.
// Le journal du navigateur reste la référence : ici, on ne fait que le recopier.

const COLLECTION = 'journal';

/** Le contenu d'une draft, champs triés : deux copies égales donnent le même texte, quel que soit leur ordre. */
const canon = (value) => JSON.stringify(value, (key, v) => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));
const same = (text, e) => text !== undefined && canon(JSON.parse(text)) === canon(e);

/**
 * Ce qu'il faut écrire et retirer pour que le magasin reflète le journal.
 * `stored` : pour chaque draft que le magasin détient (clé : son instant), son contenu en JSON.
 */
export function changes(stored, history) {
  const kept = new Set(history.map((e) => String(e.at)));
  return {
    put: history.filter((e) => !same(stored.get(String(e.at)), e)),
    drop: [...stored.keys()].filter((at) => !kept.has(at)),
  };
}

/** Réunit le journal d'ici et celui du magasin : les plus récentes d'abord, la version d'ici en cas de doublon. */
export function merge(local, remote, max) {
  const seen = new Set(local.map((e) => e.at));
  return [...local, ...remote.filter((e) => !seen.has(e.at))].sort((x, y) => y.at - x.at).slice(0, max);
}

/**
 * Applique `changes` au magasin `db`, une écriture à la fois, et tient `stored`
 * à jour. Un refus du magasin n'arrête rien : ce qui n'a pas pu être écrit le
 * sera au prochain appel.
 */
export async function mirror(db, stored, history) {
  const { put, drop } = changes(stored, history);
  for (const e of put) {
    try {
      await db.doc(`${COLLECTION}/${e.at}`).set(e);
      stored.set(String(e.at), JSON.stringify(e));
    } catch { /* réessayé au prochain passage */ }
  }
  for (const at of drop) {
    try {
      await db.doc(`${COLLECTION}/${at}`).delete();
      stored.delete(at);
    } catch { /* réessayé au prochain passage */ }
  }
}

/** Lit ce que le magasin détient : les drafts, et leur contenu tel qu'il est stocké. */
export async function readStore(db) {
  const snap = await db.collection(COLLECTION).get();
  const entries = snap.docs.filter((d) => d.exists).map((d) => d.data());
  return { entries, stored: new Map(snap.docs.filter((d) => d.exists).map((d) => [d.id, JSON.stringify(d.data())])) };
}
