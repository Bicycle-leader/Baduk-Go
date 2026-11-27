import test from 'node:test';
import assert from 'node:assert/strict';
import { getRankProgress } from '../dist/rank-class.js';

test('rank progress counts exact grades and remembers the last known state while storage is unavailable', () => {
  const prefix = 'dolmaru.rank.completed.v1.';
  const entries = new Map([[30, '1'], [23, '1'], [28, 'false'], [0, '1'], [31, '1']].map(([rank, value]) => [prefix + rank, value]));
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let denied = false;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem(key) { if (denied) throw new Error('Access denied'); return entries.get(key) ?? null; },
  } });
  try {
    const expected = { completed: [30, 23], count: 2, total: 30, nextRank: 29 };
    assert.deepEqual(getRankProgress(), expected);
    denied = true;
    assert.deepEqual(getRankProgress(), expected);
    denied = false;
    entries.clear();
    assert.deepEqual(getRankProgress(), { completed: [], count: 0, total: 30, nextRank: 30 });
    for (let rank = 1; rank <= 30; rank++) entries.set(prefix + rank, '1');
    const all = getRankProgress();
    assert.equal(all.count, 30);
    assert.equal(all.nextRank, null);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});
