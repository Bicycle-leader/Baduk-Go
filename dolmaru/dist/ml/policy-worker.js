import './vendor/tf.min.js';
import { createPolicy, fitPolicy, prepareExamples, rankMoves, savePolicy } from './policy.js';

const tf = globalThis.tf;
const ready = tf.setBackend('cpu');
self.onmessage = async ({ data }) => {
  const { task, snapshot } = data;
  let model;
  try {
    await ready;
    model = createPolicy(tf, snapshot);
    let result;
    if (task === 'predict') {
      result = await rankMoves(tf, model, data.state, data.limit);
    } else {
      const { samples, games } = prepareExamples(data.records);
      const epochs = 4;
      await fitPolicy(tf, model, samples, {
        epochs, rate: 0.0015,
        onProgress: update => self.postMessage({ progress: update }),
      });
      result = savePolicy(model, { source: 'personal', samples: samples.length, games, epochs });
    }
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: error.message || '모델을 실행하지 못했습니다.' });
  } finally { model?.dispose(); }
};
