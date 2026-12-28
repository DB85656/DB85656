import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changes, merge, mirror } from '../src/sync.js';

const e = (at, extra = {}) => ({ at, mode: 'gemGrab', mapId: 'm', firstPick: 'us', bans: [], us: ['a'], them: ['b'], result: null, edge: null, wrong: [], ...extra });
const stored = (...list) => new Map(list.map((x) => [String(x.at), JSON.stringify(x)]));

test('changes: a draft the store does not hold is written', () => {
  assert.deepEqual(changes(new Map(), [e(1)]), { put: [e(1)], drop: [] });
});

test('changes: a draft already stored as it is costs no write', () => {
  assert.deepEqual(changes(stored(e(1)), [e(1)]), { put: [], drop: [] });
});

test('changes: a draft whose result changed is written again', () => {
  const won = e(1, { result: 'win' });
  assert.deepEqual(changes(stored(e(1)), [won]), { put: [won], drop: [] });
});

test('changes: a draft taken out of the journal is taken out of the store', () => {
  assert.deepEqual(changes(stored(e(1), e(2)), [e(2)]), { put: [], drop: ['1'] });
});

test('merge: drafts noted on another device join the journal, newest first', () => {
  assert.deepEqual(merge([e(3), e(1)], [e(2)], 60).map((x) => x.at), [3, 2, 1]);
});

test('merge: for the same draft, this device\'s version is kept', () => {
  const here = e(1, { result: 'win' });
  assert.deepEqual(merge([here], [e(1, { result: 'loss' })], 60), [here]);
});

test('merge: the journal keeps its size limit, dropping the oldest', () => {
  assert.deepEqual(merge([e(3)], [e(2), e(1)], 2).map((x) => x.at), [3, 2]);
});

// Un faux magasin de documents, avec les seuls appels dont la page se sert.
function fakeStore(initial = []) {
  const docs = new Map(initial.map((x) => [String(x.at), x]));
  const log = [];
  return {
    docs,
    log,
    doc: (path) => ({
      set: async (data) => { log.push(`set ${path}`); docs.set(path.split('/')[1], data); },
      delete: async () => { log.push(`delete ${path}`); docs.delete(path.split('/')[1]); },
    }),
  };
}

test('mirror: writes what changed, deletes what left, and remembers what the store now holds', async () => {
  const store = fakeStore([e(1), e(2)]);
  const held = stored(e(1), e(2));
  await mirror(store, held, [e(2), e(3)]);
  assert.deepEqual([...store.docs.keys()].sort(), ['2', '3']);
  assert.deepEqual(store.log.sort(), ['delete journal/1', 'set journal/3']);
  await mirror(store, held, [e(2), e(3)]);
  assert.equal(store.log.length, 2);
});

test('mirror: a write the store refuses is tried again next time, and nothing is thrown', async () => {
  const store = fakeStore();
  let fail = true;
  const flaky = { doc: (p) => ({ ...store.doc(p), set: async (d) => { if (fail) throw new Error('unavailable'); return store.doc(p).set(d); } }) };
  const held = new Map();
  await mirror(flaky, held, [e(1)]);
  assert.equal(store.docs.size, 0);
  fail = false;
  await mirror(flaky, held, [e(1)]);
  assert.deepEqual([...store.docs.keys()], ['1']);
});

test('changes: a draft stored with its fields in another order costs no write', () => {
  const { at, ...rest } = e(1, { wrong: [{ id: 'a', kind: 'pick' }] });
  const reordered = new Map([['1', JSON.stringify({ ...rest, wrong: [{ kind: 'pick', id: 'a' }], at })]]);
  assert.deepEqual(changes(reordered, [e(1, { wrong: [{ id: 'a', kind: 'pick' }] })]), { put: [], drop: [] });
});
