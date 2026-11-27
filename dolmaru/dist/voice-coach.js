const preferenceKey = 'dolmaru.coach.auto-voice.v1';
let tabPreference = false;
let preferenceIsUnsaved = false;

const columnNames = {
  A: '에이', B: '비', C: '씨', D: '디', E: '이', F: '에프', G: '지', H: '에이치',
  J: '제이', K: '케이', L: '엘', M: '엠', N: '엔', O: '오', P: '피', Q: '큐',
  R: '알', S: '에스', T: '티',
};
const digits = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
function numberWord(number) {
  const tens = Math.floor(number / 10);
  return (tens ? (tens === 1 ? '' : digits[tens]) + '십' : '') + digits[number % 10];
}

export function spokenGoText(text) {
  return text.trim()
    .replace(/\b([A-HJ-T])(1[0-9]|[1-9])(?!\w)(는|가|를|와)?/g,
      (_, col, row, particle) => columnNames[col] + ' 열 ' + numberWord(Number(row)) + ' 행' +
        ({ 는: '은', 가: '이', 를: '을', 와: '과' }[particle] || ''))
    .replace(/\b([12][0-9]|30|[1-9])급/g, (_, rank) => numberWord(Number(rank)) + ' 급')
    .replace(/3[·ㆍ]3/g, '삼삼')
    .replace(/\s*[·ㆍ]\s*/g, ', ');
}

function speechFailure(code) {
  if (code === 'not-allowed') return '브라우저가 자동 재생을 제한했습니다. 해설 듣기를 눌러 주세요.';
  if (code === 'voice-unavailable' || code === 'language-unavailable') return '선택한 한국어 음성을 사용할 수 없습니다. 기기 음성 설정을 확인해 주세요.';
  if (code === 'audio-busy' || code === 'audio-hardware') return '소리 출력 장치를 사용할 수 없습니다. 출력 장치를 확인한 뒤 다시 눌러 주세요.';
  if (code === 'network') return '브라우저의 음성 서비스에 연결되지 않았습니다. 연결한 뒤 다시 들을 수 있습니다.';
  if (code === 'canceled' || code === 'interrupted') return '음성 재생이 중단되었습니다. 해설 듣기로 다시 시작할 수 있습니다.';
  return '음성을 재생할 수 없습니다. 기기의 한국어 음성 설정을 확인한 뒤 다시 눌러 주세요.';
}

export function createVoiceController(host, onChange = () => {}) {
  let synth;
  try { synth = host.speechSynthesis; } catch { /* Some embedded browsers restrict this API. */ }
  const Utterance = host.SpeechSynthesisUtterance;
  const supported = typeof Utterance === 'function' && typeof synth?.getVoices === 'function' &&
    typeof synth.speak === 'function' && typeof synth.cancel === 'function';
  let enabled = tabPreference;
  if (!preferenceIsUnsaved) {
    try { enabled = tabPreference = host.localStorage.getItem(preferenceKey) === 'on'; } catch { /* In-memory preference. */ }
  }
  let text = '', lastAutoKey, voice, active = null, timer = null, message = '', disposed = false;

  function discoverVoices() {
    if (!supported) return;
    let voices = [];
    try { voices = synth.getVoices().filter(item => /^ko(?:[-_]|$)/i.test(item.lang)); } catch { /* No inventory available. */ }
    voice = voices.find(item => item.default && item.localService) || voices.find(item => item.localService) ||
      voices.find(item => item.default) || voices[0];
  }
  function state() {
    let status = message;
    if (!supported) status = '이 브라우저에서는 음성 읽기를 지원하지 않습니다. 화면의 해설을 글로 확인할 수 있습니다.';
    else if (!voice && !active) status = '브라우저에서 한국어 음성을 찾지 못했습니다. 기기 음성 설정에서 한국어를 추가한 뒤 해설 듣기를 눌러 주세요.';
    return { enabled, active: !!active, supported, hasText: !!text, status };
  }
  const notify = () => { if (!disposed) onChange(state()); };
  function clearActive() {
    if (timer !== null) host.clearTimeout(timer);
    timer = null;
    if (active) active.onstart = active.onend = active.onerror = null;
    active = null;
  }
  function cancel() {
    if (!active) return;
    clearActive();
    try { synth.cancel(); } catch { /* The tracked request is already detached. */ }
  }
  function stop() {
    if (disposed) return;
    cancel(); message = ''; notify();
  }
  function listen() {
    if (disposed || !text) return;
    cancel();
    discoverVoices();
    message = '';
    if (!voice) { notify(); return; }
    try {
      const utterance = new Utterance(spokenGoText(text));
      utterance.voice = voice;
      utterance.lang = voice.lang.replace('_', '-');
      utterance.rate = 0.96;
      active = utterance;
      message = '해설 재생을 요청했습니다.';
      utterance.onstart = () => {
        if (active !== utterance) return;
        host.clearTimeout(timer); timer = null;
        message = '해설을 읽고 있습니다.'; notify();
      };
      utterance.onend = () => {
        if (active !== utterance) return;
        clearActive(); message = '해설 재생을 마쳤습니다.'; notify();
      };
      utterance.onerror = event => {
        if (active !== utterance) return;
        clearActive(); message = speechFailure(event.error); notify();
      };
      timer = host.setTimeout(() => {
        if (active !== utterance || synth.speaking) return;
        cancel(); message = '음성 재생이 시작되지 않았습니다. 해설 듣기로 다시 시도해 주세요.'; notify();
      }, 10000);
      synth.speak(utterance);
    } catch {
      cancel(); message = speechFailure();
    }
    notify();
  }
  function setEnabled(value) {
    if (disposed) return;
    enabled = tabPreference = !!value;
    try { host.localStorage.setItem(preferenceKey, enabled ? 'on' : 'off'); preferenceIsUnsaved = false; }
    catch { preferenceIsUnsaved = true; }
    if (!enabled) cancel();
    message = ''; notify();
  }
  function setText(value, { auto = false, key } = {}) {
    if (disposed) return;
    const next = String(value ?? '').trim();
    if (text !== next && !active) message = '';
    text = next;
    if (auto && text) {
      const eventKey = key ?? text;
      if (eventKey !== lastAutoKey) {
        lastAutoKey = eventKey;
        if (enabled) { listen(); return; }
      }
    }
    notify();
  }
  function voicesChanged() { discoverVoices(); notify(); }
  discoverVoices();
  if (supported) synth.addEventListener?.('voiceschanged', voicesChanged);
  host.addEventListener?.('pagehide', stop);
  return { state, setEnabled, setText, listen, stop, dispose() {
    disposed = true; cancel();
    if (supported) synth.removeEventListener?.('voiceschanged', voicesChanged);
    host.removeEventListener?.('pagehide', stop);
  } };
}

export function createVoiceCoach() {
  const element = document.createElement('div');
  element.className = 'dm-voice-coach';
  element.innerHTML = `<div class="dm-voice-controls">
    <label><input type="checkbox" data-key="voice-auto"> 실수 해설 자동 읽기</label>
    <button type="button" class="dm-game-secondary" data-key="voice-repeat">해설 듣기</button>
    <button type="button" class="dm-game-secondary" data-key="voice-stop">멈춤</button>
  </div><p class="dm-voice-status" role="status" aria-live="polite"></p>`;
  const checkbox = element.querySelector('input');
  const listen = element.querySelector('[data-key="voice-repeat"]');
  const stop = element.querySelector('[data-key="voice-stop"]');
  const status = element.querySelector('.dm-voice-status');
  function render(state) {
    checkbox.checked = state.enabled;
    checkbox.disabled = !state.supported;
    listen.disabled = !state.supported || !state.hasText;
    stop.disabled = !state.active;
    if (status.textContent !== state.status) status.textContent = state.status;
  }
  const controller = createVoiceController(globalThis, render);
  checkbox.onchange = () => controller.setEnabled(checkbox.checked);
  listen.onclick = controller.listen;
  stop.onclick = controller.stop;
  render(controller.state());
  return { element, setText: controller.setText, stop: controller.stop, dispose: controller.dispose };
}
