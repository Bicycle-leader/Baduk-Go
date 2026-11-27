import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createContext, runInContext, constants} from 'node:vm';
import {createGame, play} from '../dist/engine.js';

// Load the shipped classic worker with local files supplying browser asset I/O.
// Both WASM binaries, TF.js, pretrained weights and the GTP path run unchanged.
test('Leela Zero replays a game and searches a legal reply with its bundled network', async () => {
  const entry = new URL('../dist/leela/worker.js', import.meta.url);
  const messages = [];
  const context = createContext({
    console, URL, TextEncoder, TextDecoder, setTimeout, clearTimeout,
    setInterval, clearInterval, performance, navigator: {hardwareConcurrency: 1},
    location: new URL('https://local.test/leela/worker.js'), WorkerGlobalScope: class {},
    WebAssembly, Blob, Response, Float32Array, Int32Array, Uint8Array,
    fetch: async (url) => new Response(readFileSync(new URL(new URL(url).pathname.slice(1), new URL('../', entry))), {
      headers: {'Content-Type': 'application/wasm'},
    }),
    postMessage: (message) => messages.push(message),
  });
  context.self = context;
  context.importScripts = (...paths) => {
    for (const path of paths) {
      const file = new URL(path, entry);
      runInContext(readFileSync(file, 'utf8'), context, {
        filename: fileURLToPath(file), importModuleDynamically: constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
      });
    }
  };
  context.importScripts('worker.js');
  let state = play(createGame(19), 60).state;
  for (let i = 0; i < 2; i++) {
    await context.onmessage({data: state});
    const last = messages.at(-1);
    assert.equal(last.type, 'result', last.message);
    const {index, candidates, winRate} = last.result;
    assert.ok(winRate >= 0 && winRate <= 1);
    assert.ok(candidates.length > 0);
    assert.ok(Math.abs(candidates.reduce((sum, move) => sum + move.probability, 0) - 1) < 1e-6);
    assert.ok(Number.isInteger(index));
    const next = play(state, index);
    assert.ok(next.ok);
    state = next.state;
  }
});
