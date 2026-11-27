import { writeFile } from 'node:fs/promises';
import * as tf from '@tensorflow/tfjs';
import { createGame, pass, play, score, suggest } from '../dist/engine.js';
import { createPolicy, fitPolicy, prepareExamples, randomSequence, savePolicy } from '../dist/ml/policy.js';

// Generate reproducible supervised demonstrations from the site's practice engine.
// The ply cap limits generation time on 19x19. Both sides pass at the cap.
const games = [];
const originalRandom = Math.random;
try {
  Math.random = randomSequence(20261127);
  for (const size of [9, 13, 19, 9, 13, 19, 9, 9, 13]) {
    let state = createGame(size);
    const level = games.length % 2 ? 'easy' : 'medium';
    while (!state.finished) {
      const index = state.moves.length >= size * size * 1.5 ? null : suggest(state, level).index;
      state = (index === null ? pass(state) : play(state, index)).state;
    }
    games.push({ id: 'base-' + games.length, size, komi: state.komi, moves: state.moves.map(m => m.index), winner: score(state).winner });
  }
} finally { Math.random = originalRandom; }

await tf.setBackend('cpu');
const model = createPolicy(tf);
try {
  const data = prepareExamples(games);
  const info = { source: 'starter', games: data.games, samples: data.samples.length, epochs: 20 };
  await fitPolicy(tf, model, data.samples, { epochs: info.epochs, rate: 0.005, onProgress: ({ epoch, loss }) => console.log('epoch', epoch, 'loss', loss.toFixed(4)) });
  await writeFile(new URL('../dist/ml/starter.json', import.meta.url), JSON.stringify(savePolicy(model, info)) + '\n');
  await writeFile(new URL('../dist/ml/example-games.json', import.meta.url), JSON.stringify(games) + '\n');
  console.log(info);
} finally { model.dispose(); }
