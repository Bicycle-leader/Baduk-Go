import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createVoiceController, spokenGoText } from '../dist/voice-coach.js';

function browser() {
  const synth = new EventTarget();
  const spoken = [];
  let voices = [], cancels = 0, stored = null;
  const timers = new Map();
  synth.getVoices = () => voices;
  synth.speak = utterance => spoken.push(utterance);
  synth.cancel = () => { cancels++; };
  const host = Object.assign(new EventTarget(), {
    speechSynthesis: synth,
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    localStorage: { getItem: () => stored, setItem: (_, value) => { stored = value; } },
    setTimeout(fn) { const id = Symbol(); timers.set(id, fn); return id; },
    clearTimeout(id) { timers.delete(id); },
  });
  return { host, synth, spoken, timers, get cancels() { return cancels; }, setVoices(list) {
    voices = list; synth.dispatchEvent(new Event('voiceschanged'));
  } };
}
const korean = { lang: 'ko-KR', name: '한국어', localService: true };
const remote = { lang: 'ko-KR', name: '다른 음성', localService: false, default: true };

test('Korean speech expands board coordinates, grade and 3·3 without touching unrelated text', () => {
  assert.equal(spokenGoText('30급 · C3와 T19는 3·3'), '삼십 급, 씨 열 삼 행과 티 열 십구 행은 삼삼');
  assert.equal(spokenGoText('AI, I12, B20, C33, X1, 여행가'), 'AI, I12, B20, C33, X1, 여행가');
});

test('voice discovery, a manual request and its completion never change opt-in or replay automatically', () => {
  const b = browser(), c = createVoiceController(b.host);
  c.setText('A1을 살펴보세요.', { auto: true, key: 1 });
  assert.equal(c.state().enabled, false);
  c.listen();
  assert.equal(b.spoken.length, 0);
  assert.match(c.state().status, /한국어 음성/);
  b.setVoices([remote, korean]);
  assert.equal(b.spoken.length, 0);
  c.listen();
  const first = b.spoken[0];
  assert.equal(first.voice, korean);
  assert.equal(first.lang, 'ko-KR');
  assert.match(first.text, /에이 열 일 행을/);
  assert.match(c.state().status, /요청/);
  first.onstart(); assert.match(c.state().status, /읽고 있/);
  first.onend(); assert.match(c.state().status, /마쳤/);
  assert.equal(c.state().enabled, false);
  c.dispose();
});

test('opt-in persists across routes; redraws, repeated events and stale callbacks are silent', () => {
  const b = browser();
  b.setVoices([korean]);
  const c = createVoiceController(b.host);
  c.setEnabled(true);
  c.setText('첫 해설', { auto: true, key: 'game-1/move-1' });
  const staleEnd = b.spoken[0].onend;
  c.setText('판이 갱신됨'); // Leave active feedback running during redraws.
  c.setText('첫 해설', { auto: true, key: 'game-1/move-1' });
  assert.equal(b.spoken.length, 1);
  assert.equal(b.cancels, 0);
  c.setText('둘째 해설', { auto: true, key: 'game-1/move-2' });
  staleEnd();
  assert.equal(b.cancels, 1);
  assert.equal(c.state().active, true);
  const staleError = b.spoken[1].onerror;
  c.dispose();
  staleError({ error: 'synthesis-failed' });
  assert.equal(b.cancels, 2);
  assert.equal(b.timers.size, 0);
  const next = createVoiceController(b.host);
  assert.equal(next.state().enabled, true);
  assert.equal(b.spoken.length, 2);
  next.setEnabled(false); next.dispose();
});

test('unsupported, interrupted, denied and unstarted requests remain readable and recoverable', () => {
  const b = browser();
  b.setVoices([korean]);
  const c = createVoiceController(b.host);
  c.setText('현재 수의 해설');
  c.listen(); b.spoken.at(-1).onerror({ error: 'not-allowed' });
  assert.match(c.state().status, /해설 듣기/);
  c.listen();
  for (const callback of [...b.timers.values()]) callback();
  assert.equal(c.state().active, false);
  assert.match(c.state().status, /시작되지/);
  c.listen(); b.host.dispatchEvent(new Event('pagehide'));
  assert.equal(c.state().active, false);
  c.dispose();
  const unavailable = createVoiceController({});
  unavailable.setText('글은 그대로 읽을 수 있습니다.'); unavailable.listen();
  assert.equal(unavailable.state().supported, false);
  assert.match(unavailable.state().status, /지원하지 않습니다/);
  unavailable.dispose();
});
