// Journal des drafts jouées : ce qui a été choisi, ce que l'outil annonçait,
// le résultat du match et les conseils jugés faux. Il sert à vérifier les
// règles sur de vraies parties, et s'exporte en texte lisible.

export const MAX_ENTRIES = 60;
// Au-delà de cet écart, le bilan des duels annonce un avantage.
const LEAD = 1.5;
// Un pick pris à ce rang ou mieux dans le classement de l'outil suit son conseil.
const FOLLOWED = 5;
// Les bans habituels se lisent sur les dernières drafts : la méta change.
const RECENT = 20;
const ENOUGH = 3;

const isRank = (r) => Boolean(r) && typeof r.id === 'string' && Number.isInteger(r.rank) && r.rank >= 1;

/** Une ligne du journal pour la draft `d`, commencée à l'instant `at` (ms). */
export function entry(d, { at, result = null, edge = null, wrong = [], ranks = [] }) {
  return {
    at, mode: d.mode, mapId: d.mapId, firstPick: d.firstPick,
    bans: [...d.bans], us: [...d.us], them: [...d.them],
    result, edge, wrong,
    // Le rang que l'outil donnait à chacun de nos picks, au moment de le prendre.
    ranks: ranks.filter((r) => d.us.includes(r.id)),
  };
}

/** Ajoute la draft en tête du journal, ou met à jour sa ligne si elle y est déjà. */
export function record(list, e) {
  const known = list.some((x) => x.at === e.at);
  const next = known ? list.map((x) => (x.at === e.at ? e : x)) : [e, ...list];
  return next.slice(0, MAX_ENTRIES);
}

/** Retire du journal la draft commencée à l'instant `at`. */
export const forget = (list, at) => (list.some((x) => x.at === at) ? list.filter((x) => x.at !== at) : list);

// Au-delà, l'instant n'est plus une date valide.
const MAX_TIME = 8.64e15;
/**
 * Tient le journal à jour pour la draft `d` et ses notes `meta` ; `edge` est le
 * bilan annoncé d'une draft terminée. Une draft terminée y a sa ligne. Un pick
 * annulé la retire, sauf si un résultat est noté : le match a été joué, la ligne
 * reste telle quelle. Une draft en cours n'y figure que si un conseil est signalé.
 */
export function update(list, d, meta, edge) {
  if (d.phase === 'done') return record(list, entry(d, { ...meta, edge }));
  if (meta.result) return list;
  if (meta.wrong.length === 0) return forget(list, meta.at);
  return record(list, entry(d, { ...meta, result: null, edge: null }));
}

const ids = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');

function valid(e, { mapIds }) {
  return Boolean(e) && typeof e === 'object'
    && Number.isFinite(e.at) && Math.abs(e.at) <= MAX_TIME && mapIds.has(e.mapId) && typeof e.mode === 'string'
    && ['us', 'them'].includes(e.firstPick)
    && ids(e.bans) && ids(e.us) && ids(e.them)
    && [null, 'win', 'loss'].includes(e.result)
    && (e.edge === null || Number.isFinite(e.edge))
    && Array.isArray(e.wrong) && e.wrong.every((w) => w && typeof w.id === 'string' && ['ban', 'pick'].includes(w.kind))
    // Absent des drafts notées avant que l'outil ne retienne les rangs.
    && (e.ranks === undefined || (Array.isArray(e.ranks) && e.ranks.every(isRank)));
}

/** Relit un journal sauvegardé ; ce qui est illisible est écarté. */
export function loadHistory(raw, known) {
  let data;
  try { data = JSON.parse(raw); } catch { return []; }
  return Array.isArray(data) ? data.filter((e) => valid(e, known)) : [];
}

/** Ce que l'outil annonçait, comparé à ce qui s'est passé. */
export function summary(list) {
  const tally = (keep) => {
    const kept = list.filter((e) => e.result && e.edge !== null && keep(e.edge));
    return { wins: kept.filter((e) => e.result === 'win').length, losses: kept.filter((e) => e.result === 'loss').length };
  };
  const ranks = list.flatMap((e) => e.ranks ?? []);
  return {
    followed: { top: ranks.filter((r) => r.rank <= FOLLOWED).length, of: ranks.length },
    drafts: list.length,
    wins: list.filter((e) => e.result === 'win').length,
    losses: list.filter((e) => e.result === 'loss').length,
    ahead: tally((edge) => edge > LEAD),
    behind: tally((edge) => edge < -LEAD),
    flagged: list.reduce((s, e) => s + e.wrong.length, 0),
  };
}

const two = (n) => String(n).padStart(2, '0');
/** Le jour de la draft, à l'heure du joueur. */
const day = (at) => { const t = new Date(at); return `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())}`; };
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1).replace('.', ',')}`;
const RESULT = { win: 'victoire', loss: 'défaite' };
const nth = (n) => (n === 1 ? '1er' : `${n}e`);

/**
 * Les brawlers bannis dans au moins la moitié des dernières drafts : id → { count, of }.
 * Rien tant que trop peu de drafts ont des bans notés.
 */
export function habits(list) {
  const recent = list.filter((e) => e.bans.length > 0).slice(0, RECENT);
  const out = new Map();
  if (recent.length < ENOUGH) return out;
  const counts = new Map();
  for (const e of recent) for (const id of new Set(e.bans)) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const [id, count] of [...counts].sort((x, y) => y[1] - x[1])) {
    if (count >= 2 && count * 2 >= recent.length) out.set(id, { count, of: recent.length });
  }
  return out;
}

/** Le journal en texte, à copier. `names` traduit les identifiants : { name, map, mode }. */
export function report(list, names) {
  if (list.length === 0) return 'Aucune draft enregistrée.';
  const s = summary(list);
  const team = (v) => v.map(names.name).join(', ') || '—';
  const ours = (e) => e.us.map((id) => {
    const r = (e.ranks ?? []).find((x) => x.id === id);
    return r ? `${names.name(id)} (${nth(r.rank)})` : names.name(id);
  }).join(', ') || '—';
  const lines = list.map((e, i) => [
    `${i + 1}. ${day(e.at)} · ${names.mode(e.mode)} · ${names.map(e.mapId)} · premier pick : ${e.firstPick === 'us' ? 'nous' : 'eux'}`,
    `   Bans : ${team(e.bans)}`,
    `   Nous : ${ours(e)} — Eux : ${team(e.them)}`,
    `   Bilan annoncé : ${e.edge === null ? 'non calculé' : signed(e.edge)} — Résultat : ${RESULT[e.result] ?? 'non noté'}`,
    ...(e.wrong.length ? [`   Conseils jugés faux : ${e.wrong.map((w) => `${names.name(w.id)} (${w.kind})`).join(', ')}`] : []),
  ].join('\n'));
  return [
    `Journal de l'aide à la draft — ${s.drafts} draft${s.drafts > 1 ? 's' : ''}, ${s.wins} victoire${s.wins > 1 ? 's' : ''}, ${s.losses} défaite${s.losses > 1 ? 's' : ''}`,
    ...(s.followed.of ? [`Picks pris dans le top ${FOLLOWED} de l'outil : ${s.followed.top} sur ${s.followed.of} (le rang est noté après chaque pick)`] : []),
    '',
    ...lines,
  ].join('\n');
}

const isFlag = (w) => Boolean(w) && typeof w.id === 'string' && ['ban', 'pick'].includes(w.kind);

/** Les notes de la draft en cours (début, résultat, conseils signalés), remises au propre. */
export function notes(raw, now) {
  const ok = Boolean(raw) && typeof raw === 'object' && Number.isFinite(raw.at);
  if (!ok) return { at: now, result: null, wrong: [], ranks: [] };
  return {
    ranks: Array.isArray(raw.ranks) ? raw.ranks.filter(isRank).map(({ id, rank }) => ({ id, rank })) : [],
    at: raw.at,
    result: ['win', 'loss'].includes(raw.result) ? raw.result : null,
    wrong: Array.isArray(raw.wrong) ? raw.wrong.filter(isFlag).map(({ id, kind }) => ({ id, kind })) : [],
  };
}

/** Signale un conseil comme faux, ou retire le signalement s'il y est déjà. */
export function toggleWrong(wrong, id, kind) {
  const same = (w) => w.id === id && w.kind === kind;
  return wrong.some(same) ? wrong.filter((w) => !same(w)) : [...wrong, { id, kind }];
}
