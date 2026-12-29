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

test('the current ranked rotation is four named maps per mode', async () => {
  const { RANKED_SEASON } = await import('../src/data/maps.js');
  assert.match(RANKED_SEASON, /2026/);
  const expected = {
    gemGrab: ['Double Swoosh', 'Gem Fort', 'Hard Rock Mine', 'Undermine'],
    brawlBall: ['Center Stage', 'Pinball Dreams', 'Sneaky Fields', 'Triple Dribble'],
    knockout: ["Belle's Rock", 'Flaring Phoenix', 'New Horizons', 'Out in the Open'],
    hotZone: ['Dueling Beetles', 'Open Business', 'Parallel Plays', 'Ring of Fire'],
    heist: ['Bridge Too Far', 'Hot Potato', 'Kaboom Canyon', 'Safe Zone'],
    bounty: ['Dry Season', 'Hideout', 'Layer Cake', 'Shooting Star'],
  };
  for (const [mode, names] of Object.entries(expected)) {
    const ranked = MAPS.filter((m) => m.mode === mode && m.ranked).map((m) => m.name).sort();
    assert.deepEqual(ranked, names, mode);
  }
  assert.equal(MAPS.filter((m) => m.ranked && m.generic).length, 0);
});

test('map ids from earlier versions still exist, so saved drafts keep loading', () => {
  const ids = new Set(MAPS.map((m) => m.id));
  for (const id of ['gemGrab-openspace', 'brawlBall-superbeach', 'brawlBall-backyardbowl', 'heist-pitstop', 'bounty-canalgrande', 'knockout-goldarmgulch', 'knockout-bellesrock']) {
    assert.ok(ids.has(id), id);
  }
});

test('health and range grades follow the real numbers', async () => {
  const { gradeHp, gradeRange } = await import('../src/data/brawlers.js');
  assert.deepEqual([2400, 2800, 2900, 3400, 3500, 4400, 4800, 5400, 5500, 6800].map(gradeHp), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  // Les catégories du jeu : courte < 4 cases, normale < 7, longue ≤ 9, très longue au-delà.
  assert.deepEqual([2, 3.67, 4, 5.5, 5.67, 6.67, 7, 9, 9.33, 10].map(gradeRange), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
});

test('a sheet takes its grades from the real numbers unless one is set by hand', async () => {
  const { BY_ID } = await import('../src/data/brawlers.js');
  const { STATS } = await import('../src/data/stats.js');
  const of = (id) => BY_ID.get(id);
  assert.equal(of('elprimo').hp, 5);
  assert.equal(of('elprimo').range, 1);
  assert.equal(of('piper').hp, 1);
  assert.equal(of('piper').range, 5);
  assert.equal(of('jessie').hp, 2);
  // Fusil à dispersion : 7,67 cases de portée, mais ses dégâts se font de près.
  assert.equal(STATS.shelly.range, 7.67);
  assert.equal(of('shelly').range, 2);
  // Meg se bat dans son robot, bien plus solide que ses 2 400 PV.
  assert.equal(of('meg').hp, 4);
  assert.equal(of('shelly').stats, STATS.shelly);
});

test('a grade with no hand value and no real number yet falls back to the middle', async () => {
  const { graded, gradeHp } = await import('../src/data/brawlers.js');
  assert.equal(graded(null, 6800, gradeHp), 5);
  assert.equal(graded(2, 6800, gradeHp), 2);
  assert.equal(graded(null, null, gradeHp), 3);
  assert.equal(graded(null, undefined, gradeHp), 3);
});

// ——— La tier list de départ ————————————————————————————————————————————

test('the starting tier list names only known brawlers and places every one of them once', async () => {
  const { TIER_LIST } = await import('../src/data/tierlist.js');
  const { parseTiers, counts } = await import('../src/tiers.js');
  const { tiers, unknown } = parseTiers(TIER_LIST.text, BRAWLERS);
  assert.deepEqual(unknown, []);
  assert.equal(tiers.size, BRAWLERS.length);
  assert.deepEqual(counts(tiers), [['S', 11], ['A', 28], ['B', 25], ['C', 17], ['D', 21], ['F', 9]]);
  assert.match(TIER_LIST.at, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(TIER_LIST.source.length > 0);
  // Chaque nom n'apparaît qu'une fois : un doublon cacherait un brawler mal lu.
  const names = TIER_LIST.text.split('\n').flatMap((l) => l.slice(l.indexOf(':') + 1).split(',')).map((s) => s.trim()).filter(Boolean);
  assert.equal(new Set(names).size, names.length);
  assert.equal(names.length, BRAWLERS.length);
});
