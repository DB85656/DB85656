import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadout } from '../src/loadout.js';
import { BRAWLERS } from '../src/data/brawlers.js';
import { FX } from '../src/data/tags.js';

let n = 0;
const mk = (name, facts = {}) => {
  n += 1;
  const { tags = '', gadgets = [], starPowers = [], ...rest } = facts;
  const item = ([nm, ...fx]) => ({ name: nm, fx });
  return {
    id: `l${n}`, name, hp: 3, range: 3, dmg: 3, tags: tags.split(' ').filter(Boolean),
    stats: { gadgets: gadgets.map(item), starPowers: starPowers.map(item) }, ...rest,
  };
};
const ctx = (mode = 'none', map = {}) => ({ mode, map: { open: 1, walls: 1, bushes: 1, ...map } });

const diver = () => mk('Diver', { range: 1, dmg: 4, tags: 'dash' });
const tank = () => mk('Tank', { hp: 5, range: 1 });

test('against a diver, a fragile ranged brawler takes the gadget that stops it', () => {
  const me = mk('Me', { hp: 2, range: 4, gadgets: [['Trap', 'control'], ['Boom', 'damage']] });
  const { gadget } = loadout(me, [diver()], ctx());
  assert.equal(gadget.pick, 'Trap');
  assert.match(gadget.why, /Diver/);
});

test('against a brawler that outranges us, mobility or range closes the gap', () => {
  const me = mk('Me', { range: 2, gadgets: [['Jump', 'mobility'], ['Snack', 'heal']], starPowers: [['Scope', 'range'], ['Fire', 'damage']] });
  const out = loadout(me, [mk('Sniper', { range: 5 })], ctx());
  assert.equal(out.gadget.pick, 'Jump');
  assert.equal(out.starPower.pick, 'Scope');
  assert.match(out.gadget.why, /Sniper/);
});

test('against a tank, control and damage are worth the same: no pick is forced', () => {
  const me = mk('Me', { gadgets: [['Trap', 'control'], ['Boom', 'damage']] });
  const { gadget } = loadout(me, [tank()], ctx());
  assert.equal(gadget.pick, null);
  assert.equal(gadget.why, null);
  assert.deepEqual(gadget.options.map((o) => o.name), ['Trap', 'Boom']);
});

test('vision answers invisibility and heavy bushes', () => {
  const me = mk('Me', { gadgets: [['Flare', 'vision'], ['Boom', 'damage']] });
  assert.equal(loadout(me, [mk('Ghost', { tags: 'invis' })], ctx()).gadget.pick, 'Flare');
  const bushy = loadout(me, [mk('Plain')], ctx('none', { bushes: 2 })).gadget;
  assert.equal(bushy.pick, 'Flare');
  assert.match(bushy.why, /buissons/);
});

test('wall breaking answers a thrower behind walls, and opens the goal in Brawl Ball', () => {
  const me = mk('Me', { gadgets: [['Drill', 'wallbreak'], ['Snack', 'heal']] });
  assert.equal(loadout(me, [mk('Thrower', { tags: 'lob' })], ctx()).gadget.pick, 'Drill');
  assert.equal(loadout(me, [mk('Thrower', { tags: 'lob' })], ctx('none', { walls: 0 })).gadget.pick, null);
  assert.equal(loadout(me, [mk('Plain')], ctx('brawlBall')).gadget.pick, 'Drill');
});

test('in Heist the damage option wins', () => {
  const me = mk('Me', { starPowers: [['Fire', 'damage'], ['Skin', 'shield']] });
  const { starPower } = loadout(me, [mk('Plain')], ctx('heist'));
  assert.equal(starPower.pick, 'Fire');
  assert.match(starPower.why, /coffre/);
});

test('with no enemy and nothing special on the map, nothing is recommended', () => {
  const me = mk('Me', { gadgets: [['Trap', 'control'], ['Boom', 'damage']], starPowers: [['A', 'heal'], ['B', 'reload']] });
  const out = loadout(me, [], ctx());
  assert.equal(out.gadget.pick, null);
  assert.equal(out.starPower.pick, null);
});

test('a brawler without recorded abilities gets no loadout', () => {
  assert.equal(loadout({ id: 'x', name: 'X', hp: 3, range: 3, dmg: 3, tags: [], stats: null }, [diver()], ctx()), null);
  assert.equal(loadout(mk('Empty'), [diver()], ctx()), null);
});

test('real data: every brawler has a loadout, and every effect has a French label', () => {
  for (const b of BRAWLERS) {
    const out = loadout(b, [BRAWLERS[0], BRAWLERS[20]], ctx('gemGrab'));
    assert.ok(out, b.name);
    for (const choice of [out.gadget, out.starPower]) {
      assert.equal(choice.options.length, 2, b.name);
      assert.ok(choice.pick === null || choice.options.some((o) => o.name === choice.pick));
      assert.equal(typeof (choice.why ?? ''), 'string');
      for (const o of choice.options) for (const fx of o.fx) assert.ok(FX[fx], `${b.name}: ${fx}`);
    }
  }
});

test('no pick is forced when the other option has an effect we could not read', () => {
  const me = mk('Me', { hp: 2, range: 4, gadgets: [['Trap', 'control'], ['Mystery']] });
  const { gadget } = loadout(me, [diver()], ctx());
  assert.equal(gadget.pick, null);
});

test('a small help from the mode alone is not enough to recommend an option', () => {
  const me = mk('Me', { gadgets: [['Snack', 'heal'], ['Boom', 'damage']] });
  assert.equal(loadout(me, [], ctx('hotZone')).gadget.pick, null);
  assert.equal(loadout(me, [mk('Plain')], ctx('hotZone')).gadget.pick, null);
});

test('against a brawler that heals, cutting heals is worth taking', () => {
  const me = mk('Me', { starPowers: [['Poison', 'antiheal'], ['Skin', 'shield']] });
  const { starPower } = loadout(me, [mk('Medic', { tags: 'heal' })], ctx());
  assert.equal(starPower.pick, 'Poison');
  assert.match(starPower.why, /Medic/);
});

test('an option we could not read is reported, so the page does not call the choice free', () => {
  const me = mk('Me', { hp: 2, range: 4, gadgets: [['Trap', 'control'], ['Mystery']], starPowers: [['A', 'heal'], ['B', 'damage']] });
  const out = loadout(me, [diver()], ctx());
  assert.equal(out.gadget.unread, true);
  assert.equal(out.starPower.unread, false);
});

test('the reason tells a healer of allies from a brawler that heals itself', () => {
  const me = mk('Me', { starPowers: [['Poison', 'antiheal'], ['Skin', 'shield']] });
  assert.match(loadout(me, [mk('Medic', { tags: 'heal' })], ctx()).starPower.why, /Medic soigne son équipe/);
  assert.match(loadout(me, [mk('Vamp', { tags: 'selfheal' })], ctx()).starPower.why, /Vamp se soigne/);
});

// ——— Buffies ——————————————————————————————————————————————————————————

test('a Buffie adds its effect to the option it upgrades, and the advice says what it adds', () => {
  const me = mk('Me', { hp: 2, range: 4, gadgets: [['Run', 'mobility'], ['Boom', 'damage']] });
  me.stats.gadgets[1].buffie = { text: 'Attacks slow enemies.', fx: ['control', 'damage'] };
  const { gadget } = loadout(me, [diver()], ctx());
  assert.equal(gadget.pick, 'Boom');
  assert.deepEqual(gadget.options.map((o) => o.buffie), [[], ['control']]);
  assert.deepEqual(gadget.options[1].fx, ['damage', 'control']);
});
