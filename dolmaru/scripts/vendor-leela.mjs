import {createHash} from 'node:crypto';
import {copyFile, mkdir, writeFile} from 'node:fs/promises';

const dest = new URL('../dist/leela/', import.meta.url);
const backend = new URL('../../node_modules/@tensorflow/tfjs-backend-wasm/dist/', import.meta.url);
const engine = '7416ee625c01c6cc80db680487daf21de0179baa';
const archive = 'd418291064ed284561c62e75c5f24e0c49e4d437';
const model = '53f4cc79987649d1126ff55aa4c63f6013f29d13164c247b669e676ce8c4838c';
const assets = [
  [engine, 'docs/leelaz.js', 'leelaz.js', '7b041911827792ada86cb45ea51a8d407221bc5172de4ca999e3c8ee46e792e0'],
  [engine, 'docs/leelaz.wasm', 'leelaz.wasm', '11714c9792d2d395143496e4faacef769b8c8baa7ead59683cdbad228379b39c'],
  [archive, 'docs/' + model + '.buf', 'network.buf', '9fad859c07ee3e958aefdc0e03d846ea3b3d24ffc42f9253e470361f89493405'],
  [archive, 'docs/' + model + '.meta.json', 'network.meta.json', 'a3412c2a5c0415030d97ef7be35efb95242fb267e5be68b4bdc930c83d14aabb'],
  [archive, 'COPYING', 'COPYING', '3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986'],
];

await mkdir(dest, {recursive: true});
for (const [version, path, name, digest] of assets) {
  const response = await fetch('https://raw.githubusercontent.com/NTT123/leela-zero/' + version + '/' + path);
  if (!response.ok) throw new Error('Unable to download ' + name + ' (' + response.status + ')');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== digest) throw new Error('SHA-256 mismatch: ' + name);
  await writeFile(new URL(name, dest), bytes);
}
for (const name of ['tf-backend-wasm.min.js', 'tfjs-backend-wasm.wasm', 'tfjs-backend-wasm-simd.wasm', 'tfjs-backend-wasm-threaded-simd.wasm']) {
  await copyFile(new URL(name, backend), new URL(name, dest));
}
