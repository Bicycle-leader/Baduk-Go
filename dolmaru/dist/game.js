import { createGame, play, pass, undo, suggest, score, coordinate, groupAt, isSettledPosition, shouldAcceptEndgamePass } from './engine.js';
import { renderChatTurn } from './chat-turn.js';
import { archiveGame } from './game-archive.js';
import { createLearningPanel } from './learning-panel.js';
import { rankCourse, getStudyRank, setStudyRank } from './rank-course.js';
import { describeRankPosition } from './game-coach.js';
import { assessMove } from './move-feedback.js';
import { createVoiceCoach } from './voice-coach.js';

const GAME_KEY = 'dolmaru.game.v1';
const COUNT_KEY = 'dolmaru.games.completed.v1';
const RECORDS_KEY = 'dolmaru.games.records.v1';
const LEVELS = { easy: '입문', medium: '중급', hard: '고급' };
const OPPONENTS = { leela: '릴라 제로', local: '돌마루 AI', chat: 'ChatGPT' };
const COLS = 'ABCDEFGHJKLMNOPQRSTUVWXYZ';
const NS = 'http://www.w3.org/2000/svg';
let boardCount = 0;
let unsavedSession = null;

function svgNode(name, attrs, text) {
  const el = document.createElementNS(NS, name);
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
  if (text !== undefined) el.textContent = text;
  return el;
}

const iconPaths = {
  undo: '<path d="m8 4-5 5 5 5M4 9h10a6 6 0 0 1 0 12"/>',
  hint: '<path d="M8.5 16c0-2.4-3-3.2-3-7a6.5 6.5 0 0 1 13 0c0 3.8-3 4.6-3 7M9 17h6m-5 4h4"/>',
  pass: '<path d="m5 12 7-6v12l-7-6Zm13-6v12"/>',
  settings: '<path d="M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11"/><circle cx="10" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  book: '<path d="M12 6.5C8.5 4 5.5 4 2.5 5v14c3-1 6-1 9.5 1.5m0-14C15.5 4 18.5 4 21.5 5v14c-3-1-6-1-9.5 1.5v-14Z"/>',
  history: '<circle cx="12" cy="12" r="8.5"/><path d="M12 6.5v6l4 2"/>',
  trophy: '<path d="M7 3h10v5c0 4-2 6-5 6s-5-2-5-6V3ZM7 5H3v2a4 4 0 0 0 5 4m9-6h4v2a4 4 0 0 1-5 4m-4 3v5m-4 2h8"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  board: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M9 4v16m6-16v16M4 9h16M4 15h16"/>',
};

function icon(name) {
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name]}</svg>`;
}

function flatStones(size, stones) {
  if (stones?.length === size * size && typeof stones[0] === 'number') return stones;
  const result = new Array(size * size).fill(0);
  for (const point of stones || []) {
    if (point && Number.isInteger(point.x) && Number.isInteger(point.y) && point.x >= 0 && point.x < size && point.y >= 0 && point.y < size) {
      result[point.y * size + point.x] = ({ black: 1, white: 2 })[point.color] || Number(point.color) || 0;
    }
  }
  return result;
}

export function createBoard({ size = 9, stones = [], onPlay, lastMove, hint, label = '바둑판', disabled = false, markers = [], territory = [], dead = [], toPlay = 1, markingDead = false }) {
  const id = `dm-board-${++boardCount}`;
  const live = typeof onPlay === 'function' && !disabled;
  const cells = flatStones(size, stones);
  const step = 32;
  const margin = 27;
  const extent = margin + (size - 1) * step;
  const side = extent + margin;
  const pos = i => margin + step * i;
  const cellIndex = point => point && (Number.isInteger(point) ? point : point.y * size + point.x);
  const lastIndex = lastMove == null ? -1 : cellIndex(lastMove);
  const hintIndex = hint == null ? -1 : cellIndex(hint);
  const deadSet = new Set(dead);
  const wrapper = document.createElement('div');
  wrapper.className = 'dm-goban';
  const svg = svgNode('svg', { viewBox: `0 0 ${side} ${side}`, role: live ? 'grid' : 'img', 'aria-label': label, 'aria-describedby': `${id}-desc`, preserveAspectRatio: 'xMidYMid meet' });
  if (live) {
    svg.setAttribute('aria-rowcount', size);
    svg.setAttribute('aria-colcount', size);
  }
  wrapper.append(svg);
  svg.append(svgNode('desc', { id: `${id}-desc` }, live ? '방향키로 교차점을 옮기고 Enter 또는 스페이스 키로 선택합니다.' : '위쪽에서 아래쪽으로 행 번호가 작아집니다.'));
  const defs = svgNode('defs', {});
  defs.innerHTML = `<linearGradient id="${id}-wood" x1="0" y1="0" x2=".95" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#e9c99b"/><stop offset=".5" stop-color="#e5bd86"/><stop offset="1" stop-color="#dcb27c"/></linearGradient><radialGradient id="${id}-black" cx="34%" cy="24%" r="80%"><stop stop-color="#62635c"/><stop offset=".39" stop-color="#353832"/><stop offset=".82" stop-color="#20221e"/><stop offset="1" stop-color="#141613"/></radialGradient><radialGradient id="${id}-white" cx="32%" cy="25%" r="84%"><stop stop-color="#fffefa"/><stop offset=".55" stop-color="#f7f6ef"/><stop offset=".87" stop-color="#e3e0d5"/><stop offset="1" stop-color="#c9c5b8"/></radialGradient>`;
  svg.append(defs, svgNode('rect', { width: side, height: side, fill: `url(#${id}-wood)`, 'aria-hidden': true }));
  const grain = svgNode('g', { fill: 'none', 'aria-hidden': true, 'pointer-events': 'none' });
  for (let i = 1; i <= side / 5; i++) {
    const y = i * 5 + Math.sin(i * 1.23) * 2;
    const wave = 1.5 + 1.7 * Math.sin(i * .72);
    grain.append(svgNode('path', { d: `M0 ${y} Q${side * .24} ${y - wave} ${side * .5} ${y + wave * .3} T${side} ${y + wave}`, stroke: i % 4 ? '#956537' : '#fff0ce', opacity: i % 4 ? '.06' : '.17', 'stroke-width': i % 4 ? '.55' : '1.1' }));
  }
  svg.append(grain);
  const decor = svgNode('g', { 'aria-hidden': true, 'pointer-events': 'none' });
  let gridPath = '';
  for (let i = 0; i < size; i++) {
    gridPath += `M${pos(i)} ${margin}V${extent}M${margin} ${pos(i)}H${extent}`;
    const coord = { fill: '#634b30', 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': 'system-ui,sans-serif', 'font-weight': '550', 'font-size': size > 13 ? 11 : 9 };
    decor.append(svgNode('text', { ...coord, x: pos(i), y: margin * .4 }, COLS[i]), svgNode('text', { ...coord, x: pos(i), y: side - margin * .36 }, COLS[i]), svgNode('text', { ...coord, x: margin * .38, y: pos(i) }, size - i), svgNode('text', { ...coord, x: side - margin * .38, y: pos(i) }, size - i));
  }
  decor.append(svgNode('path', { d: gridPath, fill: 'none', stroke: '#715535', 'stroke-width': '.92' }), svgNode('rect', { x: margin, y: margin, width: extent - margin, height: extent - margin, stroke: '#664e32', 'stroke-width': '1.3', fill: 'none' }));
  const mid = (size - 1) / 2;
  const offset = size < 12 ? 2 : 3;
  const stars = size >= 13 ? [offset, mid, size - 1 - offset].flatMap(x => [offset, mid, size - 1 - offset].map(y => [x, y])) : [[offset, offset], [size - 1 - offset, offset], [mid, mid], [offset, size - 1 - offset], [size - 1 - offset, size - 1 - offset]];
  for (const [x, y] of stars) decor.append(svgNode('circle', { cx: pos(x), cy: pos(y), r: '2.4', fill: '#59442e' }));
  svg.append(decor);
  const markerByIndex = new Map(markers.map(marker => [cellIndex(marker), marker]));
  const focusStart = Math.floor(size / 2) * size + Math.floor(size / 2);
  for (let y = 0; y < size; y++) {
    const row = svgNode('g', live ? { role: 'row', 'aria-rowindex': y + 1 } : {});
    for (let x = 0; x < size; x++) {
      const idx = y * size + x, stone = cells[idx];
      const cell = svgNode('g', { transform: `translate(${pos(x)} ${pos(y)})`, class: 'dm-goban-cell', ...(live ? { role: 'gridcell', 'aria-label': `${COLS[x]}${size - y}, ${['빈 점', '흑돌', '백돌'][stone]}${deadSet.has(idx) ? ', 사석' : ''}`, tabindex: idx === focusStart ? 0 : -1, 'aria-colindex': x + 1, 'data-idx': idx } : {}) });
      if (stone) {
        const stoneLayer = svgNode('g', { opacity: deadSet.has(idx) ? '.42' : '1' });
        stoneLayer.append(svgNode('ellipse', { cx: '.7', cy: '2.1', rx: '14.2', ry: '14.4', fill: '#4a3927', opacity: '.23' }), svgNode('circle', { r: '14.35', fill: `url(#${id}-${stone === 1 ? 'black' : 'white'})`, stroke: stone === 1 ? '#20231d' : '#b6b0a2', 'stroke-width': '.5' }));
        cell.append(stoneLayer);
      }
      if (territory[idx] && (!stone || deadSet.has(idx))) cell.append(svgNode('rect', { x: -4.1, y: -4.1, width: 8.2, height: 8.2, rx: '.8', fill: territory[idx] === 1 ? '#30342c' : '#fffdf4', stroke: '#72634d', 'stroke-width': '.7' }));
      if (lastIndex === idx && stone && !deadSet.has(idx)) cell.append(svgNode('circle', { r: '4.5', fill: 'none', stroke: stone === 1 ? '#f8f4e4' : '#485149', 'stroke-width': '1.65' }));
      if (hintIndex === idx && !stone) cell.append(svgNode('circle', { r: '9', fill: '#dcebd9', stroke: '#37735f', 'stroke-width': '1.6' }), svgNode('circle', { r: '3.2', fill: '#37735f' }));
      if (markerByIndex.has(idx)) {
        const marker = markerByIndex.get(idx);
        if (!stone) cell.append(svgNode('circle', { r: marker.predicted ? '12' : '10', fill: marker.predicted ? '#245741' : '#e6c28f' }));
        cell.append(svgNode('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: stone === 1 || marker.predicted ? '#fff' : '#254e3e', 'font-size': '14', 'font-family': 'system-ui,sans-serif', 'font-weight': '700' }, marker.text));
      }
      if (live) {
        if (!stone && !markingDead) cell.append(svgNode('circle', { r: '13.5', class: 'dm-goban-preview', fill: toPlay === 2 ? '#fffdf7' : '#29352e', 'pointer-events': 'none' }));
        cell.append(svgNode('rect', { x: -15.4, y: -15.4, width: 30.8, height: 30.8, rx: '3.2', class: 'dm-goban-focus', 'pointer-events': 'none' }), svgNode('rect', { x: -16, y: -16, width: 32, height: 32, fill: 'transparent' }));
      }
      row.append(cell);
    }
    svg.append(row);
  }
  if (live) {
    svg.addEventListener('focusin', event => {
      const cell = event.target.closest('[data-idx]');
      if (!cell) return;
      svg.querySelector('[tabindex="0"]')?.setAttribute('tabindex', '-1');
      cell.setAttribute('tabindex', '0');
    });
    svg.addEventListener('click', event => {
      const cell = event.target.closest('[data-idx]');
      if (!cell) return;
      const idx = Number(cell.dataset.idx);
      onPlay(idx % size, Math.floor(idx / size));
    });
    svg.addEventListener('keydown', event => {
      const cell = event.target.closest('[data-idx]');
      if (!cell) return;
      const idx = Number(cell.dataset.idx), x = idx % size, y = Math.floor(idx / size);
      const next = { ArrowUp: Math.max(0, y - 1) * size + x, ArrowDown: Math.min(size - 1, y + 1) * size + x, ArrowLeft: y * size + Math.max(0, x - 1), ArrowRight: y * size + Math.min(size - 1, x + 1), Home: y * size, End: y * size + size - 1 };
      if (event.key in next) {
        event.preventDefault();
        svg.querySelector(`[data-idx="${next[event.key]}"]`)?.focus();
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onPlay(x, y);
      }
    });
  }
  return wrapper;
}

function newSession(size = 19, level = 'easy', human = 1, opponent = 'leela') {
  return { state: createGame(size), level, human: opponent === 'chat' ? 1 : human, opponent, id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`, dead: [], endReason: null, finalized: false };
}

function loadSession() {
  if (unsavedSession) return unsavedSession;
  try {
    const record = JSON.parse(localStorage.getItem(GAME_KEY));
    if (!record || ![9, 13, 19].includes(record.size) || !Object.hasOwn(LEVELS, record.level) || ![1, 2].includes(record.human) || !Array.isArray(record.moves) || typeof record.id !== 'string') return newSession();
    let state = createGame(record.size);
    for (const idx of record.moves) {
      if (idx !== null && (!Number.isInteger(idx) || idx < 0 || idx >= state.board.length)) return newSession();
      const result = idx === null ? pass(state) : play(state, idx);
      if (!result.ok) return newSession();
      state = result.state;
    }
    const endReason = state.finished ? 'passes' : record.endReason === 'manual' ? 'manual'
      : record.endReason === 'settled' && record.finalized === true ? 'settled' : null;
    const dead = endReason && Array.isArray(record.dead) ? record.dead.filter(idx => Number.isInteger(idx) && state.board[idx]) : [];
    const opponent = Object.hasOwn(OPPONENTS, record.opponent) && (record.opponent !== 'leela' || state.size === 19) ? record.opponent : 'local';
    return { state, level: record.level, human: opponent === 'chat' ? 1 : record.human, opponent, id: record.id, dead, endReason, finalized: Boolean(endReason) && record.finalized === true };
  } catch { return newSession(); }
}

function completedRecords() {
  const records = JSON.parse(localStorage.getItem(RECORDS_KEY) || '[]');
  return Array.isArray(records) ? records : [];
}

function saveSession(session) {
  const { state, level, human, opponent, id, dead, endReason, finalized } = session;
  try {
    localStorage.setItem(GAME_KEY, JSON.stringify({ size: state.size, moves: state.moves.map(move => move.index), level, human, opponent, id, dead, endReason, finalized }));
    if (finalized) {
      const records = completedRecords();
      if (!records.includes(id)) records.push(id);
      localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
      localStorage.setItem(COUNT_KEY, String(records.length));
    }
    unsavedSession = null;
    return true;
  } catch {
    unsavedSession = session;
    return false;
  }
}

const colorName = color => color === 1 ? '흑' : '백';
const stoneIcon = color => `<span class="dm-stone ${color === 1 ? 'black' : 'white'}" aria-hidden="true"></span>`;

function describeMove(index, color, size) {
  return colorName(color) + ' ' + (index === null ? '한 수 쉼' : coordinate(index, size));
}

function comparisonModal(review, observed, onClose) {
  const { before, move, feedback, ply } = review;
  const after = move.index === null ? pass(before).state : play(before, move.index).state;
  const alternative = play(before, feedback.alternative).state;
  const forecast = feedback.reply === null ? null : play(after, feedback.reply).state;
  const dialog = document.createElement('dialog');
  dialog.className = 'dm-game-dialog dm-variation-dialog';
  dialog.setAttribute('aria-labelledby', 'dm-variation-title');
  dialog.innerHTML = `
    <header class="dm-dialog-head"><h2 id="dm-variation-title"></h2><button type="button" data-close aria-label="비교판 닫기">${icon('close')}</button></header>
    <div class="dm-variation-tabs" role="group" aria-label="비교할 수순">
      <button type="button" data-key="feedback-before">두기 전</button>
      <button type="button" data-key="feedback-actual">실제 대국</button>
      <button type="button" data-key="feedback-reply">예상 응수</button>
      <button type="button" data-key="feedback-alternative">대안 수</button>
    </div>
    <div class="dm-variation-board"></div>
    <p class="dm-variation-caption" role="status"></p>`;
  dialog.querySelector('h2').textContent = ply + '수 비교';
  const tabs = [...dialog.querySelectorAll('[data-key]')];
  tabs[2].hidden = !forecast;
  const name = (idx, color) => describeMove(idx, color, before.size);
  const ownMove = name(move.index, move.color);
  const altMove = name(feedback.alternative, move.color);
  let branch = 'feedback-before';
  function render() {
    let position = before, last = null, markers = [], caption;
    if (branch === 'feedback-before') {
      if (move.index !== null) markers.push({ x: move.index % before.size, y: Math.floor(move.index / before.size), text: 'A', predicted: true });
      markers.push({ x: feedback.alternative % before.size, y: Math.floor(feedback.alternative / before.size), text: 'B', predicted: true });
      caption = '두기 전 국면입니다. ' + (move.index === null ? '실제 수는 한 수 쉼입니다.' : 'A는 실제 수 ' + ownMove + '입니다.') + ' B는 대안 ' + altMove + '입니다.';
    } else if (branch === 'feedback-actual') {
      position = observed ? (observed.index === null ? pass(after) : play(after, observed.index)).state : after;
      last = observed ? observed.index : move.index;
      caption = '내가 둔 수는 ' + ownMove + '입니다.' + (observed ? ' 실제 상대 응수는 ' + name(observed.index, observed.color) + '입니다.' : ' 이 국면까지 기보에 기록됐습니다.');
    } else if (branch === 'feedback-reply') {
      position = forecast;
      last = feedback.reply;
      caption = ownMove + ' 뒤에 상대가 ' + name(feedback.reply, 3 - move.color) + '에 둔다고 가정한 국면입니다.';
    } else {
      position = alternative;
      last = feedback.alternative;
      caption = '같은 시작 국면에서 ' + altMove + '에 두었을 때의 모습입니다.';
    }
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.key === branch));
    dialog.querySelector('.dm-variation-board').replaceChildren(createBoard({
      size: before.size, stones: position.board, lastMove: last, markers, label: caption,
    }));
    dialog.querySelector('.dm-variation-caption').textContent = caption;
  }
  for (const tab of tabs) tab.onclick = () => { branch = tab.dataset.key; render(); };
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  dialog.addEventListener('close', () => { dialog.remove(); onClose(); }, { once: true });
  render();
  return { dialog, setObserved(move) { if (move !== observed) { observed = move; render(); } } };
}

export function renderGame(container, { onBack } = {}) {
  let session = loadSession();
  let studyRank = getStudyRank();
  let aiTimer = null, hint = null, reviewPly = null, boardFocus = null, disposed = false;
  // Edits to a completed score stay separate from the recorded result until confirmed.
  let draftDead = null;
  let search = null, hintSearch = null, engineError = false, engineStatus = '';
  let notice = '', stored = true, coach = '', ruleError = '';
  let lastReviewed = null, comparison = null, speechEvent = 0;
  const root = document.createElement('section');
  root.className = 'dm-game';
  container.replaceChildren(root);
  let settingsDialog = null;
  const voice = createVoiceCoach();
  const learning = createLearningPanel(() => { stopHint(); hint = null; draw(); });

  function persist() { stored = saveSession(session); }

  function saveResult() {
    const archived = archiveGame(session, score(session.state, session.dead).winner);
    persist();
    if (!archived) notice = '기기 저장 공간을 사용할 수 없어 이 창에 학습용 기보를 보관합니다.';
  }

  function checkAutomaticEnd() {
    if (session.finalized || session.endReason === 'manual') return false;
    const state = session.state;
    const reason = state.finished ? 'passes' : isSettledPosition(state) ? 'settled' : null;
    if (!reason) return false;
    clearFeedback();
    session.endReason = reason;
    session.finalized = true;
    hint = null; notice = ''; coach = '';
    saveResult();
    return true;
  }

  function recordMove(next) {
    session.state = next;
    if (!checkAutomaticEnd()) persist();
  }

  function openScore() {
    stopAi();
    clearFeedback();
    hint = null; coach = ''; notice = ''; reviewPly = null;
    if (session.finalized) draftDead = session.dead.slice();
    else { session.endReason = 'manual'; persist(); }
    draw();
    root.querySelector('.dm-final-result')?.focus();
  }

  function cancelScore() {
    if (session.finalized) draftDead = null;
    else { session.endReason = null; session.dead = []; persist(); }
    notice = '';
    draw();
    root.querySelector(session.finalized ? '[data-key="adjust-score"]' : '[data-key="end-game"]')?.focus({ preventScroll: true });
    aiTurn();
  }

  function confirmScore() {
    if (draftDead) session.dead = draftDead;
    draftDead = null;
    session.finalized = true;
    notice = '';
    saveResult();
    draw();
    root.querySelector('.dm-final-result')?.focus({ preventScroll: true });
  }

  // Replay from the original position, including superko history, on reload and review.
  // The move object remains the same while the asynchronous opponent adds its reply.
  function reviewLastMove(shown) {
    const i = shown.moves.findLastIndex(move => move.color === session.human);
    if (i < 0) { lastReviewed = null; return null; }
    const move = shown.moves[i];
    if (lastReviewed?.move !== move) {
      const before = undo(shown, shown.moves.length - i);
      lastReviewed = { before, move, ply: i + 1, feedback: assessMove(before, move.index) };
    }
    return lastReviewed.feedback ? lastReviewed : null;
  }

  function readFeedback(text) {
    voice.setText(text, { auto: true, key: session.id + ':' + (++speechEvent) });
  }

  function clearFeedback() {
    ruleError = '';
    voice.stop();
    if (comparison?.dialog.open) comparison.dialog.close();
  }

  function stopHint() {
    if (!hintSearch) return;
    hintSearch.abort();
    hintSearch = null;
    notice = '';
  }

  function stopAi() {
    stopHint();
    clearTimeout(aiTimer);
    aiTimer = null;
    search?.abort();
    search = null;
    engineError = false;
    engineStatus = '';
  }

  async function showHint() {
    const { state, opponent } = session;
    if (session.endReason || state.turn !== session.human || hintSearch) return;
    ruleError = '';
    learning.clear();
    hint = null;
    const controller = new AbortController();
    hintSearch = controller;
    const updateStatus = text => {
      if (controller.signal.aborted || disposed) return;
      notice = text;
      root.querySelector('.dm-notice').textContent = text;
    };
    try {
      if (opponent === 'leela') {
        notice = '릴라 제로가 추천 수를 읽고 있습니다…';
        draw();
        const { analyzeLeela } = await import('./leela/client.js');
        if (controller.signal.aborted) return;
        const choice = await analyzeLeela(state, { signal: controller.signal, onProgress: updateStatus });
        if (controller.signal.aborted || disposed || session.state !== state) return;
        const checked = choice.index === null ? pass(state) : play(state, choice.index);
        if (!checked.ok) throw new Error(checked.reason);
        hint = { index: choice.index, candidates: choice.candidates, reason: '릴라 제로가 16회 탐색해 고른 수입니다.' };
      } else hint = suggest(state, 'hard');
      notice = hint.index === null ? '한 수 쉬기를 추천합니다.' : `${coordinate(hint.index, state.size)}에 추천 수를 표시했습니다.`;
    } catch (error) {
      if (controller.signal.aborted || disposed || session.state !== state) return;
      notice = `힌트를 불러오지 못했습니다. ${error.message || '다시 시도해 주세요.'}`;
    } finally {
      if (hintSearch === controller) {
        hintSearch = null;
        if (!disposed) draw();
      }
    }
  }

  function aiTurn() {
    if (session.opponent === 'chat' || aiTimer !== null || search || session.endReason || session.state.turn === session.human || disposed) return;
    aiTimer = setTimeout(async () => {
      aiTimer = null;
      if (disposed || !root.isConnected || session.endReason || session.state.turn === session.human) return;
      const state = session.state;
      const leela = session.opponent === 'leela';
      const controller = new AbortController();
      search = controller;
      function status(text) {
        if (controller.signal.aborted || disposed) return;
        engineStatus = text;
        const node = root.querySelector('.dm-engine-status');
        if (node) node.textContent = text;
      }
      try {
        let choice;
        if (shouldAcceptEndgamePass(state)) choice = { index: null, reason: '집의 경계가 닫혀 계가를 받아들였습니다.' };
        else if (leela) {
          status('릴라 제로 엔진을 준비하고 있습니다…');
          const { analyzeLeela } = await import('./leela/client.js');
          if (controller.signal.aborted) return;
          choice = await analyzeLeela(state, { signal: controller.signal, onProgress: status });
        } else choice = suggest(state, session.level);
        if (controller.signal.aborted || disposed || session.state !== state) return;
        const result = choice.index === null ? pass(state) : play(state, choice.index);
        if (!result.ok) throw new Error(result.reason);
        const move = choice.index === null ? '한 수 쉼' : coordinate(choice.index, state.size);
        const played = `${colorName(state.turn)} ${move}`;
        if (leela) coach = choice.index === null ? '릴라 제로가 한 수 쉬었습니다.' : `릴라 제로의 응수는 ${played}입니다.`;
        else coach = choice.index === null ? 'AI가 한 수 쉬었습니다. 둘 곳이 남았으면 계속 두고, 끝났다고 판단하면 한 수 쉬기를 선택하세요.' : `${played} · ${choice.reason}`;
        notice = '';
        recordMove(result.state);
      } catch (error) {
        if (controller.signal.aborted || disposed || session.state !== state) return;
        engineError = true;
        notice = `${OPPONENTS[session.opponent]}가 응수하지 못했습니다. ${error.message || '잠시 후 다시 시도해 주세요.'}`;
      } finally {
        if (search === controller) {
          search = null;
          engineStatus = '';
          if (!disposed) draw();
        }
      }
    }, 310);
  }

  function humanMove(idx) {
    const state = session.state;
    if (session.endReason) {
      if ((session.finalized && draftDead === null) || idx === null) return;
      if (!state.board[idx]) { notice = '사석으로 표시할 돌을 선택하세요.'; draw(); return; }
      const chain = groupAt(state.board, state.size, idx).stones;
      const dead = new Set(draftDead ?? session.dead);
      const removing = dead.has(idx);
      chain.forEach(point => removing ? dead.delete(point) : dead.add(point));
      if (draftDead !== null) draftDead = [...dead];
      else { session.dead = [...dead]; persist(); }
      notice = removing ? '선택한 돌을 다시 살렸습니다.' : '선택한 돌을 사석으로 표시했습니다.';
      draw(); return;
    }
    if (state.finished || state.turn !== session.human) return;
    const result = idx === null ? pass(state) : play(state, idx);
    if (!result.ok) {
      stopHint();
      voice.stop();
      ruleError = describeMove(idx, state.turn, state.size) + '. ' + result.reason;
      notice = '';
      draw();
      readFeedback('착수할 수 없습니다. ' + ruleError);
      return;
    }
    clearFeedback();
    stopHint();
    hint = null; notice = ''; coach = '';
    recordMove(result.state);
    draw();
    if (!session.endReason && lastReviewed?.feedback) readFeedback(lastReviewed.feedback.title + '. ' + lastReviewed.feedback.message);
    aiTurn();
  }

  function rewind() {
    clearFeedback();
    stopAi();
    const state = session.state;
    const count = state.turn === session.human ? 2 : 1;
    session.state = undo(state, Math.min(state.moves.length, count));
    hint = null; reviewPly = null; notice = '직전 내 차례로 돌아왔습니다.'; coach = '';
    persist(); draw(); aiTurn();
  }

  function showSettings() {
    if (settingsDialog?.open) return;
    if (hintSearch) { stopHint(); draw(); }
    const { state, level, human, opponent } = session;
    const dialog = document.createElement('dialog');
    settingsDialog = dialog;
    dialog.className = 'dm-game-dialog';
    dialog.setAttribute('aria-labelledby', 'dm-settings-title');
    const options = (name, choices, selected) => choices.map(([value, label]) => `<label><input type="radio" name="${name}" value="${value}" ${String(value) === String(selected) ? 'checked' : ''}><span>${label}</span></label>`).join('');
    const form = document.createElement('form');
    form.innerHTML = `
      <div class="dm-dialog-head"><h2 id="dm-settings-title">새 대국 설정</h2><button type="button" data-close aria-label="닫기">${icon('close')}</button></div>
      <fieldset>
        <legend>대국 상대</legend>
        <div class="dm-game-options">${options('opponent', Object.entries(OPPONENTS), opponent)}</div>
        <p class="dm-leela-help dm-chat-help" hidden>19줄 전용입니다. 릴라 제로가 매 수 16회 탐색합니다. 첫 응수나 힌트 요청 때 엔진과 가중치를 불러옵니다. <a href="./leela/sources.html" target="_blank" rel="noopener">엔진 소스와 라이선스</a></p>
        <p class="dm-chat-help" hidden>내가 흑을 두면 대국 내용을 복사해 ChatGPT 채팅에 붙여 넣고, 백의 응수를 이곳에 입력합니다.</p>
      </fieldset>
      <fieldset>
        <legend>바둑판 크기</legend>
        <div class="dm-game-options">${options('size', [[9, '9줄'], [13, '13줄'], [19, '19줄']], state.size)}</div>
      </fieldset>
      <fieldset data-level-option>
        <legend>AI 난이도</legend>
        <div class="dm-game-options">${options('level', Object.entries(LEVELS), level)}</div>
      </fieldset>
      <fieldset data-color-option>
        <legend>내 돌</legend>
        <div class="dm-game-options">${options('human', [[1, `${stoneIcon(1)} 흑 · 선공`], [2, `${stoneIcon(2)} 백 · 후공`]], human)}</div>
      </fieldset>
      <p class="dm-dialog-note">${state.moves.length && !session.finalized ? '새 대국을 시작하면 현재 대국을 교체합니다.' : '흑이 먼저 두고, 백은 덤 7.5집을 받습니다.'}</p>
      <button class="dm-game-primary" type="submit">새 대국 시작</button>`;
    dialog.append(form); root.append(dialog);
    let flexibleSize = state.size, previousOpponent = opponent;
    const toggleLocalOptions = () => {
      const selected = form.elements.opponent.value;
      const leela = selected === 'leela';
      const chat = selected === 'chat';
      if (leela && previousOpponent !== 'leela') flexibleSize = Number(form.elements.size.value);
      if (leela) form.elements.size.value = '19';
      else if (previousOpponent === 'leela') form.elements.size.value = String(flexibleSize);
      previousOpponent = selected;
      for (const radio of form.querySelectorAll('[name="size"]')) radio.disabled = leela && radio.value !== '19';
      form.querySelector('.dm-leela-help').hidden = !leela;
      form.querySelector('.dm-chat-help:not(.dm-leela-help)').hidden = !chat;
      for (const [selector, hidden] of [['[data-level-option]', selected !== 'local'], ['[data-color-option]', chat]]) {
        const field = form.querySelector(selector);
        field.disabled = hidden;
        field.hidden = hidden;
      }
    };
    form.onchange = toggleLocalOptions;
    toggleLocalOptions();
    form.querySelector('[data-close]').onclick = () => dialog.close();
    dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
    dialog.addEventListener('close', () => { dialog.remove(); settingsDialog = null; root.querySelector('[data-key="settings"]')?.focus(); }, { once: true });
    form.onsubmit = event => {
      event.preventDefault();
      const values = new FormData(form);
      clearFeedback();
      stopAi();
      session = newSession(Number(values.get('size')), values.get('level') || 'easy', Number(values.get('human')) || 1, values.get('opponent'));
      draftDead = null;
      hint = null; reviewPly = null; boardFocus = null; notice = ''; coach = '';
      dialog.close(); persist(); draw(); aiTurn();
    };
    dialog.showModal();
  }

  function draw() {
    const { state, human, level, finalized, opponent } = session;
    const isChat = opponent === 'chat';
    const isLeela = opponent === 'leela';
    const ended = Boolean(session.endReason);
    const isScoring = ended && (!finalized || draftDead !== null);
    const isThinking = !ended && state.turn !== human;
    const reviewing = finalized && reviewPly !== null && reviewPly < state.moves.length;
    const shown = reviewPly == null ? state : undo(state, state.moves.length - reviewPly);
    const shownHint = reviewPly === null ? hint : null;
    const lesson = rankCourse.find(entry => entry.rank === studyRank);
    const guidance = describeRankPosition(shown, human, studyRank, shownHint);
    const reviewed = !ended || reviewing ? reviewLastMove(shown) : null;
    const observed = reviewed ? shown.moves[reviewed.ply] : null;
    const predictionStatus = ended && !reviewing
      ? finalized ? '복기할 수순을 선택하면 그때의 다음 수를 예측할 수 있습니다.' : '계가를 확정하면 기보를 복기하며 예측할 수 있습니다.'
      : isThinking ? '내 차례에 다음 수를 예측할 수 있습니다.' : '';
    const markers = learning.setPosition(shown, state, predictionStatus);
    const last = shown.moves.at(-1);
    const dead = draftDead ?? session.dead;
    const scored = ended ? score(state, dead) : null;
    const resultText = scored?.winner ? `${colorName(scored.winner)} ${scored.margin}집 승` : '무승부';
    const phase = isScoring ? '계가 중' : finalized ? '대국 종료 · ' + resultText : isThinking ? (engineError ? '응수 대기' : isChat ? 'ChatGPT의 차례' : 'AI의 차례') : '나의 차례';
    const endText = isScoring ? '판에서 죽은 돌을 눌러 사석을 표시하세요. 다시 누르면 살아 있는 돌로 되돌립니다.'
      : session.endReason === 'passes' ? '흑과 백이 연속으로 한 수씩 쉬어 자동으로 대국을 마쳤습니다.'
      : session.endReason === 'settled' ? '양쪽이 더 얻을 곳이 없어 자동으로 대국을 마쳤습니다.'
      : '계가를 확정해 대국을 마쳤습니다.';
    const prev = root.contains(document.activeElement) ? document.activeElement : null;
    const key = prev?.dataset.key;
    if (prev?.dataset.idx !== undefined) boardFocus = Number(prev.dataset.idx);
    else if (prev) boardFocus = null;
    const main = document.createElement('div');
    main.className = 'dm-game-main';
    main.innerHTML = `
      <header class="dm-game-head">
        <div class="dm-game-nav">
          <nav class="dm-game-links" aria-label="학습 메뉴">
            <a class="dm-game-home" href="#/home"><img src="./favicon.svg" width="26" height="26" alt="">학습 홈</a>
            <a class="dm-game-home" data-key="rank-directory" href="#/rank">급수별 교실</a>
          </nav>
          ${ended ? '' : `<button type="button" data-key="end-game" class="dm-game-secondary">${icon('trophy')}대국 끝내기</button>`}
          <button type="button" data-key="settings" class="dm-game-secondary">${icon('settings')}대국 설정</button>
        </div>
        <div class="dm-match-title">
          <h1>${isChat ? 'ChatGPT 대국' : isLeela ? '릴라 제로 대국' : 'AI 대국'}</h1><span class="dm-board-size">${state.size}줄</span>
          <span class="dm-phase ${isThinking ? 'thinking' : ''}"><span></span>${phase}</span>
        </div>
      </header>
      <section class="dm-game-arena" aria-label="대국 바둑판"><div class="dm-board-slot"></div></section>
      <div class="dm-game-console">
        <div class="dm-board-caption"><span>${shown.moves.length}수${last ? ` · ${colorName(last.color)} ${last.index == null ? '한 수 쉼' : coordinate(last.index, state.size)}` : ' · 흑 선공'}</span><span>면적 계가 · 덤 ${state.komi}집</span></div>
        <section class="dm-rule-error" data-rule-error role="status" hidden><strong>착수할 수 없습니다</strong><p></p></section>
        <section class="dm-tactical" data-tactical aria-labelledby="dm-tactical-title" hidden>
          <div class="dm-tactical-copy" role="status"><span data-ply></span><h2 id="dm-tactical-title"></h2><p data-message></p></div>
          <p data-observed></p><button type="button" class="dm-game-secondary" data-key="feedback-board">바둑판에서 비교</button>
        </section>
        <div class="dm-game-actions"></div>
        <div class="dm-game-voice"></div>
        <p class="dm-notice" role="status" aria-live="polite"></p>
        <p class="dm-engine-status" role="status"></p>
        <aside class="dm-game-aside">
          <section class="dm-game-panel dm-advice dm-rank-coach" aria-labelledby="dm-coach-title">
            <header><h2 id="dm-coach-title">${icon('book')}급수별 코치</h2><select data-key="study-rank" aria-label="코치 학습 급수"></select></header>
            <a class="dm-rank-link" data-key="rank-lesson" href="#/rank/${studyRank}"></a>
            <p class="dm-rank-goal"></p>
            <div class="dm-coach-position"><strong></strong><p></p></div>
            <p class="dm-engine-note"></p>
          </section>
          <section class="dm-game-panel dm-player-panel"><h2>대국 정보</h2><div class="dm-players"></div></section>
          <section class="dm-game-panel dm-moves"><h2>${icon('history')}최근 수순</h2><div class="dm-move-list"></div></section>
        </aside>
      </div>`;
    const previousMain = root.querySelector('.dm-game-main');
    if (previousMain) previousMain.replaceWith(main); else root.prepend(main);
    const endButton = main.querySelector('[data-key="end-game"]');
    if (endButton) endButton.onclick = openScore;
    const rulePanel = main.querySelector('[data-rule-error]');
    rulePanel.hidden = !ruleError;
    rulePanel.querySelector('p').textContent = ruleError;
    const tactical = main.querySelector('[data-tactical]');
    if (reviewed && !ruleError) {
      const { move, ply, feedback } = reviewed;
      tactical.hidden = false;
      tactical.querySelector('[data-ply]').textContent = ply + '수 복기 · ' + describeMove(move.index, move.color, state.size);
      tactical.querySelector('h2').textContent = feedback.title;
      tactical.querySelector('[data-message]').textContent = feedback.message;
      tactical.querySelector('[data-observed]').textContent = observed ? '실제 상대 응수 · ' + describeMove(observed.index, observed.color, state.size) : '';
      tactical.querySelector('[data-key="feedback-board"]').onclick = () => {
        comparison = comparisonModal(reviewed, observed, () => {
          comparison = null;
          if (!disposed) root.querySelector('[data-key="feedback-board"]')?.focus({ preventScroll: true });
        });
        root.append(comparison.dialog);
        comparison.dialog.showModal();
      };
    }
    comparison?.setObserved(observed);
    main.querySelector('.dm-game-voice').append(voice.element);
    const spoken = ended && !reviewing ? (isScoring ? '예상 결과. ' : '대국 종료. ') + resultText + '. ' + endText
      : ruleError ? '착수할 수 없습니다. ' + ruleError
      : shownHint ? guidance.title + '. ' + guidance.text
      : reviewed ? reviewed.feedback.title + '. ' + reviewed.feedback.message
      : guidance.title + '. ' + guidance.text;
    voice.setText(spoken);
    main.querySelector('[data-key="settings"]').onclick = showSettings;
    const rankPicker = main.querySelector('[data-key="study-rank"]');
    for (const {rank} of rankCourse) rankPicker.add(new Option(rank + '급', rank, false, rank === studyRank));
    rankPicker.onchange = () => {
      clearFeedback();
      studyRank = Number(rankPicker.value);
      setStudyRank(studyRank);
      draw();
    };
    main.querySelector('.dm-rank-link').textContent = `${studyRank}급 강의 · ${lesson.title}`;
    main.querySelector('.dm-rank-goal').textContent = lesson.goal;
    main.querySelector('.dm-coach-position strong').textContent = guidance.title;
    main.querySelector('.dm-coach-position p').textContent = guidance.text;
    const point = idx => idx == null ? null : { x: idx % state.size, y: Math.floor(idx / state.size) };
    const showScore = ended && !reviewing;
    main.querySelector('.dm-board-slot').append(createBoard({
      size: state.size, stones: shown.board, disabled: (finalized && !isScoring) || isThinking,
      onPlay: (x, y) => humanMove(y * state.size + x), label: `${state.size}줄 대국 바둑판`,
      toPlay: human, lastMove: point(last?.index), hint: point(shownHint?.index),
      markers,
      dead: showScore ? dead : [], territory: showScore ? scored.territory : [], markingDead: isScoring,
    }));
    main.querySelector('.dm-rank-coach').after(learning.element);
    main.querySelector('.dm-engine-status').textContent = engineStatus;
    if (isChat && isThinking) {
      let readingReplyError = false;
      const chatTurn = renderChatTurn(state, idx => {
        if (disposed || session.endReason || session.state !== state || state.turn !== 2) return '현재 대국의 백 차례를 확인해 주세요.';
        const reply = idx === null ? pass(state) : play(state, idx);
        if (!reply.ok) return reply.reason;
        if (readingReplyError) voice.stop();
        hint = null; coach = ''; notice = idx === null ? 'ChatGPT가 한 수 쉬었습니다.' : `ChatGPT가 ${coordinate(idx, state.size)}에 두었습니다.`;
        recordMove(reply.state); draw(); return null;
      });
      chatTurn.addEventListener('submit', () => {
        if (!chatTurn.querySelector('textarea[aria-invalid="true"]')) return;
        const reason = chatTurn.querySelector('[role="status"]').textContent;
        if (reason) {
          readingReplyError = true;
          voice.stop();
          readFeedback('백의 응수를 확인해 주세요. ' + reason);
        }
      });
      main.querySelector('.dm-game-aside').prepend(chatTurn);
    }
    main.querySelector('.dm-players').innerHTML = [1, 2].map(color => {
      const name = color === human ? '나' : OPPONENTS[opponent];
      const levelText = color === human || isChat ? '' : isLeela ? ' · WebAssembly' : ` · ${LEVELS[level]}`;
      return `<div class="dm-player">
        ${stoneIcon(color)}
        <div><strong>${name}</strong><small>${colorName(color)}돌${levelText}</small></div>
        <span>따낸 돌 <b>${shown.captures[color]}</b></span>
      </div>`;
    }).join('');
    const advice = main.querySelector('.dm-engine-note');
    if (finalized && !isScoring && !reviewing) {
      advice.textContent = `흑 ${scored.black}집, 백 ${scored.white}집입니다. 백 점수에 덤 ${state.komi}집을 포함했습니다.`;
    } else if (isScoring) {
      advice.textContent = '죽은 돌을 눌러 한 덩어리씩 표시하세요. 살아 있는 돌과 둘러싼 빈 점을 합산합니다. 결과가 맞으면 계가를 확정하세요.';
    } else if (shownHint) {
      advice.textContent = shownHint.reason;
    } else if (coach && reviewPly === null) {
      advice.textContent = coach;
    }
    const moves = main.querySelector('.dm-move-list');
    if (shown.moves.length) {
      const start = Math.max(0, shown.moves.length - 5);
      moves.innerHTML = shown.moves.slice(start).map((m, i) => `<div><span>${start + i + 1}수</span>${stoneIcon(m.color)}<strong>${m.index === null ? '한 수 쉼' : coordinate(m.index, state.size)}</strong><small>${m.captured ? `${m.captured}점 따냄` : ''}</small></div>`).reverse().join('');
    } else moves.innerHTML = '<p>첫 수를 두면 기보가 시작됩니다.</p>';
    const actions = main.querySelector('.dm-game-actions');
    const addBtn = (key, text, picture, handler, disabled = false, primary = false) => {
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.key = key; button.disabled = disabled;
      button.className = primary ? 'dm-game-primary' : 'dm-game-secondary';
      button.innerHTML = `${picture ? icon(picture) : ''}${text}`;
      button.onclick = handler; actions.append(button);
    };
    if (ended) {
      const result = document.createElement('div');
      result.className = 'dm-final-result';
      result.tabIndex = -1;
      result.setAttribute('role', 'status');
      result.setAttribute('aria-atomic', 'true');
      result.innerHTML = `<strong>${isScoring ? '예상 결과 · ' : icon('trophy')}${resultText}</strong><span>흑 ${scored.black}집 · 백 ${scored.white}집</span><p>${endText}</p>`;
      actions.append(result);
    }
    if (isScoring) {
      if (finalized) addBtn('cancel-score', '조정 취소', 'undo', cancelScore);
      else addBtn('resume', '계속 두기', 'undo', cancelScore);
      addBtn('finish', '결과 확정', 'trophy', confirmScore, false, true);
    } else if (finalized) {
      const review = document.createElement('label'); review.className = 'dm-review';
      review.innerHTML = `<span>기보 복기 <b>${shown.moves.length} / ${state.moves.length}수</b></span><input type="range" data-key="review" min="0" max="${state.moves.length}" value="${shown.moves.length}" aria-label="복기 수순">`;
      review.querySelector('input').onchange = event => { clearFeedback(); reviewPly = Number(event.target.value); draw(); };
      actions.append(review);
      addBtn('adjust-score', '사석 조정', 'board', openScore);
      if (onBack) addBtn('back', '학습 홈', '', onBack);
      addBtn('new', '새 대국', 'board', showSettings, false, true);
    } else {
      const canUndo = state.moves.some(move => move.color === human);
      addBtn('undo', '무르기', 'undo', rewind, !canUndo);
      addBtn('hint', hintSearch ? '힌트 계산 중…' : '힌트', 'hint', showHint, isThinking || Boolean(hintSearch));
      addBtn('pass', '한 수 쉬기', 'pass', () => humanMove(null), isThinking);
      if (engineError) addBtn('retry', '응수 다시 시도', '', () => { engineError = false; notice = ''; draw(); aiTurn(); }, false, true);
    }
    const msg = main.querySelector('.dm-notice');
    msg.textContent = [notice, !stored ? '기기 저장 공간을 사용할 수 없어 이 창에서만 대국을 이어갈 수 있습니다.' : ''].filter(Boolean).join(' ');
    if (!settingsDialog?.open && !comparison?.dialog.open) {
      if (key) main.querySelector(`[data-key="${key}"]:not(:disabled)`)?.focus({ preventScroll: true });
      else if (boardFocus !== null && (prev || document.activeElement === document.body)) main.querySelector(`[data-idx="${boardFocus}"]`)?.focus({ preventScroll: true });
    }
  }
  // Previous versions left two-pass games waiting for a separate confirmation.
  if (session.finalized) saveResult();
  else checkAutomaticEnd();
  draw(); aiTurn();
  return () => { disposed = true; stopAi(); clearFeedback(); voice.dispose(); learning.dispose(); if (settingsDialog?.open) settingsDialog.close(); };
}
