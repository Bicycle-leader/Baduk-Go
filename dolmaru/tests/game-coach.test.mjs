import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, fromPosition, pass, play, undo} from '../dist/engine.js';
import {describeRankPosition} from '../dist/game-coach.js';

function position(black, white) {
  const board = Array(81).fill(0);
  for (const point of black) board[point] = 1;
  for (const point of white) board[point] = 2;
  return fromPosition(9, board);
}

test('coaching uses the original capture and the rank-appropriate reading task', () => {
  const before = position([31, 39, 41], [40]);
  const after = play(before, 49).state;
  const own = describeRankPosition(after, 1, 30);
  assert.match(own.title, /1수 · 내 E4/);
  assert.match(own.text, /상대 돌 1점/);
  assert.match(own.text, /활로는 4개/);
  const candidate = describeRankPosition(before, 1, 1, {index: 49, candidates: [{index: 50}]});
  assert.match(candidate.title, /힌트 · E4/);
  assert.match(candidate.text, /같은 차례에 F4/);
  assert.equal(before.board[49], 0);
  assert.equal(before.moves.length, 0);
});

test('review and undo describe the displayed ply rather than a later capture', () => {
  const played = play(position([], [31, 39, 41]), 40).state;
  const lost = play(played, 49).state;
  assert.match(describeRankPosition(lost, 1, 25).text, /E5의 돌이 잡혔습니다/);
  assert.match(describeRankPosition(undo(lost, 1), 1, 25).text, /마지막 활로인 E4/);
  assert.doesNotMatch(describeRankPosition(undo(lost, 1), 1, 25).text, /잡혔습니다/);
});

test('middle ranks explain real connections, and white sees the opponent’s first move', () => {
  const after = play(position([39, 41], []), 40).state;
  assert.match(describeRankPosition(after, 1, 15).text, /D5·F5의 돌무리를 하나로/);
  assert.match(describeRankPosition(after, 2, 20).title, /상대 E5/);
});

test('empty, pass and final positions supply their own guidance', () => {
  const initial = createGame(19);
  assert.match(describeRankPosition(initial, 1, 30).text, /C3/);
  assert.match(describeRankPosition(initial, 1, 1).text, /D3/);
  assert.match(describeRankPosition(initial, 1, 14, {index: null}).title, /힌트 · 한 수 쉼/);
  assert.match(describeRankPosition(pass(initial).state, 1, 14).title, /내 한 수 쉼/);
  assert.match(describeRankPosition(pass(pass(initial).state).state, 1, 14).text, /두 번 연속/);
});
