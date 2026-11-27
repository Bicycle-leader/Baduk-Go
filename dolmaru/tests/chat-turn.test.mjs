import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, fromPosition, play, pass } from '../dist/engine.js';
import { chatPosition, parseChatReply } from '../dist/chat-turn.js';

const state = play(createGame(9), 40).state;

test('chat prompt shows correctly oriented columns, forbidden intersections, and the moves', () => {
  const prompt = chatPosition(state);
  assert.match(prompt, /A B C D E F G H J/);
  assert.match(prompt, /^ 5 \. \. \. \. X \. \. \. \.$/m);
  assert.match(prompt, /기보 순서 흑E5/);
  const koStart = fromPosition(5, Array.from('0000000120012020012000000', Number));
  const ko = play(koStart, 13).state;
  assert.match(chatPosition(ko), /^ 3 \. X # X O$/m);
  assert.match(parseChatReply(ko, 'C3').reason, /패/);
});

test('recognizes isolated standard coordinates, copied formatted answers, and passing', () => {
  assert.deepEqual(parseChatReply(state, ' j1 '), { ok: true, index: 80 });
  assert.deepEqual(parseChatReply(state, '**백의 수: D4**\n이유: C3 쪽을 바라보는 수예요.'), { ok: true, index: 48 });
  assert.deepEqual(parseChatReply(state, '오늘의 수\n백의 수： PASS\n이유: 끝내기가 끝났어요.'), { ok: true, index: null });
  assert.deepEqual(parseChatReply(state, '한 수 쉼'), { ok: true, index: null });
});

test('rejects ambiguous replies, out-of-board or illegal moves, and inactive turns', () => {
  for (const invalid of ['D4 C3', 'I5', 'Z19', 'A0', 'E5', '', '추천: D4나 C3']) {
    assert.equal(parseChatReply(state, invalid).ok, false);
  }
  assert.equal(parseChatReply(pass(state).state, 'H2').ok, false);
  assert.equal(parseChatReply(pass(pass(state).state).state, 'PASS').ok, false);
});
