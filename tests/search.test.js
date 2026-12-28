import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterByName } from '../src/search.js';
import { BRAWLERS } from '../src/data/brawlers.js';

const find = (q) => filterByName(BRAWLERS, q).map((b) => b.name);

test('an empty query keeps everyone', () => {
  assert.equal(find('').length, BRAWLERS.length);
  assert.equal(find('   ').length, BRAWLERS.length);
});

test('search ignores case, accents, spaces and punctuation', () => {
  assert.deepEqual(find('8bit'), ['8-Bit']);
  assert.deepEqual(find('8 bit'), ['8-Bit']);
  assert.deepEqual(find('mrp'), ['Mr. P']);
  assert.deepEqual(find('mr p'), ['Mr. P']);
  assert.deepEqual(find('jae yong'), ['Jae-Yong']);
  assert.deepEqual(find('elprimo'), ['El Primo']);
  assert.deepEqual(find('EL PRI'), ['El Primo']);
  assert.deepEqual(find('larry&'), ['Larry & Lawrie']);
  assert.equal(find('rt')[0], 'R-T');
});

test('names that start with the query come before names that only contain it', () => {
  assert.deepEqual(find('bo'), ['Bo', 'Bonnie', 'Bolt']);
  const co = find('co');
  assert.ok(co.includes('Mico') && co.includes('Cosmo'));
  assert.ok(co.indexOf('Cosmo') < co.indexOf('Mico'), co.join(', '));
});

test('a query that matches nobody returns an empty list', () => {
  assert.deepEqual(find('zzzz'), []);
});
