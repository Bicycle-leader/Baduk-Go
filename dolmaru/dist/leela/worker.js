// Classic worker so the original Emscripten loader and the TF.js UMD build can
// share the synchronous forwardjs callback invoked inside native MCTS.
const playouts = 16;
const columns = 'ABCDEFGHJKLMNOPQRST';
let initialized;
let evaluateNetwork;
let netInput;
let netOutput;
let commandOutput;
let diagnostics;
let commandPointer;

function progress(message) { self.postMessage({type: 'progress', message}); }

function forwardjs() {
  evaluateNetwork(netInput, netOutput);
}

async function asset(path) {
  const response = await fetch(new URL(path, self.location.href));
  if (!response.ok) throw new Error('엔진 파일을 불러오지 못했어요 (' + path + ').');
  return response;
}

async function initialize() {
  progress('릴라 제로 엔진과 학습 가중치를 불러오는 중이에요.');
  importScripts('../ml/vendor/tf.min.js', 'tf-backend-wasm.min.js');
  tf.wasm.setThreadsCount(1);
  tf.wasm.setWasmPaths(new URL('.', self.location.href).href);
  const [backend, binary, weights, manifest, {createLeelaNetwork}] = await Promise.all([
    tf.setBackend('wasm'),
    asset('leelaz.wasm').then(r => r.arrayBuffer()),
    asset('network.buf').then(r => r.arrayBuffer()),
    asset('network.meta.json').then(r => r.json()),
    import('./network.js'),
  ]);
  if (!backend) throw new Error('이 브라우저에서 TensorFlow.js WASM을 실행할 수 없어요.');
  evaluateNetwork = createLeelaNetwork(tf, weights, manifest);
  await new Promise((resolve, reject) => {
    self.Module = {
      wasmBinary: binary,
      wasmJSMethod: 'native-wasm',
      arguments: ['--gtp', '--threads=1', '--noponder', '--randomcnt=0',
        '--resignpct=0', '--playouts=' + playouts, '--weights=local-network'],
      print(line) { commandOutput?.push(line); },
      printErr(line) { diagnostics?.push(line); },
      onAbort(reason) { reject(new Error('WASM 엔진 초기화 실패: ' + reason)); },
      postRun: [() => {
        try {
          if (!Module.usingWasm) throw new Error('릴라 제로의 WASM 실행을 확인할 수 없어요.');
          // Drive its registered native main loop on demand, without a timer
          // waking an idle worker or waiting a frame between GTP replay moves.
          Browser.mainLoop.pause();
          ASM_CONSTS[1] = (percent) => progress('릴라 제로 탐색 중 · ' +
            Math.min(playouts, Math.round(percent * playouts / 100)) + '/' + playouts);
          const inputPtr = Module._malloc(361 * 18 * 4);
          const outputPtr = Module._malloc(363 * 4);
          commandPointer = Module._malloc(128);
          netInput = Module.HEAPF32.subarray(inputPtr / 4, inputPtr / 4 + 361 * 18);
          netOutput = Module.HEAPF32.subarray(outputPtr / 4, outputPtr / 4 + 363);
          Module._set_input_buffer(inputPtr);
          Module._set_output_buffer(outputPtr);
          resolve();
        } catch (error) { reject(error); }
      }],
    };
    importScripts('leelaz.js');
  });
}

function command(text, ticks = 1) {
  commandOutput = [];
  diagnostics = [];
  const bytes = new TextEncoder().encode(text);
  if (bytes.length >= 128) throw new Error('착수 명령이 너무 길어요.');
  Module.HEAPU8.set(bytes, commandPointer);
  Module.HEAPU8[commandPointer + bytes.length] = 0;
  Module._sendcmd(commandPointer);
  for (let i = 0; i < ticks; i++) {
    Module.dynCall_v(Browser.mainLoop.func);
    const response = commandOutput.find(line => /^[=?]/.test(line));
    if (response?.startsWith('=')) return response.slice(1).trim();
    if (response) throw new Error('릴라 제로가 기보를 읽지 못했어요. ' + response);
  }
  throw new Error('릴라 제로의 착수 응답을 받지 못했어요.');
}

function indexOfMove(move) {
  if (move.toLowerCase() === 'pass') return null;
  const match = /^([A-HJ-T])(1[0-9]|[1-9])$/i.exec(move);
  if (!match) throw new Error('릴라 제로의 응답 좌표를 읽을 수 없어요.');
  return (19 - Number(match[2])) * 19 + columns.indexOf(match[1].toUpperCase());
}

function analyze({moves, turn, komi}) {
  if (!Array.isArray(moves) || !Number.isFinite(komi) || ![1, 2].includes(turn)) {
    throw new Error('기보를 확인해 주세요.');
  }
  command('clear_board');
  command('komi ' + komi);
  for (const {index, color} of moves) {
    const pass = index === null;
    if ((!pass && (!Number.isInteger(index) || index < 0 || index >= 361)) || ![1, 2].includes(color)) {
      throw new Error('기보의 좌표가 올바르지 않아요.');
    }
    const coord = pass ? 'pass' : columns[index % 19] + (19 - Math.floor(index / 19));
    command('play ' + (color === 1 ? 'b ' : 'w ') + coord);
  }
  progress('릴라 제로가 16회 탐색을 시작했어요.');
  const index = indexOfMove(command('genmove ' + (turn === 1 ? 'b' : 'w'), playouts * 4 + 4));
  const candidates = [];
  let rootValue;
  for (const line of diagnostics) {
    const evalMatch = /NN eval=([-+.\deE]+)/.exec(line);
    if (evalMatch) rootValue = Number(evalMatch[1]);
    const stats = /^\s*(\S+)\s*->\s*(\d+)\s*\(V:\s*([\d.]+)%\)/.exec(line);
    if (stats && Number(stats[2]) > 0) {
      candidates.push({index: indexOfMove(stats[1]), visits: Number(stats[2]), value: Number(stats[3]) / 100});
    }
  }
  const total = candidates.reduce((sum, move) => sum + move.visits, 0);
  const winRate = total ? candidates.reduce((sum, move) => sum + move.visits * move.value, 0) / total : rootValue;
  if (!Number.isFinite(winRate) || winRate < 0 || winRate > 1) {
    throw new Error('릴라 제로의 탐색 평가값을 읽을 수 없어요.');
  }
  return {
    index, winRate,
    candidates: candidates.map(move => ({index: move.index, probability: move.visits / total})),
  };
}

self.onmessage = async ({data}) => {
  try {
    await (initialized ??= initialize());
    self.postMessage({type: 'result', result: analyze(data)});
  } catch (error) {
    self.postMessage({type: 'error', message: error.message || String(error)});
  }
};
