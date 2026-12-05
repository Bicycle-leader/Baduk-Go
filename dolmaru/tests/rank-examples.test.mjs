import assert from 'node:assert/strict';
import test from 'node:test';
import { coordinate, fromPosition, groupAt, play } from '../dist/engine.js';
import { rankCourse } from '../dist/rank-course.js';
import { rankExamples } from '../dist/rank-examples.js';

const coords = Array.from({ length: 81 }, (_, index) => coordinate(index, 9));
const point = name => {
  const index = coords.indexOf(name);
  assert.ok(index >= 0, 'Unknown coordinate ' + name);
  return index;
};
function initial(rank, turn = 1) {
  const diagram = rankExamples[rank].board;
  const cells = Array(81).fill(0);
  for (const [stones, color] of [[diagram.black, 1], [diagram.white, 2]]) {
    for (const name of stones) {
      assert.equal(cells[point(name)], 0);
      cells[point(name)] = color;
    }
  }
  return fromPosition(diagram.size, cells, turn);
}
function replay(rank, moves, turn = 1) {
  let state = initial(rank, turn);
  for (const name of moves.split(' ')) {
    const result = play(state, point(name));
    assert.ok(result.ok, rank + '급 · ' + name);
    state = result.state;
  }
  return state;
}
const group = (state, name) => groupAt(state.board, state.size, point(name));

test('every grade has its own worked example; diagram coordinates and starting groups are valid', () => {
  assert.equal(Object.keys(rankExamples).length, rankCourse.length);
  const unique = new Set();
  for (const { rank, question } of rankCourse) {
    const example = rankExamples[rank];
    assert.ok(example.position && example.explanation);
    assert.notEqual(example.position, question);
    assert.ok(!unique.has(example.explanation));
    unique.add(example.explanation);
    if (!example.board) continue;
    assert.equal(example.board.size, 9);
    example.board.marks.forEach(point);
    const state = initial(rank);
    state.board.forEach((color, index) => {
      if (color) assert.ok(groupAt(state.board, 9, index).liberties.length > 0);
    });
  }
});

test('beginner examples use real liberties, captures, escape, connections, territory and eye shapes', () => {
  const liberties = (state, name) => group(state, name).liberties.map(i => coords[i]).sort();
  assert.deepEqual(liberties(initial(29), 'A1'), ['A2', 'B1']);
  assert.equal(group(initial(28), 'D3').liberties.length, 7);
  assert.deepEqual(liberties(initial(27), 'D4'), ['F4']);
  assert.equal(replay(27, 'F4').moves.at(-1).captured, 2);
  assert.deepEqual(liberties(replay(26, 'B1'), 'A1'), ['B2', 'C1']);
  assert.equal(replay(25, 'A1').moves.at(-1).captured, 2);
  assert.equal(group(replay(24, 'C4 D3', 2), 'C3').stones.length, 3);
  const closed = replay(23, 'B1');
  for (const name of ['A3', 'B2', 'B1']) assert.equal(closed.board[point(name)], 1);
  for (const name of ['A1', 'A2']) assert.equal(closed.board[point(name)], 0);
  const eyes = replay(21, 'C2');
  for (const name of ['B2', 'C3']) assert.equal(play(eyes, point(name)).ok, false);
  assert.equal(replay(20, 'A1', 2).moves.at(-1).captured, 1);
});

test('the exact illustrated double atari, ladder breaker, both net branches and snapback replay correctly', () => {
  assert.equal(replay(19, 'D4 E3 C3').moves.at(-1).captured, 1);
  assert.deepEqual(group(replay(18, 'G6 F7 F8 G7'), 'F6').liberties.map(i => coords[i]).sort(), ['G9', 'H7', 'H8']);
  assert.equal(replay(17, 'B8 B9 A8').moves.at(-1).captured, 2);
  assert.equal(replay(17, 'B8 A8 B9').moves.at(-1).captured, 2);
  assert.deepEqual(replay(15, 'J2 H2 J2').moves.map(m => m.captured), [0, 1, 3]);
});
