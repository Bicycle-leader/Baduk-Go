import { rankCourse, getStudyRank } from './rank-course.js';
import { getRankProgress } from './rank-class.js';

const bands = [
  { start: 30, label: '30~21급', title: '돌의 활로와 집', theme: 'green' },
  { start: 20, label: '20~11급', title: '돌을 살리고 잡는 수', theme: 'ochre' },
  { start: 10, label: '10~1급', title: '실전 판단과 끝내기', theme: 'slate' },
];
const lessonUrl = rank => '#/rank/' + rank;

export function renderRankDirectory(container) {
  const page = document.createElement('section');
  page.className = 'wrap rd-page';
  page.setAttribute('aria-labelledby', 'rd-page-title');
  page.innerHTML = `
    <nav class="rd-crumb" aria-label="현재 위치"><a href="#/home">학습 홈</a><span aria-hidden="true">/</span>급수별 교실</nav>
    <header class="rd-page-head"><h1 id="rd-page-title">급수별 바둑 교실</h1><p>30급부터 1급까지, 각 수업에서 원리를 읽고 문제를 풀어 보세요.</p></header>
    <section class="rd-study" aria-labelledby="rd-study-title">
      <div class="rd-study-copy">
        <p class="rd-study-context"></p><h2 id="rd-study-title"></h2><p class="rd-study-goal"></p>
        <div class="rd-study-links"><a class="rd-continue" data-rank-continue></a><a class="rd-review" data-rank-review hidden></a></div>
      </div>
      <div class="rd-study-progress"><div><span>나의 학습 진도</span><strong data-rank-count></strong></div><progress data-rank-progress aria-label="급수별 수업 완료"></progress></div>
    </section>
    <section class="rd-catalog" aria-labelledby="rd-catalog-title">
      <header class="rd-catalog-head"><h2 id="rd-catalog-title">수업 목록</h2><div class="rd-filters" role="group" aria-label="급수 구간 필터"></div></header>
      <p class="rd-sr" data-rank-results aria-live="polite"></p>
      <div class="rd-groups"></div>
    </section>`;

  const groups = page.querySelector('.rd-groups');
  const filters = page.querySelector('.rd-filters');
  const entries = new Map();
  const sections = [];
  let selectedFilter = 'all';
  const makeFilter = (value, label) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.rankFilter = value;
    button.textContent = label;
    button.setAttribute('aria-pressed', String(value === selectedFilter));
    button.onclick = () => {
      selectedFilter = value;
      for (const tab of filters.children) tab.setAttribute('aria-pressed', String(tab.dataset.rankFilter === value));
      groups.dataset.filtered = String(value !== 'all');
      let visible = 0;
      for (const section of sections) {
        section.element.hidden = value !== 'all' && section.element.dataset.rankBand !== value;
        if (!section.element.hidden) visible += section.units.length;
      }
      page.querySelector('[data-rank-results]').textContent = label + ' 수업 ' + visible + '개 표시';
    };
    filters.append(button);
  };
  makeFilter('all', '전체');
  for (const band of bands) {
    const units = rankCourse.filter(entry => entry.rank <= band.start && entry.rank > band.start - 10);
    const element = document.createElement('section');
    element.className = 'rd-band rd-' + band.theme;
    element.dataset.rankBand = band.start;
    const heading = 'rd-band-title-' + band.start;
    element.setAttribute('aria-labelledby', heading);
    element.innerHTML = `<header class="rd-band-head"><div><span class="rd-band-range"></span><h3 id="${heading}"></h3></div><span class="rd-band-status"></span></header><ol class="rd-lessons"></ol>`;
    element.querySelector('.rd-band-range').textContent = band.label;
    element.querySelector('h3').textContent = band.title;
    const list = element.querySelector('ol');
    const done = element.querySelector('.rd-band-status');
    for (const unit of units) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = lessonUrl(unit.rank);
      link.dataset.rankLink = unit.rank;
      link.innerHTML = '<span class="rd-lesson-rank"></span><span class="rd-lesson-name"></span><span class="rd-lesson-status" hidden>완료</span>';
      link.querySelector('.rd-lesson-rank').textContent = unit.rank + '급';
      link.querySelector('.rd-lesson-name').textContent = unit.title;
      entries.set(unit.rank, link.querySelector('.rd-lesson-status'));
      item.append(link);
      list.append(item);
    }
    groups.append(element);
    sections.push({ element, units, done });
    makeFilter(String(band.start), band.label);
  }

  function refreshProgress() {
    const progress = getRankProgress();
    const completed = new Set(progress.completed);
    const preferredRank = getStudyRank();
    const selected = rankCourse.find(unit => unit.rank === preferredRank) || rankCourse[0];
    let target = selected;
    if (completed.has(selected.rank) && progress.nextRank !== null) {
      target = rankCourse.find(unit => unit.rank < selected.rank && !completed.has(unit.rank)) ||
        rankCourse.find(unit => unit.rank === progress.nextRank);
    }
    const reviewing = completed.has(target.rank);
    page.querySelector('.rd-study-context').textContent = reviewing ? '다시 볼 수업' : '이번에 공부할 수업';
    page.querySelector('#rd-study-title').textContent = target.rank + '급 · ' + target.title;
    page.querySelector('.rd-study-goal').textContent = target.goal;
    const primary = page.querySelector('[data-rank-continue]');
    primary.href = lessonUrl(target.rank);
    primary.textContent = target.rank + (reviewing ? '급 복습하기' : '급 수업 열기');
    const review = page.querySelector('[data-rank-review]');
    review.hidden = target === selected;
    if (!review.hidden) {
      review.href = lessonUrl(selected.rank);
      review.textContent = selected.rank + '급 다시 보기';
    }
    page.querySelector('[data-rank-count]').textContent = progress.count + ' / ' + progress.total + '개 완료';
    const meter = page.querySelector('[data-rank-progress]');
    meter.max = progress.total;
    meter.value = progress.count;
    for (const [rank, status] of entries) status.hidden = !completed.has(rank);
    for (const section of sections) {
      const count = section.units.filter(unit => completed.has(unit.rank)).length;
      section.done.textContent = count + ' / ' + section.units.length + ' 완료';
    }
  }
  function onStorage(event) {
    if (event.key === null || event.key === 'dolmaru.study.rank.v1' || event.key.startsWith('dolmaru.rank.completed.v1.')) refreshProgress();
  }
  refreshProgress();
  window.addEventListener('storage', onStorage);
  container.replaceChildren(page);
  return () => window.removeEventListener('storage', onStorage);
}
