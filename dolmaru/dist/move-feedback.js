import {coordinate, groupAt, pass, play} from './engine.js';

// Scan each chain once. The only points that can capture immediately are
// the last liberties of opposing chains, possibly shared by several chains.
function inspect(state) {
  const byStone = Array(state.board.length);
  const threats = [new Map(), new Map(), new Map()];
  for (let point = 0; point < state.board.length; point++) {
    const color = state.board[point];
    if (!color || byStone[point]) continue;
    const group = groupAt(state.board, state.size, point);
    for (const stone of group.stones) byStone[stone] = group;
    if (group.liberties.length !== 1) continue;
    const last = group.liberties[0];
    const target = threats[color].get(last) || {point: last, count: 0, groups: []};
    target.count += group.stones.length;
    target.groups.push(group);
    threats[color].set(last, target);
  }
  return {byStone, atari: threats.map(map => [...map.values()].sort((a, b) => b.count - a.count))};
}

function reader() {
  const positions = new WeakMap();
  const variations = new WeakMap();
  let budget = 80;
  return {
    info(state) {
      if (!positions.has(state)) positions.set(state, inspect(state));
      return positions.get(state);
    },
    play(state, point) {
      if (!variations.has(state)) variations.set(state, new Map());
      const children = variations.get(state);
      if (!children.has(point)) {
        if (--budget < 0) return null;
        const result = point === null ? pass(state) : play(state, point);
        children.set(point, result.ok ? result.state : null);
      }
      return children.get(point);
    },
    exhausted() { return budget < 0; },
  };
}

function largestCapture(state, read) {
  for (const target of read.info(state).atari[3 - state.turn]) {
    if (read.play(state, target.point)) return target.count;
  }
  return 0;
}

function recapturableStone(state, read) {
  const last = state.moves.at(-1);
  if (!last?.captured) return false;
  return read.info(state).byStone[last.index].liberties.length === 1;
}

function alternativeResult(before, point, read) {
  const after = read.play(before, point);
  if (!after) return null;
  const chain = read.info(after).byStone[point];
  if (chain.liberties.length < 2) return null;
  // Give the alternative no credit for recapturing after the strongest reply.
  const taken = after.moves.at(-1).captured;
  return {point, after, taken, margin: taken - largestCapture(after, read)};
}

function defense(before, chosen, target, reply, read) {
  const oldInfo = read.info(before);
  const enemy = 3 - before.turn;
  const captured = reply.moves.at(-1).captured;
  const counter = largestCapture(reply, read);
  const actualMargin = chosen.moves.at(-1).captured - captured + counter;
  const groups = target.groups.slice().sort((a, b) => b.stones.length - a.stones.length);
  for (const group of groups) {
    const original = group.stones.filter(point => before.board[point] === before.turn);
    // A newly thrown-in single stone may be a sacrifice. Without an existing
    // chain to rescue, avoid classifying the move as a missed defense.
    if (!original.length) continue;
    const options = new Set([target.point]);
    const originalGroups = new Set(original.map(point => oldInfo.byStone[point]));
    for (const chain of originalGroups) {
      for (const liberty of chain.liberties) options.add(liberty);
    }
    for (const attack of oldInfo.atari[enemy]) options.add(attack.point);
    let best = null;
    for (const point of options) {
      if (point === chosen.moves.at(-1).index) continue;
      const alt = alternativeResult(before, point, read);
      if (!alt || alt.margin <= actualMargin || (best && alt.margin <= best.margin)) continue;
      const saved = read.info(alt.after).byStone;
      if (original.every(stone => saved[stone]?.liberties.length >= 2)) best = alt;
    }
    if (best) return {alternative: best.point, saved: original.length,
      delta: best.margin - actualMargin, stone: original[0], taken: captured};
  }
  return null;
}

function escapeReply(chosen, anchor, read) {
  const info = read.info(chosen);
  const endangered = info.byStone[anchor];
  if (!endangered || endangered.liberties.length !== 1) return null;
  const counters = info.atari[3 - chosen.turn].map(target => target.point);
  let best = null;
  for (const point of new Set([...endangered.liberties, ...counters])) {
    const response = read.play(chosen, point);
    if (!response || recapturableStone(response, read)) continue;
    const surviving = read.info(response).byStone[anchor];
    if (!surviving || surviving.liberties.length < 2) continue;
    // Conservatively include the original player's strongest immediate counter
    // anywhere on the board, including a snapback or a separate double threat.
    const margin = chosen.moves.at(-1).captured - response.moves.at(-1).captured + largestCapture(response, read);
    if (!best || margin < best.margin) best = {point, margin};
  }
  return best;
}

// A bounded local reading exercise, not a score estimator. Compare the stone
// exchange only when a legal opponent reply and a better finite line are known.
export function assessMove(before, index) {
  if (before.finished) return null;
  const read = reader();
  const chosen = read.play(before, index);
  if (!chosen || chosen.finished || recapturableStone(before, read) || recapturableStone(chosen, read)) return null;
  if (index !== null) {
    const liberties = read.info(chosen).byStone[index].liberties;
    if (liberties.length === 1) {
      const take = read.play(chosen, liberties[0]);
      if (take && recapturableStone(take, read)) return null;
    }
  }
  const player = before.turn === 1 ? '흑' : '백';
  const enemy = before.turn === 1 ? '백' : '흑';
  const name = point => coordinate(point, before.size);
  const played = index === null ? '한 수 쉬면' : `${player}이 ${name(index)}에 두면`;
  let rescue = null;
  for (const target of read.info(chosen).atari[before.turn]) {
    if (read.exhausted()) return null;
    const response = read.play(chosen, target.point);
    if (!response || recapturableStone(response, read)) continue;
    const better = defense(before, chosen, target, response, read);
    if (!better) continue;
    if (!rescue || better.delta > rescue.delta || (better.delta === rescue.delta && better.saved > rescue.saved)) {
      rescue = {...better, reply: target.point};
    }
  }
  if (read.exhausted()) return null;
  if (rescue) return {
    kind: 'rescue', title: '단수에 놓인 돌을 지킬 수 있어요',
    alternative: rescue.alternative, reply: rescue.reply,
    message: `${played} ${enemy}이 ${name(rescue.reply)}에서 ${player}돌 ${rescue.taken}점을 바로 따낼 수 있어요. 대신 ${name(rescue.alternative)}에 두면 ${name(rescue.stone)}의 돌에 활로가 둘 이상 남아 다음 한 수에 잡히지 않아요.`,
  };

  let missed = null;
  for (const target of read.info(before).atari[3 - before.turn]) {
    if (read.exhausted()) return null;
    if (target.point === index || !target.groups.some(group => chosen.board[group.stones[0]] === 3 - before.turn)) continue;
    const alt = alternativeResult(before, target.point, read);
    if (!alt) continue;
    for (const group of target.groups) {
      const anchor = group.stones[0];
      if (chosen.board[anchor] !== 3 - before.turn) continue;
      const escape = escapeReply(chosen, anchor, read);
      if (!escape || alt.margin <= escape.margin) continue;
      const delta = alt.margin - escape.margin;
      if (!missed || delta > missed.delta) missed = {delta, taken: alt.taken, anchor, alternative: alt.point, reply: escape.point};
    }
  }
  if (!missed || read.exhausted()) return null;
  return {kind: 'capture', title: '단수인 상대 돌을 따낼 기회예요',
    alternative: missed.alternative, reply: missed.reply,
    message: `${name(missed.alternative)}에 두면 ${enemy}돌 ${missed.taken}점을 바로 따낼 수 있어요. ${played} ${enemy}이 ${name(missed.reply)}에 응수해 ${name(missed.anchor)} 돌무리의 활로를 둘 이상으로 늘릴 수 있어요.`,
  };
}
