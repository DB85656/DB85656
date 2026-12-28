// État d'une draft classée : bans, puis six picks dans l'ordre 1-2-2-1.
// Chaque action renvoie une nouvelle draft ; une action refusée renvoie la
// draft reçue telle quelle. L'état est toujours recalculé depuis `log`,
// ce qui rend l'annulation triviale.

export const PICK_ORDER = ['first', 'second', 'second', 'first', 'first', 'second'];
export const MAX_BANS = 6;

const other = (side) => (side === 'us' ? 'them' : 'us');

function replay({ mode, mapId, firstPick }, log) {
  const d = { mode, mapId, firstPick, phase: 'bans', bans: [], us: [], them: [], log };
  for (const action of log) {
    if (action.t === 'ban') d.bans.push(action.id);
    else if (action.t === 'start') d.phase = 'picks';
    else if (action.t === 'pick') {
      d[sideAt(firstPick, d.us.length + d.them.length)].push(action.id);
      if (d.us.length + d.them.length === PICK_ORDER.length) d.phase = 'done';
    }
  }
  return d;
}

function sideAt(firstPick, index) {
  return PICK_ORDER[index] === 'first' ? firstPick : other(firstPick);
}

const append = (d, action) => replay(d, [...d.log, action]);

export function createDraft({ mode, mapId, firstPick }) {
  return replay({ mode, mapId, firstPick }, []);
}

export function taken(d) {
  return new Set([...d.bans, ...d.us, ...d.them]);
}

export function ban(d, id) {
  if (d.phase !== 'bans' || d.bans.length >= MAX_BANS || taken(d).has(id)) return d;
  return append(d, { t: 'ban', id });
}

export function startPicks(d) {
  if (d.phase !== 'bans') return d;
  return append(d, { t: 'start' });
}

export function pick(d, id) {
  if (d.phase !== 'picks' || taken(d).has(id)) return d;
  return append(d, { t: 'pick', id });
}

/**
 * Le geste « je touche un brawler » : ban pendant les bans, pick ensuite.
 * Le sixième ban lance les picks tout seul, pour que le geste suivant compte.
 */
export function enter(d, id) {
  if (d.phase !== 'bans') return pick(d, id);
  const next = ban(d, id);
  return next.bans.length === MAX_BANS ? startPicks(next) : next;
}

export function undo(d) {
  if (d.log.length === 0) return d;
  const last = d.log[d.log.length - 1];
  // Un lancement automatique des picks s'annule avec le ban qui l'a déclenché.
  const steps = last.t === 'start' && d.bans.length === MAX_BANS ? 2 : 1;
  return replay(d, d.log.slice(0, -steps));
}

/** Le camp qui doit choisir maintenant, ou null hors de la phase de picks. */
export function turn(d) {
  if (d.phase !== 'picks') return null;
  return sideAt(d.firstPick, d.us.length + d.them.length);
}

/** Nombre de picks d'affilée que le camp au trait va faire (0 hors des picks). */
export function streak(d) {
  const side = turn(d);
  if (!side) return 0;
  let n = 0;
  for (let i = d.us.length + d.them.length; i < PICK_ORDER.length && sideAt(d.firstPick, i) === side; i += 1) n += 1;
  return n;
}

export function picksLeft(d, side) {
  return PICK_ORDER.length / 2 - d[side].length;
}
