import { coordinate, pass, play } from './engine.js';

export function chatPosition(state) {
  const { size, board } = state;
  const columns = Array.from({ length: size }, (_, x) => coordinate(x, size)[0]);
  const rows = ['   ' + columns.join(' ')];
  for (let y = 0; y < size; y++) {
    const symbols = [];
    for (let x = 0; x < size; x++) {
      const point = y * size + x;
      const stone = board[point];
      symbols.push(stone === 1 ? 'X' : stone === 2 ? 'O' : play(state, point).ok ? '.' : '#');
    }
    rows.push(String(size - y).padStart(2, ' ') + ' ' + symbols.join(' '));
  }
  const sequence = state.moves.map(move =>
    (move.color === 1 ? '흑' : '백') + (move.index === null ? 'PASS' : coordinate(move.index, size))
  );
  return [
    '나와 바둑을 두자. 나는 흑, 너는 백이야. 아래 판에서 백의 다음 한 수를 골라 줘.',
    size + '줄 바둑, 면적 계가, 백 덤 ' + state.komi + '집. 이전 판 전체와 같은 모양은 만들 수 없어.',
    'X는 흑, O는 백, 점(.)은 백이 둘 수 있는 자리, #은 백의 착수 금지점이야. A1은 왼쪽 아래야.',
    ...rows,
    '기보 순서 ' + (sequence.join(' ') || '첫 수 전'),
    '첫 줄은 “백의 수: D4” 형식으로 좌표 하나를 적어 줘. 한 수 쉬려면 “백의 수: PASS”로 답해 줘.',
    '두 번째 줄에는 바둑을 배우는 내가 이해할 수 있게 이 수의 이유를 한 문장으로 설명해 줘.',
  ].join('\n');
}

export function parseChatReply(state, text) {
  if (state.turn !== 2 || state.finished) return { ok: false, reason: '백이 둘 차례에 답변을 입력해 주세요.' };
  const lines = text.trim().replace(/[`*_]/g, '').split(/\r?\n/).map(line => line.trim());
  const labeled = lines.find(line => /^(?:[-•]\s*)?백(?:의\s*수)?\s*[:：]/i.test(line));
  const answer = (labeled || lines[0]).replace(/^(?:[-•]\s*)?백(?:의\s*수)?\s*[:：]\s*/i, '').trim();
  let index = null;
  if (!/^(?:pass|패스|한\s*수\s*(?:쉼|쉬기))\s*[.!]?$/i.test(answer)) {
    const match = answer.match(/^([a-z])\s*([1-9]\d?)\s*[.!]?$/i);
    if (!match) return { ok: false, reason: '좌표 하나, PASS, 또는 ‘백의 수: D4’가 담긴 답변을 입력해 주세요.' };
    const canonical = match[1].toUpperCase() + match[2];
    // The board renderer uses this same conversion, including the skipped I column.
    index = state.board.findIndex((_, point) => coordinate(point, state.size) === canonical);
    if (index === -1) return { ok: false, reason: state.size + '줄 바둑판에 없는 좌표예요. 바둑판의 열 이름과 행 번호를 확인해 주세요.' };
  }
  const checked = index === null ? pass(state) : play(state, index);
  return checked.ok ? { ok: true, index } : { ok: false, reason: checked.reason };
}

export function renderChatTurn(state, onReply) {
  const panel = document.createElement('section');
  panel.className = 'dm-chat-turn';
  panel.setAttribute('aria-label', 'ChatGPT의 백 차례');
  panel.innerHTML = `
    <style>
      .dm-chat-turn { display:grid; gap:.8rem; min-width:0; padding:1rem; border:1px solid #cfdbd2; border-radius:14px; background:#f2f7f3; color:#283b31; }
      .dm-chat-turn h3,.dm-chat-turn p { margin:0; }
      .dm-chat-turn h3 { font-size:1.03rem; }
      .dm-chat-turn p,.dm-chat-turn summary,.dm-chat-turn label { font-size:.91rem; line-height:1.55; }
      .dm-chat-turn form,.dm-chat-turn label { display:grid; min-width:0; gap:.45rem; }
      .dm-chat-turn form { gap:.7rem; }
      .dm-chat-turn label { font-weight:650; }
      .dm-chat-turn button { justify-self:start; cursor:pointer; border:1px solid #c2cec3; background:#fff; color:#284335; border-radius:8px; padding:.52rem .8rem; font:inherit; font-size:.91rem; font-weight:650; }
      .dm-chat-turn button[type="submit"] { border-color:#325f4c; background:#325f4c; color:white; }
      .dm-chat-turn textarea { box-sizing:border-box; width:100%; min-width:0; padding:.65rem; border:1px solid #bac8bc; border-radius:8px; color:#263a2e; background:#fff; font:inherit; font-size:1rem; resize:vertical; }
      .dm-chat-turn summary { color:#375946; cursor:pointer; }
      .dm-chat-turn details textarea { margin-top:.5rem; font: .85rem/1.45 ui-monospace,monospace; }
      .dm-chat-turn [role="status"]:empty { display:none; }
      .dm-chat-turn [aria-invalid="true"] { border-color:#a14935; }
    </style>
    <h3>ChatGPT의 백 차례</h3>
    <p>대국판을 복사해 지금 대화 중인 ChatGPT에 보내세요. 돌아온 답변을 아래에 붙여 넣으면 백돌을 놓을 수 있어요.</p>
    <button type="button" data-copy>대국판 복사</button>
    <details><summary>보낼 대국판 보기</summary><textarea readonly rows="6" aria-label="ChatGPT에 보낼 대국판"></textarea></details>
    <form><label>ChatGPT 답변<textarea name="reply" rows="2" placeholder="백의 수: D4" autocomplete="off" spellcheck="false"></textarea></label>
    <button type="submit">백의 수 반영</button></form>
    <p role="status" aria-live="polite"></p>`;
  const form = panel.querySelector('form');
  const input = form.elements.reply;
  const status = panel.querySelector('[role="status"]');
  const original = panel.querySelector('[readonly]');
  const details = panel.querySelector('details');
  original.value = chatPosition(state);
  panel.querySelector('[data-copy]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(original.value);
      status.textContent = '대국판을 복사했어요. ChatGPT 대화창에 붙여 넣어 주세요.';
    } catch {
      details.open = true;
      original.focus();
      original.select();
      status.textContent = '대국판 원문을 선택했어요. 복사한 뒤 ChatGPT 대화창에 붙여 넣어 주세요.';
    }
  });
  input.addEventListener('input', () => {
    input.removeAttribute('aria-invalid');
    status.textContent = '';
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const reply = parseChatReply(state, input.value);
    const error = reply.ok ? onReply(reply.index) : reply.reason;
    if (error) {
      input.setAttribute('aria-invalid', 'true');
      status.textContent = error;
      input.focus();
    }
  });
  return panel;
}
