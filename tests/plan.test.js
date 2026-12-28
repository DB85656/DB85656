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

test('anticipate: the counter warning stays when no named reply replaces it', () => {
  const star = mk('Star', { tags: 'area' });
  const sniper = mk('Sniper', { range: 5 });
  const plain = mk('Plain');
  const pool = [star, sniper, plain, mk('A'), mk('B')];
  const base = { ctx: ctx('hotZone'), allies: [], enemies: [], pool };
  const out = anticipate({ ...base, ranked: scorePick({ ...base, enemyPicksLeft: 1 }) });
  const entry = out.find((e) => e.brawler.id === plain.id);
  // Leur meilleur choix reste Star avec ou sans nous : pas de réponse à nommer, mais le tireur reste une menace.
  assert.equal(reason(entry, 'reply'), undefined);
  near(reason(entry, 'exposure').pts, -0.25);
});

test('anticipate: of the warning and the named reply, the costlier one is kept, never both', () => {
  const star = mk('Star', { range: 2, tags: 'area' });
  const target = mk('Target', { range: 1, tags: 'summon' });
  const pool = [star, target, mk('S1', { range: 5 }), mk('S2', { range: 5 }), mk('S3', { range: 5 })];
  const base = { ctx: ctx('hotZone'), allies: [], enemies: [], pool };
  const out = anticipate({ ...base, ranked: scorePick({ ...base, enemyPicksLeft: 1 }) });
  const entry = out.find((e) => e.brawler.id === target.id);
  // Trois tireurs le tiennent à distance (−0,75) ; la réponse Star ne coûterait que −0,5.
  near(reason(entry, 'exposure').pts, -0.75);
  assert.equal(reason(entry, 'reply'), undefined);
});

const after = (base) => (first) => scorePick({ ...base, allies: [...base.allies, first], pool: base.pool.filter((o) => o.id !== first.id) });

test('bestPair: two picks in a row are chosen together, for what they do for each other', () => {
  const healer = mk('Healer', { tags: 'heal' });
  const tank = mk('Tank', { hp: 5, range: 1 });
  const pool = [mk('A'), healer, mk('B'), tank];
  const base = { ctx: ctx(), allies: [], enemies: [], pool, enemyPicksLeft: 0 };
  const duo = bestPair({ ranked: scorePick(base), next: after(base) });
  assert.deepEqual(duo.pair.map((e) => e.brawler.name).sort(), ['Healer', 'Tank']);
  assert.ok(duo.pair[1].reasons.some((r) => r.rule === 'syn-heal'));
  near(duo.score, duo.pair[0].score + duo.pair[1].score);
});

test('bestPair: the partner is the very brawler the ranking will put first after the first pick', () => {
  const healer = mk('Healer', { tags: 'heal' });
  const tank = mk('Tank', { hp: 5, range: 1 });
  const pool = [mk('A'), healer, mk('B'), tank];
  const base = { ctx: ctx(), allies: [], enemies: [], pool, enemyPicksLeft: 0 };
  const next = after(base);
  const duo = bestPair({ ranked: scorePick(base), next });
  assert.deepEqual(duo.pair[1], next(duo.pair[0].brawler)[0]);
  assert.notEqual(duo.pair[0].brawler.id, duo.pair[1].brawler.id);
});

test('bestPair: nothing to say with fewer than two brawlers left', () => {
  const pool = [mk('Only')];
  const base = { ctx: ctx(), allies: [], enemies: [], pool, enemyPicksLeft: 0 };
  assert.equal(bestPair({ ranked: scorePick(base), next: after(base) }), null);
});

test('bestPair: only my own pick is limited to the brawlers I play, the teammate is free', () => {
  const healer = mk('Healer', { tags: 'heal' });
  const tank = mk('Tank', { hp: 5, range: 1 });
  const pool = [mk('A'), healer, mk('B'), tank];
  const base = { ctx: ctx(), allies: [], enemies: [], pool, enemyPicksLeft: 0 };
  const mine = scorePick(base).filter((e) => e.brawler.id === healer.id);
  const duo = bestPair({ ranked: mine, next: after(base) });
  assert.deepEqual(duo.pair.map((e) => e.brawler.name), ['Healer', 'Tank']);
});

const answerTo = (c, pool, allow = () => true) => (pick) => scorePick({
  ctx: c, allies: [], enemies: [pick], pool: pool.filter((o) => o.id !== pick.id), enemyPicksLeft: 0,
}).filter((e) => allow(e.brawler));

test('forecast: for each pick they are likely to make, our best answer is ready, with the reason against that pick', () => {
  const { sniper, diver, pool } = trio();
  const c = ctx();
  const likely = scorePick({ ctx: c, allies: [], enemies: [], pool, enemyPicksLeft: 0 }).filter((e) => e.brawler.id === sniper.id);
  const [line] = forecast({ likely, rank: answerTo(c, pool) });
  assert.equal(line.pick.brawler.id, sniper.id);
  assert.equal(line.answer.brawler.id, diver.id);
  assert.match(line.why, /Sniper/);
});

test('forecast: the reason is only given when it is about their pick', () => {
  const zone = mk('Zone', { tags: 'area' });
  const them = mk('Them');
  const c = ctx('hotZone');
  const pool = [zone, them, mk('A')];
  const likely = scorePick({ ctx: c, allies: [], enemies: [], pool, enemyPicksLeft: 0 }).filter((e) => e.brawler.id === them.id);
  const [line] = forecast({ likely, rank: answerTo(c, pool) });
  // Zone est la meilleure réponse parce qu'il tient la zone, pas à cause de leur pick.
  assert.equal(line.answer.brawler.id, zone.id);
  assert.equal(line.why, null);
});

test('forecast: the answer is whatever our own ranking gives, and null when it gives nothing', () => {
  const { sniper, diver, plain, pool } = trio();
  const c = ctx();
  const likely = scorePick({ ctx: c, allies: [], enemies: [], pool, enemyPicksLeft: 0 }).filter((e) => e.brawler.id === sniper.id);
  assert.equal(forecast({ likely, rank: answerTo(c, pool, (b) => b.id !== diver.id) })[0].answer.brawler.id, plain.id);
  const none = forecast({ likely, rank: answerTo(c, pool, () => false) })[0];
  assert.equal(none.answer, null);
  assert.equal(none.why, null);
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

test('scoreBan: the caller can say which brawler we would take first', () => {
  const star = mk('Star', { tags: 'area' });
  const mine = mk('Mine');
  const pool = [star, mine, mk('A')];
  const out = scoreBan({ ctx: ctx('hotZone'), pool, firstPick: 'us', prize: mine.id });
  assert.equal(reason(out.find((e) => e.brawler.id === mine.id), 'first').pts, -1.5);
  assert.equal(reason(out.find((e) => e.brawler.id === star.id), 'first'), undefined);
});

test('forecast: when two picks of ours follow, the prepared answer is the pair the page will announce', () => {
  const { sniper, diver, plain, pool } = trio();
  const c = ctx();
  const likely = scorePick({ ctx: c, allies: [], enemies: [], pool, enemyPicksLeft: 0 }).filter((e) => e.brawler.id === sniper.id);
  const rank = answerTo(c, pool);
  const duo = { pair: [rank(sniper)[1], rank(sniper)[0]], score: 0 };
  const [line] = forecast({ likely, rank, pair: () => duo });
  assert.equal(line.answer.brawler.id, duo.pair[0].brawler.id);
  assert.equal(line.partner.brawler.id, duo.pair[1].brawler.id);
  const [single] = forecast({ likely, rank, pair: () => null });
  assert.equal(single.answer.brawler.id, diver.id);
  assert.equal(single.partner, null);
  assert.ok(plain);
});
