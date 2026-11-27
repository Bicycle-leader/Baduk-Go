import { createGame, groupAt, legalMoves, pass, play } from '../engine.js';

const FEATURES = 21;
const HIDDEN_UNITS = 24;
const OPTIONS = 10;
const BATCH = 24;
const MAX_POSITIONS = 64;

export function randomSequence(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function shuffle(values, random) {
  for (let end = values.length - 1; end > 0; end--) {
    const other = Math.floor(random() * (end + 1));
    [values[end], values[other]] = [values[other], values[end]];
  }
  return values;
}

const boards = new Map();
function neighbors(size) {
  if (!boards.has(size)) {
    boards.set(size, Array.from({ length: size * size }, (_, i) => {
      const row = Math.floor(i / size), col = i % size, points = [];
      if (row) points.push(i - size);
      if (row < size - 1) points.push(i + size);
      if (col) points.push(i - 1);
      if (col < size - 1) points.push(i + 1);
      return points;
    }));
  }
  return boards.get(size);
}

// The same point scorer works on all three board sizes. Shared, rotation-invariant
// features describe the adjacent chains, distances, opening lines and game phase.
function encodePosition(state) {
  const { size, board, turn } = state;
  const near = neighbors(size);
  const chains = Array(board.length);
  const distances = [null, new Uint8Array(board.length).fill(5), new Uint8Array(board.length).fill(5)];
  const queues = [null, [], []];
  let stones = 0;
  for (let i = 0; i < board.length; i++) {
    if (!board[i]) continue;
    stones++;
    queues[board[i]].push(i);
    distances[board[i]][i] = 0;
    if (chains[i]) continue;
    const chain = groupAt(board, size, i);
    for (const p of chain.stones) chains[p] = chain;
  }
  for (const color of [1, 2]) {
    const queue = queues[color], distance = distances[color];
    for (let head = 0; head < queue.length; head++) {
      const point = queue[head], nextDistance = distance[point] + 1;
      if (nextDistance >= 5) continue;
      for (const adj of near[point]) {
        if (distance[adj] <= nextDistance) continue;
        distance[adj] = nextDistance;
        queue.push(adj);
      }
    }
  }
  return index => {
    const v = new Float32Array(FEATURES);
    v[0] = Math.min(1, state.moves.length / (2 * board.length));
    v[1] = stones / board.length;
    v[2] = state.passes > 0 ? 1 : 0;
    if (index === null) { v[3] = 1; return v; }
    const row = Math.floor(index / size), col = index % size;
    const y = Math.min(row, size - 1 - row), x = Math.min(col, size - 1 - col);
    v[4] = Math.min(4, Math.min(x, y)) / 4;
    v[5] = Math.min(5, Math.max(x, y)) / 5;
    v[6] = Math.min(6, Math.abs(x - (size === 9 ? 2 : 3)) + Math.abs(y - (size === 9 ? 2 : 3))) / 6;
    v[7] = distances[turn][index] / 5;
    v[8] = distances[3 - turn][index] / 5;
    const adjacent = near[index];
    const seen = new Set();
    for (const p of adjacent) {
      const color = board[p];
      if (!color) { v[9] += 0.25; continue; }
      const own = color === turn;
      v[own ? 10 : 11] += 0.25;
      const chain = chains[p];
      if (seen.has(chain)) continue;
      seen.add(chain);
      v[own ? 12 : 13] += 0.25;
      const libs = chain.liberties.length;
      if (libs === 1) v[own ? 14 : 15] += chain.stones.length;
      if (libs === 2) v[own ? 16 : 17] += chain.stones.length;
      if (own && libs > 2) v[18] = 1;
    }
    for (let k = 14; k <= 17; k++) v[k] = Math.log1p(Math.min(12, v[k])) / Math.log(13);
    v[19] = adjacent.every(p => board[p] === turn) ? 1 : 0;
    v[20] = v[9] <= 0.25 && !v[15] && !v[18] ? 1 : 0;
    return v;
  };
}

export function isPolicySnapshot(snapshot) {
  const lengths = [FEATURES * HIDDEN_UNITS, HIDDEN_UNITS, HIDDEN_UNITS];
  return snapshot?.format === 1 && ['starter', 'personal'].includes(snapshot.info?.source) &&
    ['samples', 'games', 'epochs'].every(key => Number.isInteger(snapshot.info[key]) && snapshot.info[key] > 0) &&
    Array.isArray(snapshot.weights) && snapshot.weights.length === lengths.length &&
    lengths.every((length, i) => Array.isArray(snapshot.weights[i]) &&
      snapshot.weights[i].length === length && snapshot.weights[i].every(Number.isFinite));
}

export function createPolicy(tf, snapshot) {
  if (snapshot && !isPolicySnapshot(snapshot)) throw new Error('모델의 학습 가중치를 읽을 수 없습니다.');
  const model = tf.sequential();
  model.add(tf.layers.dense({ inputShape: [FEATURES], units: HIDDEN_UNITS, activation: 'relu', kernelInitializer: tf.initializers.glorotUniform({ seed: 712 }) }));
  model.add(tf.layers.dense({ units: 1, useBias: false, kernelInitializer: tf.initializers.glorotUniform({ seed: 318 }) }));
  if (snapshot) {
    try {
      tf.tidy(() => {
        model.setWeights(snapshot.weights.map((values, i) => tf.tensor(values, model.weights[i].shape)));
      });
    } catch (error) { model.dispose(); throw error; }
  }
  return model;
}

export function savePolicy(model, info) {
  return { format: 1, info, weights: model.getWeights().map(w => Array.from(w.dataSync())) };
}

export async function rankMoves(tf, model, state, limit) {
  if (state.finished) return [];
  const indices = [...legalMoves(state), null];
  const encode = encodePosition(state);
  const logits = tf.tidy(() => {
    const features = tf.tensor2d(indices.map(encode), [indices.length, FEATURES]);
    return tf.softmax(model.predict(features).reshape([indices.length]));
  });
  try {
    const probabilities = await logits.data();
    return indices.map((index, i) => ({ index, probability: probabilities[i] }))
      .sort((a, b) => b.probability - a.probability).slice(0, limit);
  } finally { logits.dispose(); }
}

function example(state, target, random) {
  const legal = legalMoves(state);
  const others = shuffle(legal.filter(i => i !== target), random).slice(0, OPTIONS - (target === null ? 1 : 2));
  if (target !== null) others.push(null);
  const encode = encodePosition(state);
  const options = [target, ...others].map(encode);
  const size = options.length;
  while (options.length < OPTIONS) options.push(new Float32Array(FEATURES));
  return { features: options, size };
}

// Replay every move against the game rules before accepting any training rows.
// Sample throughout each game, including its last recorded move, to bound mobile memory.
export function prepareExamples(records, seed = 413) {
  const random = randomSequence(seed);
  const samples = [], seen = new Set();
  let games = 0;
  for (const record of records) {
    if (!record || ![9, 13, 19].includes(record.size) || !Array.isArray(record.moves) ||
        !record.moves.length ||
        !Number.isFinite(record.komi ?? 7.5)) continue;
    const key = JSON.stringify([record.size, record.komi ?? 7.5, record.moves]);
    if (seen.has(key)) continue;
    const count = Math.min(MAX_POSITIONS, record.moves.length);
    const positions = new Set(Array.from({ length: count }, (_, k) =>
      Math.round(k * (record.moves.length - 1) / Math.max(1, count - 1))));
    const selected = [];
    let state = createGame(record.size, record.komi ?? 7.5);
    for (const [ply, index] of record.moves.entries()) {
      const next = index === null ? pass(state) : play(state, index);
      if (!next.ok) { selected.length = 0; break; }
      if (positions.has(ply)) selected.push({ state, index });
      state = next.state;
    }
    const endedWithoutPasses = record.endReason === 'manual' || record.endReason === 'settled';
    if (!selected.length || (!state.finished && !endedWithoutPasses)) continue;
    for (const { state: before, index } of selected) samples.push(example(before, index, random));
    games++; seen.add(key);
  }
  return { samples, games };
}

export async function fitPolicy(tf, model, samples, { epochs, rate, onProgress }) {
  if (!samples.length) throw new Error('끝까지 진행한 대국 기보가 필요합니다.');
  const optimizer = tf.train.adam(rate);
  const random = randomSequence(1417);
  const variables = model.trainableWeights.map(w => w.val);
  try {
    for (let epoch = 1; epoch <= epochs; epoch++) {
      const order = shuffle([...samples], random);
      let total = 0;
      for (let offset = 0; offset < order.length; offset += BATCH) {
        const batch = order.slice(offset, offset + BATCH);
        const count = batch.length;
        const loss = tf.tidy(() => {
          const x = tf.tensor2d(batch.flatMap(s => s.features), [count * OPTIONS, FEATURES]);
          const mask = tf.tensor2d(batch.map(s => Array.from({ length: OPTIONS }, (_, j) => j < s.size ? 0 : -1e8)));
          return optimizer.minimize(() => {
            const logits = model.apply(x).reshape([count, OPTIONS]).add(mask);
            // The recorded move occupies column zero in every candidate set.
            return tf.logSoftmax(logits, 1).slice([0, 0], [count, 1]).mean().neg();
          }, true, variables);
        });
        try { total += (await loss.data())[0] * count; }
        finally { loss.dispose(); }
      }
      onProgress?.({ epoch, epochs, loss: total / samples.length });
    }
  } finally { optimizer.dispose(); }
}
