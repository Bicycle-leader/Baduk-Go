import { createBoard } from './game.js';
import { coordinate, fromPosition, play } from './engine.js';
import { createVoiceCoach } from './voice-coach.js';

export const levels = [
  { id: 'beginner', title: '기초', description: '첫 수를 놓고, 돌의 숨길을 세며, 내 돌을 연결합니다.' },
  { id: 'intermediate', title: '중급', description: '집의 경계를 닫고 두 눈을 만들며 상대의 탈출로를 읽습니다.' },
  { id: 'advanced', title: '고급', description: '돌을 내주는 수와 패싸움, 수상전에서 몇 수 앞을 내다봅니다.' },
];

export const resources = [
  { id: 'rules', title: '바둑규칙', provider: '한국기원', language: '한국어', type: '규칙',
    url: 'https://baduk.or.kr/story/badukRule.asp', detail: '활로부터 패, 빅, 계가까지 국내 바둑 규칙을 참고도와 함께 읽을 수 있습니다. 처음이라면 제2조와 제3조부터 보세요.' },
  { id: 'videos', title: '바둑교육 동영상', provider: '한국기원 대학바둑동아리', language: '한국어', type: '강의',
    url: 'https://mcst-kspo.baduk.or.kr/student1/data/movie_list.asp', detail: '실전 모양으로 익히는 한국어 영상 강의입니다. 연결은 5강, 양단수는 12강, 축은 15강에서 다시 볼 수 있습니다.' },
  { id: 'aga', title: 'Learn to Play Go', provider: '미국바둑협회', language: '영어', type: '입문서',
    url: 'https://www.usgo.org/content.aspx?club_id=454497&module_id=550339&page_id=22', detail: '입문 영상과 교재 The Way to Go를 모았습니다. 대국 한 판이 어떻게 흘러가는지 처음부터 따라가 보세요.' },
  { id: 'eyes', title: 'How to Play Go', provider: '일본기원', language: '영어', type: '해설',
    url: 'https://archive.nihonkiin.or.jp/english/howto/howto2.htm', detail: '그림 8에서는 진짜 눈과 옥집을 비교하고, 그림 10에서는 패를 곧바로 되딸 수 없는 이유를 확인할 수 있습니다.' },
  { id: 'tactics', title: 'Go Tutor · 돌의 삶과 죽음', provider: '영국바둑협회', language: '영어', type: 'PDF',
    url: 'https://www.britgo.org/files/bgj/bgj113.pdf', detail: 'British Go Journal 제113호에 실린 전술 해설입니다. PDF에서 Go Tutor를 찾아 축, 장문, 환격의 진행을 읽어 보세요.' },
  { id: 'scoring', title: '바둑 규칙 비교표', provider: '영국바둑협회', language: '영어', type: '규칙',
    url: 'https://www.britgo.org/rules/compare.html', detail: '한국식 집 계산과 중국식 면적 계산의 차이를 비교합니다. 돌마루 대국에서 쓰는 면적 방식은 판 위의 돌과 둘러싼 빈 점을 셉니다.' },
];

const size = 9;
const files = 'ABCDEFGHJ';
const point = name => ({ x: files.indexOf(name[0]), y: size - Number(name.slice(1)) });
const indexOf = ({ x, y }) => y * size + x;
const cell = name => indexOf(point(name));
const parseStones = (names, color) => (names || '').split(' ').filter(Boolean).map(name => ({ ...point(name), color }));

// Coordinates in the source match the labels the learner sees on the board.
const content = [
  {
    id: 'first-move', level: 'beginner', title: '교차점에 놓는 첫 수', summary: '9줄 바둑판에서 귀의 3·3을 찾아봅니다.', minutes: 2, sources: ['rules','aga'],
    concept: '흑이 먼저 두고, 백과 한 수씩 번갈아 둡니다. 돌은 선이 만나는 교차점에 놓습니다. 처음 놓은 돌은 그 자리에 머뭅니다. 바둑판의 모서리를 ‘귀’라고 부릅니다. 귀에서는 두 변을 이용해 적은 돌로 집의 경계를 만들 수 있어요.',
    prompt: '네 귀 중 한 곳에서 양쪽 가장자리로부터 세 번째 선이 만나는 3·3에 흑돌을 놓으세요.',
    steps: [{ at: ['C3','G3','C7','G7'], hint: '가장자리 선이 첫째 줄입니다. 왼쪽에서 세 번째 선과 아래에서 세 번째 선을 따라가 보세요.' }],
    result: '잘 찾았어요. 네 귀의 3·3은 서로 대칭인 자리입니다. 이 흑돌을 출발점으로 변을 따라 집을 넓힐 수 있어요.',
  },
  {
    id: 'last-liberty', level: 'beginner', title: '마지막 활로를 막아라', summary: '단수에 몰린 백 한 점을 따냅니다.', minutes: 3, sources: ['rules','videos'],
    black: 'D5 E6 F5', white: 'E5',
    concept: '돌과 선으로 바로 이어진 빈자리를 활로라고 합니다. 대각선은 활로에 포함되지 않아요. 상대 돌의 활로가 하나만 남은 상태가 단수입니다. 흑이 마지막 활로를 막으면 숨 쉴 곳이 사라진 백돌을 판에서 들어냅니다.',
    prompt: '가운데 백돌은 단수입니다. 흑으로 마지막 활로를 막아 백 한 점을 따내세요.',
    steps: [{ at: 'E4', hint: '백돌에서 위, 아래, 왼쪽, 오른쪽으로 한 칸씩 살펴보세요. 아래쪽 길만 비어 있어요.' }],
    result: '백돌이 사라졌어요. 흑돌이 한때 백돌이 있던 자리를 에워싸고 있습니다. 따낸 돌의 자리는 다시 빈 교차점이 됩니다.',
  },
  {
    id: 'escape', level: 'beginner', title: '단수에서 빠져나오기', summary: '붙어 있는 흑 두 점의 활로를 늘립니다.', minutes: 3, sources: ['rules','videos'],
    black: 'C3 D3', white: 'B3 C2 C4 D2 E3',
    concept: '선으로 붙은 같은 색 돌은 한 덩어리로 활로를 나눠 씁니다. 내 돌이 단수라면 새 돌을 이어서 활로를 늘릴 수 있는지 살펴보세요. 붙어 있는 두 돌은 살 때도, 잡힐 때도 함께입니다.',
    prompt: '왼쪽 아래 흑 두 점에 활로가 하나 남았습니다. 한 칸 뻗어 두 돌을 구하세요.',
    steps: [{ at: 'D4', hint: '오른쪽 흑돌에서 위쪽으로 뻗을 자리가 비어 있습니다.' }],
    result: '새 흑돌의 위쪽과 오른쪽이 비어 있습니다. 흑 석 점이 두 활로를 함께 써서 당장 잡힐 위험을 벗어났어요.',
  },
  {
    id: 'connect', level: 'beginner', title: '끊어지기 전에 잇기', summary: '갈라진 두 돌을 한 덩어리로 잇습니다.', minutes: 3, sources: ['rules','videos'],
    black: 'D5 F5', white: 'E6 E4',
    concept: '한 칸 떨어진 내 돌 사이로 상대가 들어오면 두 돌은 따로 싸워야 합니다. 반대로 사이를 이으면 두 돌이 활로를 나눠 씁니다. 흑과 백이 모두 탐내는 자리를 찾아보세요.',
    prompt: '가운데에서 백이 끊기 전에 좌우의 흑돌을 한 수로 연결하세요.',
    steps: [{ at: 'E5', hint: '두 흑돌에서 각각 한 칸 떨어진 빈 교차점이 하나 있어요.' }],
    result: '흑 석 점이 가로로 이어졌어요. 위아래의 백돌은 이제 이 자리를 지나 서로 연결할 수 없습니다.',
  },
  {
    id: 'enclose', level: 'intermediate', title: '귀의 경계를 닫기', summary: '끊어진 경계를 잇고 귀의 빈 점을 셉니다.', minutes: 4, sources: ['rules','scoring'],
    black: 'A3 B3 C3 C1', white: 'D1 D2 D3 D4',
    concept: '내 돌과 판의 가장자리로 에워싼 빈 점이 집입니다. 경계에 틈이 있으면 상대가 들어올 수 있어요. 돌마루에서는 서로 한 번씩 연속으로 패스하면 계가합니다. 이때 면적 방식으로 살아 있는 돌 한 점과 둘러싼 빈 교차점 하나를 각각 1점으로 셉니다.',
    prompt: '왼쪽 아래 귀와 백 사이의 빈틈을 닫아 네 개의 빈 점을 둘러싸세요.',
    steps: [{ at: 'C2', hint: 'C열에 있는 두 흑돌 사이로 백돌이 들어올 길이 열려 있습니다.' }],
    result: '귀에 A1, B1, A2, B2 네 점이 남았습니다. 이 네 점은 흑의 집이고 경계를 만든 흑돌도 면적 계산에 포함됩니다.',
  },
  {
    id: 'two-eyes', level: 'intermediate', title: '두 눈으로 살아남기', summary: '세 칸짜리 공간을 둘로 나누어 흑을 살립니다.', minutes: 4, sources: ['eyes','rules'],
    black: 'A2 B2 C2 D2 D1', white: 'A3 B3 C3 D3 E2 E1',
    concept: '한 덩어리의 돌이 서로 떨어진 진짜 눈 두 개를 가지면 상대는 어느 쪽도 먼저 메울 수 없습니다. 한쪽에 들어와도 다른 눈이 흑의 활로로 남기 때문입니다. 일자로 이어진 세 빈 점에서는 가운데가 눈을 만드는 급소예요.',
    prompt: '왼쪽 아래에서 포위된 흑돌의 안쪽을 두 눈으로 나누세요.',
    steps: [{ at: 'B1', hint: '맨 아랫줄의 빈 점 A1, B1, C1을 보세요. 두 끝점을 떨어뜨려 놓을 자리는 어디인가요?' }],
    result: 'A1과 C1이 각각 독립된 눈입니다. 이 흑은 포위되어 있어도 살아 있습니다.',
  },
  {
    id: 'double-atari', level: 'intermediate', title: '두 곳을 겨누는 양단수', summary: '한 수로 백 두 무리를 동시에 단수 칩니다.', minutes: 4, sources: ['videos','rules'],
    black: 'C5 D6 F6 G5', white: 'D5 F5',
    concept: '서로 다른 두 무리를 한꺼번에 단수로 만드는 수가 양단수입니다. 단수만 보고 바로 따라가지 말고 상대가 어느 쪽을 살렸는지 먼저 확인하세요.',
    prompt: '두 백돌의 활로가 겹치는 자리에 흑을 놓아 양쪽을 동시에 단수 치세요.',
    steps: [
      { at: 'E5', reply: 'D4', hint: '두 백돌 사이의 빈 점은 양쪽 모두의 활로입니다.' },
      { at: 'F4', prompt: '백이 왼쪽 돌을 이었습니다. 남은 오른쪽 백돌을 따내세요.', hint: '오른쪽 백돌에는 아래쪽 활로가 하나 남았어요.' },
    ],
    result: '백이 왼쪽을 구하는 동안 오른쪽 한 점을 잡았어요. 백이 반대로 받았다면 왼쪽 한 점을 잡을 수 있었습니다.',
  },
  {
    id: 'ladder', level: 'intermediate', title: '계단처럼 이어지는 축', summary: '단수를 이어 백을 변 쪽으로 몰아갑니다.', minutes: 6, sources: ['tactics','videos'],
    black: 'E7 E6 F5', white: 'F6',
    concept: '단수에 몰린 돌이 뻗을 때마다 다시 단수를 걸어 계단 모양으로 몰아가는 수가 축입니다. 도망가는 길목에 백의 지원군이 있으면 축이 깨질 수 있어요. 첫 단수를 치기 전에 변까지의 길을 눈으로 짚어 보세요.',
    prompt: '백 한 점을 오른쪽 위로 몰아갑니다. 먼저 오른쪽 활로를 막아 단수를 거세요.',
    steps: [
      { at: 'G6', reply: 'F7', hint: '백돌 F6의 오른쪽에서 단수를 걸어 위로 뻗게 하세요.' },
      { at: 'F8', reply: 'G7', prompt: '백이 위로 뻗었습니다. 위쪽을 막아 오른쪽으로 몰아가세요.', hint: 'F열에서 가장 위에 있는 백돌 바로 위를 보세요.' },
      { at: 'H7', reply: 'G8', prompt: '이번에는 오른쪽 길을 막아 다시 단수 치세요.', hint: 'G7 오른쪽을 막으면 백은 G8로 올라가야 합니다.' },
      { at: 'G9', reply: 'H8', prompt: '백이 변에 가까워졌습니다. 위쪽 활로를 막으세요.', hint: 'G열 맨 윗줄을 보세요.' },
      { at: 'J8', reply: 'H9', prompt: '오른쪽 변에서 단수를 이어 가세요.', hint: 'H8 오른쪽의 가장자리에서 막으세요.' },
      { at: 'J9', prompt: '백 전체의 마지막 활로를 막아 축을 마무리하세요.', hint: '오른쪽 위 모서리만 비어 있어요.' },
    ],
    result: '백 여섯 점을 한꺼번에 잡았어요. 이 축에서는 도망가는 길에 백의 지원군이 없어서 변까지 단수가 이어졌습니다.',
  },
  {
    id: 'corner-net', level: 'intermediate', title: '귀의 두 출구에 장문 씌우기', summary: '단수 없이 백을 가두고, 뻗는 쪽을 보고 마무리합니다.', minutes: 4, sources: ['tactics'],
    black: 'A3 C1', white: 'A1',
    concept: '장문은 상대 돌에서 한 칸 떨어져 도망갈 길을 막는 수입니다. 이 귀에서는 두 방향에 흑돌이 하나씩 기다립니다. 그 사이의 길목을 차지한 뒤 백이 뻗을 때마다 새 활로가 생기는지 세어 보세요.',
    prompt: '백 A1에는 위와 오른쪽 두 활로가 있습니다. 둘 중 어느 쪽도 직접 메우지 않고 두 길을 함께 막으세요.',
    steps: [
      { at: 'B2', reply: 'A2', hint: '백의 대각선에 두면 A2에서 오른쪽으로도, B1에서 위로도 빠져나가지 못합니다.' },
      { at: 'B1', prompt: '백이 A2로 뻗었습니다. 한 덩어리가 된 백 두 점의 마지막 활로를 막으세요.', hint: 'A3과 B2는 이미 흑입니다. A1 오른쪽을 보세요.' },
    ],
    result: '백 두 점을 잡았습니다. 첫 수에 백이 반대로 B1로 뻗었다면 흑 A2로 잡습니다. 장문을 둔 뒤에는 어느 출구로 뻗어도 새 활로가 생기지 않습니다.',
  },
  {
    id: 'snapback', level: 'advanced', title: '한 점을 내주는 환격', summary: '먹여친 한 점을 내주고 백 석 점을 되땁니다.', minutes: 5, sources: ['tactics','videos'],
    black: 'C1 C2 B3', white: 'A1 B1 A3',
    concept: '내 돌을 일부러 잡히게 한 뒤 같은 자리에 다시 두어 더 큰 무리를 잡는 수가 환격입니다. 돌을 내주기 전에 상대가 따낸 직후의 활로를 세어 보세요. 패와 달리 되딴 뒤의 판 모양이 달라집니다.',
    prompt: '왼쪽 아래 백 두 점을 노립니다. 한 점을 먹여쳐서 백이 따내도록 유도하세요.',
    steps: [
      { at: 'A2', reply: 'B2', hint: 'A열의 두 백돌 사이에 흑을 놓으면 B2가 흑의 유일한 활로가 됩니다.' },
      { at: 'A2', prompt: '백이 흑 한 점을 따냈습니다. 이어진 백의 마지막 활로를 막으세요.', hint: '방금 내준 자리만 백의 활로로 남았어요.' },
    ],
    result: '한 점을 내주고 백 석 점을 잡았습니다. 바로 되땄지만, 처음보다 백돌이 줄어서 같은 판의 반복이 되지 않았어요.',
  },
  {
    id: 'ko-threat', level: 'advanced', title: '팻감을 쓰고 패 되따기', summary: '다른 곳에서 응수를 요구한 뒤 패를 되찾습니다.', minutes: 6, sources: ['eyes','rules'],
    black: 'B5 D5 C4 F3 G2 H2 J3', white: 'B6 D6 C7 C5 G3 H3',
    before: { remove: 'C5', add: 'C6', move: 'C5' },
    concept: '백이 왼쪽의 흑 한 점을 막 따냈습니다. 흑이 곧바로 되따면 직전의 판이 반복되어 금지됩니다. 이럴 때 다른 곳에 상대가 받아 줄 만한 위협인 팻감을 씁니다. 백이 그곳에 응수하면 판 모양이 바뀌어 패를 되딸 수 있어요.',
    prompt: '오른쪽 아래의 백 두 점을 단수 쳐 팻감을 쓰세요.',
    steps: [
      { at: ['G4','H4'], replies: { G4:'H4', H4:'G4' }, hint: 'G3과 H3의 백 두 점은 그 바로 위 두 곳만 활로로 가지고 있습니다.' },
      { at: 'C6', prompt: '백이 팻감을 받았습니다. 왼쪽의 패를 되따세요.', hint: 'C5의 백돌 바로 위, 처음 흑돌이 잡힌 자리입니다.' },
    ],
    result: '백이 오른쪽에서 받아 주어 흑이 왼쪽 패를 되찾았습니다. 실전에서는 백이 팻감을 무시하고 패를 이을 때의 손익도 비교해야 합니다.',
  },
  {
    id: 'capture-race', level: 'advanced', title: '수상전의 바깥 활로', summary: '공유한 활로를 아껴 한 수 차로 수상전을 이깁니다.', minutes: 6, sources: ['rules','videos'],
    black: 'B1 B2 C2 D3 E2', white: 'D1 D2 A2 B3 C3',
    concept: '눈이 없는 두 무리가 맞붙어 서로의 활로를 먼저 메우려는 싸움을 수상전이라고 합니다. 함께 쓰는 활로를 먼저 메우면 내 활로도 하나 줄어듭니다. 이 모양에서는 상대에게만 있는 바깥 활로부터 막아야 합니다.',
    prompt: '아랫변에서 D1·D2의 백 두 점과 흑이 수상전 중입니다. 백의 바깥 활로부터 줄이세요.',
    steps: [
      { at: 'E1', reply: 'A1', hint: 'C1은 양쪽이 함께 씁니다. D1 오른쪽의 활로는 백만 쓰고 있어요.' },
      { at: 'C1', prompt: '백도 흑의 바깥 활로를 메웠습니다. 이제 양쪽이 공유한 마지막 활로를 차지하세요.', hint: 'B1과 D1 사이의 빈 점에서 백 두 점을 잡을 수 있어요.' },
    ],
    result: '백 두 점을 들어내며 흑에 새 활로가 생겼습니다. 첫 수부터 C1을 메웠다면 백 A1에 흑이 먼저 잡혔을 거예요.',
  },
  {
    id: 'sente-exchange', level: 'advanced', title: '선수 교환 뒤 다른 귀로', summary: '백의 응수를 확인한 뒤 귀의 끝내기로 손을 돌립니다.', minutes: 5, sources: ['rules','videos'],
    black: 'F7 G8 H8 J7 A3 B3 C3 C1', white: 'G7 H7 G5 H5',
    concept: '상대가 받아 준 뒤 내가 먼저 다른 곳에 둘 수 있으면 그 교환은 선수입니다. 단수를 쳐도 상대가 손을 뺄 수 있으므로, 무엇을 잡을 수 있는지와 상대의 실제 응수를 함께 확인하세요.',
    prompt: '오른쪽 위 백 G7·H7의 두 활로 중 하나를 막아 단수를 거세요. 이 연습에서 백은 두 점을 구합니다.',
    steps: [
      { at: ['G6','H6'], replies: { G6:'H6', H6:'G6' }, hint: '백 두 점의 바로 아래에 남은 G6과 H6을 보세요.' },
      { at: 'C2', prompt: '백이 아래쪽 무리에 이었습니다. 이제 왼쪽 아래 귀로 옮겨 네 빈 점의 경계를 닫으세요.', hint: 'C1과 C3 사이를 이으면 안쪽의 A1·A2·B1·B2가 바깥과 나뉩니다.' },
    ],
    result: '백이 두 점을 구한 뒤 흑에게 차례가 돌아와 C2에 이었습니다. 먼저 C2를 두었다면 백이 오른쪽 위를 미리 보강할 기회가 있었습니다.',
  },
  {
    id: 'vital-point', level: 'advanced', title: '눈 모양의 급소에 치중', summary: '백의 안쪽 공간에 들어가 두 눈을 막습니다.', minutes: 6, sources: ['eyes','tactics'],
    black: 'B3 B4 B5 B6 B7 H3 H4 H5 H6 H7 C2 D2 E2 F2 G2 C8 D8 E8 F8 G8',
    white: 'C3 D3 E3 F3 G3 C4 D4 F4 G4 C5 G5 C6 D6 E6 F6 G6 C7 D7 E7 F7 G7',
    concept: '상대의 눈 모양 안에 돌을 넣어 사는 길을 없애는 수를 치중이라고 합니다. 네 칸이 T자로 연결된 공간에서는 세 방향으로 이어지는 가운데가 급소입니다. 백이 먼저 차지하면 세 빈 점이 갈라지지만, 흑이 먼저 차지하면 두 눈을 만들 자리가 사라집니다.',
    prompt: '바깥 활로가 모두 막힌 백입니다. T자 네 칸의 급소에 흑을 놓아 백의 두 눈을 막으세요.',
    steps: [{ at: 'E5', hint: '가운데에 놓은 흑돌이 나머지 세 빈 점에 모두 닿는 자리를 찾으세요.' }],
    result: '흑 E5가 세 갈래를 차지했습니다. 백이 한쪽을 메워 흑을 잡으러 가도 나머지 공간은 한 눈만 남습니다. 치중을 읽을 때는 백의 바깥 활로부터 확인하세요.',
  },
];

export const lessons = content.map(lesson => {
  const first = lesson.steps[0].at;
  return {
    ...lesson, size, stones: [...parseStones(lesson.black, 1), ...parseStones(lesson.white, 2)],
    solution: point(Array.isArray(first) ? first[0] : first),
  };
});

export function getDailyLesson(date = new Date()) {
  const pool = lessons.filter(lesson => lesson.id !== 'first-move');
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return pool[((day % pool.length) + pool.length) % pool.length];
}

const progressKey = 'dolmaru.lessons.v1';
let memoryCompleted = [];

export function getLearningProgress() {
  let completed = memoryCompleted;
  try {
    const saved = JSON.parse(localStorage.getItem(progressKey) || '[]');
    if (Array.isArray(saved)) completed = [...new Set([...saved, ...memoryCompleted])];
  } catch { /* In private browsing the in-memory session remains usable. */ }
  completed = completed.filter(id => lessons.some(lesson => lesson.id === id));
  const byLevel = Object.fromEntries(levels.map(level => {
    const group = lessons.filter(lesson => lesson.level === level.id);
    return [level.id, { done: group.filter(lesson => completed.includes(lesson.id)).length, total: group.length }];
  }));
  return { completed, count: completed.length, total: lessons.length, byLevel };
}

function markComplete(id) {
  memoryCompleted = [...new Set([...getLearningProgress().completed, id])];
  try { localStorage.setItem(progressKey, JSON.stringify(memoryCompleted)); } catch { /* Storage is optional. */ }
}

export function initialLessonPosition(lesson) {
  const board = Array(size * size).fill(0);
  lesson.stones.forEach(stone => { board[indexOf(stone)] = stone.color; });
  if (!lesson.before) return fromPosition(size, board);
  // Reconstruct the previous capture so the real ko rule applies to this puzzle.
  board[cell(lesson.before.remove)] = 0;
  board[cell(lesson.before.add)] = 1;
  return play(fromPosition(size, board, 2), cell(lesson.before.move)).state;
}

const names = { beginner: '바둑의 첫걸음', intermediate: '전술과 수읽기', advanced: '실전 심화 연구' };
const iconPaths = {
  back: '<path d="m14 5-7 7 7 7"/>',
  clock: '<circle cx="12" cy="12" r="8.3"/><path d="M12 7v5l3 2"/>',
  book: '<path d="M12 6C9 4 5 4 2.7 5v13c3-1 6-.7 9.3 1.4m0-13.4c3-2 7-2 9.3-1v13c-3-1-6-.7-9.3 1.4V6Z"/>',
  bulb: '<path d="M8 15c0-2-2.3-3-2.3-6a6.3 6.3 0 0 1 12.6 0c0 3-2.3 4-2.3 6M8.6 17h6.8M10.2 20h3.6"/>',
  reset: '<path d="M4 8a8 8 0 1 1-.4 7M4 3v5h5"/>',
  check: '<path d="m4.5 12.5 5 5 10-11"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  video: '<rect x="2.7" y="5" width="18.6" height="14" rx="2"/><path d="m10 9 5 3-5 3Z"/>',
  link: '<path d="M12 5h7v7m0-7-9 9m-2-9H5v14h14v-3"/>',
};
const icon = name => `<svg class="lr-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${iconPaths[name]}</svg>`;
const duration = minutes => `<span class="lr-time">${icon('clock')} ${minutes}분</span>`;
const sourceById = id => resources.find(resource => resource.id === id);
const levelById = id => levels.find(level => level.id === id);
const homeButton = () => `<button type="button" class="lr-crumb" data-home>${icon('back')} 학습 홈</button>`;
const homeAction = (container, onBack) => { container.querySelector('[data-home]')?.addEventListener('click', onBack || (() => { location.hash = ''; })); };

function navigate(container, options, destination) {
  if (options.onNavigate) options.onNavigate(destination);
  else renderLearn(container, { ...options, level: undefined, lessonId: undefined, ...destination });
}

export function renderLearn(container, options = {}) {
  const lesson = lessons.find(item => item.id === options.lessonId);
  if (lesson) return renderLesson(container, lesson, options);
  const selected = levelById(options.level);
  const progress = getLearningProgress();
  const selectedLevels = selected ? [selected] : levels;
  const groups = selectedLevels.map(level => {
    const stats = progress.byLevel[level.id];
    const rows = lessons.filter(item => item.level === level.id).map((item, i) => {
      const done = progress.completed.includes(item.id);
      return `<li><button type="button" class="lr-course-row" data-lesson="${item.id}">
        <span class="lr-order${done ? ' lr-done' : ''}">${done ? icon('check') : String(i + 1).padStart(2,'0')}</span>
        <span class="lr-row-body"><strong>${item.title}</strong><span>${item.summary}</span></span>
        ${duration(item.minutes)}<span class="lr-row-action">${done ? '복습' : '학습'}</span>
      </button></li>`;
    }).join('');
    return `<section class="lr-group"><div class="lr-group-header"><div><span class="lr-level">${level.title}</span><h2>${names[level.id]}</h2><p>${level.description}</p></div><span class="lr-group-count">${stats.done} / ${stats.total} 완료</span></div><ol class="lr-course-list">${rows}</ol></section>`;
  }).join('');
  container.innerHTML = `<div class="lr-page">${homeButton()}<header class="lr-title"><h1>단계별 커리큘럼</h1><p>바둑판에 직접 수를 놓으며 기초부터 실전 수읽기까지 익혀보세요.</p></header>
    <nav class="lr-tabs" aria-label="학습 단계">${[{id:'',title:'전체'}, ...levels].map(level => `<button type="button" data-level="${level.id}" aria-pressed="${level.id === (selected?.id || '')}">${level.title}</button>`).join('')}</nav>
    <div class="lr-groups">${groups}</div></div>`;
  homeAction(container, options.onBack);
  container.querySelectorAll('[data-level]').forEach(button => button.addEventListener('click', () => navigate(container, options, { level: button.dataset.level || undefined })));
  container.querySelectorAll('[data-lesson]').forEach(button => button.addEventListener('click', () => {
    const item = lessons.find(entry => entry.id === button.dataset.lesson);
    navigate(container, options, { level: item.level, lessonId: item.id });
  }));
}

function renderLesson(container, lesson, options) {
  let state, stepIndex, lastMove, hintVisible;
  const level = levelById(lesson.level);
  const nextLesson = lessons[lessons.indexOf(lesson) + 1];
  const links = lesson.sources.map(id => {
    const source = sourceById(id);
    return `<a href="${source.url}" target="_blank" rel="noopener noreferrer">${source.provider} · ${source.title} ${icon('link')}</a>`;
  }).join('');
  container.innerHTML = `<article class="lr-page lr-lesson">
    <button type="button" class="lr-crumb" data-list>${icon('back')} ${options.fromRank ? options.fromRank + '급 교실' : names[lesson.level]}</button>
    <header class="lr-title"><div class="lr-meta"><span class="lr-level">${level.title}</span>${duration(lesson.minutes)}</div><h1>${lesson.title}</h1></header>
    <div class="lr-workspace">
      <section class="lr-play-panel" aria-label="착수 연습"><div class="lr-panel-head"><span><i class="lr-black-stone"></i> 흑으로 두기</span><span data-counter></span></div><div class="lr-board" data-board></div>
        <div class="lr-board-actions"><button type="button" data-hint aria-pressed="false">${icon('bulb')} 힌트 보기</button><button type="button" data-reset>${icon('reset')} 처음부터</button></div>
      </section>
      <div class="lr-notes"><section class="lr-concept"><h2>${icon('book')} 개념 익히기</h2><p>${lesson.concept}</p></section>
        <section class="lr-task"><h2 data-task-title>바둑판에서 풀어보기</h2><p data-prompt></p><div class="lr-hint" data-hint-text hidden></div>
          <p class="lr-feedback" role="status" aria-live="polite" data-feedback></p>
          <button class="lr-primary" type="button" data-next hidden>${options.fromRank ? options.fromRank + '급 교실로 돌아가기' : nextLesson ? '다음 레슨' : '커리큘럼으로'}</button></section>
        <aside class="lr-related"><h3>함께 읽기</h3>${links}</aside></div>
    </div></article>`;
  const find = selector => container.querySelector(selector);
  const board = find('[data-board]');
  const hintButton = find('[data-hint]');
  const hintText = find('[data-hint-text]');
  const feedback = find('[data-feedback]');
  const nextButton = find('[data-next]');
  const voice = createVoiceCoach();
  find('.lr-task').append(voice.element);
  let attemptNumber = 0;
  const done = () => stepIndex === lesson.steps.length;

  function updateBoard() {
    const target = done() ? null : lesson.steps[stepIndex].at;
    const suggested = Array.isArray(target) ? target[0] : target;
    board.replaceChildren(createBoard({ size, stones: state.board, onPlay: choose,
      disabled: done(), label: `${lesson.title} 연습 바둑판`, lastMove, hint: hintVisible && suggested ? point(suggested) : null }));
  }

  function update() {
    updateBoard();
    find('[data-counter]').textContent = done() ? '풀이 완료' : `연습 ${stepIndex + 1} / ${lesson.steps.length}`;
    find('[data-task-title]').textContent = done() ? '풀이 해설' : '바둑판에서 풀어보기';
    find('[data-prompt]').textContent = done() ? lesson.result : (lesson.steps[stepIndex].prompt || lesson.prompt);
    hintButton.disabled = done();
    hintButton.setAttribute('aria-pressed', String(hintVisible));
    hintButton.innerHTML = `${icon('bulb')} ${hintVisible ? '힌트 닫기' : '힌트 보기'}`;
    hintText.hidden = !hintVisible;
    hintText.textContent = hintVisible && !done() ? lesson.steps[stepIndex].hint : '';
    nextButton.hidden = !done();
    find('.lr-task').classList.toggle('lr-solved', done());
  }

  function choose(x, y) {
    if (done()) return;
    const index = indexOf({ x, y });
    const notation = coordinate(index, size);
    const attempt = play(state, index);
    const step = lesson.steps[stepIndex];
    const choices = Array.isArray(step.at) ? step.at : [step.at];
    voice.stop();
    if (!attempt.ok || !choices.includes(notation)) {
      feedback.textContent = attempt.ok ? `${notation}에 두면 이번 목표를 이루기 어려워요. ${step.hint}` : attempt.reason;
      feedback.dataset.kind = 'retry';
      voice.setText(feedback.textContent, { auto: true, key: ++attemptNumber });
      return;
    }
    const hadBoardFocus = board.contains(document.activeElement);
    state = attempt.state;
    const reply = step.replies?.[notation] || step.reply;
    if (reply) state = play(state, cell(reply)).state;
    lastMove = reply ? point(reply) : { x, y };
    stepIndex++;
    hintVisible = false;
    feedback.dataset.kind = 'success';
    if (done()) {
      markComplete(lesson.id);
      feedback.textContent = '정답입니다. 레슨을 완료했어요.';
      container.dispatchEvent(new CustomEvent('dolmaru:lesson-complete', { bubbles: true, detail: { id: lesson.id } }));
    } else {
      feedback.textContent = `흑 ${notation}에 이어 백이 ${reply}에 두었습니다.`;
    }
    update();
    voice.setText(feedback.textContent + ' ' + find('[data-prompt]').textContent);
    if (hadBoardFocus) {
      if (done()) nextButton.focus({ preventScroll: true });
      else board.querySelector(`[data-idx="${index}"]`)?.focus({ preventScroll: true });
    }
  }

  function reset() {
    state = initialLessonPosition(lesson);
    stepIndex = 0;
    lastMove = lesson.before ? point(lesson.before.move) : null;
    hintVisible = false;
    feedback.textContent = '';
    update();
    voice.stop();
    voice.setText(lesson.title + '. ' + lesson.concept + ' ' + lesson.prompt);
  }
  function leaveLesson(destination) {
    voice.dispose();
    if (options.fromRank) location.hash = '/rank/' + options.fromRank;
    else navigate(container, options, destination);
  }
  find('[data-list]').addEventListener('click', () => leaveLesson({ level: lesson.level }));
  hintButton.addEventListener('click', () => {
    hintVisible = !hintVisible;
    update();
    voice.stop();
    voice.setText(hintVisible ? hintText.textContent : find('[data-prompt]').textContent);
  });
  find('[data-reset]').addEventListener('click', reset);
  nextButton.addEventListener('click', () => leaveLesson(nextLesson ? { level: nextLesson.level, lessonId: nextLesson.id } : {}));
  reset();
  return () => voice.dispose();
}

export function renderResources(container, { onBack } = {}) {
  const cards = resources.map(resource => {
    const typeIcon = resource.id === 'videos' ? 'video' : resource.type === '규칙' ? 'file' : 'book';
    return `<a class="lr-resource" href="${resource.url}" target="_blank" rel="noopener noreferrer">
      <div class="lr-resource-head"><span class="lr-resource-icon">${icon(typeIcon)}</span><span>${resource.language} · ${resource.type}</span></div>
      <span class="lr-provider">${resource.provider}</span><h2>${resource.title}</h2><p>${resource.detail}</p><span class="lr-open">원문 보기 ${icon('link')}</span></a>`;
  }).join('');
  container.innerHTML = `<section class="lr-page">${homeButton()}<header class="lr-title"><h1>바둑 자료실</h1><p>레슨에서 익힌 수를 네 곳의 바둑 기관이 공개한 규칙과 해설로 더 살펴보세요.</p></header>
    <div class="lr-resource-grid">${cards}</div></section>`;
  homeAction(container, onBack);
}
