import test from 'node:test';
import assert from 'node:assert/strict';
import { TIERS, parseTiers, loadTiers, saveTiers, place, counts } from '../src/tiers.js';
import { BRAWLERS } from '../src/data/brawlers.js';

const IDS = new Set(BRAWLERS.map((b) => b.id));
const read = (text) => parseTiers(text, BRAWLERS);
const obj = (map) => Object.fromEntries(map);

test('the tool knows six levels, best first', () => {
  assert.deepEqual(TIERS, ['S', 'A', 'B', 'C', 'D', 'F']);
});

test('parseTiers: one line per tier, names separated by commas', () => {
  const { tiers, unknown } = read('S: Mr. P, Hank, Chuck\nA: El Primo, 8-Bit, Larry & Lawrie');
  assert.deepEqual(obj(tiers), { mrp: 'S', hank: 'S', chuck: 'S', elprimo: 'A', '8bit': 'A', larrylawrie: 'A' });
  assert.deepEqual(unknown, []);
});

test('parseTiers: names are read whatever their case, accents, dots or dashes', () => {
  const { tiers } = read('S : mr p, R.T., thunder frogs, él primo');
  assert.deepEqual(obj(tiers), { mrp: 'S', rt: 'S', thunderfrogs: 'S', elprimo: 'S' });
});

test('parseTiers: "Tier S", "S tier", "S+" and "F" are understood; S+ counts as S', () => {
  const { tiers } = read('S+ tier - Hank\nTier S — Chuck\nA Tier: Bolt\nF: Shelly');
  assert.deepEqual(obj(tiers), { hank: 'S', chuck: 'S', bolt: 'A', shelly: 'F' });
});

test('parseTiers: a tier alone on its line covers the lines that follow', () => {
  const { tiers } = read('S\nHank\nChuck\n\nA\nBolt, Juju');
  assert.deepEqual(obj(tiers), { hank: 'S', chuck: 'S', bolt: 'A', juju: 'A' });
});

test('parseTiers: names separated by spaces only, with arrows and other marks around them', () => {
  const { tiers, unknown } = read('A: Hank ↑ Shade ↓ El Primo · Mr. P (new) / Gus');
  assert.deepEqual(obj(tiers), { hank: 'A', shade: 'A', elprimo: 'A', mrp: 'A', gus: 'A' });
  assert.deepEqual(unknown, []);
});

test('parseTiers: what is not a brawler is reported, not guessed', () => {
  const { tiers, unknown } = read('S: Hank, Zorglub, Chuk');
  assert.deepEqual(obj(tiers), { hank: 'S' });
  assert.deepEqual(unknown, ['Zorglub', 'Chuk']);
});

test('parseTiers: a brawler named twice keeps its first, higher, placement', () => {
  assert.deepEqual(obj(read('S: Hank\nB: Hank, Bolt').tiers), { hank: 'S', bolt: 'B' });
});

test('parseTiers: a brawler whose name is a tier letter away from a heading is not taken for one', () => {
  assert.deepEqual(obj(read('S: Hank\nBo, Bolt\nAsh').tiers), { hank: 'S', bo: 'S', bolt: 'S', ash: 'S' });
});

test('parseTiers: names before any tier are ignored, and an empty text gives an empty list', () => {
  assert.equal(read('Hank, Chuck').tiers.size, 0);
  assert.equal(read('').tiers.size, 0);
});

test('place: sets, moves and removes a brawler without touching the list it was given', () => {
  const start = new Map([['hank', 'S']]);
  assert.deepEqual(obj(place(start, 'hank', 'B')), { hank: 'B' });
  assert.deepEqual(obj(start), { hank: 'S' });
  assert.deepEqual(obj(place(start, 'bolt', 'A')), { hank: 'S', bolt: 'A' });
  assert.deepEqual(obj(place(start, 'hank', null)), {});
});

test('saveTiers then loadTiers gives the same list and its date back', () => {
  const tiers = new Map([['hank', 'S'], ['bolt', 'C']]);
  const back = loadTiers(saveTiers({ at: '2026-12-29', tiers }), IDS);
  assert.equal(back.at, '2026-12-29');
  assert.deepEqual(obj(back.tiers), { hank: 'S', bolt: 'C' });
});

test('loadTiers: damaged or foreign content gives an empty list', () => {
  for (const raw of [undefined, null, '', 'oops', '[]', '{"list":5}', '{"at":7,"list":[]}']) {
    const back = loadTiers(raw, IDS);
    assert.equal(back.tiers.size, 0);
    assert.equal(back.at, null);
  }
});

test('loadTiers: a brawler that no longer exists or a level the tool does not know is dropped', () => {
  const raw = JSON.stringify({ at: '2026-12-29', list: [['hank', 'S'], ['gone', 'A'], ['bolt', 'Z'], 'x', ['chuck']] });
  assert.deepEqual(obj(loadTiers(raw, IDS).tiers), { hank: 'S' });
});

test('counts: how many brawlers sit at each level, best first, empty levels left out', () => {
  const tiers = new Map([['hank', 'S'], ['bolt', 'C'], ['chuck', 'S'], ['shelly', 'F']]);
  assert.deepEqual(counts(tiers), [['S', 2], ['C', 1], ['F', 1]]);
  assert.deepEqual(counts(new Map()), []);
});

test('parseTiers: an unknown word is reported without the marks around it', () => {
  assert.deepEqual(read('S: Hank, "Zorglub"!, (Chuk)').unknown, ['Zorglub', 'Chuk']);
});
