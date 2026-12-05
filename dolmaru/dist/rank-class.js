import { rankCourse, getStudyRank, setStudyRank } from './rank-course.js';
import { lessons } from './learn.js';
import { createBoard } from './game.js';
import { createVoiceCoach } from './voice-coach.js';
import { coordinate } from './engine.js';
import { rankExamples } from './rank-examples.js';

const completedPrefix = 'dolmaru.rank.completed.v1.';
const unsaved = new Set();
const remembered = new Set();

export function getRankProgress() {
  // Each grade has its own key, so two tabs can finish different grades at once.
  const completed = rankCourse.map(entry => entry.rank).filter(rank => {
    try {
      if (unsaved.has(rank)) {
        localStorage.setItem(completedPrefix + rank, '1');
        unsaved.delete(rank);
      }
      const done = localStorage.getItem(completedPrefix + rank) === '1';
      if (done) remembered.add(rank);
      else remembered.delete(rank);
      return done;
    } catch { return unsaved.has(rank) || remembered.has(rank); }
  });
  const nextRank = rankCourse.find(entry => !completed.includes(entry.rank))?.rank ?? null;
  return { completed, count: completed.length, total: rankCourse.length, nextRank };
}

function completeRank(rank) {
  remembered.add(rank);
  try {
    localStorage.setItem(completedPrefix + rank, '1');
    unsaved.delete(rank);
    return true;
  } catch {
    unsaved.add(rank);
    return false;
  }
}

function rankLink(rank) { return '#/rank/' + rank; }

function renderExampleBoard(figure, board, title) {
  const { size, black, white, marks = [] } = board;
  const positions = new Map(Array.from({ length: size * size }, (_, index) =>
    [coordinate(index, size), { x: index % size, y: Math.floor(index / size) }]));
  const stones = [black, white].flatMap((points, color) =>
    points.map(point => ({ ...positions.get(point), color: color + 1 })));
  const markers = marks.map((point, i) => ({ ...positions.get(point), text: String(i + 1), predicted: !white.includes(point) }));
  const legend = marks.map((point, i) => (i + 1) + '번 ' + point).join(' · ');
  figure.append(createBoard({ size, stones, markers, label: title + ' 예시도' }));
  if (legend) {
    const caption = document.createElement('figcaption');
    caption.textContent = legend;
    figure.append(caption);
  }
}

export function renderRankClass(container, rankParam) {
  const selected = rankCourse.find(entry => String(entry.rank) === String(rankParam));
  const unit = selected || rankCourse.find(entry => entry.rank === getStudyRank()) || rankCourse[0];
  const { rank } = unit;
  if (selected) setStudyRank(rank);
  const lesson = lessons.find(entry => entry.id === unit.lessonId);
  const section = document.createElement('section');
  section.className = 'wrap rk-class';
  section.innerHTML = `
    <nav class="page-crumb" aria-label="현재 위치"><a href="#/home">학습 홈</a> / <a href="#/rank">급수별 교실</a> / ${rank}급</nav>
    <div class="rk-page-head">
      <h1>급수별 바둑 교실</h1>
      <label class="rk-picker">공부할 급수<select aria-label="공부할 급수"></select></label>
    </div>
    <div class="rk-layout">
      <article class="rk-lesson" aria-labelledby="rk-title">
        <header class="rk-intro">
          <div class="rk-rank-line"><span class="rk-grade"></span><span class="rk-reviewed" hidden>학습 완료</span></div>
          <h2 id="rk-title"></h2><p class="rk-goal"></p>
        </header>
        <section class="rk-teaching"><h3>오늘 배울 내용</h3><p></p></section>
        <section class="rk-example" aria-labelledby="rk-example-title">
          <h3 id="rk-example-title">예시로 이해하기</h3>
          <div class="rk-example-body"><figure class="rk-example-board" hidden></figure>
            <div><p data-example-position></p><p data-example-explanation></p></div>
          </div>
        </section>
        <section class="rk-quiz" aria-labelledby="rk-question">
          <h3>상황 문제</h3><p id="rk-question"></p>
          <div class="rk-choices" role="group" aria-labelledby="rk-question"></div>
          <div class="rk-feedback" role="status" aria-live="polite" aria-atomic="true"></div>
          <div class="rk-quiz-actions" hidden>
            <button class="rk-secondary" type="button" data-retry></button>
            <a class="rk-primary" data-next hidden></a>
          </div>
        </section>
      </article>
      <aside class="rk-rail">
        <section class="rk-progress">
          <h2>급수 학습 진도</h2>
          <p><strong data-count></strong> / <span data-total></span>개 급수 완료</p>
          <progress aria-label="완료한 급수"></progress>
          <details hidden><summary>완료한 급수 보기</summary><div class="rk-completed-list"></div></details>
        </section>
        <section class="rk-practice">
          <h2>바둑판에서 풀기</h2><div class="rk-board"></div>
          <h3 data-board-title></h3><p data-board-goal></p>
          <a class="rk-secondary" data-board-link>바둑판 문제 열기</a>
        </section>
        <section class="rk-game-link"><h2>대국 코치</h2><p></p><a class="rk-secondary" href="#/game">대국으로 이동</a></section>
      </aside>
    </div>`;
  const find = selector => section.querySelector(selector);
  const picker = find('select');
  const options = new Map();
  for (let groupStart = 30; groupStart > 0; groupStart -= 10) {
    const group = document.createElement('optgroup');
    group.label = groupStart + '급 ~ ' + (groupStart - 9) + '급';
    for (const entry of rankCourse.filter(entry => entry.rank <= groupStart && entry.rank > groupStart - 10)) {
      const option = document.createElement('option');
      option.value = entry.rank;
      option.selected = entry.rank === rank;
      options.set(entry.rank, option);
      group.append(option);
    }
    picker.append(group);
  }
  picker.onchange = () => { location.hash = rankLink(Number(picker.value)); };
  find('.rk-grade').textContent = rank + '급';
  find('#rk-title').textContent = unit.title;
  find('.rk-goal').textContent = unit.goal;
  find('.rk-teaching p').textContent = unit.teaching;
  const example = rankExamples[rank];
  find('[data-example-position]').textContent = example.position;
  find('[data-example-explanation]').textContent = example.explanation;
  if (example.board) {
    const figure = find('.rk-example-board');
    figure.hidden = false;
    renderExampleBoard(figure, example.board, unit.title);
  }
  find('#rk-question').textContent = unit.question;
  const voice = createVoiceCoach();
  const introduction = [rank + '급.', unit.title + '.', unit.teaching, '예시입니다.', example.position, example.explanation, '상황 문제입니다.', unit.question].join(' ');
  voice.setText(introduction);
  find('.rk-quiz').append(voice.element);
  let answerNumber = 0;
  find('.rk-game-link p').textContent = rank + '급 코치의 안내를 받으며 직접 한 판 두어 보세요.';
  if (lesson) {
    find('.rk-board').append(createBoard({ size: lesson.size, stones: lesson.stones, label: lesson.title + '의 시작 배치' }));
    find('[data-board-title]').textContent = lesson.title;
    find('[data-board-goal]').textContent = lesson.summary;
    find('[data-board-link]').href = '#/learn/' + lesson.level + '/' + lesson.id + '/rank/' + rank;
  } else find('.rk-practice').hidden = true;

  const buttons = unit.choices.map((choice, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    const letter = document.createElement('span');
    letter.className = 'rk-choice-letter';
    letter.setAttribute('aria-hidden', 'true');
    letter.textContent = ['A', 'B', 'C'][index];
    button.append(letter, document.createTextNode(choice.text));
    button.onclick = () => answer(index);
    find('.rk-choices').append(button);
    return button;
  });
  const feedback = find('.rk-feedback');
  const actions = find('.rk-quiz-actions');
  const next = find('[data-next]');
  const retry = find('[data-retry]');
  let solved = false;
  let progress;
  function syncProgress() {
    progress = getRankProgress();
    find('[data-count]').textContent = progress.count;
    find('[data-total]').textContent = progress.total;
    find('progress').max = progress.total;
    find('progress').value = progress.count;
    find('.rk-reviewed').hidden = !progress.completed.includes(rank);
    find('details').hidden = !progress.count;
    const list = find('.rk-completed-list');
    list.replaceChildren();
    for (const entry of rankCourse) {
      const done = progress.completed.includes(entry.rank);
      options.get(entry.rank).textContent = entry.rank + '급 · ' + entry.title + (done ? ' · 완료' : '');
      if (done) {
        const link = document.createElement('a');
        link.href = rankLink(entry.rank);
        link.textContent = entry.rank + '급';
        link.setAttribute('aria-label', entry.rank + '급 ' + entry.title + ' 복습');
        if (entry.rank === rank) {
          link.setAttribute('aria-current', 'page');
          link.onclick = event => { event.preventDefault(); retry.click(); };
        }
        list.append(link);
      }
    }
    const target = rank > 1 ? rank - 1 : progress.nextRank;
    next.hidden = !solved || target === null;
    if (target !== null) {
      next.href = rankLink(target);
      next.textContent = rank === 1 ? '남은 ' + target + '급 공부하기' : target + '급 ' + (progress.completed.includes(target) ? '복습하기' : '공부하기');
    }
  }
  function answer(index) {
    if (solved) return;
    solved = index === unit.answer;
    const saved = !solved || completeRank(rank);
    buttons.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === index));
      button.setAttribute('aria-disabled', String(solved));
      if (i === index) button.dataset.result = solved ? 'correct' : 'retry';
      else delete button.dataset.result;
    });
    syncProgress();
    const title = document.createElement('strong');
    title.textContent = solved ? (progress.count === progress.total ? '30개 급수 학습을 모두 마쳤습니다.' : '정답입니다.') : '다시 생각해 보세요.';
    const detail = document.createElement('p');
    detail.textContent = unit.choices[index].feedback;
    feedback.dataset.result = solved ? 'correct' : 'retry';
    feedback.replaceChildren(title, detail);
    voice.stop();
    voice.setText(title.textContent + ' ' + detail.textContent, { auto: !solved, key: ++answerNumber });
    if (!saved) {
      const storage = document.createElement('p');
      storage.textContent = '브라우저 저장 공간을 사용할 수 없어 이 창에 학습 결과를 보관합니다.';
      feedback.append(storage);
    }
    retry.textContent = solved ? '다시 풀기' : '다시 고르기';
    actions.hidden = false;
  }
  retry.onclick = () => {
    solved = false;
    voice.stop();
    voice.setText(introduction);
    for (const button of buttons) {
      button.setAttribute('aria-pressed', 'false');
      button.removeAttribute('aria-disabled');
      delete button.dataset.result;
    }
    feedback.replaceChildren();
    actions.hidden = true;
    buttons[0].focus();
  };
  function onStorage(event) {
    if (event.key === null || event.key.startsWith(completedPrefix)) syncProgress();
  }
  syncProgress();
  window.addEventListener('storage', onStorage);
  container.replaceChildren(section);
  return () => {
    voice.dispose();
    window.removeEventListener('storage', onStorage);
  };
}
