const neighborTables = new Map();
const columns = 'ABCDEFGHJKLMNOPQRST';

function neighbors(size) {
  if (neighborTables.has(size)) return neighborTables.get(size);
  const table = Array.from({ length: size * size }, (_, point) => {
    const row = Math.floor(point / size);
    const col = point % size;
    const adjacent = [];
    if (row > 0) adjacent.push(point - size);
    if (row + 1 < size) adjacent.push(point + size);
    if (col > 0) adjacent.push(point - 1);
    if (col + 1 < size) adjacent.push(point + 1);
    return adjacent;
  });
  neighborTables.set(size, table);
  return table;
}

export function coordinate(index, size) {
  if (!Number.isInteger(index) || index < 0 || index >= size * size) return '';
  return columns[index % size] + (size - Math.floor(index / size));
}

export function fromPosition(size, board, turn = 1, komi = 7.5) {
  if (!Number.isInteger(size) || size < 2 || size > 19 ||
      !Array.isArray(board) || board.length !== size * size ||
      !board.every(stone => [0, 1, 2].includes(stone)) ||
      ![1, 2].includes(turn) || !Number.isFinite(komi)) {
    throw new RangeError('바둑판 설정을 확인해 주세요.');
  }
  return {
    size, komi, board: board.slice(), turn, captures: { 1: 0, 2: 0 },
    moves: [], history: [board.join('')], passes: 0, finished: false,
  };
}

export function createGame(size = 9, komi = 7.5) {
  return fromPosition(size, Array(size * size).fill(0), 1, komi);
}

export function groupAt(board, size, index) {
  const color = board[index];
  if (!color) return { stones: [], liberties: [] };
  const adjacent = neighbors(size);
  const seen = new Set([index]);
  const liberties = new Set();
  const stones = [index];
  for (let i = 0; i < stones.length; i++) {
    for (const next of adjacent[stones[i]]) {
      if (!board[next]) liberties.add(next);
      if (board[next] === color && !seen.has(next)) {
        seen.add(next);
        stones.push(next);
      }
    }
  }
  return { stones, liberties: [...liberties] };
}

function groupsOnBoard(board, size) {
  const groups = Array(board.length);
  for (let i = 0; i < board.length; i++) {
    if (!board[i] || groups[i]) continue;
    const group = groupAt(board, size, i);
    group.color = board[i];
    for (const stone of group.stones) groups[stone] = group;
  }
  return groups;
}

function tryPlacement(state, index, groups, past) {
  const nearby = new Set(neighbors(state.size)[index].map(next => groups[next]));
  nearby.delete(undefined);
  const board = state.board.slice();
  board[index] = state.turn;
  let captured = 0;
  for (const group of nearby) {
    if (group.color === state.turn || group.liberties.length !== 1) continue;
    for (const stone of group.stones) board[stone] = 0;
    captured += group.stones.length;
  }
  const chain = groupAt(board, state.size, index);
  if (!chain.liberties.length) return { ok: false, reason: '착수 금지점이에요. 내 돌의 활로가 하나 이상 남아야 해요.' };
  const key = board.join('');
  if (past.has(key)) return { ok: false, reason: '패 규칙에 따라 이전과 같은 판 모양을 만들 수 없어요.' };
  return { ok: true, board, chain, captured, key, nearby };
}

function advance(state, index, board, key, captured) {
  const passes = index === null ? state.passes + 1 : 0;
  const captures = { ...state.captures, [state.turn]: state.captures[state.turn] + captured };
  return {
    ...state, board, captures, passes, finished: passes === 2, turn: 3 - state.turn,
    moves: [...state.moves, { index, color: state.turn, captured }],
    history: [...state.history, key],
  };
}

export function play(state, index) {
  if (state.finished) return { ok: false, reason: '대국이 끝났어요.' };
  if (!Number.isInteger(index) || index < 0 || index >= state.board.length) {
    return { ok: false, reason: '바둑판 위의 교차점을 골라 주세요.' };
  }
  if (state.board[index]) return { ok: false, reason: '이미 돌이 놓인 자리예요.' };
  const move = tryPlacement(state, index, groupsOnBoard(state.board, state.size), new Set(state.history));
  if (!move.ok) return move;
  return { ok: true, state: advance(state, index, move.board, move.key, move.captured) };
}

export function legalMoves(state) {
  if (state.finished) return [];
  const groups = groupsOnBoard(state.board, state.size);
  const past = new Set(state.history);
  const legal = [];
  for (let point = 0; point < state.board.length; point++) {
    if (!state.board[point] && tryPlacement(state, point, groups, past).ok) legal.push(point);
  }
  return legal;
}

export function pass(state) {
  if (state.finished) return { ok: false, reason: '대국이 끝났어요.' };
  return { ok: true, state: advance(state, null, state.board, state.board.join(''), 0) };
}

export function undo(state, count = 1) {
  if (!Number.isInteger(count) || count < 1 || !state.moves.length) return state;
  const keep = Math.max(0, state.moves.length - count);
  const moves = state.moves.slice(0, keep);
  const history = state.history.slice(0, keep + 1);
  const captures = { ...state.captures };
  for (const move of state.moves.slice(keep)) captures[move.color] -= move.captured;
  let passes = 0;
  for (let i = keep - 1; i >= 0 && moves[i].index === null; i--) passes++;
  return {
    ...state, moves, captures, history, passes, finished: passes >= 2,
    turn: state.moves[keep].color, board: Array.from(history[keep], Number),
  };
}

function emptyRegions(board, size) {
  const adjacent = neighbors(size);
  const seen = new Set();
  const regions = [];
  for (let i = 0; i < board.length; i++) {
    if (board[i] || seen.has(i)) continue;
    const points = [i];
    const colors = new Set();
    seen.add(i);
    for (let j = 0; j < points.length; j++) {
      for (const next of adjacent[points[j]]) {
        if (board[next]) colors.add(board[next]);
        else if (!seen.has(next)) {
          seen.add(next);
          points.push(next);
        }
      }
    }
    regions.push({ points, owner: colors.size === 1 ? [...colors][0] : 0 });
  }
  return regions;
}

export function score(state, dead = []) {
  const board = state.board.slice();
  for (const index of dead) {
    if (!board[index]) continue;
    for (const stone of groupAt(board, state.size, index).stones) board[stone] = 0;
  }
  const area = [0, 0, 0];
  const stones = [0, 0, 0];
  const territory = Array(board.length).fill(0);
  for (const color of board) stones[color]++;
  for (const { points, owner } of emptyRegions(board, state.size)) {
    area[owner] += points.length;
    for (const index of points) territory[index] = owner;
  }
  const black = stones[1] + area[1];
  const white = stones[2] + area[2] + state.komi;
  return {
    black, white, winner: black === white ? 0 : black > white ? 1 : 2,
    margin: Math.abs(black - white), territory, blackTerritory: area[1], whiteTerritory: area[2],
    blackStones: stones[1], whiteStones: stones[2], komi: state.komi,
  };
}

// Benson's full set of chains is already a fixed point if each chain has
// two different regions vital to it. A region is vital when every point
// is a liberty of that chain. If even one chain fails, leave life and death
// to the players instead of trying to adjudicate it.
function closedLivingPosition(state) {
  const { board, size } = state;
  const regions = emptyRegions(board, size);
  if (!regions.length || regions.some(region => !region.owner)) return null;
  const groups = groupsOnBoard(board, size);
  const adjacent = neighbors(size);
  const eyes = new Map();
  let invasionPossible = false;
  for (const {points} of regions) {
    let vitalTo = null;
    let interiorPoints = 0;
    for (const point of points) {
      const atPoint = new Set(adjacent[point].map(next => groups[next]).filter(Boolean));
      if (!atPoint.size) interiorPoints++;
      if (vitalTo === null) vitalTo = atPoint;
      else for (const chain of vitalTo) if (!atPoint.has(chain)) vitalTo.delete(chain);
    }
    for (const chain of vitalTo) eyes.set(chain, (eyes.get(chain) || 0) + 1);
    // An invading group cannot make an eye next to an unconditionally living
    // enemy stone. With at most one interior point it cannot make two eyes.
    if (interiorPoints > 1) invasionPossible = true;
  }
  const chains = new Set(groups.filter(Boolean));
  for (const chain of chains) if ((eyes.get(chain) || 0) < 2) return null;
  return { invasionPossible };
}

export function isSettledPosition(state) {
  if (state.finished) return false;
  const closed = closedLivingPosition(state);
  return closed !== null && !closed.invasionPossible;
}

export function shouldAcceptEndgamePass(state) {
  if (state.finished || state.passes !== 1) return false;
  const closed = closedLivingPosition(state);
  if (!closed) return false;
  if (!closed.invasionPossible) return true;
  // An offered pass locks in the area result if accepted. With no disputed
  // borders or dead stones a player already winning need not try an invasion.
  const { winner } = score(state);
  return winner === 0 || winner === state.turn;
}

function distanceFromColor(board, size, color) {
  const distance = Array(board.length).fill(size * 2);
  const queue = [];
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== color) continue;
    queue.push(i);
    distance[i] = 0;
  }
  const adjacent = neighbors(size);
  for (let i = 0; i < queue.length; i++) {
    const point = queue[i];
    for (const next of adjacent[point]) {
      if (distance[next] <= distance[point] + 1) continue;
      distance[next] = distance[point] + 1;
      queue.push(next);
    }
  }
  return distance;
}

function evaluateMove(state, index, move, ownDistance, theirDistance, settled) {
  const { size, turn } = state;
  const { chain, captured, nearby } = move;
  const liberties = chain.liberties.length;
  let saved = 0, pressured = 0, defended = 0, joined = 0;
  for (const group of nearby) {
    if (group.color === turn) {
      joined++;
      if (liberties >= 2 && group.liberties.length === 1) saved += group.stones.length;
      if (liberties >= 3 && group.liberties.length === 2) defended++;
    } else if (group.liberties.length === 2) {
      // Taking a neighboring chain does not add liberties to an enemy chain.
      pressured += group.stones.length;
    }
  }
  const r = Math.floor(index / size), c = index % size;
  const rowLine = Math.min(r, size - 1 - r), colLine = Math.min(c, size - 1 - c);
  const edge = Math.min(rowLine, colLine);
  const own = ownDistance[index], their = theirDistance[index];
  const openingLine = size >= 13 ? 3 : 2;
  const early = state.moves.length < size * 1.25;
  const candidate = { index, move, saved, value: 0, reason: '빈 곳으로 뻗어 활동할 공간을 넓혀 보세요.' };
  let value = Math.min(liberties, 5) * 0.42;
  if (early) {
    value += 6 - Math.abs(rowLine - openingLine) - Math.abs(colLine - openingLine);
    value += Math.min(own, 5) * 0.7 + Math.min(their, 4) * 0.3;
    if (edge >= 2) candidate.reason = '귀 근처에 거점을 마련하면 두 변을 활용해 집을 짓기 쉬워요.';
  } else {
    value += Math.max(0, 4 - Math.abs(own - 2)) + Math.max(0, 4 - Math.abs(their - 2));
    if (their < 3 && own < 4) candidate.reason = '양쪽 돌이 만나는 경계예요. 내 돌의 활동 범위를 넓혀 보세요.';
  }
  if (edge === 0) value -= early ? 7 : 3;
  if (edge === 1 && early) value -= 2.5;
  value += Math.min(pressured, 7) * 1.2 + (pressured ? 6 : 0);
  value += defended * 3 + (joined > 1 ? 3 : 0);
  value += saved ? 14 + Math.min(saved, 16) * 5 : 0;
  value += captured ? 18 + Math.min(captured, 20) * 5 : 0;
  if (liberties === 1) value -= 14 + chain.stones.length * 4;
  // Safe territory and eyes usually have less value than the open boundary.
  if (settled && !captured && !saved) value -= 22;
  if (own < 2 && their > 3) value -= 4;
  if (joined > 1) candidate.reason = '떨어진 돌을 이어서 한 덩어리로 만들면 활로를 함께 쓸 수 있어요.';
  if (pressured) candidate.reason = '상대 돌의 활로를 하나로 줄여 다음 수에 따낼 수 있도록 단수해 보세요.';
  if (saved) candidate.reason = '단수에 몰린 내 돌의 활로를 늘려 잡힐 위험을 줄여 보세요.';
  if (captured) candidate.reason = '상대 돌의 마지막 활로를 막으면 돌 ' + captured + '점을 따낼 수 있어요.';
  candidate.value = value;
  return candidate;
}

function candidates(state, randomness) {
  const { board, size, turn } = state;
  const groups = groupsOnBoard(board, size);
  const past = new Set(state.history);
  const own = distanceFromColor(board, size, turn);
  const theirs = distanceFromColor(board, size, 3 - turn);
  const settled = new Set();
  for (const region of emptyRegions(board, size)) {
    if (region.owner && region.points.length < board.length / 3) {
      for (const point of region.points) settled.add(point);
    }
  }
  const choices = [];
  for (let index = 0; index < board.length; index++) {
    if (board[index]) continue;
    const move = tryPlacement(state, index, groups, past);
    if (!move.ok) continue;
    const choice = evaluateMove(state, index, move, own, theirs, settled.has(index));
    choice.value += Math.random() * randomness;
    choices.push(choice);
  }
  return choices.sort((a, b) => b.value - a.value);
}

export function suggest(state, difficulty = 'medium') {
  if (state.finished) return { index: null, reason: '두 번 연속 한 수 쉼으로 대국이 끝났어요.' };
  if (isSettledPosition(state) || shouldAcceptEndgamePass(state)) {
    return { index: null, reason: '양쪽 돌의 생사와 집의 경계가 정해져 한 수 쉬어도 됩니다.' };
  }
  const variation = difficulty === 'easy' ? 12 : difficulty === 'hard' ? 0.45 : 2;
  let choices = candidates(state, variation);
  const passing = { index: null, reason: '한 수 쉬고 양쪽 돌의 생사와 집을 확인해 보세요.' };
  // When the other player proposes counting, only force urgent local play.
  if (state.passes) choices = choices.filter(choice => choice.move.captured || choice.saved);
  if (!choices.length) return passing;
  let best = choices[0];
  if (difficulty === 'hard') {
    // Read one reply to the strongest candidate moves to avoid obvious snapbacks and counterattacks.
    const shortlist = choices.slice(0, 5);
    for (const choice of shortlist) {
      const { board, key, captured } = choice.move;
      const next = advance(state, choice.index, board, key, captured);
      const reply = candidates(next, 0)[0];
      if (reply) choice.value -= 0.65 * Math.max(0, reply.value - 9);
    }
    best = shortlist.reduce((a, b) => a.value >= b.value ? a : b);
  }
  if (best.value < 0 && !best.move.captured && !best.saved) return passing;
  return { index: best.index, reason: best.reason };
}
