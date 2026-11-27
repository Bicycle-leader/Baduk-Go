import { coordinate } from './engine.js';
import { ARCHIVE_LIMIT, trainingRecords } from './game-archive.js';

// A training run belongs to the browser tab and can finish after navigation.
const updates = new EventTarget();
let modelInfo = null;
let training = false;
let trainingMessage = '';
let trainingProgress = null;
const announce = () => updates.dispatchEvent(new Event('change'));
const loadModel = () => import('./ml/baduk-model.js');

async function train(records) {
  if (training) return;
  training = true;
  trainingMessage = '학습 데이터를 준비하고 있습니다.';
  trainingProgress = null;
  announce();
  try {
    const { trainModel } = await loadModel();
    modelInfo = await trainModel(records, { onProgress({ epoch, epochs, loss }) {
      trainingProgress = { epoch, epochs };
      trainingMessage = '학습 ' + epoch + ' / ' + epochs + '회' + (Number.isFinite(loss) ? ' · 손실 ' + loss.toFixed(3) : '');
      announce();
    } });
    trainingMessage = modelInfo.persisted ? '학습한 모델을 이 브라우저에 저장했습니다.' : '학습을 마쳤습니다. 저장 공간이 없어 이 창에서만 모델을 사용합니다.';
  } catch (error) {
    trainingMessage = '학습을 마치지 못했습니다. ' + (error.message || '다시 시도해 주세요.');
  } finally {
    training = false;
    trainingProgress = null;
    announce();
  }
}

export function createLearningPanel(onPrediction) {
  const element = document.createElement('section');
  element.className = 'dm-game-panel dm-ml-panel';
  element.setAttribute('aria-labelledby', 'dm-ml-title');
  element.innerHTML = `
    <header><div><span class="dm-ml-library" lang="en">TensorFlow.js</span><h2 id="dm-ml-title">다음 수 예측</h2></div>
      <button class="dm-game-primary" data-key="predict" type="button">예측하기</button></header>
    <p class="dm-ml-info"></p>
    <p class="dm-ml-status" data-predict-status role="status"></p>
    <ol class="dm-ml-choices" aria-label="예측한 다음 수"></ol>
    <details class="dm-ml-training"><summary data-key="ml-details">내 기보로 모델 학습</summary>
      <p class="dm-ml-dataset"></p>
      <button class="dm-game-secondary" data-key="train" type="button">학습 시작</button>
      <progress hidden aria-label="모델 학습 진행률"></progress>
      <p class="dm-ml-status" data-train-status role="status"></p>
    </details>`;
  const predictButton = element.querySelector('[data-key="predict"]');
  const trainButton = element.querySelector('[data-key="train"]');
  const results = element.querySelector('ol');
  const progress = element.querySelector('progress');
  let position, gameState, ply, available = false, disposed = false;
  let request = 0, predicting = false, choices = [], message = '', unavailableReason = '', gameCount = 0;
  function update() {
    predictButton.disabled = !available || predicting || training;
    predictButton.textContent = predicting ? '예측 중…' : '예측하기';
    trainButton.disabled = training || predicting;
    trainButton.textContent = training ? '학습 중…' : '학습 시작';
    const label = modelInfo?.source === 'personal' ? '추가 학습' : '기본';
    element.querySelector('.dm-ml-info').textContent = '돌마루 기보 모델 · ' + label + (modelInfo ? ' · 학습 국면 ' + modelInfo.samples.toLocaleString('ko-KR') + '개' : '');
    element.querySelector('[data-predict-status]').textContent = predicting ? '현재 국면에서 둘 수 있는 수를 계산하고 있습니다.' : message || unavailableReason;
    element.querySelector('.dm-ml-dataset').textContent = gameCount ? '기본 예제와 계가를 확정한 내 기보 ' + gameCount + '국을 함께 학습합니다. 최근 ' + ARCHIVE_LIMIT + '국까지 보관합니다.' : '지금은 기본 예제로 학습할 수 있습니다. 계가를 확정한 기보가 생기면 함께 학습합니다.';
    element.querySelector('[data-train-status]').textContent = trainingMessage;
    progress.hidden = !training;
    if (trainingProgress) {
      progress.max = trainingProgress.epochs;
      progress.value = trainingProgress.epoch;
    } else progress.removeAttribute('value');
  }
  function displayChoices() {
    results.replaceChildren();
    for (const [i, choice] of choices.entries()) {
      const row = document.createElement('li');
      const rank = document.createElement('span');
      rank.className = 'dm-ml-rank';
      rank.textContent = i + 1;
      const move = document.createElement('strong');
      move.textContent = choice.index === null ? '한 수 쉼' : coordinate(choice.index, position.size);
      const bar = document.createElement('span');
      bar.className = 'dm-ml-bar';
      const fill = document.createElement('span');
      fill.style.width = (100 * choice.probability) + '%';
      bar.append(fill);
      const probability = document.createElement('span');
      probability.textContent = (100 * choice.probability).toFixed(1) + '%';
      row.append(rank, move, bar, probability);
      results.append(row);
    }
  }
  function clear() {
    request++;
    choices = [];
    message = '';
    predicting = false;
    results.replaceChildren();
  }
  predictButton.onclick = async () => {
    if (!available || training || predicting) return;
    const ticket = ++request;
    const snapshot = position;
    predicting = true;
    update();
    try {
      const { predictMoves } = await loadModel();
      const next = await predictMoves(snapshot, 3);
      if (ticket !== request || disposed) return;
      choices = next;
      message = '현재 ' + (snapshot.turn === 1 ? '흑' : '백') + '의 후보 수와 모델의 선택 확률입니다.';
      displayChoices();
      onPrediction();
    } catch (error) {
      if (ticket !== request || disposed) return;
      choices = [];
      results.replaceChildren();
      message = '예측을 불러오지 못했습니다. ' + (error.message || '다시 시도해 주세요.');
      onPrediction();
    } finally {
      if (ticket === request && !disposed) { predicting = false; update(); }
    }
  };
  trainButton.onclick = () => {
    if (training || predicting) return;
    clear();
    onPrediction();
    train(trainingRecords());
  };
  updates.addEventListener('change', update);
  loadModel().then(module => module.getModelInfo()).then(info => {
    if (!modelInfo && !training) modelInfo = info;
    if (!disposed) update();
  }).catch(() => { /* Prediction and training display actionable load failures. */ });
  return {
    element,
    clear,
    setPosition(shown, base, reason) {
      const enabled = !reason;
      if (gameState !== base || ply !== shown.moves.length || available !== enabled) clear();
      position = shown;
      gameState = base;
      ply = shown.moves.length;
      available = enabled;
      unavailableReason = reason;
      gameCount = trainingRecords().length;
      update();
      return choices.flatMap(({ index }, i) => index === null ? [] : [{ x: index % shown.size, y: Math.floor(index / shown.size), text: String(i + 1), predicted: true }]);
    },
    dispose() { disposed = true; request++; updates.removeEventListener('change', update); },
  };
}
