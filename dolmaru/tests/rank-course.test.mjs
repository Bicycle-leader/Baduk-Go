import assert from 'node:assert/strict';
import test from 'node:test';
import { lessons } from '../dist/learn.js';
import { rankCourse } from '../dist/rank-course.js';

test('each kyu has its own teaching, practice question, explanations and playable lesson', () => {
  const lessonIds = new Set(lessons.map(lesson => lesson.id));
  assert.deepEqual(rankCourse.map(item => item.rank), Array.from({ length: 30 }, (_, i) => 30 - i));
  for (const key of ['title', 'goal', 'teaching', 'question']) {
    assert.equal(new Set(rankCourse.map(item => item[key])).size, 30, key);
  }
  for (const item of rankCourse) {
    assert.ok(item.teaching.length > 20);
    assert.ok(lessonIds.has(item.lessonId), item.rank + '급 · ' + item.lessonId);
    assert.equal(item.choices.length, 3);
    assert.ok(Number.isInteger(item.answer) && item.choices[item.answer]);
    for (const key of ['text', 'feedback']) {
      assert.ok(item.choices.every(c => typeof c[key] === 'string' && c[key].trim().length));
      assert.equal(new Set(item.choices.map(c => c[key])).size, 3);
    }
  }
});

test('study rank survives reloads, absent storage and stale stored values when a write fails', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  let persisted = null, blocked = false;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem() { return persisted; },
    setItem(key, value) { if (blocked) throw new Error('quota'); persisted = value; },
  } });
  const prefs = await import('../dist/rank-course.js?storage');
  assert.equal(prefs.getStudyRank(), 30);
  for (let rank = 30; rank >= 1; rank--) {
    prefs.setStudyRank(rank);
    assert.equal(prefs.getStudyRank(), rank);
  }
  const reloaded = await import('../dist/rank-course.js?reload');
  assert.equal(reloaded.getStudyRank(), 1);
  for (const rank of [0, 31, 1.5, '1', undefined]) {
    assert.throws(() => prefs.setStudyRank(rank), RangeError);
  }
  persisted = 'invalid';
  assert.equal(prefs.getStudyRank(), 30);
  prefs.setStudyRank(3);
  blocked = true;
  prefs.setStudyRank(13);
  assert.equal(prefs.getStudyRank(), 13);
  assert.equal(persisted, '3');
  delete globalThis.localStorage;
  prefs.setStudyRank(7);
  assert.equal(prefs.getStudyRank(), 7);
});
