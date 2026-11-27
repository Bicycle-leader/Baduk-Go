import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as tf from '@tensorflow/tfjs';
import { createGame, fromPosition, pass, play } from '../dist/engine.js';
import { createPolicy, fitPolicy, prepareExamples, rankMoves, savePolicy } from '../dist/ml/policy.js';

const starter = JSON.parse(await readFile(new URL('../dist/ml/starter.json', import.meta.url)));
const games = JSON.parse(await readFile(new URL('../dist/ml/example-games.json', import.meta.url)));
await tf.setBackend('cpu');

test('the shipped policy predicts normalized legal moves on all supported board sizes', async () => {
  const model = createPolicy(tf, starter);
  try {
    for (const size of [9, 13, 19]) {
      const state = play(createGame(size), 0).state;
      const moves = await rankMoves(tf, model, state, Infinity);
      assert.equal(moves.length, size * size);
      assert.ok(moves.every(({ index }) => index === null || play(state, index).ok));
      assert.ok(Math.abs(1 - moves.reduce((sum, m) => sum + m.probability, 0)) < 1e-5);
    }
    const board = Array(81).fill(0);
    for (const p of [1, 9]) board[p] = 2;
    const suicide = fromPosition(9, board);
    assert.equal((await rankMoves(tf, model, suicide, Infinity)).some(m => m.index === 0), false);
    assert.deepEqual(await rankMoves(tf, model, pass(pass(suicide).state).state, 3), []);
  } finally { model.dispose(); }
});

test('local learning replays completed valid games and saved weights reproduce its predictions', async () => {
  const record = { size: 9, moves: [1, 2, null, null] };
  const { samples, games: count } = prepareExamples([record, record, { size: 9, moves: [1, 1, null, null] }, {size: 9, moves: [1]}]);
  assert.equal(count, 1);
  assert.equal(samples.length, 4);
  const model = createPolicy(tf, starter);
  const info = { source: 'personal', games: count, samples: samples.length, epochs: 2 };
  const progress = [];
  let reloaded;
  try {
    await fitPolicy(tf, model, samples, { epochs: 2, rate: 0.002, onProgress: update => progress.push(update) });
    assert.deepEqual(progress.map(item => item.epoch), [1, 2]);
    assert.ok(progress.every(item => Number.isFinite(item.loss)));
    const after = savePolicy(model, info);
    assert.notDeepEqual(after.weights, starter.weights);
    reloaded = createPolicy(tf, JSON.parse(JSON.stringify(after)));
    assert.deepEqual(await rankMoves(tf, model, createGame(), 4), await rankMoves(tf, reloaded, createGame(), 4));
  } finally { model.dispose(); reloaded?.dispose(); }
});

test('bundled demonstrations match the claimed training sample count', () => {
  const data = prepareExamples(games);
  assert.equal(data.games, starter.info.games);
  assert.equal(data.samples.length, starter.info.samples);
});

test('training uses actual moves from confirmed scores, including games that ended without passes', () => {
  const records = [
    { size: 9, moves: [0, 10], endReason: 'manual' },
    { size: 9, moves: [1, 11, 21], endReason: 'settled' },
    { size: 9, moves: [2], endReason: 'playing' },
    { size: 9, moves: [3, 3], endReason: 'manual' },
    { size: 9, moves: [], endReason: 'manual' },
  ];
  const { games, samples } = prepareExamples(records);
  assert.equal(games, 2);
  assert.equal(samples.length, 5);
  assert.ok(samples.every(sample => sample.features[0][3] === 0));
});
