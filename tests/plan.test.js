import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anticipate, bestPair, forecast } from '../src/plan.js';
import { scorePick, scoreBan } from '../src/engine.js';

let n = 0;
const mk = (name, facts = {}) => {
  n += 1;
  const { tags = '', ...rest } = facts;
  return { id: `p${n}`, name, cls: 'Dégâts', hp: 3, range: 3, dmg: 3, tags: tags.split(' ').filter(Boolean), ...rest };
};
const ctx = (mode = 'none', map = {}) => ({ mode, map: { open: 1, walls: 1, bushes: 1, ...map } });
const reason = (entry, rule) => entry.reasons.find((r) => r.rule === rule);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

const trio = () => {
  const sniper = mk('Sniper', { hp: 2, range: 5 });
  const diver = mk('Diver', { range: 1, dmg: 4, tags: 'dash' });
  const plain = mk('Plain');
  return { sniper, diver, plain, pool: [sniper, diver, plain] };
};

test('anticipate: a pick pays for the best reply it leaves the enemy, named', () => {
  const { sniper, diver, plain, pool } = trio();
  const base = { ctx: ctx(), allies: [], enemies: [], pool };
  const out = anticipate({ ...base, ranked: scorePick({ ...base, enemyPicksLeft: 1 }) });
  const by = (b) => out.find((e) => e.brawler.id === b.id);
  // Le plongeur gagne 2 sur le tireur et perd 0,75 (tenu à distance, mais il fonce).
  near(reason(by(sniper), 'reply').pts, -0.625);
  assert.match(reason(by(sniper), 'reply').text, /Diver/);
  near(reason(by(plain), 'reply').pts, -0.75);
  assert.match(reason(by(plain), 'reply').text, /Sniper/);
  near(reason(by(diver), 'reply').pts, -0.375);
  assert.deepEqual(out.map((e) => e.brawler.name), ['Diver', 'Sniper', 'Plain']);
  for (const e of out) near(e.score, e.reasons.reduce((s, r) => s + r.pts, 0));
});

test('anticipate: the named reply replaces the vague counter warning', () => {
  const { pool } = trio();
  const base = { ctx: ctx(), allies: [], enemies: [], pool };
  const ranked = scorePick({ ...base, enemyPicksLeft: 1 });
  assert.ok(ranked.some((e) => reason(e, 'exposure')));
  assert.ok(anticipate({ ...base, ranked }).every((e) => !reason(e, 'exposure')));
});

test('anticipate: taking the brawler the enemy wants most is credited', () => {
  const star = mk('Star', { tags: 'area' });
  const pool = [star, mk('A'), mk('B'), mk('C')];
  const base = { ctx: ctx('hotZone'), allies: [], enemies: [], pool };
  const out = anticipate({ ...base, ranked: scorePick({ ...base, enemyPicksLeft: 1 }) });
  const deny = reason(out.find((e) => e.brawler.id === star.id), 'deny');
  // Leur meilleur choix valait 1,5 (tient la zone) ; sans lui, leur meilleur vaut 0.
  near(deny.pts, 0.75);
  assert.match(deny.text, /meilleur choix/);
  assert.equal(out[0].brawler.id, star.id);
});

test('anticipate: only the top candidates are looked at, the rest come back untouched', () => {
  const { pool } = trio();
  const base = { ctx: ctx(), allies: [], enemies: [], pool };
  const ranked = scorePick({ ...base, enemyPicksLeft: 1 });
  const out = anticipate({ ...base, ranked, depth: 1 });
  assert.equal(out.length, 3);
  assert.equal(out.filter((e) => reason(e, 'reply') || reason(e, 'deny')).length, 1);
  assert.deepEqual(out.filter((e) => !reason(e, 'reply')).map((e) => e.reasons), ranked.slice(1).map((e) => e.reasons));
});

test('bestPair: two picks in a row are chosen together, for what they do for each other', () => {
  const healer = mk('Healer', { tags: 'heal' });
  const tank = mk('Tank', { hp: 5, range: 1 });
  const pool = [mk('A'), healer, mk('B'), tank];
  const base = { ctx: ctx(), allies: [], enemies: [], pool, enemyPicksLeft: 0 };
  const duo = bestPair({ ...base, ranked: scorePick(base) });
  assert.deepEqual(duo.pair.map((e) => e.brawler.name).sort(), ['Healer', 'Tank']);
  assert.ok(duo.pair[1].reasons.some((r) => r.rule === 'syn-heal'));
  near(duo.score, duo.pair[0].score + duo.pair[1].score);
});

test('bestPair: nothing to say with fewer than two brawlers left', () => {
  const pool = [mk('Only')];
  const base = { ctx: ctx(), allies: [], enemies: [], pool, enemyPicksLeft: 0 };
  assert.equal(bestPair({ ...base, ranked: scorePick(base) }), null);
});

test('bestPair: the pair respects the list of brawlers we may pick', () => {
  const healer = mk('Healer', { tags: 'heal' });
  const tank = mk('Tank', { hp: 5, range: 1 });
  const a = mk('A'), b = mk('B');
  const pool = [a, healer, b, tank];
  const base = { ctx: ctx(), allies: [], enemies: [], pool, enemyPicksLeft: 0 };
  const allow = (x) => x.id !== tank.id;
  const duo = bestPair({ ...base, ranked: scorePick(base).filter((e) => allow(e.brawler)), allow });
  assert.ok(!duo.pair.some((e) => e.brawler.id === tank.id));
});

test('forecast: for each pick they are likely to make, our best answer is ready', () => {
  const { sniper, diver, pool } = trio();
  const c = ctx();
  const likely = scorePick({ ctx: c, allies: [], enemies: [], pool, enemyPicksLeft: 0 }).filter((e) => e.brawler.id === sniper.id);
  const [line] = forecast({ ctx: c, us: [], them: [], pool, likely, theirPicksAfter: 0 });
  assert.equal(line.pick.brawler.id, sniper.id);
  assert.equal(line.answer.brawler.id, diver.id);
  assert.ok(line.answer.reasons.some((r) => /Sniper/.test(r.text)));
});

test('forecast: the answer comes from the brawlers we may pick, and is null when none is left', () => {
  const { sniper, diver, plain, pool } = trio();
  const c = ctx();
  const likely = scorePick({ ctx: c, allies: [], enemies: [], pool, enemyPicksLeft: 0 }).filter((e) => e.brawler.id === sniper.id);
  const base = { ctx: c, us: [], them: [], pool, likely, theirPicksAfter: 0 };
  assert.equal(forecast({ ...base, allow: (b) => b.id !== diver.id })[0].answer.brawler.id, plain.id);
  assert.equal(forecast({ ...base, allow: () => false })[0].answer, null);
});

test('scoreBan: with the first pick we keep the best brawler for ourselves, without it we ban it', () => {
  const star = mk('Star', { tags: 'area' });
  const pool = [star, mk('A'), mk('B'), mk('C')];
  const c = ctx('hotZone');
  const of = (list) => list.find((e) => e.brawler.id === star.id);
  const plain = of(scoreBan({ ctx: c, pool }));
  assert.equal(reason(plain, 'first'), undefined);
  const ours = of(scoreBan({ ctx: c, pool, firstPick: 'us' }));
  assert.equal(reason(ours, 'first').pts, -1.5);
  near(ours.score, plain.score - 1.5);
  const theirs = of(scoreBan({ ctx: c, pool, firstPick: 'them' }));
  assert.equal(reason(theirs, 'first').pts, 1);
  assert.equal(scoreBan({ ctx: c, pool, firstPick: 'us' }).filter((e) => reason(e, 'first')).length, 1);
});
