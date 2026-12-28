import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scopeFilter, lowerFirst } from '../src/scope.js';

const free = ['a', 'b', 'c'].map((id) => ({ id }));
const allowed = (f) => free.filter(f.allow).map((b) => b.id);

test('by default our picks are limited to the brawlers I play', () => {
  const f = scopeFilter({ scope: 'auto', mine: new Set(['a', 'c']), us: [], free });
  assert.deepEqual(allowed(f), ['a', 'c']);
  assert.equal(f.active, true);
});

test('once our team has one of my brawlers, the next picks are for teammates: everything is offered', () => {
  const f = scopeFilter({ scope: 'auto', mine: new Set(['a', 'z']), us: ['z'], free });
  assert.deepEqual(allowed(f), ['a', 'b', 'c']);
  assert.equal(f.active, false);
  assert.equal(f.relaxed, true);
});

test('asking for my brawlers keeps the limit even after one of them is picked', () => {
  const f = scopeFilter({ scope: 'mine', mine: new Set(['a', 'z']), us: ['z'], free });
  assert.deepEqual(allowed(f), ['a']);
  assert.equal(f.relaxed, false);
});

test('asking for all brawlers lifts the limit', () => {
  const f = scopeFilter({ scope: 'all', mine: new Set(['a']), us: [], free });
  assert.deepEqual(allowed(f), ['a', 'b', 'c']);
  assert.equal(f.active, false);
});

test('when none of my brawlers is free, everything is offered and the page can say so', () => {
  const f = scopeFilter({ scope: 'auto', mine: new Set(['z']), us: [], free });
  assert.deepEqual(allowed(f), ['a', 'b', 'c']);
  assert.equal(f.fallback, true);
});

test('with an empty list there is no limit and nothing to explain', () => {
  const f = scopeFilter({ scope: 'auto', mine: new Set(), us: [], free });
  assert.deepEqual(allowed(f), ['a', 'b', 'c']);
  assert.deepEqual([f.active, f.fallback, f.relaxed], [false, false, false]);
});

test('lowerFirst lowers a sentence start but never a brawler name', () => {
  const names = ['Bea', 'Thunder Frogs'];
  assert.equal(lowerFirst('Reçoit les soins de Poco', names), 'reçoit les soins de Poco');
  assert.equal(lowerFirst('Thunder Frogs peut te sauter dessus', names), 'Thunder Frogs peut te sauter dessus');
  assert.equal(lowerFirst('Bea tire de plus loin', names), 'Bea tire de plus loin');
  assert.equal(lowerFirst('Beaucoup de murs', names), 'beaucoup de murs');
});
