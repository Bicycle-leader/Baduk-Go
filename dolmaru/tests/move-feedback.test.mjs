import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame, fromPosition, groupAt, pass, play} from '../dist/engine.js';
import {assessMove} from '../dist/move-feedback.js';

const point = (coord, size) => (size - Number(coord.slice(1))) * size + 'ABCDEFGHJKLMNOPQRST'.indexOf(coord[0]);
function setup(size, black, white, turn = 1) {
  const board = Array(size * size).fill(0);
  for (const [coords, color] of [[black, 1], [white, 2]]) {
    for (const coord of coords.split(' ').filter(Boolean)) board[point(coord, size)] = color;
  }
  return fromPosition(size, board, turn);
}

test('a self-atari merging a new stone with an old stone has a verified two-stone loss', () => {
  const state = setup(5, 'C3', 'B3 C4 D4 E3 D2');
  const index = point('D3', 5);
  const result = assessMove(state, index);
  assert.equal(result.kind, 'rescue');
  assert.equal(result.alternative, point('C2', 5));
  const actual = play(state, index).state;
  assert.equal(play(actual, result.reply).state.moves.at(-1).captured, 2);
  const other = play(state, result.alternative).state;
  assert.ok(groupAt(other.board, 5, point('C3', 5)).liberties.length >= 2);
  assert.equal(state.moves.length, 0);
});

test('with two threatened groups a proposed rescue must survive the other immediate capture', () => {
  const state = setup(9, 'B8 G3 G4', 'A8 C8 B9 F3 H3 F4 H4 G5');
  const result = assessMove(state, null);
  assert.equal(result.alternative, point('G2', 9));
  assert.equal(result.reply, point('G2', 9));
  const wrongRescue = play(state, point('B7', 9)).state;
  assert.equal(play(wrongRescue, result.reply).state.moves.at(-1).captured, 2);
});

test('a legal countercapture can rescue a different friendly chain from atari', () => {
  const board = ['20002', '20121', '21110', '00210', '01020'].join('').split('').map(Number);
  const state = fromPosition(5, board);
  const result = assessMove(state, null);
  assert.equal(result.kind, 'rescue');
  assert.equal(result.reply, point('E3', 5));
  assert.equal(result.alternative, point('D5', 5));
  const other = play(state, result.alternative).state;
  assert.equal(other.moves.at(-1).captured, 2);
  assert.ok(groupAt(other.board, 5, point('E4', 5)).liberties.length >= 2);
});

test('missed capture verifies the defender can really escape and labels the colors correctly', () => {
  const state = setup(5, 'C3', 'B3 C4 D3', 2);
  const result = assessMove(state, point('A1', 5));
  assert.equal(result.kind, 'capture');
  assert.match(result.message, /흑돌 1점/);
  assert.match(result.message, /백이 A1/);
  assert.equal(play(state, result.alternative).state.moves.at(-1).captured, 1);
  const reply = play(play(state, point('A1', 5)).state, result.reply).state;
  assert.ok(groupAt(reply.board, 5, point('C3', 5)).liberties.length >= 2);
  assert.equal(assessMove(state, result.alternative), null);
});

test('an equivalent capture elsewhere, a snapback throw-in, and an unresolved ko receive no blame', () => {
  const equivalent = setup(9, 'A8 C8 B9 G2 J2 H1', 'B8 H2');
  assert.equal(assessMove(equivalent, point('B7', 9)), null);
  const exchange = setup(9, 'B8 G2 J2 H1', 'A8 C8 B9 H2');
  const taken = play(pass(exchange).state, point('B7', 9)).state;
  assert.equal(taken.moves.at(-1).captured, 1);
  assert.equal(play(taken, point('H3', 9)).state.moves.at(-1).captured, 1);
  assert.equal(assessMove(exchange, null), null);
  const snapback = setup(9, 'C1 C2 B3', 'A1 B1 A3');
  const throwIn = point('A2', 9);
  assert.equal(assessMove(snapback, throwIn), null);
  const response = play(play(snapback, throwIn).state, point('B2', 9)).state;
  assert.equal(play(response, throwIn).state.moves.at(-1).captured, 3);
  const ko = fromPosition(5, ['00000', '00120', '01202', '00120', '00000'].join('').split('').map(Number));
  const recapture = play(ko, 13).state;
  assert.equal(play(recapture, 12).ok, false);
  assert.equal(assessMove(recapture, 0), null);
});

test('quiet, illegal, superko-blocked and finished positions produce no finding', () => {
  const empty = createGame(19);
  assert.equal(assessMove(empty, point('D4', 19)), null);
  assert.equal(assessMove(empty, -1), null);
  assert.equal(assessMove(pass(empty).state, null), null);
  assert.equal(assessMove(pass(pass(empty).state).state, 3), null);
  const state = setup(5, 'B3 C4 D3', 'C3');
  const alt = play(state, point('C2', 5)).state;
  const banned = {...state, history: [alt.history.at(-1), ...state.history]};
  assert.equal(assessMove(banned, null), null);
});
