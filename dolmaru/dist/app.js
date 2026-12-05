import { getDailyLesson, getLearningProgress, lessons, levels, renderLearn, renderResources, resources } from './learn.js';
import { renderGame } from './game.js';
import { getRankProgress, renderRankClass } from './rank-class.js';
import { renderRankDirectory } from './rank-directory.js';
import { getStudyRank, rankCourse } from './rank-course.js';

const main = document.querySelector('#main');
const titles = { home: '학습 홈', rank: '급수별 교실', learn: '커리큘럼', resources: '자료실', game: 'AI 대국', progress: '나의 학습' };
const courses = {
  beginner: { title: '바둑의 첫걸음', summary: '착수와 활로, 돌을 잡고 잇는 법' },
  intermediate: { title: '전술과 수읽기', summary: '집과 두 눈, 양단수와 축의 원리' },
  advanced: { title: '실전 심화 연구', summary: '환격과 패싸움, 수상전의 급소' },
};
const paths = {
  book: '<path d="M3 4.5c3.4-.8 6.2.1 9 2 2.8-1.9 5.6-2.8 9-2v14c-3.5-.7-6.2 0-9 2-2.8-2-5.5-2.7-9-2zM12 6.5v14"/>',
  play: '<path d="m7.5 4.5 12 7.5-12 7.5z"/>',
  grid: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M9 4v16m6-16v16M4 9h16M4 15h16"/>',
  layers: '<path d="m3 8 9-5 9 5-9 5zM4 12l8 4.5 8-4.5M4 16l8 4.5 8-4.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M7.5 3v4m9-4v4M4 10h16"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  link: '<path d="M10 5H5v14h14v-5M14 4h6v6M20 4l-9 9"/>',
  collection: '<path d="M4 4h4v16H4zm7 0h3v16h-3zm5 1 3-.8 4 15-3 .8z"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  bars: '<path d="M4 20h16M6.5 16v-4m5 4V5m5 11V9"/>',
};
function icon(name) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + paths[name] + '</svg>';
}
function sectionHeading(title, note, link) {
  return '<div class="section-heading"><h2>' + title + '</h2>' + (link ? '<a class="section-link" href="' + link + '">' + note + '</a>' : note) + '</div>';
}
function lessonUrl(lesson) {
  return '#/learn/' + lesson.level + '/' + lesson.id;
}
function nextLesson(progress) {
  return lessons.find(lesson => !progress.completed.includes(lesson.id)) || lessons[0];
}
function miniBoard(lesson) {
  const unit = 12, pad = 10, side = (lesson.size - 1) * unit + 2 * pad;
  const edge = side - pad;
  let grid = '';
  for (let line = 0; line < lesson.size; line++) {
    const p = pad + line * unit;
    grid += 'M' + p + ' ' + pad + 'V' + edge + 'M' + pad + ' ' + p + 'H' + edge;
  }
  const stones = lesson.stones.map(({x,y,color}) => '<circle cx="' + (pad + x * unit) + '" cy="' + (pad + y * unit) + '" r="5.5" fill="' + (color === 1 ? '#282b25' : '#fffaf0') + '" stroke="' + (color === 1 ? '#1c211e' : '#b4a27d') + '" stroke-width=".8"/>').join('');
  const stars = [2,6].flatMap(x => [2,6].map(y => '<circle cx="' + (pad + x * unit) + '" cy="' + (pad + y * unit) + '" r="1.45"/>')).join('');
  return '<svg class="mini-board" role="img" aria-label="오늘의 문제 시작 배치" viewBox="0 0 ' + side + ' ' + side + '"><path d="' + grid + '" fill="none" stroke="#88774f" stroke-width=".7"/><g fill="#756440">' + stars + '</g>' + stones + '</svg>';
}
function courseCard(level) {
  const items = lessons.filter(lesson => lesson.level === level.id);
  return '<a class="course-card ' + level.id + '" href="#/learn/' + level.id + '"><div class="course-art"><span class="level-tag">' + level.title + '</span></div><div class="course-info"><h3>' + courses[level.id].title + '</h3><p>' + courses[level.id].summary + '</p><div class="course-meta"><span>' + icon('book') + items.length + '개 강의</span><span>' + icon('clock') + items.reduce((sum,item) => sum + item.minutes, 0) + '분</span></div></div></a>';
}
function dailyPanel() {
  const date = new Date();
  const daily = getDailyLesson(date);
  const level = levels.find(level => level.id === daily.level);
  const day = new Intl.DateTimeFormat('ko-KR', {month:'long',day:'numeric'}).format(date);
  return '<section class="daily-section">' + sectionHeading('오늘의 한 수','<span class="day-date">' + icon('calendar') + day + '</span>') + '<div class="daily-card"><div class="daily-top"><span class="daily-icon">' + icon('sun') + '</span><span>매일 바뀌는 연습 문제</span></div><div class="daily-middle">' + miniBoard(daily) + '<div><span class="daily-level">' + level.title + ' <i>·</i> 흑 차례</span><h3>' + daily.title + '</h3><p>' + daily.summary + '</p></div></div><a class="daily-button" href="' + lessonUrl(daily) + '">' + icon('grid') + '문제 풀기</a></div></section>';
}
function resourceRow() {
  const picks = ['rules', 'videos', 'eyes'];
  return '<section class="home-resources">' + sectionHeading('추천 학습 자료','자료실 열기','#/resources') + '<div class="resource-row">' + picks.map((id,i) => {
    const item = resources.find(source => source.id === id);
    return '<a class="resource-short" href="' + item.url + '" target="_blank" rel="noopener noreferrer"><span class="source-icon source-' + i + '">' + icon(['book','video','collection'][i]) + '</span><span><small>' + item.provider + '</small><strong>' + item.title + '</strong></span><i aria-label="새 창에서 열기">' + icon('link') + '</i></a>';
  }).join('') + '</div></section>';
}
function home() {
  let active = false;
  try { const saved = JSON.parse(localStorage.getItem('dolmaru.game.v1')); active = Array.isArray(saved?.moves) && saved.moves.length > 0 && !saved.finalized; } catch {}
  main.innerHTML = '<div class="wrap home"><section class="hero"><div class="hero-copy"><div class="hero-label"><span></span>바둑 학습 스튜디오</div><h1>첫 수부터, 깊은 수까지.</h1><p>내 급수에 맞는 한 수를 배우고,<br class="mobile-break"> 릴라 제로와의 대국에서 써 보세요.</p><div class="hero-actions"><a class="hero-primary" href="#/game">' + icon('play') + (active ? '대국 이어 두기' : 'AI 대국 시작') + '</a><a class="hero-secondary" href="#/rank">' + icon('book') + '급수별로 배우기</a></div></div></section><div class="learning-row"><section class="course-section">' + sectionHeading('단계별 커리큘럼','전체 보기','#/learn') + '<div class="course-list">' + levels.map(courseCard).join('') + '</div></section>' + dailyPanel() + '</div>' + resourceRow() + '</div>';
}
function rankProgressSection() {
  const course = rankCourse.find(item => item.rank === getStudyRank());
  const progress = getRankProgress();
  return `<section class="rank-summary"><div><h2>급수별 교실</h2>
    <p>${course.rank}급 · ${course.title}</p>
    <div class="rank-summary-progress"><progress value="${progress.count}" max="${progress.total}" aria-label="급수별 확인 문제 진도"></progress>
      <span>확인 문제 ${progress.count} / ${progress.total}개 완료</span></div></div>
    <a class="small-cta" href="#/rank/${course.rank}">${course.rank}급 교실 열기</a></section>`;
}
function progressView() {
  const p = getLearningProgress();
  let games = 0;
  try { games = Number.parseInt(localStorage.getItem('dolmaru.games.completed.v1'),10) || 0; } catch {}
  const remaining = nextLesson(p);
  main.innerHTML = '<div class="wrap progress-page"><div class="page-crumb"><a href="#/home">학습 홈</a> / 나의 학습</div><h1>나의 학습</h1><p class="page-desc">이 브라우저에 저장된 강의 진도와 대국 기록입니다.</p><div class="stats">' + [['완료한 강의',p.count + ' / ' + p.total + '강','book'],['강의 진도',Math.round(100*p.count/p.total) + '%','bars'],['마친 대국',games + '국','grid']].map(([label,value,ico]) => '<div>' + icon(ico) + '<small>' + label + '</small><strong>' + value + '</strong></div>').join('') + '</div>' + rankProgressSection() + '<div class="progress-heading"><h2>과정별 진도</h2><a class="small-cta" href="' + lessonUrl(remaining) + '">' + (p.count && p.count < p.total ? '다음 강의 듣기' : p.count ? '다시 학습하기' : '첫 강의 시작') + '</a></div><div class="progress-courses">' + levels.map(level => {
    const info = p.byLevel[level.id];
    return '<section><h3>' + courses[level.id].title + '<small>' + info.done + ' / ' + info.total + '강</small></h3><progress value="' + info.done + '" max="' + info.total + '" aria-label="' + level.title + ' 진도"></progress>' + lessons.filter(item => item.level === level.id).map(item => '<a href="' + lessonUrl(item) + '"><span>' + item.title + '</span><small>' + (p.completed.includes(item.id) ? '완료' : '학습하기') + '</small></a>').join('') + '</section>';
  }).join('') + '</div></div>';
}
let dispose;
function route() {
  if (typeof dispose === 'function') dispose();
  dispose = undefined;
  const [,requested,level,lessonId,origin,rankParam] = location.hash.split('/');
  const page = Object.hasOwn(titles,requested) ? requested : 'home';
  document.title = titles[page] + ' · 돌마루 바둑 스튜디오';
  document.querySelectorAll('[data-nav]').forEach(link => {
    if (link.dataset.nav === page) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  main.replaceChildren();
  const onBack = () => { location.hash = '/home'; };
  if (page === 'learn') {
    const fromRank = origin === 'rank' && rankCourse.find(item => String(item.rank) === rankParam && item.lessonId === lessonId);
    dispose = renderLearn(main,{onBack,level,lessonId,fromRank:fromRank?.rank,onNavigate:({level,lessonId}) => { location.hash = ['/learn',level,lessonId].filter(Boolean).join('/'); }});
  } else if (page === 'rank') {
    const unit = rankCourse.find(item => String(item.rank) === level);
    if (unit) {
      document.title = unit.rank + '급 ' + unit.title + ' · 돌마루 바둑 스튜디오';
      dispose = renderRankClass(main, level);
    } else dispose = renderRankDirectory(main);
  } else if (page === 'game') dispose = renderGame(main,{onBack});
  else if (page === 'resources') dispose = renderResources(main,{onBack});
  else if (page === 'progress') progressView();
  else home();
  window.scrollTo(0,0);
}
window.addEventListener('hashchange', () => { route(); main.focus({preventScroll:true}); });
document.querySelector('.skip-link').addEventListener('click', event => { event.preventDefault(); main.focus(); });
route();
