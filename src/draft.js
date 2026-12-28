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

export function undo(d) {
  if (d.log.length === 0) return d;
  return replay(d, d.log.slice(0, -1));
}

/** Le camp qui doit choisir maintenant, ou null hors de la phase de picks. */
export function turn(d) {
  if (d.phase !== 'picks') return null;
  return sideAt(d.firstPick, d.us.length + d.them.length);
}

export function picksLeft(d, side) {
  return PICK_ORDER.length / 2 - d[side].length;
}
