import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  threat, matchup, fit, synergy, teamGaps, exposure, scorePick, scoreBan,
} from '../src/engine.js';
import { BRAWLERS } from '../src/data/brawlers.js';
import { MAP_BY_ID } from '../src/data/maps.js';

// Hand-built fact sheets: the rules must work on facts alone.
let n = 0;
const mk = (facts = {}) => {
  n += 1;
  const { tags = '', ...rest } = facts;
  return { id: `t${n}`, name: `T${n}`, cls: 'Dégâts', hp: 3, range: 3, dmg: 3, tags: tags.split(' ').filter(Boolean), ...rest };
};
const ctx = (mode = 'knockout', map = {}) => ({ mode, map: { open: 1, walls: 1, bushes: 1, ...map } });
const pts = (reasons, rule) => reasons.filter((r) => r.rule === rule).reduce((s, r) => s + r.pts, 0);
const rules = (reasons) => reasons.map((r) => r.rule);

test('outrange: two range steps ahead of a brawler with no mobility', () => {
  const sniper = mk({ range: 5 }), brawler = mk({ range: 2 });
  assert.equal(pts(threat(sniper, brawler, ctx()), 'outrange'), 1.5);
  assert.equal(pts(threat(brawler, sniper, ctx()), 'outrange'), 0);
  assert.equal(pts(threat(mk({ range: 4 }), mk({ range: 3 }), ctx()), 'outrange'), 0);
});

test('outrange is worth more on an open map and half against a mobile target', () => {
  const sniper = mk({ range: 5 });
  assert.equal(pts(threat(sniper, mk({ range: 2 }), ctx('knockout', { open: 2 })), 'outrange'), 2);
  assert.equal(pts(threat(sniper, mk({ range: 2 }), ctx('knockout', { open: 0 })), 'outrange'), 1);
  assert.equal(pts(threat(sniper, mk({ range: 2, tags: 'dash' }), ctx('knockout', { open: 2 })), 'outrange'), 1);
});

test('dive: a mobile burst brawler jumps a fragile ranged one', () => {
  const diver = mk({ range: 1, dmg: 4, tags: 'dash' });
  assert.equal(pts(threat(diver, mk({ hp: 2, range: 4 }), ctx()), 'dive'), 2);
  assert.equal(pts(threat(diver, mk({ hp: 2, range: 4, tags: 'knockback' }), ctx()), 'dive'), 1);
  assert.equal(pts(threat(diver, mk({ hp: 1, range: 5, tags: 'escape' }), ctx()), 'dive'), 1);
  assert.equal(pts(threat(diver, mk({ hp: 4, range: 4 }), ctx()), 'dive'), 0);
  assert.equal(pts(threat(mk({ range: 1, dmg: 4 }), mk({ hp: 2, range: 4 }), ctx()), 'dive'), 0);
  assert.equal(pts(threat(mk({ dmg: 3, tags: 'invis burst' }), mk({ hp: 2, range: 4 }), ctx()), 'dive'), 2);
});

test('lob: a thrower behind walls is safe from brawlers that cannot reach it', () => {
  const thrower = mk({ range: 4, tags: 'lob' });
  assert.equal(pts(threat(thrower, mk(), ctx('knockout', { walls: 1 })), 'lob'), 1.5);
  assert.equal(pts(threat(thrower, mk(), ctx('knockout', { walls: 2 })), 'lob'), 2);
  assert.equal(pts(threat(thrower, mk(), ctx('knockout', { walls: 0 })), 'lob'), 0);
  for (const answer of ['lob', 'dash', 'wallbreak', 'invis', 'bounce']) {
    assert.equal(pts(threat(thrower, mk({ tags: answer }), ctx()), 'lob'), 0, answer);
  }
});

test('tankbuster: percent damage or huge damage melts tanks only', () => {
  const tank = mk({ hp: 5, range: 1 });
  assert.equal(pts(threat(mk({ tags: 'tankbuster' }), tank, ctx()), 'tankbuster'), 2);
  assert.equal(pts(threat(mk({ dmg: 5 }), tank, ctx()), 'tankbuster'), 1.5);
  assert.equal(pts(threat(mk({ dmg: 4 }), tank, ctx()), 'tankbuster'), 0);
  assert.equal(pts(threat(mk({ dmg: 5, tags: 'tankbuster' }), mk({ hp: 3 }), ctx()), 'tankbuster'), 0);
});

test('tanky: a tank walks over a brawler with neither damage, control nor mobility', () => {
  const tank = mk({ hp: 5, range: 1, dmg: 4 });
  assert.equal(pts(threat(tank, mk(), ctx()), 'tanky'), 1.5);
  assert.equal(pts(threat(tank, mk({ dmg: 4 }), ctx()), 'tanky'), 0);
  assert.equal(pts(threat(tank, mk({ hp: 4 }), ctx()), 'tanky'), 0);
  for (const answer of ['stun', 'knockback', 'slow', 'tankbuster', 'dash', 'fast', 'escape', 'invis']) {
    assert.equal(pts(threat(tank, mk({ tags: answer }), ctx()), 'tanky'), 0, answer);
  }
  assert.equal(pts(threat(tank, mk(), ctx('knockout', { open: 2 })), 'tanky'), 0);
  assert.equal(pts(threat(tank, mk({ tags: 'lob' }), ctx()), 'tanky'), 0, 'thrower behind walls');
  assert.equal(pts(threat(mk({ hp: 5, range: 1, tags: 'dash' }), mk({ tags: 'lob' }), ctx()), 'tanky'), 1.5);
});

test('peel: control stops short-range brawlers', () => {
  for (const cc of ['stun', 'knockback', 'slow']) {
    assert.equal(pts(threat(mk({ tags: cc }), mk({ range: 1 }), ctx()), 'peel'), 1.5, cc);
  }
  assert.equal(pts(threat(mk({ tags: 'stun slow' }), mk({ range: 2 }), ctx()), 'peel'), 1.5);
  assert.equal(pts(threat(mk({ tags: 'stun' }), mk({ range: 3 }), ctx()), 'peel'), 0);
});

test('small rules: summons, heals, invisibility', () => {
  assert.equal(pts(threat(mk({ tags: 'pierce' }), mk({ tags: 'summon' }), ctx()), 'summons'), 1);
  assert.equal(pts(threat(mk({ tags: 'area' }), mk({ tags: 'summon' }), ctx()), 'summons'), 1);
  assert.equal(pts(threat(mk(), mk({ tags: 'summon' }), ctx()), 'summons'), 0);
  assert.equal(pts(threat(mk({ tags: 'antiheal' }), mk({ tags: 'heal' }), ctx()), 'antiheal'), 1);
  assert.equal(pts(threat(mk({ tags: 'antiheal' }), mk({ tags: 'selfheal' }), ctx()), 'antiheal'), 1);
  assert.equal(pts(threat(mk({ tags: 'antiheal' }), mk(), ctx()), 'antiheal'), 0);
  assert.equal(pts(threat(mk({ tags: 'reveal' }), mk({ tags: 'invis' }), ctx()), 'reveal'), 1.5);
});

test('cover: a wall breaker exposes throwers and short-range brawlers', () => {
  const breaker = mk({ tags: 'wallbreak' });
  assert.equal(pts(threat(breaker, mk({ tags: 'lob' }), ctx('knockout', { walls: 0 })), 'cover'), 1);
  assert.equal(pts(threat(breaker, mk({ range: 2 }), ctx('knockout', { walls: 1 })), 'cover'), 1);
  assert.equal(pts(threat(breaker, mk({ range: 2 }), ctx('knockout', { walls: 0 })), 'cover'), 0);
  assert.equal(pts(threat(breaker, mk({ range: 4 }), ctx()), 'cover'), 0);
});

test('brawl: a close-range gun beats a pure melee brawler of similar bulk', () => {
  const shotgun = mk({ hp: 3, range: 2, dmg: 4 });
  assert.equal(pts(threat(shotgun, mk({ hp: 3, range: 1, dmg: 4 }), ctx()), 'brawl'), 1);
  assert.equal(pts(threat(shotgun, mk({ hp: 5, range: 1, dmg: 4 }), ctx()), 'brawl'), 0);
  assert.equal(pts(threat(shotgun, mk({ hp: 3, range: 1, dmg: 5 }), ctx()), 'brawl'), 0);
  assert.equal(pts(threat(shotgun, mk({ hp: 3, range: 3, dmg: 3 }), ctx()), 'brawl'), 0);
});

test('matchup nets both directions and names the opponent in every reason', () => {
  const sniper = mk({ name: 'Tireuse', hp: 2, range: 5 });
  const diver = mk({ name: 'Plongeur', range: 1, dmg: 4, tags: 'dash' });
  const m = matchup(sniper, diver, ctx());
  assert.equal(m.score, 0.75 - 2);
  assert.deepEqual(rules(m.reasons).sort(), ['dive', 'outrange']);
  for (const r of m.reasons) assert.ok(r.text.includes('Plongeur'), r.text);
  assert.ok(m.reasons.find((r) => r.rule === 'dive').pts < 0);
});

test('matchup is antisymmetric over the whole roster', () => {
  const c = { mode: 'gemGrab', map: MAP_BY_ID.get('gemGrab-mixed') };
  for (const a of BRAWLERS) for (const b of BRAWLERS) {
    assert.ok(Math.abs(matchup(a, b, c).score + matchup(b, a, c).score) < 1e-9, `${a.name} / ${b.name}`);
  }
});

test('fit: an open map rewards range and punishes immobile short range', () => {
  const c = ctx('knockout', { open: 2, walls: 0 });
  assert.ok(fit(mk({ range: 5 }), c).score > fit(mk({ range: 3 }), c).score);
  assert.ok(fit(mk({ range: 1 }), c).score < fit(mk({ range: 1, tags: 'dash' }), c).score);
  assert.ok(fit(mk({ range: 1, tags: 'dash' }), c).score < fit(mk({ range: 3 }), c).score);
});

test('fit: walls reward throwers and bouncing shots, open ground punishes throwers', () => {
  const walled = ctx('knockout', { open: 0, walls: 2 }), bare = ctx('knockout', { open: 2, walls: 0 });
  assert.ok(fit(mk({ range: 4, tags: 'lob' }), walled).score > fit(mk({ range: 4 }), walled).score);
  assert.ok(fit(mk({ range: 4, tags: 'bounce' }), walled).score > fit(mk({ range: 4 }), walled).score);
  assert.ok(fit(mk({ range: 4, tags: 'lob' }), bare).score < fit(mk({ range: 4 }), bare).score);
});

test('fit: each mode rewards what it needs', () => {
  const better = (mode, facts, than = {}) => assert.ok(
    fit(mk(facts), ctx(mode)).score > fit(mk(than), ctx(mode)).score, `${mode} ${JSON.stringify(facts)}`);
  better('heist', { tags: 'safe' });
  better('heist', {}, { dmg: 2 });
  better('brawlBall', { tags: 'wallbreak' });
  better('brawlBall', { hp: 5 });
  better('bounty', { range: 5 });
  better('bounty', {}, { hp: 5, range: 1 });
  better('hotZone', { tags: 'area' });
  better('gemGrab', { tags: 'area' });
  better('knockout', { tags: 'heal' });
});

test('fit always explains itself', () => {
  for (const b of BRAWLERS) {
    const f = fit(b, { mode: 'heist', map: MAP_BY_ID.get('heist-closed') });
    assert.ok(Number.isFinite(f.score));
    assert.equal(f.score, f.reasons.reduce((s, r) => s + r.pts, 0));
    for (const r of f.reasons) assert.ok(r.text.length > 0 && r.pts !== 0);
  }
});

test('synergy: a healer and a front-line tank help each other', () => {
  const tank = mk({ hp: 5, range: 1 }), healer = mk({ tags: 'heal' });
  assert.ok(pts(synergy(healer, [tank], ctx()), 'syn-heal') > 0);
  assert.ok(pts(synergy(tank, [healer], ctx()), 'syn-heal') > 0);
  assert.equal(pts(synergy(healer, [mk()], ctx()), 'syn-heal'), 0);
});

test('synergy: breaking walls hurts your own thrower', () => {
  assert.ok(pts(synergy(mk({ tags: 'wallbreak' }), [mk({ tags: 'lob' })], ctx()), 'syn-walls') < 0);
  assert.ok(pts(synergy(mk({ tags: 'lob' }), [mk({ tags: 'wallbreak' })], ctx()), 'syn-walls') < 0);
});

test('teamGaps: a team without a front line is told so, and a tank fills it', () => {
  const gaps = teamGaps([mk({ range: 5 }), mk({ range: 4, dmg: 4 })], [], ctx('gemGrab'));
  const front = gaps.find((g) => g.id === 'frontline');
  assert.ok(front && front.text.length > 0 && front.pts > 0);
  assert.equal(front.fills(mk({ hp: 5, range: 1 })), true);
  assert.equal(front.fills(mk({ hp: 2 })), false);
  assert.equal(teamGaps([mk({ hp: 5, range: 1 })], [], ctx('gemGrab')).some((g) => g.id === 'frontline'), false);
});

test('teamGaps: no front line is asked for in Bounty or on an open map', () => {
  const team = [mk({ range: 5 })];
  assert.equal(teamGaps(team, [], ctx('bounty')).some((g) => g.id === 'frontline'), false);
  assert.equal(teamGaps(team, [], ctx('gemGrab', { open: 2 })).some((g) => g.id === 'frontline'), false);
});

test('teamGaps: answers are asked for only when the enemy shows the threat', () => {
  const team = [mk()];
  const ids = (enemies, c = ctx()) => teamGaps(team, enemies, c).map((g) => g.id);
  assert.equal(ids([]).includes('antitank'), false);
  assert.equal(ids([mk({ hp: 5, range: 1 })]).includes('antitank'), true);
  assert.equal(ids([]).includes('antilob'), false);
  assert.equal(ids([mk({ tags: 'lob' })]).includes('antilob'), true);
  assert.equal(ids([mk({ tags: 'lob' })], ctx('knockout', { walls: 0 })).includes('antilob'), false);
  assert.equal(ids([], ctx('heist')).includes('safe'), true);
});

test('exposure: averages the three worst matchups left in the pool', () => {
  const tank = mk({ hp: 5, range: 1 });
  const buster = () => mk({ range: 2, tags: 'tankbuster' });
  const busters = [buster(), buster(), buster()];
  const e = exposure(tank, [tank, ...busters, mk({ hp: 5, range: 1 })], ctx());
  assert.equal(e.score, 2);
  assert.deepEqual(e.counters.map((b) => b.id).sort(), busters.map((b) => b.id).sort());
  assert.deepEqual(exposure(tank, [tank], ctx()), { score: 0, counters: [] });
});

test('scorePick: first pick with empty teams gives a finite, sorted, explained ranking', () => {
  const c = { mode: 'gemGrab', map: MAP_BY_ID.get('gemGrab-mixed') };
  const ranked = scorePick({ ctx: c, allies: [], enemies: [], pool: BRAWLERS, enemyPicksLeft: 3 });
  assert.equal(ranked.length, BRAWLERS.length);
  ranked.forEach((r, i) => {
    assert.ok(Number.isFinite(r.score), r.brawler.name);
    assert.ok(r.reasons.length >= 1, r.brawler.name);
    if (i > 0) assert.ok(ranked[i - 1].score >= r.score);
    for (let k = 1; k < r.reasons.length; k += 1) {
      assert.ok(Math.abs(r.reasons[k - 1].pts) >= Math.abs(r.reasons[k].pts));
    }
  });
});

test('scorePick: countering the enemy picks moves a brawler up', () => {
  const c = ctx('knockout', { walls: 0 });
  const buster = mk({ tags: 'tankbuster' }), plain = mk();
  const enemies = [mk({ hp: 5, range: 1, dmg: 4 })];
  const ranked = scorePick({ ctx: c, allies: [], enemies, pool: [plain, buster], enemyPicksLeft: 0 });
  assert.equal(ranked[0].brawler, buster);
  assert.ok(ranked[0].reasons.some((r) => r.rule === 'tankbuster' && r.text.includes(enemies[0].name)));
});

test('scorePick: a brawler that fills a team gap outranks its twin that does not', () => {
  const c = ctx('gemGrab');
  const allies = [mk({ range: 5, dmg: 4, tags: 'area' }), mk({ range: 4, dmg: 4 })];
  const twinTank = mk({ hp: 4, dmg: 4 }), twin = mk({ hp: 3, dmg: 4 });
  const ranked = scorePick({ ctx: c, allies, enemies: [], pool: [twin, twinTank], enemyPicksLeft: 0 });
  assert.equal(ranked[0].brawler, twinTank);
  assert.ok(ranked[0].reasons.some((r) => r.rule === 'gap'));
});

test('scorePick: exposure counts while the enemy can still answer, not on the last pick', () => {
  const c = ctx('knockout', { walls: 0 });
  const tank = mk({ hp: 5, range: 1 });
  const pool = [tank, mk({ tags: 'tankbuster' }), mk({ tags: 'tankbuster' }), mk({ tags: 'tankbuster' })];
  const args = { ctx: c, allies: [], enemies: [], pool };
  const early = scorePick({ ...args, enemyPicksLeft: 2 }).find((r) => r.brawler === tank);
  const last = scorePick({ ...args, enemyPicksLeft: 0 }).find((r) => r.brawler === tank);
  assert.ok(early.reasons.some((r) => r.rule === 'exposure' && r.pts < 0));
  assert.equal(last.reasons.some((r) => r.rule === 'exposure'), false);
  assert.ok(early.score < last.score);
});

test('scorePick: a brawler with nothing to say still gets a reason', () => {
  const ranked = scorePick({ ctx: ctx(), allies: [], enemies: [], pool: [mk()], enemyPicksLeft: 0 });
  assert.equal(ranked[0].reasons.length, 1);
  assert.equal(ranked[0].reasons[0].pts, 0);
});

test('scoreBan: finite, sorted and explained over the whole roster', () => {
  const ranked = scoreBan({ ctx: { mode: 'brawlBall', map: MAP_BY_ID.get('brawlBall-mixed') }, pool: BRAWLERS });
  assert.equal(ranked.length, BRAWLERS.length);
  ranked.forEach((r, i) => {
    assert.ok(Number.isFinite(r.score) && r.reasons.length >= 1);
    if (i > 0) assert.ok(ranked[i - 1].score >= r.score);
  });
});

test('real data: an open Bounty map puts long range on top', () => {
  const c = { mode: 'bounty', map: MAP_BY_ID.get('bounty-open') };
  const top = scorePick({ ctx: c, allies: [], enemies: [], pool: BRAWLERS, enemyPicksLeft: 3 }).slice(0, 10);
  const mean = top.reduce((s, r) => s + r.brawler.range, 0) / top.length;
  assert.ok(mean >= 4, `mean range ${mean}: ${top.map((r) => r.brawler.name).join(', ')}`);
});

test('real data: a closed Brawl Ball map puts wall breakers in the top ten', () => {
  const c = { mode: 'brawlBall', map: MAP_BY_ID.get('brawlBall-closed') };
  const top = scorePick({ ctx: c, allies: [], enemies: [], pool: BRAWLERS, enemyPicksLeft: 3 }).slice(0, 10);
  assert.ok(top.some((r) => r.brawler.tags.includes('wallbreak')), top.map((r) => r.brawler.name).join(', '));
});

test('real data: Heist puts safe damage on top', () => {
  const c = { mode: 'heist', map: MAP_BY_ID.get('heist-mixed') };
  const top = scorePick({ ctx: c, allies: [], enemies: [], pool: BRAWLERS, enemyPicksLeft: 3 }).slice(0, 5);
  assert.ok(top.filter((r) => r.brawler.tags.includes('safe')).length >= 3, top.map((r) => r.brawler.name).join(', '));
});

test('matchup: no single duel is worth more than three points, and reasons still add up', () => {
  const tank = mk({ hp: 5, range: 2, dmg: 5, tags: 'dash wallbreak' });
  const thrower = mk({ hp: 1, range: 4, tags: 'lob' });
  const raw = threat(tank, thrower, ctx()).reduce((s, r) => s + r.pts, 0);
  assert.ok(raw > 3, `fixture should exceed the cap, got ${raw}`);
  const m = matchup(tank, thrower, ctx());
  assert.equal(m.score, 3);
  assert.ok(Math.abs(m.reasons.reduce((s, r) => s + r.pts, 0) - 3) < 1e-9);
  assert.equal(matchup(thrower, tank, ctx()).score, -3);
});

test('synergy: a second brawler in the same role is worth less than the first', () => {
  const tank = () => mk({ hp: 5, range: 1 });
  const dup = (b, allies) => pts(synergy(b, allies, ctx()), 'syn-dup');
  assert.equal(dup(tank(), [tank()]), -1);
  assert.equal(dup(tank(), [tank(), tank()]), -2);
  assert.equal(dup(mk({ tags: 'lob' }), [mk({ tags: 'lob' })]), -1);
  assert.equal(dup(mk({ tags: 'heal' }), [mk({ tags: 'heal' })]), -1);
  assert.equal(dup(mk({ hp: 3, range: 1 }), [mk({ hp: 2, range: 1 })]), -1, 'two melee assassins');
  assert.equal(dup(mk({ range: 5 }), [mk({ range: 5 })]), 0, 'two snipers are fine');
  assert.equal(dup(tank(), [mk({ tags: 'lob' }), mk({ tags: 'heal' })]), 0);
  const named = synergy(tank(), [mk({ name: 'Rempart', hp: 5, range: 1 })], ctx()).find((r) => r.rule === 'syn-dup');
  assert.ok(named.text.includes('Rempart'));
});

test('real data: after a tank, the next best picks are not two more tanks', () => {
  const c = { mode: 'brawlBall', map: MAP_BY_ID.get('brawlBall-closed') };
  const tank = BRAWLERS.find((b) => b.id === 'elprimo');
  const pool = BRAWLERS.filter((b) => b !== tank);
  const top = scorePick({ ctx: c, allies: [tank], enemies: [], pool, enemyPicksLeft: 2 }).slice(0, 3);
  const tanks = top.filter((r) => r.brawler.hp >= 4 && r.brawler.range <= 2).length;
  assert.ok(tanks <= 1, top.map((r) => r.brawler.name).join(', '));
});

test('no ranking shows a reason that rounds to zero points', () => {
  for (const id of ['bounty-open', 'gemGrab-mixed', 'brawlBall-closed']) {
    const c = { mode: MAP_BY_ID.get(id).mode, map: MAP_BY_ID.get(id) };
    for (const r of [...scoreBan({ ctx: c, pool: BRAWLERS }), ...scorePick({ ctx: c, allies: [], enemies: [], pool: BRAWLERS, enemyPicksLeft: 3 })]) {
      for (const x of r.reasons) assert.ok(x.rule === 'neutral' || Math.abs(x.pts) >= 0.05, `${r.brawler.name}: ${x.pts} ${x.text}`);
    }
  }
});

test('real data: ban suggestions follow the map, like pick suggestions do', () => {
  const open = { mode: 'bounty', map: MAP_BY_ID.get('bounty-open') };
  const top = scoreBan({ ctx: open, pool: BRAWLERS }).slice(0, 10);
  const mean = top.reduce((s, r) => s + r.brawler.range, 0) / top.length;
  assert.ok(mean >= 4, `mean range ${mean}: ${top.map((r) => r.brawler.name).join(', ')}`);
  const heist = { mode: 'heist', map: MAP_BY_ID.get('heist-mixed') };
  const safe = scoreBan({ ctx: heist, pool: BRAWLERS }).slice(0, 5).filter((r) => r.brawler.tags.includes('safe')).length;
  assert.ok(safe >= 3, 'heist bans should be safe-damage brawlers');
});

test('reason texts never assume a brawler is male', () => {
  const gendered = /\b(le|la) (tient|fait|harcèle|révèle|soigne)\b|pour lui\b|quand il\b/;
  const c = { mode: 'gemGrab', map: MAP_BY_ID.get('gemGrab-mixed') };
  for (const a of BRAWLERS) {
    for (const b of BRAWLERS) for (const r of matchup(a, b, c).reasons) assert.doesNotMatch(r.text, gendered);
    for (const r of synergy(a, BRAWLERS.slice(0, 30), c)) assert.doesNotMatch(r.text, gendered);
  }
});

test('reason texts elide "de" before a vowel, as French does', () => {
  const edgar = mk({ name: 'Edgar', range: 1 }), tick = mk({ name: 'Tick', range: 1 });
  const text = (b) => threat(mk({ tags: 'stun' }), b, ctx()).find((r) => r.rule === 'peel').text;
  assert.equal(text(edgar), "Stoppe les approches d'Edgar");
  assert.equal(text(tick), 'Stoppe les approches de Tick');
  assert.match(text(mk({ name: '8-Bit', range: 1 })), /de 8-Bit$/);
});

test('a filled gap reads as a sentence', () => {
  const gaps = teamGaps([mk({ dmg: 2 })], [], ctx());
  assert.equal(gaps.find((g) => g.id === 'damage').text, 'trop peu de dégâts');
});

test('verdict: the final balance adds up every duel of our team against theirs', async () => {
  const { verdict } = await import('../src/engine.js');
  const sniper = mk({ range: 5 }), plain = mk(), other = mk();
  const v = verdict({ ctx: ctx(), us: [sniper, other], them: [plain] });
  assert.equal(v.total, 1.5);
  assert.deepEqual(v.duels.map((d) => d.score), [1.5, 0]);
  assert.equal(v.duels[0].brawler, sniper);
  assert.match(v.duels[0].reasons[0].text, new RegExp(plain.name));
  assert.deepEqual(v.duels[1].reasons, []);
  assert.equal(verdict({ ctx: ctx(), us: [], them: [plain] }).total, 0);
});

test('matchup: a duel already worked out is reused, and nobody can alter it', () => {
  const a = mk({ range: 5 }), b = mk(), c = ctx();
  const first = matchup(a, b, c);
  assert.equal(matchup(a, b, c), first);
  assert.throws(() => first.reasons.push({ pts: 9 }), TypeError);
  assert.throws(() => { first.reasons[0].pts = 9; }, TypeError);
  // Une autre carte donne un autre duel : la mémoire ne les confond pas.
  assert.notEqual(matchup(a, b, ctx('knockout', { open: 2 })).score, first.score);
});

test('fit: shots that bounce are not blocked by walls, even at very long range', () => {
  const bouncer = mk({ range: 5, tags: 'bounce' });
  const texts = fit(bouncer, ctx('none', { walls: 2 })).reasons.map((r) => r.text);
  assert.ok(texts.some((t) => /rebondissent/.test(t)));
  assert.ok(!texts.some((t) => /bouchées/.test(t)));
  assert.ok(fit(mk({ range: 5 }), ctx('none', { walls: 2 })).reasons.some((r) => /bouchées/.test(r.text)));
});

// ——— La même chose faite plusieurs fois ————————————————————————————————

test('verdict: one diver cannot jump three targets at once: full, then half, then a quarter', async () => {
  const { verdict } = await import('../src/engine.js');
  const diver = mk({ range: 2, dmg: 4, tags: 'dash burst' });
  const us = [mk({ hp: 2 }), mk({ hp: 2 }), mk({ hp: 2 })];
  const v = verdict({ ctx: ctx(), us, them: [diver] });
  assert.deepEqual(v.duels.map((d) => d.score).sort((x, y) => x - y), [-2, -1, -0.5]);
  assert.equal(v.total, -3.5);
});

test('verdict: three answers to the same enemy are redundant: full, then half, then a quarter', async () => {
  const { verdict } = await import('../src/engine.js');
  const melee = mk({ range: 1 });
  const us = [mk({ range: 2, tags: 'slow' }), mk({ range: 2, tags: 'slow' }), mk({ range: 2, tags: 'slow' })];
  const v = verdict({ ctx: ctx(), us, them: [melee] });
  assert.deepEqual(v.duels.map((d) => d.score).sort((x, y) => y - x), [1.5, 0.75, 0.375]);
});

test('verdict: different rules against the same enemy do not shrink each other', async () => {
  const { verdict } = await import('../src/engine.js');
  const melee = mk({ range: 1 });
  const v = verdict({ ctx: ctx(), us: [mk({ range: 2, tags: 'slow' }), mk({ range: 3 })], them: [melee] });
  assert.deepEqual(v.duels.map((d) => d.score), [1.5, 1.5]); // peel, puis outrange
});

test('verdict: seen from the other side, the balance is exactly the opposite', async () => {
  const { verdict } = await import('../src/engine.js');
  const c = { mode: 'knockout', map: MAP_BY_ID.get('knockout-mixed') };
  for (let i = 0; i + 6 <= BRAWLERS.length; i += 3) {
    const us = BRAWLERS.slice(i, i + 3), them = BRAWLERS.slice(i + 3, i + 6);
    const ours = verdict({ ctx: c, us, them }).total, theirs = verdict({ ctx: c, us: them, them: us }).total;
    assert.ok(Math.abs(ours + theirs) < 1e-9, `${us.map((b) => b.name)} / ${them.map((b) => b.name)} : ${ours} et ${theirs}`);
  }
});

test('scorePick: a second answer to the same enemy is worth half of the first', () => {
  const melee = mk({ range: 1 });
  const ally = mk({ range: 2, tags: 'slow' }), candidate = mk({ range: 2, tags: 'slow' });
  const alone = scorePick({ ctx: ctx(), allies: [], enemies: [melee], pool: [candidate], enemyPicksLeft: 0 })[0];
  const second = scorePick({ ctx: ctx(), allies: [ally], enemies: [melee], pool: [candidate], enemyPicksLeft: 0 })[0];
  assert.equal(pts(alone.reasons, 'peel'), 1.5);
  assert.equal(pts(second.reasons, 'peel'), 0.75);
});

test('scorePick: a diver is not paid in full for every fragile enemy', () => {
  const enemies = [mk({ hp: 2 }), mk({ hp: 2 }), mk({ hp: 2 })];
  const diver = mk({ range: 2, dmg: 4, tags: 'dash burst' });
  const [line] = scorePick({ ctx: ctx(), allies: [], enemies, pool: [diver], enemyPicksLeft: 0 });
  assert.equal(pts(line.reasons, 'dive'), 3.5);
});

test('scorePick: joining a teammate already under the same threat costs half', () => {
  const diver = mk({ range: 2, dmg: 4, tags: 'dash burst' });
  const ally = mk({ hp: 2 }), candidate = mk({ hp: 2 });
  const [line] = scorePick({ ctx: ctx(), allies: [ally], enemies: [diver], pool: [candidate], enemyPicksLeft: 0 });
  assert.equal(pts(line.reasons, 'dive'), -1);
});

test('scorePick: two candidates with the same facts get the same score, whatever their names', () => {
  const melee = mk({ range: 1 });
  const ally = mk({ range: 2, tags: 'slow', id: 'm', name: 'M' });
  const first = mk({ range: 2, tags: 'slow', id: 'a', name: 'A' }), last = mk({ range: 2, tags: 'slow', id: 'z', name: 'Z' });
  const ranked = scorePick({ ctx: ctx(), allies: [ally], enemies: [melee], pool: [first, last], enemyPicksLeft: 0 });
  assert.equal(ranked[0].score, ranked[1].score);
});

// ——— Les bans habituels —————————————————————————————————————————————————

test('scoreBan: a brawler banned in most of the recent drafts goes to the top, with the reason', () => {
  const plain = mk(), usualBan = mk();
  const usual = new Map([[usualBan.id, { count: 4, of: 4 }]]);
  const ranked = scoreBan({ ctx: { ...ctx(), usual }, pool: [plain, usualBan] });
  assert.equal(ranked[0].brawler, usualBan);
  const why = ranked[0].reasons.find((r) => r.rule === 'habit');
  assert.equal(why.pts, 3);
  assert.equal(why.text, 'Banni dans chacune de tes 4 dernières drafts');
  assert.ok(!ranked[1].reasons.some((r) => r.rule === 'habit'));
});

test('scoreBan: a brawler banned in every recent draft leads even where the map does not suit it', () => {
  const sniper = mk({ range: 5, tags: 'escape' }), usualBan = mk({ range: 1 });
  const usual = new Map([[usualBan.id, { count: 5, of: 5 }]]);
  const c = { ...ctx('bounty', { open: 2, walls: 0 }), usual };
  const without = scoreBan({ ctx: { ...c, usual: undefined }, pool: [sniper, usualBan, mk(), mk()] });
  assert.ok(without[0].score - without.find((e) => e.brawler === usualBan).score > 3, 'la carte seule le classe loin derrière');
  assert.equal(scoreBan({ ctx: c, pool: [sniper, usualBan, mk(), mk()] })[0].brawler, usualBan);
});

test('scoreBan: the habit weighs as much as its share of the drafts', () => {
  const b = mk();
  const usual = new Map([[b.id, { count: 3, of: 6 }]]);
  const [line] = scoreBan({ ctx: { ...ctx(), usual }, pool: [b] });
  const why = line.reasons.find((r) => r.rule === 'habit');
  assert.equal(why.pts, 1.5);
  assert.equal(why.text, 'Banni dans 3 de tes 6 dernières drafts');
});

test('scorePick: a usual ban left free is worth taking, for either side', () => {
  const free = mk(), twin = mk();
  const usual = new Map([[free.id, { count: 4, of: 4 }]]);
  const ranked = scorePick({ ctx: { ...ctx(), usual }, allies: [], enemies: [], pool: [twin, free], enemyPicksLeft: 0 });
  assert.equal(ranked[0].brawler, free);
  const why = ranked[0].reasons.find((r) => r.rule === 'habit');
  assert.equal(why.pts, 2);
  assert.equal(why.text, 'Libre, alors que tes 4 dernières drafts le bannissaient toutes');
});

test('joining: the quick way to weigh a candidate gives exactly what the whole team clash gives', async () => {
  const { clash, joining } = await import('../src/engine.js');
  const c = { mode: 'gemGrab', map: MAP_BY_ID.get('gemGrab-mixed') };
  let seed = 3;
  const next = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let round = 0; round < 40; round += 1) {
    const picked = new Set();
    while (picked.size < 5) picked.add(BRAWLERS[next(BRAWLERS.length)]);
    const all = [...picked];
    const allies = all.slice(0, round % 3), enemies = all.slice(2, 2 + 1 + (round % 3));
    const join = joining(allies, enemies, c);
    for (const b of BRAWLERS) {
      if (picked.has(b)) continue;
      assert.deepEqual(join(b), clash([...allies, b], enemies, c)[allies.length], `${b.name} avec ${allies.map((x) => x.name)} contre ${enemies.map((x) => x.name)}`);
    }
  }
});

// ——— Lanceurs face aux brawlers qui leur sautent dessus ————————————————

test('pounce: a brawler that jumps into melee beats a thrower, whatever its health', () => {
  const jumper = mk({ range: 1, tags: 'dash' });
  const thrower = mk({ hp: 3, range: 4, tags: 'lob' });
  const [r] = threat(jumper, thrower, ctx()).filter((x) => x.rule === 'pounce');
  assert.equal(r.pts, 2.5);
  assert.match(r.text, new RegExp(`^Saute sur ${thrower.name}, sans défense de près$`));
  assert.match(r.against, new RegExp(`^${jumper.name} lui saute dessus : sans défense de près$`));
  assert.equal(pts(threat(mk({ range: 4, dmg: 4, tags: 'dash' }), thrower, ctx()), 'pounce'), 2.5, 'un plongeur à distance aussi');
  assert.equal(pts(threat(mk({ range: 1 }), thrower, ctx()), 'pounce'), 0, 'sans saut, il faut encore arriver');
  assert.equal(pts(threat(jumper, mk({ hp: 3, range: 4 }), ctx()), 'pounce'), 0, 'seulement contre un lanceur');
});

test('pounce: a thrower with a stun, a knockback or a way out is still caught, but less', () => {
  const jumper = mk({ range: 1, tags: 'dash' });
  for (const tag of ['stun', 'knockback', 'escape', 'dash']) {
    assert.equal(pts(threat(jumper, mk({ range: 4, tags: `lob ${tag}` }), ctx()), 'pounce'), 1.5, tag);
  }
  assert.equal(pts(threat(jumper, mk({ range: 4, tags: 'lob slow' }), ctx()), 'pounce'), 2.5, 'un ralentissement n’arrête pas un saut');
});

test('pounce replaces dive against a thrower: the same jump is not counted twice', () => {
  const diver = mk({ range: 1, dmg: 4, tags: 'dash burst' });
  const thrower = mk({ hp: 1, range: 4, tags: 'lob' });
  assert.deepEqual(rules(threat(diver, thrower, ctx())).filter((r) => ['dive', 'pounce'].includes(r)), ['pounce']);
});

test('dive: a slow does not stop a jump, a stun does', () => {
  const diver = mk({ range: 2, dmg: 4, tags: 'dash burst' });
  assert.equal(pts(threat(diver, mk({ hp: 2, tags: 'slow' }), ctx()), 'dive'), 2);
  assert.equal(pts(threat(diver, mk({ hp: 2, tags: 'stun' }), ctx()), 'dive'), 1);
});

test('peel: a slow stops a brawler that walks in, not one that jumps in', () => {
  const slower = mk({ tags: 'slow' }), stunner = mk({ tags: 'stun' });
  const walker = mk({ range: 1 }), jumper = mk({ range: 1, tags: 'dash' });
  assert.equal(pts(threat(slower, walker, ctx()), 'peel'), 1.5);
  assert.equal(pts(threat(slower, jumper, ctx()), 'peel'), 0);
  assert.equal(pts(threat(stunner, jumper, ctx()), 'peel'), 1.5);
});

test('outrange: a thrower does not keep a mobile brawler away with slow, arcing shots', () => {
  const thrower = mk({ range: 4, tags: 'lob' });
  assert.equal(pts(threat(thrower, mk({ range: 1, tags: 'dash' }), ctx()), 'outrange'), 0);
  assert.equal(pts(threat(thrower, mk({ range: 1 }), ctx()), 'outrange'), 1.5);
});

test('real data: no thrower wins its duel against Edgar', () => {
  const edgar = BRAWLERS.find((b) => b.id === 'edgar');
  const c = { mode: 'hotZone', map: MAP_BY_ID.get('hotZone-openbusiness') };
  for (const b of BRAWLERS.filter((x) => x.tags.includes('lob'))) {
    assert.ok(matchup(b, edgar, c).score <= 0, `${b.name} : ${matchup(b, edgar, c).score}`);
  }
});

test('real data: with a melee jumper in their team, throwers are not what the tool pushes', () => {
  const lob = (b) => b.tags.includes('lob');
  const jumpers = BRAWLERS.filter((b) => b.range <= 2 && (b.tags.includes('dash') || b.tags.includes('invis')));
  let seed = 11;
  const next = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  let slots = 0, throwers = 0, first = 0, cases = 0;
  for (const map of [...MAP_BY_ID.values()].filter((m) => m.ranked)) {
    for (let k = 0; k < 10; k += 1) {
      const jumper = jumpers[next(jumpers.length)];
      const rest = BRAWLERS.filter((b) => b !== jumper);
      const drawn = new Set();
      while (drawn.size < 4) drawn.add(rest[next(rest.length)]);
      const [e1, e2, a1, a2] = drawn;
      const pool = rest.filter((b) => !drawn.has(b));
      const ranked = scorePick({ ctx: { mode: map.mode, map }, allies: [a1, a2], enemies: [jumper, e1, e2], pool, enemyPicksLeft: 0 });
      cases += 1; slots += 5; throwers += ranked.slice(0, 5).filter((e) => lob(e.brawler)).length; first += lob(ranked[0].brawler) ? 1 : 0;
    }
  }
  const share = BRAWLERS.filter(lob).length / BRAWLERS.length;
  assert.ok(throwers / slots <= share, `lanceurs : ${(100 * throwers / slots).toFixed(0)} % des top 5, pour ${(100 * share).toFixed(0)} % des brawlers`);
  assert.ok(first / cases <= share, `lanceur en tête dans ${first} cas sur ${cases}`);
});

// ——— Équilibrages et sorties ————————————————————————————————————————————

const patched = (buffs, nerfs, date = '2026-11-03') => mk({ stats: { patch: { date, buffs, nerfs, notes: [] } } });
const form = (b) => scorePick({ ctx: ctx(), allies: [], enemies: [], pool: [b], enemyPicksLeft: 0 })[0].reasons.filter((r) => ['patch', 'new'].includes(r.rule));

test('patch: a brawler buffed at the last balance change gains a little, a nerfed one loses a little', () => {
  assert.deepEqual(form(patched(1, 0)), [{ pts: 0.5, rule: 'patch', text: 'Renforcé à l’équilibrage du 3 novembre (1 buff)' }]);
  assert.deepEqual(form(patched(0, 3, '2026-11-11')), [{ pts: -0.5, rule: 'patch', text: 'Affaibli à l’équilibrage du 11 novembre (3 nerfs)' }]);
  assert.deepEqual(form(patched(3, 1, '2026-12-01')), [{ pts: 0.5, rule: 'patch', text: 'Renforcé à l’équilibrage du 1er décembre (3 buffs, 1 nerf)' }]);
});

test('patch: as many buffs as nerfs say nothing, and neither does a sheet without history', () => {
  assert.deepEqual(form(patched(2, 2)), []);
  assert.deepEqual(form(mk()), []);
  assert.deepEqual(form(mk({ stats: { hp: 3000 } })), []);
});

test('new: a brawler just released is worth more, because new brawlers tend to come out strong', () => {
  assert.deepEqual(form(mk({ stats: { released: '2026-11-11' } })), [{ pts: 0.5, rule: 'new', text: 'Sorti le 11 novembre : un nouveau brawler sort souvent trop fort' }]);
});

test('patch and new also weigh on bans', () => {
  const buffed = patched(2, 0), plain = mk(), fresh = mk({ stats: { released: '2026-12-12' } });
  const ranked = scoreBan({ ctx: ctx(), pool: [plain, buffed, fresh] });
  assert.deepEqual(ranked.map((e) => e.brawler), [buffed, fresh, plain]);
});

test('real data: every stored balance change is dated and counted', () => {
  let touched = 0;
  for (const b of BRAWLERS) {
    const p = b.stats?.patch;
    if (b.stats?.released) assert.match(b.stats.released, /^20\d\d-\d\d-\d\d$/, b.name);
    if (!p) continue;
    touched += 1;
    assert.match(p.date, /^20\d\d-\d\d-\d\d$/, b.name);
    assert.ok(p.buffs + p.nerfs >= 1 && p.notes.length >= 1 && p.notes.length <= p.buffs + p.nerfs, b.name);
    assert.ok(p.notes.every((n) => ['buff', 'nerf'].includes(n.kind) && n.text.length > 0 && n.text.length <= 200), b.name);
  }
  assert.ok(touched > 0, 'aucun équilibrage dans les données');
});

test('cover: breaking walls does nothing against a brawler that jumps in rather than walking behind cover', () => {
  const breaker = mk({ tags: 'wallbreak' });
  assert.equal(pts(threat(breaker, mk({ range: 1 }), ctx()), 'cover'), 1);
  assert.equal(pts(threat(breaker, mk({ range: 1, tags: 'dash' }), ctx()), 'cover'), 0);
  assert.equal(pts(threat(breaker, mk({ range: 4, tags: 'lob dash' }), ctx()), 'cover'), 1, 'un lanceur a toujours besoin de ses murs');
});

test('dive: a ranged brawler with a dash finishes a fragile target, but is no assassin: half the points', () => {
  const fragile = mk({ hp: 2, range: 4 });
  assert.equal(pts(threat(mk({ range: 1, dmg: 4, tags: 'dash' }), fragile, ctx()), 'dive'), 2);
  assert.equal(pts(threat(mk({ range: 2, dmg: 4, tags: 'dash' }), fragile, ctx()), 'dive'), 2);
  assert.equal(pts(threat(mk({ range: 4, dmg: 4, tags: 'dash' }), fragile, ctx()), 'dive'), 1);
  assert.equal(pts(threat(mk({ range: 4, dmg: 4, tags: 'dash' }), mk({ hp: 2, range: 4, tags: 'escape' }), ctx()), 'dive'), 0.5);
  assert.equal(pts(threat(mk({ range: 4, dmg: 4, tags: 'invis' }), fragile, ctx()), 'dive'), 2, 'invisible, il arrive au contact sans être vu');
});

// ——— Un contre déjà en face ————————————————————————————————————————————

test('target: a pick that an enemy already there clearly beats is their designated target', () => {
  const jumper = mk({ range: 1, tags: 'dash' });
  const thrower = mk({ range: 4, tags: 'lob' });
  const [line] = scorePick({ ctx: ctx(), allies: [], enemies: [jumper], pool: [thrower], enemyPicksLeft: 0 });
  const why = line.reasons.find((r) => r.rule === 'target');
  assert.equal(why.pts, -0.75 * 2.5);
  assert.equal(why.text, `Cible toute trouvée pour ${jumper.name}, déjà dans leur équipe`);
});

test('target: only the worst of those duels counts, and a duel merely lost by a little does not', () => {
  const jumper = mk({ range: 1, tags: 'dash' }), other = mk({ range: 1, tags: 'dash' });
  const thrower = mk({ range: 4, tags: 'lob' });
  const [line] = scorePick({ ctx: ctx(), allies: [], enemies: [jumper, other], pool: [thrower], enemyPicksLeft: 0 });
  assert.equal(line.reasons.filter((r) => r.rule === 'target').length, 1);
  const breaker = mk({ tags: 'wallbreak' }), behindWalls = mk({ range: 2 }); // un point de retard seulement
  const [soft] = scorePick({ ctx: ctx(), allies: [], enemies: [breaker], pool: [behindWalls], enemyPicksLeft: 0 });
  assert.ok(!soft.reasons.some((r) => r.rule === 'target'));
});

// ——— La tier list du joueur ——————————————————————————————————————————————

// Les raisons de forme d'un brawler, tier list comprise, telles que le classement les donne.
const shape = (b, tiers) => scorePick({ ctx: { ...ctx(), tiers }, allies: [], enemies: [], pool: [b], enemyPicksLeft: 0 })[0]
  .reasons.filter((r) => ['patch', 'new', 'tier'].includes(r.rule));

test('tier: a brawler placed in the player\'s tier list is paid by its level', () => {
  const b = mk();
  const at = (tier) => shape(b, new Map([[b.id, tier]]));
  assert.deepEqual(at('S'), [{ pts: 2, rule: 'tier', text: 'Tier S de ta tier list' }]);
  assert.deepEqual(at('A'), [{ pts: 1, rule: 'tier', text: 'Tier A de ta tier list' }]);
  assert.deepEqual(at('B'), []);
  assert.deepEqual(at('C'), [{ pts: -0.5, rule: 'tier', text: 'Tier C de ta tier list' }]);
  assert.deepEqual(at('D'), [{ pts: -1, rule: 'tier', text: 'Tier D de ta tier list' }]);
});

test('tier: with a tier list, balance changes and releases no longer count: the list already judges them', () => {
  const buffed = mk({ stats: { patch: { date: '2026-11-03', buffs: 2, nerfs: 0, notes: [] }, released: '2026-12-12' } });
  const other = mk();
  assert.equal(shape(buffed).length, 2);
  assert.deepEqual(shape(buffed, new Map([[other.id, 'S']])), []);
  assert.equal(shape(buffed, new Map()).length, 2, 'une tier list vide ne change rien');
});

test('tier: the level weighs on picks and on bans alike', () => {
  const strong = mk(), plain = mk();
  const c = { ...ctx(), tiers: new Map([[strong.id, 'S']]) };
  const picks = scorePick({ ctx: c, allies: [], enemies: [], pool: [plain, strong], enemyPicksLeft: 0 });
  assert.equal(picks[0].brawler, strong);
  assert.equal(picks[0].score - picks[1].score, 2);
  const bans = scoreBan({ ctx: c, pool: [plain, strong] });
  assert.equal(bans[0].brawler, strong);
  assert.ok(bans[0].reasons.some((r) => r.rule === 'tier'));
});
