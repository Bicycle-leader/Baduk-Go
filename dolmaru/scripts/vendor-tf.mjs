import { copyFile, mkdir } from 'node:fs/promises';

const destination = new URL('../dist/ml/vendor/', import.meta.url);
await mkdir(destination, { recursive: true });
await copyFile(new URL('../../node_modules/@tensorflow/tfjs/dist/tf.min.js', import.meta.url), new URL('tf.min.js', destination));
