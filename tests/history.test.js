import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entry, record, loadHistory, summary, report, notes, MAX_ENTRIES } from '../src/history.js';
import { createDraft, enter, startPicks } from '../src/draft.js';

const draft = (ids = ['a', 'b', 'c', 'd', 'e', 'f']) => {
  let d = createDraft({ mode: 'gemGrab', mapId: 'gemGrab-mixed', firstPick: 'us' });
  d = enter(d, 'x');
  d = startPicks(d);
  for (const id of ids) d = enter(d, id);
  return d;
};
const KNOWN = { mapIds: new Set(['gemGrab-mixed']) };
const e = (at, extra = {}) => entry(draft(), { at, ...extra });

test('an entry keeps what is needed to judge the advice later', () => {
  const got = entry(draft(), { at: 1000, result: 'win', edge: 2.5, wrong: [{ id: 'a', kind: 'pick' }] });
  assert.deepEqual(got, {
    at: 1000, mode: 'gemGrab', mapId: 'gemGrab-mixed', firstPick: 'us',
    bans: ['x'], us: ['a', 'd', 'e'], them: ['b', 'c', 'f'],
    result: 'win', edge: 2.5, wrong: [{ id: 'a', kind: 'pick' }], ranks: [],
  });
});

test('recording the same draft again updates it instead of adding a line', () => {
  let list = record([], e(1));
  list = record(list, e(2));
  list = record(list, e(1, { result: 'loss' }));
  assert.equal(list.length, 2);
  assert.deepEqual(list.map((x) => x.at), [2, 1]);
  assert.equal(list.find((x) => x.at === 1).result, 'loss');
});

test('the journal keeps the most recent drafts only', () => {
  let list = [];
  for (let i = 1; i <= MAX_ENTRIES + 5; i += 1) list = record(list, e(i));
  assert.equal(list.length, MAX_ENTRIES);
  assert.equal(list[0].at, MAX_ENTRIES + 5);
  assert.equal(list.at(-1).at, 6);
});

test('a journal survives a reload and drops what it cannot read', () => {
  const good = e(5, { result: 'win', edge: 1 });
  const raw = JSON.stringify([good, { at: 'x' }, null, { ...good, at: 6, mapId: 'gone' }, { ...good, at: 7, result: 'draw' }, { ...good, at: 8, us: 'abc' }]);
  assert.deepEqual(loadHistory(raw, KNOWN), [good]);
  assert.deepEqual(loadHistory('garbage', KNOWN), []);
  assert.deepEqual(loadHistory(JSON.stringify({}), KNOWN), []);
  assert.deepEqual(loadHistory(null, KNOWN), []);
});

test('the summary compares what the tool announced with what happened', () => {
  const list = [
    e(1, { result: 'win', edge: 3 }), e(2, { result: 'loss', edge: 2 }), e(3, { result: 'win', edge: -4 }),
    e(4, { result: 'win', edge: 0.5 }), e(5, { result: null, edge: 5 }), e(6, { result: 'loss', edge: null }),
  ];
  assert.deepEqual(summary(list), {
    drafts: 6, wins: 3, losses: 2 + 0 + 0,
    ahead: { wins: 1, losses: 1 }, behind: { wins: 1, losses: 0 }, flagged: 0, followed: { top: 0, of: 0 },
  });
  assert.equal(summary([e(1, { wrong: [{ id: 'a', kind: 'ban' }, { id: 'b', kind: 'pick' }] })]).flagged, 2);
});

test('the report is plain text someone else can read, with names instead of ids', () => {
  const names = { name: (id) => id.toUpperCase(), map: () => 'Carte mixte', mode: () => 'Razzia de gemmes' };
  const text = report([e(Date.UTC(2026, 11, 28, 15), { result: 'loss', edge: 2.5, wrong: [{ id: 'a', kind: 'pick' }, { id: 'x', kind: 'ban' }] })], names);
  assert.match(text, /1 draft/);
  assert.match(text, /2026-12-28 · Razzia de gemmes · Carte mixte · premier pick : nous/);
  assert.match(text, /Bans : X/);
  assert.match(text, /Nous : A, D, E — Eux : B, C, F/);
  assert.match(text, /Bilan annoncé : \+2,5 — Résultat : défaite/);
  assert.match(text, /Conseils jugés faux : A \(pick\), X \(ban\)/);
  assert.match(report([], names), /Aucune draft/);
});

test('the notes of the draft in progress load back clean, or fresh when unreadable', async () => {
  const { notes } = await import('../src/history.js');
  const good = { at: 5, result: 'win', wrong: [{ id: 'a', kind: 'ban' }], ranks: [{ id: 'a', rank: 3 }] };
  assert.deepEqual(notes(good, 99), good);
  assert.deepEqual(notes({ at: 5, result: 'draw', wrong: [{ id: 1, kind: 'ban' }, { id: 'b', kind: 'pick' }, null] }, 99), { at: 5, result: null, wrong: [{ id: 'b', kind: 'pick' }], ranks: [] });
  assert.deepEqual(notes(null, 99), { at: 99, result: null, wrong: [], ranks: [] });
  assert.deepEqual(notes({ at: 'soon' }, 99), { at: 99, result: null, wrong: [], ranks: [] });
});

test('flagging an advice twice takes the flag back', async () => {
  const { toggleWrong } = await import('../src/history.js');
  const once = toggleWrong([], 'a', 'ban');
  assert.deepEqual(once, [{ id: 'a', kind: 'ban' }]);
  assert.deepEqual(toggleWrong(once, 'a', 'pick'), [{ id: 'a', kind: 'ban' }, { id: 'a', kind: 'pick' }]);
  assert.deepEqual(toggleWrong(once, 'a', 'ban'), []);
});

test('a draft that no longer deserves its line is taken out of the journal', async () => {
  const { forget } = await import('../src/history.js');
  const list = record(record([], e(1)), e(2));
  assert.deepEqual(forget(list, 1).map((x) => x.at), [2]);
  assert.deepEqual(forget(list, 9), list);
});

test('the report dates a draft by the local day, not the UTC one', () => {
  const names = { name: (id) => id, map: () => 'M', mode: () => 'Mode' };
  const lateEvening = new Date(2026, 11, 28, 0, 30).getTime();
  assert.match(report([e(lateEvening)], names), /1\. 2026-12-28 /);
});

test('a journal line with an impossible date is dropped instead of breaking the report', () => {
  const raw = JSON.stringify([{ ...e(5), at: 9e15 }, e(6)]);
  assert.deepEqual(loadHistory(raw, KNOWN).map((x) => x.at), [6]);
});

const stage = (phase, us = ['a', 'b', 'c']) => ({ phase, mode: 'gemGrab', mapId: 'm', firstPick: 'us', bans: [], us, them: ['x', 'y', 'z'] });

test('journal: a finished draft gets its line, with the result and the announced balance', async () => {
  const { update } = await import('../src/history.js');
  const [line] = update([], stage('done'), { at: 1, result: 'win', wrong: [] }, 2.5);
  assert.deepEqual([line.at, line.result, line.edge, line.us.length], [1, 'win', 2.5, 3]);
});

test('journal: undoing a pick of a draft with no result takes its line out', async () => {
  const { update } = await import('../src/history.js');
  const list = update([], stage('done'), { at: 1, result: null, wrong: [] }, 2.5);
  assert.deepEqual(update(list, stage('picks', ['a', 'b']), { at: 1, result: null, wrong: [] }, null), []);
});

test('journal: once a result is noted the match was played, an undo leaves its line as it was', async () => {
  const { update } = await import('../src/history.js');
  const list = update([], stage('done'), { at: 1, result: 'win', wrong: [] }, 2.5);
  assert.deepEqual(update(list, stage('picks', ['a', 'b']), { at: 1, result: 'win', wrong: [] }, null), list);
});

test('journal: an unfinished draft is kept only while an advice is flagged, without a result', async () => {
  const { update } = await import('../src/history.js');
  const flagged = update([], stage('picks', ['a']), { at: 1, result: null, wrong: [{ id: 'a', kind: 'pick' }] }, null);
  assert.deepEqual([flagged.length, flagged[0].result, flagged[0].edge], [1, null, null]);
  assert.deepEqual(update(flagged, stage('picks', ['a']), { at: 1, result: null, wrong: [] }, null), []);
});

// ——— Le rang de nos picks ———————————————————————————————————————————————

test('an entry keeps the rank the tool gave each of our picks, and drops ranks of picks taken back', () => {
  const ranks = [{ id: 'a', rank: 1 }, { id: 'd', rank: 12 }, { id: 'zz', rank: 3 }];
  assert.deepEqual(entry(draft(), { at: 1, ranks }).ranks, [{ id: 'a', rank: 1 }, { id: 'd', rank: 12 }]);
});

test('notes keep well-formed ranks only', () => {
  const got = notes({ at: 5, result: null, wrong: [], ranks: [{ id: 'a', rank: 2 }, { id: 'b', rank: 0 }, { id: 'c', rank: 1.5 }, { id: 7, rank: 1 }, null] }, 99);
  assert.deepEqual(got.ranks, [{ id: 'a', rank: 2 }]);
});

test('a saved journal loads with or without ranks, but not with malformed ones', () => {
  const old = e(1); delete old.ranks;
  const bad = { ...e(3), ranks: [{ id: 'a', rank: 'first' }] };
  const kept = loadHistory(JSON.stringify([old, e(2, { ranks: [{ id: 'a', rank: 4 }] }), bad]), KNOWN);
  assert.deepEqual(kept.map((x) => x.at), [1, 2]);
});

test('the summary counts how many of our ranked picks were in the top five of the tool', () => {
  const list = [e(1, { ranks: [{ id: 'a', rank: 1 }, { id: 'd', rank: 5 }, { id: 'e', rank: 6 }] }), e(2)];
  assert.deepEqual(summary(list).followed, { top: 2, of: 3 });
});

test('the report shows the rank next to each of our picks, and how often the advice was followed', () => {
  const names = { name: (id) => id.toUpperCase(), map: (id) => id, mode: (id) => id };
  const text = report([e(1, { ranks: [{ id: 'a', rank: 1 }, { id: 'e', rank: 23 }] })], names);
  assert.match(text, /Nous : A \(1er\), D, E \(23e\) — Eux/);
  assert.match(text, /Picks pris dans le top 5 de l'outil : 1 sur 2/);
  assert.doesNotMatch(report([e(1)], names), /top 5/);
});

// ——— Les bans habituels —————————————————————————————————————————————————

const withBans = (at, bans) => ({ ...e(at), bans });

test('habits: a brawler banned in at least half of the recent drafts is a usual ban', async () => {
  const { habits } = await import('../src/history.js');
  const list = [withBans(4, ['x', 'y']), withBans(3, ['x']), withBans(2, ['x', 'y']), withBans(1, ['x', 'z'])];
  assert.deepEqual([...habits(list)], [['x', { count: 4, of: 4 }], ['y', { count: 2, of: 4 }]]);
});

test('habits: nothing is learned from fewer than three drafts, nor from drafts without bans', async () => {
  const { habits } = await import('../src/history.js');
  assert.equal(habits([withBans(2, ['x']), withBans(1, ['x'])]).size, 0);
  assert.equal(habits([withBans(3, ['x']), withBans(2, ['x']), withBans(1, [])]).size, 0);
});

test('habits: only the twenty most recent drafts count', async () => {
  const { habits } = await import('../src/history.js');
  const recent = Array.from({ length: 20 }, (_, i) => withBans(100 - i, ['new']));
  const list = [...recent, ...Array.from({ length: 30 }, (_, i) => withBans(50 - i, ['old']))];
  assert.deepEqual([...habits(list).keys()], ['new']);
});
