import assert from 'node:assert/strict';
import test from 'node:test';
import { coordinate, groupAt, play, score } from '../dist/engine.js';
import { initialLessonPosition, lessons } from '../dist/learn.js';

const index = name => 'ABCDEFGHJ'.indexOf(name[0]) + (9 - Number(name[1])) * 9;
const lesson = id => lessons.find(entry => entry.id === id);

function place(state, name) {
  const result = play(state, index(name));
  assert.ok(result.ok, name + ' ' + (result.reason || ''));
  return result.state;
}

function finalPositions(entry, state = initialLessonPosition(entry), stepIndex = 0) {
  if (stepIndex === entry.steps.length) return [state];
  const step = entry.steps[stepIndex];
  return [step.at].flat().flatMap(choice => {
    const black = place(state, choice);
    const reply = step.replies?.[choice] || step.reply;
    return finalPositions(entry, reply ? place(black, reply) : black, stepIndex + 1);
  });
}

test('all diagrams start legal and every accepted branch plays through', () => {
  for (const entry of lessons) {
    const state = initialLessonPosition(entry);
    assert.equal(state.turn, 1);
    for (let i = 0; i < state.board.length; i++) {
      if (state.board[i]) assert.ok(groupAt(state.board, state.size, i).liberties.length, entry.id + ' ' + coordinate(i, 9));
    }
    assert.ok(finalPositions(entry).length > 0);
  }
});

test('the solved basic examples connect, extend and capture as described', () => {
  const [capture] = finalPositions(lesson('last-liberty'));
  assert.equal(capture.board[index('E5')], 0);
  assert.equal(capture.captures[1], 1);
  const [escape] = finalPositions(lesson('escape'));
  assert.deepEqual(groupAt(escape.board, 9, index('C3')).liberties.sort(), ['E4','D5'].map(index).sort());
  const [connect] = finalPositions(lesson('connect'));
  assert.equal(groupAt(connect.board, 9, index('D5')).stones.length, 3);
});

test('the corner encloses four points and neither eye can be filled', () => {
  const [corner] = finalPositions(lesson('enclose'));
  const territory = score(corner).territory;
  assert.deepEqual(territory.flatMap((owner, i) => owner === 1 ? [coordinate(i, 9)] : []).sort(), ['A1','A2','B1','B2']);
  const [eyes] = finalPositions(lesson('two-eyes'));
  assert.equal(play(eyes, index('A1')).ok, false);
  assert.equal(play(eyes, index('C1')).ok, false);
});

test('the actual captures agree with each tactical lesson', () => {
  for (const [id, black, white] of [['double-atari',1,0],['ladder',6,0],['snapback',3,1],['capture-race',2,0]]) {
    const [end] = finalPositions(lesson(id));
    assert.equal(end.captures[1], black, id);
    assert.equal(end.captures[2], white, id);
  }
  const incorrect = place(initialLessonPosition(lesson('capture-race')), 'C1');
  assert.equal(place(incorrect, 'A1').captures[2], 4);
});

test('ko recapture requires an intervening threat and reply', () => {
  const entry = lesson('ko-threat');
  assert.equal(play(initialLessonPosition(entry), index('C6')).ok, false);
  for (const end of finalPositions(entry)) {
    assert.equal(end.board[index('C6')], 1);
    assert.equal(end.board[index('C5')], 0);
  }
});

test('the corner net captures either extension without atari on the first move', () => {
  const net = place(initialLessonPosition(lesson('corner-net')), 'B2');
  assert.equal(groupAt(net.board, 9, index('A1')).liberties.length, 2);
  for (const [extension, capture] of [['A2','B1'], ['B1','A2']]) {
    const end = place(place(net, extension), capture);
    assert.equal(end.captures[1], 2);
  }
});

test('both sente exchanges force atari, then the corner closes on black’s turn', () => {
  const entry = lesson('sente-exchange');
  for (const [first, reply] of Object.entries(entry.steps[0].replies)) {
    const atari = place(initialLessonPosition(entry), first);
    assert.deepEqual(groupAt(atari.board, 9, index('G7')).liberties, [index(reply)]);
    const connected = place(atari, reply);
    assert.ok(groupAt(connected.board, 9, index('G7')).liberties.length > 1);
    const end = place(connected, 'C2');
    for (const p of ['A1','A2','B1','B2']) assert.equal(score(end).territory[index(p)], 1);
  }
});

test('the vital point reduces the separated white chain to a single eye', () => {
  const [invasion] = finalPositions(lesson('vital-point'));
  const line = ['D5','F5','E4','E5','F5','E5'];
  const captured = line.reduce(place, invasion);
  assert.ok(captured.captures[1] >= 20);
  assert.ok(!captured.board.includes(2));
});
