let worker;
let active;

export function analyzeLeela(state, {signal, onProgress} = {}) {
  if (state.size !== 19 || state.finished) {
    return Promise.reject(new Error('릴라 제로는 진행 중인 19줄 대국을 분석할 수 있어요.'));
  }
  if (signal?.aborted) return Promise.reject(new DOMException('취소됨', 'AbortError'));
  if (active) active.abort();
  return new Promise((resolve, reject) => {
    function finish(error, result) {
      signal?.removeEventListener('abort', abort);
      active = null;
      if (error) {
        worker?.terminate();
        worker = undefined;
        reject(error);
      } else {
        resolve(result);
      }
    }
    function abort() { finish(new DOMException('취소됨', 'AbortError')); }
    try {
      worker ??= new Worker(new URL('./worker.js', import.meta.url));
      active = {abort};
      worker.onmessage = ({data}) => {
        if (data.type === 'progress') onProgress?.(data.message);
        if (data.type === 'result') finish(null, data.result);
        if (data.type === 'error') finish(new Error(data.message));
      };
      worker.onerror = (event) => {
        event.preventDefault();
        finish(new Error(event.message || '릴라 제로를 실행할 수 없어요.'));
      };
      signal?.addEventListener('abort', abort, {once: true});
      worker.postMessage({moves: state.moves, turn: state.turn, komi: state.komi});
    } catch (error) {
      finish(error);
    }
  });
}
