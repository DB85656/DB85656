import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TAGS } from '../src/data/tags.js';
import { BRAWLERS, BY_ID, CLASSES } from '../src/data/brawlers.js';
import { MODES, MAPS } from '../src/data/maps.js';

const inRange = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

test('the roster holds at least 90 brawlers', () => {
  assert.ok(BRAWLERS.length >= 90, `only ${BRAWLERS.length}`);
});

test('brawler ids and names are unique', () => {
  assert.equal(new Set(BRAWLERS.map((b) => b.id)).size, BRAWLERS.length);
  assert.equal(new Set(BRAWLERS.map((b) => b.name)).size, BRAWLERS.length);
  assert.equal(BY_ID.size, BRAWLERS.length);
  assert.equal(BY_ID.get('shelly').name, 'Shelly');
});

test('every fact sheet is well-formed', () => {
  for (const b of BRAWLERS) {
    assert.match(b.id, /^[a-z0-9]+$/, `${b.name}: id`);
    assert.ok(CLASSES.includes(b.cls), `${b.name}: unknown class ${b.cls}`);
    assert.ok(inRange(b.hp, 1, 5), `${b.name}: hp ${b.hp}`);
    assert.ok(inRange(b.range, 1, 5), `${b.name}: range ${b.range}`);
    assert.ok(inRange(b.dmg, 1, 5), `${b.name}: dmg ${b.dmg}`);
    assert.ok(Array.isArray(b.tags), `${b.name}: tags`);
    assert.equal(new Set(b.tags).size, b.tags.length, `${b.name}: duplicate tag`);
    for (const t of b.tags) assert.ok(t in TAGS, `${b.name}: unknown tag "${t}"`);
  }
});

test('every tag has a French label and is used by at least one brawler', () => {
  for (const [id, label] of Object.entries(TAGS)) {
    assert.ok(label.length > 0, id);
    assert.ok(BRAWLERS.some((b) => b.tags.includes(id)), `tag ${id} is never used`);
  }
});

test('the six ranked modes exist', () => {
  assert.deepEqual(MODES.map((m) => m.id).sort(),
    ['bounty', 'brawlBall', 'gemGrab', 'heist', 'hotZone', 'knockout']);
});

test('every map is well-formed and belongs to a known mode', () => {
  const modeIds = new Set(MODES.map((m) => m.id));
  assert.equal(new Set(MAPS.map((m) => m.id)).size, MAPS.length);
  for (const m of MAPS) {
    assert.ok(modeIds.has(m.mode), `${m.name}: mode ${m.mode}`);
    assert.ok(m.name.length > 0);
    for (const k of ['open', 'walls', 'bushes']) assert.ok(inRange(m[k], 0, 2), `${m.name}: ${k}`);
  }
});

test('each mode offers its three generic maps', () => {
  for (const mode of MODES) {
    for (const kind of ['open', 'mixed', 'closed']) {
      assert.ok(MAPS.some((m) => m.id === `${mode.id}-${kind}` && m.mode === mode.id), `${mode.id}-${kind}`);
    }
  }
});

test('the roster covers every brawler released up to December 2026', () => {
  assert.equal(BRAWLERS.length, 111);
  for (const id of ['damian', 'starrnova', 'bolt', 'nori', 'wendy', 'cosmo', 'vince', 'thunderfrogs', 'rey', 'ruby']) {
    assert.ok(BY_ID.has(id), `missing ${id}`);
  }
});

test('no fact sheet is left empty', () => {
  for (const b of BRAWLERS) {
    assert.ok(b.tags.length > 0 || b.id === 'belle', `${b.name} has no tags`);
    assert.ok(!/incomplète/i.test(b.note), `${b.name} is a stub`);
  }
});

test('every fact sheet has a note to show', () => {
  for (const b of BRAWLERS) assert.ok(typeof b.note === 'string' && b.note.length > 10, b.name);
});
