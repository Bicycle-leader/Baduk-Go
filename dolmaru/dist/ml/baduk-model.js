import { isPolicySnapshot } from './policy.js';

const storageKey = 'dolmaru.tfjs.move-policy.v1';
let starterPromise, examplesPromise, worker, memorySnapshot;
let queue = Promise.resolve();

async function asset(name) {
  const response = await fetch(new URL(name, import.meta.url));
  if (!response.ok) throw new Error('학습 모델 파일을 읽지 못했습니다. 다시 시도해 주세요.');
  return response.json();
}

function localSnapshot() {
  if (memorySnapshot) return memorySnapshot;
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    if (isPolicySnapshot(stored) && stored.info.source === 'personal') return stored;
  } catch { /* Browser storage can be unavailable in a private session. */ }
  return null;
}

async function activeSnapshot() {
  return localSnapshot() || (starterPromise ??= asset('starter.json').catch(error => {
    starterPromise = null; throw error;
  }));
}

export async function getModelInfo() {
  return { ...(await activeSnapshot()).info };
}

// Serialize worker calls so training, scoring and storage see a consistent snapshot.
function queued(action) {
  const next = queue.then(action);
  queue = next.catch(() => {});
  return next;
}

function run(data, onProgress) {
  return new Promise((resolve, reject) => {
    worker ??= new Worker(new URL('policy-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.progress) onProgress?.(data.progress);
      else if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    };
    worker.onerror = () => {
      worker.terminate(); worker = null;
      reject(new Error('TensorFlow.js를 시작할 수 없습니다. 페이지를 새로 열고 다시 시도해 주세요.'));
    };
    worker.postMessage(data);
  });
}

export function predictMoves(state, limit = 3) {
  return queued(async () => {
    if (state.finished) return [];
    return run({ task: 'predict', snapshot: await activeSnapshot(), state, limit });
  });
}

export function trainModel(records = [], { onProgress } = {}) {
  return queued(async () => {
    const train = async () => {
      const examples = await (examplesPromise ??= asset('example-games.json').catch(error => {
        examplesPromise = null; throw error;
      }));
      const snapshot = await run({
        task: 'train', snapshot: await activeSnapshot(), records: [...examples, ...records],
      }, onProgress);
      let persisted = true;
      try {
        localStorage.setItem(storageKey, JSON.stringify(snapshot));
        memorySnapshot = null;
      } catch { memorySnapshot = snapshot; persisted = false; }
      return { ...snapshot.info, persisted };
    };
    return globalThis.navigator?.locks ? navigator.locks.request(storageKey, train) : train();
  });
}
