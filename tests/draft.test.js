import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PICK_ORDER, MAX_BANS, createDraft, ban, startPicks, pick, undo, turn, taken, picksLeft,
} from '../src/draft.js';

const fresh = (firstPick = 'us') => createDraft({ mode: 'gemGrab', mapId: 'gemGrab-mixed', firstPick });
const pickAll = (d, ids) => ids.reduce((acc, id) => pick(acc, id), d);

test('a new draft starts in the ban phase with nothing taken', () => {
  const d = fresh();
  assert.equal(d.phase, 'bans');
  assert.deepEqual([d.bans, d.us, d.them], [[], [], []]);
  assert.equal(turn(d), null);
  assert.equal(taken(d).size, 0);
});

test('the pick order is 1-2-2-1', () => {
  assert.deepEqual(PICK_ORDER, ['first', 'second', 'second', 'first', 'first', 'second']);
});

test('when we pick first the turns go us, them, them, us, us, them', () => {
  let d = startPicks(fresh('us'));
  const seen = [];
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) { seen.push(turn(d)); d = pick(d, id); }
  assert.deepEqual(seen, ['us', 'them', 'them', 'us', 'us', 'them']);
  assert.deepEqual(d.us, ['a', 'd', 'e']);
  assert.deepEqual(d.them, ['b', 'c', 'f']);
});

test('when they pick first the turns are mirrored', () => {
  let d = startPicks(fresh('them'));
  const seen = [];
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) { seen.push(turn(d)); d = pick(d, id); }
  assert.deepEqual(seen, ['them', 'us', 'us', 'them', 'them', 'us']);
  assert.deepEqual(d.them, ['a', 'd', 'e']);
});

test('the draft is done after six picks and ignores a seventh', () => {
  const d = pickAll(startPicks(fresh()), ['a', 'b', 'c', 'd', 'e', 'f']);
  assert.equal(d.phase, 'done');
  assert.equal(turn(d), null);
  assert.equal(pick(d, 'g'), d);
});

test('picksLeft counts the picks each side still has', () => {
  let d = startPicks(fresh('us'));
  assert.deepEqual([picksLeft(d, 'us'), picksLeft(d, 'them')], [3, 3]);
  d = pickAll(d, ['a', 'b']);
  assert.deepEqual([picksLeft(d, 'us'), picksLeft(d, 'them')], [2, 2]);
});

test('banning the same brawler twice is ignored', () => {
  const d = ban(fresh(), 'a');
  assert.equal(ban(d, 'a'), d);
  assert.deepEqual(d.bans, ['a']);
});

test('a seventh ban is ignored', () => {
  assert.equal(MAX_BANS, 6);
  const d = ['a', 'b', 'c', 'd', 'e', 'f'].reduce(ban, fresh());
  assert.equal(d.bans.length, 6);
  assert.equal(ban(d, 'g'), d);
});

test('picking a banned or already picked brawler is ignored', () => {
  let d = startPicks(ban(fresh(), 'a'));
  assert.equal(pick(d, 'a'), d);
  d = pick(d, 'b');
  assert.equal(pick(d, 'b'), d);
  assert.deepEqual([...taken(d)].sort(), ['a', 'b']);
});

test('picks are refused during bans and bans during picks', () => {
  const d = fresh();
  assert.equal(pick(d, 'a'), d);
  const p = startPicks(d);
  assert.equal(ban(p, 'a'), p);
  assert.equal(startPicks(p), p);
});

test('picks can start with any number of bans from zero to six', () => {
  assert.equal(startPicks(fresh()).phase, 'picks');
  assert.equal(startPicks(['a', 'b', 'c', 'd', 'e'].reduce(ban, fresh())).phase, 'picks');
});

test('undo reverses a pick, then the start of picks, then a ban', () => {
  let d = pick(startPicks(ban(ban(fresh(), 'a'), 'b')), 'c');
  d = undo(d);
  assert.deepEqual([d.phase, d.us, d.bans], ['picks', [], ['a', 'b']]);
  d = undo(d);
  assert.deepEqual([d.phase, d.bans], ['bans', ['a', 'b']]);
  d = undo(d);
  assert.deepEqual(d.bans, ['a']);
});

test('undo reopens a finished draft and does nothing on a fresh one', () => {
  const done = pickAll(startPicks(fresh()), ['a', 'b', 'c', 'd', 'e', 'f']);
  const back = undo(done);
  assert.equal(back.phase, 'picks');
  assert.equal(turn(back), 'them');
  const d = fresh();
  assert.equal(undo(d), d);
});

test('actions never mutate the draft they are given', () => {
  const d = Object.freeze({ ...fresh(), bans: Object.freeze([]), us: Object.freeze([]), them: Object.freeze([]), log: Object.freeze([]) });
  const p = pick(startPicks(ban(d, 'a')), 'b');
  assert.deepEqual(d.bans, []);
  assert.deepEqual(p.us, ['b']);
});

test('enter bans during bans and picks during picks', async () => {
  const { enter } = await import('../src/draft.js');
  const d = enter(fresh(), 'a');
  assert.deepEqual([d.phase, d.bans], ['bans', ['a']]);
  const p = enter(startPicks(d), 'b');
  assert.deepEqual(p.us, ['b']);
  assert.equal(enter(p, 'b'), p);
});

test('the sixth ban entered starts the picks, so the next tap is a pick', async () => {
  const { enter } = await import('../src/draft.js');
  const d = ['a', 'b', 'c', 'd', 'e', 'f'].reduce(enter, fresh());
  assert.deepEqual([d.phase, d.bans.length, turn(d)], ['picks', 6, 'us']);
  assert.deepEqual(enter(d, 'g').us, ['g']);
});

test('undo after the sixth ban takes back that ban, not just the automatic start', async () => {
  const { enter } = await import('../src/draft.js');
  const d = undo(['a', 'b', 'c', 'd', 'e', 'f'].reduce(enter, fresh()));
  assert.deepEqual([d.phase, d.bans], ['bans', ['a', 'b', 'c', 'd', 'e']]);
  const manual = undo(startPicks(['a', 'b'].reduce(enter, fresh())));
  assert.deepEqual([manual.phase, manual.bans], ['bans', ['a', 'b']]);
});

test('streak counts the picks in a row the side to move has', async () => {
  const { streak } = await import('../src/draft.js');
  let d = createDraft({ mode: 'gemGrab', mapId: 'gemGrab-mixed', firstPick: 'us' });
  assert.equal(streak(d), 0);
  d = startPicks(d);
  const seen = [];
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) { seen.push(streak(d)); d = pick(d, id); }
  assert.deepEqual(seen, [1, 2, 1, 2, 1, 1]);
  assert.equal(streak(d), 0);
});
