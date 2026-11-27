import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCHIVE_LIMIT, archiveGame, trainingRecords } from '../dist/game-archive.js';
import { createGame, pass, play } from '../dist/engine.js';

test('completed games keep training moves, deduplicate on reload and survive unavailable storage', () => {
  const items = new Map();
  let blocked = false;
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem(key) { return items.get(key) ?? null; },
    setItem(key, value) {
      if (blocked) throw new Error('Quota exceeded');
      items.set(key, value);
    },
  } });
  try {
    const state = pass(pass(play(createGame(), 40).state).state).state;
    assert.equal(archiveGame({ id: 'first', state }, 1), true);
    archiveGame({ id: 'first', state }, 1);
    assert.deepEqual(trainingRecords(), [{ id: 'first', size: 9, komi: 7.5, moves: [40, null, null], winner: 1 }]);
    blocked = true;
    assert.equal(archiveGame({ id: 'second', state }, 2), false);
    assert.deepEqual(trainingRecords().map(record => record.id), ['first', 'second']);
    blocked = false;
    for (let i = 0; i < ARCHIVE_LIMIT; i++) archiveGame({ id: 'game-' + i, state }, 1);
    const records = trainingRecords();
    assert.equal(records.length, ARCHIVE_LIMIT);
    assert.equal(records[0].id, 'game-0');
    assert.equal(records.at(-1).id, 'game-' + (ARCHIVE_LIMIT - 1));
    const manual = { id: 'manual', state: play(createGame(), 40).state, finalized: true, endReason: 'manual' };
    archiveGame(manual, 1);
    archiveGame(manual, 2);
    const corrected = trainingRecords().filter(record => record.id === 'manual');
    assert.deepEqual(corrected, [{ id: 'manual', size: 9, komi: 7.5, moves: [40], winner: 2, endReason: 'manual' }]);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});
