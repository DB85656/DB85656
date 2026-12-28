import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serialize, loadDraft, isPlaceholder, placeholderId } from '../src/store.js';
import { createDraft, ban, startPicks, pick, undo, turn } from '../src/draft.js';

const known = { brawlerIds: new Set(['a', 'b', 'c']), mapIds: new Set(['gemGrab-mixed']) };
const sample = () => pick(startPicks(ban(createDraft({ mode: 'gemGrab', mapId: 'gemGrab-mixed', firstPick: 'them' }), 'a')), 'b');

test('a saved draft loads back identical and still playable', () => {
  const d = sample();
  const back = loadDraft(serialize(d), known);
  assert.deepEqual(back, d);
  assert.equal(turn(back), 'us');
  assert.deepEqual(undo(back).them, []);
});

test('garbage, empty and foreign data load as no draft', () => {
  for (const raw of [null, undefined, '', 'not json', '42', '{}', '[]', '{"mode":"gemGrab"}']) {
    assert.equal(loadDraft(raw, known), null, String(raw));
  }
});

test('a draft naming a brawler that no longer exists loads as no draft', () => {
  const raw = serialize(pick(sample(), 'gone'));
  assert.equal(loadDraft(raw, known), null);
});

test('a draft on a map that no longer exists loads as no draft', () => {
  const raw = serialize(createDraft({ mode: 'gemGrab', mapId: 'gemGrab-removed', firstPick: 'us' }));
  assert.equal(loadDraft(raw, known), null);
});

test('a draft with a malformed log or first pick loads as no draft', () => {
  const base = JSON.parse(serialize(sample()));
  assert.equal(loadDraft(JSON.stringify({ ...base, firstPick: 'nobody' }), known), null);
  assert.equal(loadDraft(JSON.stringify({ ...base, log: [{ t: 'explode' }] }), known), null);
  assert.equal(loadDraft(JSON.stringify({ ...base, log: 'x' }), known), null);
});

test('placeholders for brawlers missing from the roster survive a reload', () => {
  assert.equal(isPlaceholder(placeholderId(1)), true);
  assert.equal(isPlaceholder('a'), false);
  assert.notEqual(placeholderId(1), placeholderId(2));
  const d = pick(sample(), placeholderId(1));
  assert.deepEqual(loadDraft(serialize(d), known), d);
});

test('onlyListed drops placeholders so no duel is invented against an unknown brawler', async () => {
  const { onlyListed } = await import('../src/store.js');
  assert.deepEqual(onlyListed(['a', placeholderId(1), 'b', placeholderId(2)]), ['a', 'b']);
  assert.deepEqual(onlyListed([placeholderId(1)]), []);
  assert.deepEqual(onlyListed([]), []);
});

test('keepPrevious remembers a draft worth resuming and never replaces it with an empty one', async () => {
  const { keepPrevious } = await import('../src/store.js');
  const started = sample();
  const empty = createDraft({ mode: 'gemGrab', mapId: 'gemGrab-mixed', firstPick: 'us' });
  assert.equal(keepPrevious(null, started), started);
  assert.equal(keepPrevious(started, empty), started);
  assert.equal(keepPrevious(null, empty), null);
  assert.equal(keepPrevious(started, null), started);
});

test('a saved draft whose mode does not match its map loads as no draft', () => {
  const base = JSON.parse(serialize(sample()));
  assert.equal(loadDraft(JSON.stringify({ ...base, mode: 'heist' }), { ...known, mapModes: new Map([['gemGrab-mixed', 'gemGrab']]) }), null);
  assert.notEqual(loadDraft(JSON.stringify(base), { ...known, mapModes: new Map([['gemGrab-mixed', 'gemGrab']]) }), null);
});

test('the list of brawlers I play survives a reload, without unknown or repeated names', async () => {
  const { loadPool } = await import('../src/store.js');
  const known = new Set(['shelly', 'colt', 'piper']);
  assert.deepEqual(loadPool(JSON.stringify(['piper', 'shelly', 'piper', 'gone', 42]), known), ['piper', 'shelly']);
  assert.deepEqual(loadPool('not json', known), []);
  assert.deepEqual(loadPool(JSON.stringify({ a: 1 }), known), []);
  assert.deepEqual(loadPool(null, known), []);
});
