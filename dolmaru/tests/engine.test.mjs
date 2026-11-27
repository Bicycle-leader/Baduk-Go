import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, fromPosition, play, pass, undo, groupAt, suggest, score, coordinate, legalMoves, isSettledPosition, shouldAcceptEndgamePass } from '../dist/engine.js';

function position(rows, turn = 1, komi = 7.5) {
  return fromPosition(rows.length, rows.join('').split('').map(Number), turn, komi);
}

function next(state, index) {
  const result = index === null ? pass(state) : play(state, index);
  assert.equal(result.ok, true, result.reason);
  return result.state;
}

test('diagonals are separate and shared liberties are counted once', () => {
  const state = position(['110', '100', '001']);
  assert.deepEqual(groupAt(state.board, 3, 0).stones.sort(), [0, 1, 3]);
  assert.deepEqual(groupAt(state.board, 3, 0).liberties.sort(), [2, 4, 6]);
});

test('ownership switches, occupied and off-board moves do not change the board', () => {
  const initial = createGame(9);
  const placed = next(initial, 1);
  assert.equal(initial.board[1], 0);
  assert.equal(placed.board[1], 1);
  assert.equal(placed.turn, 2);
  for (const point of [1, -1, 81, null, 4.5]) assert.equal(play(placed, point).ok, false);
});

test('one move captures several chains before checking its own liberties', () => {
  const initial = position(['121', '202', '121']);
  const moved = next(initial, 4);
  assert.deepEqual(moved.captures, { 1: 4, 2: 0 });
  assert.deepEqual(moved.board, [1, 0, 1, 0, 1, 0, 1, 0, 1]);
  assert.equal(moved.moves[0].captured, 4);
  assert.deepEqual(undo(moved), initial);
});

test('rejects a move that suffocates its own group', () => {
  const initial = position(['020', '210', '022']);
  assert.equal(play(initial, 5).ok, true); // connects and extends to the corner
  const surrounded = position(['022', '210', '022']);
  assert.equal(play(surrounded, 5).ok, false);
});

test('ko blocks immediate recapture but allows it after an exchange elsewhere', () => {
  const initial = position(['00000', '00120', '01202', '00120', '00000']);
  const captured = next(initial, 13);
  assert.equal(captured.captures[1], 1);
  assert.match(play(captured, 12).reason, /패/);
  const elsewhere = next(next(captured, 0), 24);
  assert.equal(next(elsewhere, 12).captures[2], 1);
});

test('superko checks older positions and passes are exempt', () => {
  const fresh = createGame(9);
  const repeated = next(fresh, 1).history.at(-1);
  const state = { ...fresh, history: [repeated, ...fresh.history] };
  assert.equal(play(state, 1).ok, false);
  assert.ok(!legalMoves(state).includes(1));
  assert.equal(pass(state).ok, true);
});

test('the prediction mask matches playable intersections after a capture and at game end', () => {
  const ko = next(position(['00000', '00120', '01202', '00120', '00000']), 13);
  const expected = ko.board.map((_, index) => index).filter(index => play(ko, index).ok);
  assert.deepEqual(legalMoves(ko), expected);
  assert.deepEqual(legalMoves(next(next(ko, null), null)), []);
});

test('a placement resets passes, completed games reject moves, undo reopens the right turn', () => {
  const first = next(createGame(9), null);
  const placed = next(first, 40);
  assert.equal(placed.passes, 0);
  const penultimate = next(placed, null);
  const finished = next(penultimate, null);
  assert.equal(finished.finished, true);
  assert.equal(play(finished, 0).ok, false);
  assert.equal(pass(finished).ok, false);
  assert.deepEqual(undo(finished), penultimate);
  assert.deepEqual(undo(finished, 3), first);
});

test('area scoring counts stones, single-color regions, neutral points, and komi', () => {
  const state = position(['11022', '01020', '01020', '01020', '11022'], 1, 7.5);
  const result = score(state);
  assert.deepEqual([result.blackStones, result.blackTerritory, result.black], [7, 3, 10]);
  assert.deepEqual([result.whiteStones, result.whiteTerritory, result.white], [7, 3, 17.5]);
  assert.equal(result.territory[2], 0);
  assert.equal(result.winner, 2);
  assert.equal(result.margin, 7.5);
  assert.equal(score(createGame(9, 0)).winner, 0);
});

test('selecting a dead chain removes all its stones for scoring and preserves the game', () => {
  const state = position(['11111', '10001', '10221', '10001', '11111']);
  const result = score(state, [12]);
  assert.deepEqual([result.whiteStones, result.blackTerritory, result.black], [0, 9, 25]);
  assert.equal(state.board[13], 2);
});

test('all board sizes have legal opening recommendations and use customary coordinates', () => {
  for (const size of [9, 13, 19]) {
    const initial = createGame(size);
    const choice = suggest(initial, 'hard');
    assert.equal(play(initial, choice.index).ok, true);
    assert.ok(choice.reason.length > 0);
    assert.equal(coordinate(0, size), 'A' + size);
  }
  assert.equal(coordinate(18 * 19 + 18, 19), 'T1');
  assert.equal(coordinate(8, 9), 'J9');
});

test('opponent sees a capture, and passes after a quiet opposing pass', () => {
  const before = position(['121', '202', '121']);
  for (const level of ['easy', 'medium', 'hard']) {
    assert.equal(suggest(before, level).index, 4);
    assert.equal(suggest(next(createGame(9), null), level).index, null);
  }
});

function closedPosition(size, turn = 1) {
  const boundary = Math.ceil(size / 2);
  const board = Array.from({length: size * size}, (_, i) => i % size < boundary ? 1 : 2);
  for (const x of [1, size - 2]) {
    for (const y of [1, size - 2]) board[y * size + x] = 0;
  }
  return fromPosition(size, board, turn);
}

test('all board sizes recognize independently live chains and leave the actual moves intact', () => {
  for (const size of [9, 13, 19]) {
    const state = closedPosition(size);
    assert.equal(isSettledPosition(state), true);
    assert.equal(suggest(state, 'easy').index, null);
    assert.equal(shouldAcceptEndgamePass(next(state, null)), true);
    assert.equal(isSettledPosition(next(next(state, null), null)), false);
    assert.deepEqual(state.moves, []);
  }
});

test('open territory, shared dame, and a chain without two independent eyes remain playable', () => {
  for (const state of [createGame(9), next(createGame(19), 60)]) {
    assert.equal(isSettledPosition(state), false);
    assert.equal(shouldAcceptEndgamePass(next(state, null)), false);
  }
  const split = closedPosition(9);
  const openBorder = { point: 4 * 9 + 4, color: 0 };
  const filledBlackEye = { point: 9 + 1, color: 1 };
  for (const {point, color} of [openBorder, filledBlackEye]) {
    const board = split.board.slice();
    board[point] = color;
    const open = fromPosition(9, board);
    assert.equal(isSettledPosition(open), false);
    assert.equal(shouldAcceptEndgamePass(next(open, null)), false);
  }
});

test('larger enclosed regions may still admit invasion, and an offered winning pass is a separate decision', () => {
  const size = 13;
  const board = closedPosition(size).board.slice();
  for (let y = 4; y <= 8; y++) {
    for (let x = 1; x <= 5; x++) board[y * size + x] = 0;
  }
  for (const turn of [1, 2]) {
    const state = fromPosition(size, board, turn);
    assert.equal(score(state).winner, 1);
    assert.equal(isSettledPosition(state), false);
    assert.equal(shouldAcceptEndgamePass(state), false);
    assert.equal(shouldAcceptEndgamePass(next(state, null)), turn === 2);
  }
});
