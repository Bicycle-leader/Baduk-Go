import {coordinate, groupAt, play, undo} from './engine.js';

function adjacent(point, size) {
  const row = Math.floor(point / size), col = point % size;
  const points = [];
  if (row > 0) points.push(point - size);
  if (col > 0) points.push(point - 1);
  if (col + 1 < size) points.push(point + 1);
  if (row + 1 < size) points.push(point + size);
  return points;
}

function touchingGroups(board, size, index, color) {
  const groups = [];
  for (const point of adjacent(index, size)) {
    if (board[point] === color && !groups.some(group => group.stones.includes(point))) {
      groups.push(groupAt(board, size, point));
    }
  }
  return groups;
}

function opening(size, rank) {
  if (rank === 30) return '왼쪽 아래에서 위로 세 번째 선과 오른쪽으로 세 번째 선을 짚어 보세요. 두 선이 만나는 C3이 첫 돌을 둘 수 있는 귀의 교차점입니다.';
  const line = size === 9 ? 3 : 4;
  const star = (size - line) * size + line - 1;
  const corner = coordinate(star, size);
  if (rank >= 21) return `왼쪽 아래의 ${corner}를 찾아보세요. 빈 판에서 그곳에 돌을 놓으면 상하좌우에 빈 점이 몇 개 생길까요?`;
  if (rank >= 11) return `${corner}에 둔다고 생각하고 귀에서 두 변으로 뻗을 방향을 짚어 보세요. 상대가 어느 쪽에서 다가오면 서로 연결하기 쉬울까요?`;
  return `${corner}와 그 한 줄 아래인 ${coordinate(star + size, size)}를 비교해 보세요. 귀의 실리를 먼저 노릴 때와 중앙으로 나갈 때, 상대가 다가올 방향을 각각 예상해 보세요.`;
}

function alternative(before, index, hint) {
  const engineChoices = (hint?.candidates || []).map(move => move.index);
  const nearby = adjacent(index, before.size);
  for (const point of new Set([...engineChoices, ...nearby, ...nearby.flatMap(p => adjacent(p, before.size))])) {
    if (point === index || point === null) continue;
    const result = play(before, point);
    if (result.ok) {
      return {point, liberties: groupAt(result.state.board, before.size, point).liberties.length,
        captured: result.state.moves.at(-1).captured};
    }
  }
  return null;
}

// Each advanced rank compares two legal moves with the reading objective of
// its course. Questions stay conditional when the board contains no such fight.
const comparisonQuestions = {
  10: '어느 쪽이 상대 돌을 몰면서 내 돌도 펼 수 있는지 살펴보세요.',
  9: '상대 세력이 있는 쪽에서 두 변화의 탈출로를 비교해 보세요.',
  8: '상대가 공격하면 어느 돌은 가볍게 버릴 수 있고 어느 돌은 지켜야 할까요?',
  7: '단수까지 필요한 수를 비교하세요. 상대 활로에 들어가기 전 준비 수가 필요한가요?',
  6: '각 수 뒤에 상대가 가장 끈질기게 두는 응수를 하나씩 찾아보세요.',
  5: '다른 곳에서 패가 났다고 가정해 보세요. 두 수 중 상대가 무시할 수 있는 쪽은 어디일까요?',
  4: '두 좌표의 순서를 바꿔 읽어 보세요. 상대가 먼저 차지하면 지역 경계가 어떻게 달라질까요?',
  3: '각 수에 상대가 응수할 때와 손을 뺄 때, 다음에 남는 끝내기를 비교해 보세요.',
  2: '각 변화에서 상대가 예상한 대로 받지 않고 먼저 끊거나 단수하는 반발을 읽어 보세요.',
  1: '두 수가 팻감 후보라면 상대가 받는 변화와 손을 빼는 변화를 읽고, 국소 손익을 비교해 보세요.',
};

// For an actual move, use its original position (including ko history).
// The displayed position may already include the opponent's reply or be in review.
export function describeRankPosition(shown, human, rank, hint = null) {
  const size = shown.size;
  const at = index => coordinate(index, size);
  let before = shown, after, index, title;
  if (hint) {
    index = hint.index;
    if (index === null) return {title: '힌트 · 한 수 쉼', text: '추천은 한 수 쉬기입니다. 쉬기 전에 단수인 돌과 아직 경계가 열린 빈 곳을 하나씩 확인하세요.'};
    const result = play(shown, index);
    if (!result.ok) return describeRankPosition(shown, human, rank);
    after = result.state;
    title = `힌트 · ${at(index)}에 둔다면`;
  } else {
    if (!shown.moves.length) return {title: '첫 수를 두기 전', text: opening(size, rank)};
    let ply = shown.moves.findLastIndex(move => move.color === human);
    if (ply < 0) ply = shown.moves.length - 1;
    const move = shown.moves[ply];
    const owner = move.color === human ? '내' : '상대';
    index = move.index;
    title = `${ply + 1}수 · ${owner} ${index === null ? '한 수 쉼' : at(index)}`;
    if (index === null) {
      return {title, text: shown.finished
        ? '두 번 연속 쉬어 대국이 끝났습니다. 복기에서 쉬기 직전으로 돌아가 양쪽이 더 둘 수 있었던 곳을 찾아보세요.'
        : '한 수 쉬어 상대에게 차례를 넘겼습니다. 양쪽 돌이 맞닿은 곳을 따라가며 아직 정리할 경계가 남았는지 살펴보세요.'};
    }
    before = undo(shown, shown.moves.length - ply);
    after = ply === shown.moves.length - 1 ? shown : undo(shown, shown.moves.length - ply - 1);
  }
  const move = after.moves.at(-1);
  const chain = groupAt(after.board, size, index);
  const liberties = chain.liberties.length;
  const capture = move.captured ? `상대 돌 ${move.captured}점을 ${hint ? '따냅니다' : '따냈습니다'}. ` : '';
  let fact = `${capture}착수 직후 이 돌무리의 활로는 ${liberties}개${hint ? '가 됩니다' : '였습니다'}.`;
  if (!hint && shown.board[index] !== move.color) {
    return {title, text: `${fact} 지금은 ${at(index)}의 돌이 잡혔습니다. 바로 뒤의 상대 수를 보고 마지막 활로가 어디였는지 찾아보세요.`};
  }
  if (!hint && after !== shown) {
    const now = groupAt(shown.board, size, index).liberties.length;
    if (now !== liberties) fact += ` 응수 뒤에는 ${now}개입니다.`;
  }
  if (rank <= 10) {
    const other = alternative(before, index, hint);
    if (other) {
      const otherOutcome = other.captured ? `상대 돌 ${other.captured}점을 따내고 ` : '';
      const question = before.board.every(stone => stone === 0)
        ? '빈 판에서 두 자리는 가장자리와 얼마나 떨어져 있나요? 상대가 귀에 다가올 때 어느 변으로 펼지 비교해 보세요.'
        : comparisonQuestions[rank];
      return {title, text: `${fact} 같은 차례에 ${at(other.point)}에 두면 ${otherOutcome}그 돌무리의 활로는 ${other.liberties}개입니다. ${question}`};
    }
  }
  if (rank === 30) {
    const col = index % size, row = Math.floor(index / size);
    const columnLine = Math.min(col + 1, size - col), rowLine = Math.min(row + 1, size - row);
    return {title, text: `${at(index)}는 ${col < size / 2 ? '왼쪽' : '오른쪽'}에서 ${columnLine}번째, ${row < size / 2 ? '위' : '아래'}에서 ${rowLine}번째 선이 만나는 점입니다. 가장자리 선을 첫째로 세어 확인해 보세요. ${fact}`};
  }
  if (rank === 22) {
    const black = after.board.filter(stone => stone === 1).length;
    const white = after.board.filter(stone => stone === 2).length;
    return {title, text: `${fact} 이때 판 위에는 흑돌 ${black}개와 백돌 ${white}개가 있습니다. 계가할 때 남겨 둘 살아 있는 돌과 그 돌만 둘러싼 빈 점을 구별해 보세요.`};
  }
  if (rank <= 20 || rank === 24 || rank === 28) {
    const own = touchingGroups(before.board, size, index, move.color);
    if (own.length >= 2) {
      const marks = own.map(group => at(group.stones[0])).join('·');
      return {title, text: `${fact} 이 수는 ${marks}의 돌무리를 하나로 잇습니다. 연결 전에 상대가 이 점을 차지했다면 어느 쪽이 약해졌을까요?`};
    }
    if (rank === 28 || rank === 24) return {title, text: `${fact} 이때 ${at(index)}에서 가로·세로로 이어지는 돌은 모두 ${chain.stones.length}점입니다. 대각선의 돌도 정말 이어졌는지 하나씩 확인해 보세요.`};
    const enemies = touchingGroups(after.board, size, index, 3 - move.color);
    const atari = enemies.find(group => group.liberties.length === 1);
    if (atari) return {title, text: `${fact} 이때 이웃한 ${at(atari.stones[0])} 돌무리의 마지막 활로는 ${at(atari.liberties[0])}입니다. 상대가 그곳으로 늘 때의 다음 수를 읽어 보세요.`};
    if ((rank === 13 || rank === 14) && enemies.length) {
      const enemy = enemies[0];
      const common = enemy.liberties.filter(point => chain.liberties.includes(point));
      return {title, text: `${fact} 이때 ${at(index)}의 무리와 상대 ${at(enemy.stones[0])} 무리에 겹치는 활로는 ${common.length}개입니다. 각자의 바깥 활로를 먼저 메울 때 수순을 비교해 보세요.`};
    }
  }
  const liberty = chain.liberties[0];
  const prompt = liberties === 1
    ? `마지막 활로인 ${at(liberty)}를 찾고, 상대가 그 점에 둘 수 있는지 살펴보세요.`
    : rank >= 21
      ? `${at(liberty)}부터 시작해 돌무리와 바로 붙은 빈 점을 하나씩 세어 보세요.`
      : `${at(liberty)} 쪽으로 뻗을 때 어느 돌과 연결할 수 있을지 짚어 보세요.`;
  return {title, text: fact + ' ' + prompt};
}
