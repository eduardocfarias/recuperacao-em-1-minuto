// Recuperação em 1 minuto — renderer (empacotado com esbuild para dist/renderer.bundle.js)
// Fluxo: consentimento → treino moderado a forte → recuperação 60 s → resultado.
// Modo real: SmartSpectra SDK lê o pulso pela webcam.
// Modo SIMULAÇÃO: curva de pulso simulada (src/demo-pulse.js), sem chave nem câmara.
const { makeDemoPulse } = require('./demo-pulse');
const { PROFILES, dropPercent } = require('./profiles');
const { t, applyLang, initLang, translateSdkHint, getLang } = require('./i18n');
const speechGuide = require('./speech-guide');
const printSummary = require('./print-summary');
const trustedContact = require('./trusted-contact');
const LS_TRUSTED_CONTACT = 'recuperacao:contato_confianca';
const { extractFrameStats, fuseRecoveryPulse } = require('./recovery-rppg');
const { isReliableBreathingPoint, summarizeBreathing, round1 } = require('./breathing');
const { parseSessionJson, hasRedFlagSymptoms, VALID_SYMPTOMS } = require('./session-json');

// Perfil e notas ficam SÓ neste computador (localStorage). Nada é enviado.
// O perfil muda apenas o texto e a sugestão de ritmo — nunca thresholds
// nem conselhos médicos personalizados.
const LS_PROFILE = 'recuperacao:perfil';
const LS_NOTES = 'recuperacao:contexto:notas';
const LS_FILE = 'recuperacao:contexto:ficheiro';
const LS_HISTORY = 'recuperacao:historico';

const $ = (id) => document.getElementById(id);
const restVoice = speechGuide.createRestVoiceController({
  getLocale: () => getLang(),
  t,
  onPrompt: (text) => {
    const b = $('voice-banner');
    const c = $('voice-caption');
    if (c) c.textContent = text;
    if (b) b.classList.remove('hidden');
  },
  onUnavailable: () => {
    const b = $('voice-banner');
    const u = $('voice-unavailable');
    if (u) { u.textContent = t('rest.voice.unavailable'); u.classList.remove('hidden'); }
    if (b) b.classList.remove('hidden');
  },
});
speechGuide.preloadVoices();
const els = {
  consent: $('screen-consent'),
  exercise: $('screen-exercise'),
  recovery: $('screen-recovery'),
  result: $('screen-result'),
  upload: $('screen-upload'),
  faq: $('screen-faq'),
  roadmap: $('screen-roadmap'),
  activities: $('screen-activities'),
  about: $('screen-about'),
  cloud: $('screen-cloud'),
  trusted: $('screen-trusted'),
  badge: $('mode-badge'),
  pulse: $('pulse-value'),
  hrv: $('hrv-value'),
  status: $('status-line'),
  video: $('camera-preview'),
  chart: $('pulse-chart'),
  exTimer: $('exercise-timer'),
  recTimer: $('recovery-timer'),
  recBar: $('recovery-bar'),
  resPeak: $('result-peak'),
  resEnd: $('result-end'),
  resDrop: $('result-drop'),
  resRef: $('result-reference'),
};

let config = { demoMode: true, hasApiKey: false, apiKey: '' };
let profile = 'sedentario';
let sdk = null;
let demo = null;
let samples = []; // { t, pulse } — t em segundos desde o início do exercício
let phase = 'consent';
let phaseStart = 0;
let peakPulse = 0;
let intervalId = null;
let recoveryEndPulse = null;
let liveRecFrames = [];
let liveRecMotions = [];
let liveRecTrace = [];
let liveRecPulse = [];
let liveRecSeenTrace = new Set();
let liveRecPrevLuma = null;
let liveRecFrameTimer = null;
let liveRecStartMs = 0;
let liveBreathingSamples = [];
let liveSeenBreathingTs = new Set();
let currentBreathing = null;
let currentHistoryAt = null;
let importedSession = null;
let checkinRpe = null;
let checkinWeatherSource = null;
let cloudStatusState = { signedIn: false, email: null, syncState: 'idle', items: [], lastError: null };
let latestDoneTreino = null;

let lastFlowScreen = 'consent';
const FLOW_SCREENS = new Set(['consent', 'exercise', 'recovery', 'result', 'upload']);
const NAV_KEY_FOR_SCREEN = {
  'screen-consent': 'flow',
  'screen-exercise': 'flow',
  'screen-recovery': 'flow',
  'screen-result': 'flow',
  'screen-upload': 'upload',
  'screen-activities': 'activities',
  'screen-faq': 'faq',
  'screen-roadmap': 'roadmap',
  'screen-about': 'about',
  'screen-cloud': 'cloud',
  'screen-trusted': 'trusted',
};

function show(screen, opts) {
  const sid = screen && screen.id ? screen.id : 'screen-consent';
  if (sid !== 'screen-recovery' && !(opts && opts.keepVoice)) {
    restVoice.stop();
  }
  const all = [els.consent, els.exercise, els.recovery, els.result, els.upload, els.faq, els.roadmap, els.activities, els.about, els.cloud, els.trusted];
  for (const s of all) {
    if (s) s.classList.add('hidden');
  }
  if (screen) screen.classList.remove('hidden');

  const shortName = sid.replace('screen-', '');
  if (FLOW_SCREENS.has(shortName)) lastFlowScreen = shortName;

  const isInfoScreen = !FLOW_SCREENS.has(shortName);
  document.querySelectorAll('.steps').forEach((el) => el.classList.toggle('hidden', isInfoScreen));

  const navKey = NAV_KEY_FOR_SCREEN[sid] || 'flow';
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-nav') === navKey);
  });
  const pill = $('nav-current-label');
  if (pill) pill.textContent = t('nav.' + navKey);

  updateSteps();
}

// Indicador de passos (1 Consentimento → 2 Treino → 3 Recuperação → 4 Resultado).
const STEP_FOR_PHASE = { consent: 0, exercise: 1, upload: 1, 'upload-analyzing': 2, recovery: 2, result: 3 };
function updateSteps() {
  const idx = STEP_FOR_PHASE[phase] !== undefined ? STEP_FOR_PHASE[phase] : 0;
  const isUploadFlow = phase === 'upload' || phase === 'upload-analyzing' || Boolean(uploadObjectUrl);
  const step2 = typeof document.querySelector === 'function' ? document.querySelector('.steps li:nth-child(2) [data-i18n]') : null;
  const step3 = typeof document.querySelector === 'function' ? document.querySelector('.steps li:nth-child(3) [data-i18n]') : null;
  if (step2) step2.textContent = t(isUploadFlow ? 'steps.2Upload' : 'steps.2');
  if (step3) step3.textContent = t(isUploadFlow ? 'steps.3Upload' : 'steps.3');
  document.querySelectorAll('.steps li').forEach((li, i) => {
    li.classList.toggle('active', i === idx);
    li.classList.toggle('done', i < idx);
  });
}

function setStatus(text) {
  els.status.textContent = text;
}

function drawChart() {
  const ctx = els.chart.getContext('2d');
  const w = els.chart.width;
  const h = els.chart.height;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = '#e5e7eb';
  ctx.beginPath();
  for (const y of [50, 100, 150]) {
    const py = h - ((y - 40) / 160) * h;
    ctx.moveTo(0, py);
    ctx.lineTo(w, py);
  }
  ctx.stroke();
  if (samples.length < 2) return;
  const tMax = Math.max(120, samples[samples.length - 1].t);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 3;
  ctx.beginPath();
  samples.forEach((s, i) => {
    const x = (s.t / tMax) * w;
    const y = h - ((s.pulse - 40) / 160) * h;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function recordSample(pulse) {
  const t = (Date.now() - phaseStart) / 1000;
  samples.push({ t, pulse });
  if (pulse > peakPulse) peakPulse = pulse;
  els.pulse.textContent = pulse;
  const p2 = document.getElementById('pulse-value-2');
  if (p2) p2.textContent = pulse;
  drawChart();
}

function updateBreathingReadout(rate) {
  const txt = Number.isFinite(rate) ? String(round1(rate)).replace('.', ',') : '—';
  const b1 = $('breathing-value');
  if (b1) b1.textContent = txt;
  const b2 = $('breathing-value-2');
  if (b2) b2.textContent = txt;
}

function tickDemo() {
  const { pulse, hrvRmssd, breathingRate } = demo.tick();
  els.hrv.textContent = hrvRmssd;
  if (Number.isFinite(breathingRate)) {
    const tSec = (Date.now() - phaseStart) / 1000;
    liveBreathingSamples.push({ t: tSec, rate: breathingRate, phase });
    updateBreathingReadout(breathingRate);
  }
  recordSample(pulse);
}

// ---- Modo real: SmartSpectra SDK -------------------------------------------
async function startRealSdk() {
  // Tudo a partir de entradas seguras para o renderer: o entry point
  // '@smartspectra/node-sdk' (main) puxa koffi/FFI e NÃO pode ser empacotado
  // para o browser. O renderer re-exporta as constantes e as mensagens
  // vivem no subpath próprio, feito para bundlers (ver js/constants.js e
  // js/messages/index.js do pacote instalado).
  const { SmartSpectraSDK, cardioMetrics, breathingMetrics } = await import('@smartspectra/node-sdk/renderer');
  const { decodeMetrics } = await import('@smartspectra/node-sdk/messages');
  sdk = new SmartSpectraSDK({
    apiKey: config.apiKey,
    requestedMetrics: [...cardioMetrics, ...breathingMetrics],
  });
  sdk.on('streamAvailable', (stream) => {
    els.video.srcObject = stream;
  });
  sdk.on('metrics', (buf) => {
    const m = decodeMetrics(buf);
    const prList = m && m.cardio && Array.isArray(m.cardio.pulseRate) ? m.cardio.pulseRate : [];
    const lastPr = prList.length ? prList[prList.length - 1] : null;
    const isReliable = lastPr && (Boolean(lastPr.stable) || (typeof lastPr.confidence === 'number' && lastPr.confidence >= 40));
    const pulse = isReliable && Number.isFinite(lastPr.value) && lastPr.value > 0 ? lastPr.value : null;
    const hrv = m && m.cardio && m.cardio.hrv && m.cardio.hrv.length
      ? m.cardio.hrv[m.cardio.hrv.length - 1].rmssd
      : null;
    if (pulse) {
      const rounded = Math.round(pulse);
      recordSample(rounded);
      if (phase === 'recovery' && liveRecStartMs > 0) {
        liveRecPulse.push({
          t: Math.max(0, (Date.now() - liveRecStartMs) / 1000),
          pulse: rounded,
          confidence: typeof lastPr.confidence === 'number' ? lastPr.confidence : 55,
          reliable: true,
        });
      }
    }
    if (m && m.breathing && Array.isArray(m.breathing.rate)) {
      const tNow = Math.max(0, (Date.now() - phaseStart) / 1000);
      for (const br of m.breathing.rate) {
        if (!isReliableBreathingPoint(br)) continue;
        const brTs = Number(br.timestamp || 0);
        if (brTs && liveSeenBreathingTs.has(brTs)) continue;
        if (brTs) liveSeenBreathingTs.add(brTs);
        const rate = round1(br.value);
        liveBreathingSamples.push({ t: tNow, rate, phase });
        updateBreathingReadout(rate);
      }
    }
    if (phase === 'recovery' && liveRecStartMs > 0 && m && m.cardio && Array.isArray(m.cardio.arterialPressureTrace)) {
      const nowSec = Math.max(0, (Date.now() - liveRecStartMs) / 1000);
      const pts = m.cardio.arterialPressureTrace;
      for (let i = 0; i < pts.length; i += 1) {
        const tp = pts[i];
        if (!tp || !Number.isFinite(tp.value)) continue;
        const tsKey = Number(tp.timestamp || 0);
        if (tsKey && liveRecSeenTrace.has(tsKey)) continue;
        if (tsKey) liveRecSeenTrace.add(tsKey);
        const relT = Math.max(0, nowSec - ((pts.length - 1 - i) / 30));
        liveRecTrace.push({ t: relT, v: tp.value });
      }
    }
    if (hrv) els.hrv.textContent = Math.round(hrv);
  });
  sdk.on('validationStatus', (code, _ts, hint) => {
    const msg = translateSdkHint(code, hint);
    if (msg) setStatus(msg);
  });
  sdk.on('error', (_code, message) => {
    setStatus(t('sdkError') + message);
  });
  await sdk.start();
}

async function startMeasurement() {
  samples = [];
  liveBreathingSamples = [];
  liveSeenBreathingTs = new Set();
  currentBreathing = null;
  peakPulse = 0;
  recoveryEndPulse = null;
  updateBreathingReadout(null);
  if (config.demoMode) {
    demo = makeDemoPulse();
    setStatus(t('statusDemo'));
    intervalId = setInterval(tickDemo, 1000);
  } else {
    await startRealSdk();
    setStatus(t('statusReal'));
  }
}

async function stopMeasurement() {
  if (intervalId) { clearInterval(intervalId); intervalId = null; }
  if (liveRecFrameTimer) { clearInterval(liveRecFrameTimer); liveRecFrameTimer = null; }
  if (sdk) {
    try { await sdk.stop(); } catch (e) { /* já parado */ }
    try { sdk.destroy(); } catch (e) { /* ignorar */ }
    sdk = null;
  }
}

// ---- Fases ------------------------------------------------------------------
function fmtClock(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function startExercise() {
  phase = 'exercise';
  phaseStart = Date.now();
  const advice = document.getElementById('exercise-advice');
  if (advice) advice.textContent = t('advice.' + profile);
  show(els.exercise);
  const exInterval = setInterval(() => {
    els.exTimer.textContent = fmtClock(Math.floor((Date.now() - phaseStart) / 1000));
  }, 500);
  els.exercise.dataset.interval = exInterval;
}

async function startRecovery() {
  clearInterval(Number(els.exercise.dataset.interval));
  if (demo) demo.startRecovery();
  phase = 'recovery';
  phaseStart = Date.now();
  liveRecFrames = [];
  liveRecMotions = [];
  liveRecTrace = [];
  liveRecPulse = [];
  liveRecSeenTrace = new Set();
  liveRecPrevLuma = null;
  liveRecStartMs = Date.now();
  if (!config.demoMode && els.video) {
    const capCanvas = document.createElement('canvas');
    capCanvas.width = 160;
    capCanvas.height = 120;
    const capCtx = capCanvas.getContext('2d', { willReadFrequently: true });
    liveRecFrameTimer = setInterval(() => {
      if (!els.video || els.video.readyState < 2) return;
      try {
        capCtx.drawImage(els.video, 0, 0, 160, 120);
        const img = capCtx.getImageData(0, 0, 160, 120);
        const st = extractFrameStats(img.data, 160, 120, null, liveRecPrevLuma);
        liveRecFrames.push({ r: st.r, g: st.g, b: st.b });
        liveRecMotions.push(st.motion);
        liveRecPrevLuma = st.luma;
      } catch (e) { /* ignorar */ }
    }, 33);
  }
  show(els.recovery);
  setStatus(phase === 'recovery' && config.demoMode
    ? t('statusSimRecovery')
    : t('statusRecovery'));
  let remaining = 60;
  els.recTimer.textContent = '01:00';
  els.recBar.style.width = '0%';
  if ($('voice-banner')) $('voice-banner').classList.add('hidden');
  if ($('voice-unavailable')) $('voice-unavailable').classList.add('hidden');
  restVoice.start();
  const recInterval = setInterval(() => {
    remaining -= 1;
    els.recTimer.textContent = fmtClock(Math.max(0, remaining));
    els.recBar.style.width = ((60 - remaining) / 60 * 100) + '%';
    restVoice.tick(remaining);
    if (remaining <= 0) {
      clearInterval(recInterval);
      finishRecovery({ keepVoice: true });
    }
  }, 1000);
}

// ---- HR60 Performance Card, Jornada & Histórico local ---------------------
function loadHistory() {
  try {
    const raw = window.localStorage.getItem(LS_HISTORY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveHistory(list) {
  try {
    window.localStorage.setItem(LS_HISTORY, JSON.stringify(list.slice(-60)));
  } catch (e) { /* ignorar */ }
}

function getJourneyLevel(count) {
  if (count >= 20) return { level: 5, code: '05', nextTarget: 20 };
  if (count >= 10) return { level: 4, code: '04', nextTarget: 20 };
  if (count >= 5) return { level: 3, code: '03', nextTarget: 10 };
  if (count >= 3) return { level: 2, code: '02', nextTarget: 5 };
  return { level: 1, code: '01', nextTarget: 3 };
}

function drawHistoryChart(items) {
  const hc = $('history-chart');
  if (!hc || typeof hc.getContext !== 'function') return;
  const ctx = hc.getContext('2d');
  const w = hc.width;
  const h = hc.height;
  ctx.clearRect(0, 0, w, h);
  if (!items.length) return;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 26;
  const drops = items.map((x) => x.drop);
  const maxVal = Math.max(36, Math.ceil(Math.max.apply(null, drops) / 10) * 10);
  const minVal = Math.min(0, Math.floor(Math.min.apply(null, drops) / 10) * 10);
  const span = Math.max(10, maxVal - minVal);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#64748b';
  ctx.font = '12px system-ui, sans-serif';
  ctx.beginPath();
  for (let i = 0; i <= 3; i += 1) {
    const v = minVal + (span * i) / 3;
    const py = h - padB - ((v - minVal) / span) * (h - padT - padB);
    ctx.moveTo(padL, py);
    ctx.lineTo(w - padR, py);
    ctx.fillText(Math.round(v) + ' bpm', 4, py + 4);
  }
  ctx.stroke();

  const innerW = w - padL - padR;
  const stepX = items.length > 1 ? innerW / (items.length - 1) : 0;
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  items.forEach((it, idx) => {
    const x = items.length > 1 ? padL + idx * stepX : padL + innerW / 2;
    const y = h - padB - ((it.drop - minVal) / span) * (h - padT - padB);
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.fillStyle = '#2563eb';
  items.forEach((it, idx) => {
    const x = items.length > 1 ? padL + idx * stepX : padL + innerW / 2;
    const y = h - padB - ((it.drop - minVal) / span) * (h - padT - padB);
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#64748b';
    ctx.fillText('T' + (idx + 1), x - 8, h - 6);
    ctx.fillStyle = '#2563eb';
  });
}

function fmtNum(n, decimals = 1) {
  return Number(n).toFixed(decimals).replace('.', ',');
}

function parseFiniteInput(el) {
  if (!el || el.value === '' || el.value === null || el.value === undefined) return null;
  const n = Number(el.value);
  return Number.isFinite(n) ? n : null;
}

function formatDurationShort(sec) {
  if (!Number.isFinite(sec) || sec < 0) return t('session.notInformed');
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m + ' min ' + String(s).padStart(2, '0') + ' s';
}

function renderBreathingResult(breathing) {
  const peakEl = $('result-br-peak');
  const endEl = $('result-br-end');
  const dropEl = $('result-br-drop');
  const noteEl = $('result-br-note');
  if (!breathing || !Number.isFinite(breathing.peak) || !Number.isFinite(breathing.end)) {
    const nm = t('breathing.notMeasured');
    if (peakEl) peakEl.textContent = nm;
    if (endEl) endEl.textContent = nm;
    if (dropEl) dropEl.textContent = nm;
    if (noteEl) noteEl.classList.remove('hidden');
    return;
  }
  const unit = ' ' + t('unit.brMin');
  if (peakEl) peakEl.textContent = fmtNum(breathing.peak) + unit;
  if (endEl) endEl.textContent = fmtNum(breathing.end) + unit;
  if (dropEl) {
    const sign = breathing.drop >= 0 ? '−' : '+';
    dropEl.textContent = sign + fmtNum(Math.abs(breathing.drop)) + unit;
  }
  if (noteEl) noteEl.classList.add('hidden');
}

function renderImportedSession(session) {
  const card = $('hr60play-summary-card');
  if (!card) return;
  if (!session) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  const ni = t('session.notInformed');
  const actEl = $('session-activity');
  const durEl = $('session-duration');
  const distEl = $('session-distance');
  const spdEl = $('session-speed');
  const altEl = $('session-altitude');
  if (actEl) actEl.textContent = session.activity ? t('activity.' + session.activity) : ni;
  if (durEl) durEl.textContent = session.durationSec !== null ? formatDurationShort(session.durationSec) : ni;
  if (distEl) distEl.textContent = session.gps && session.gps.distanceKm !== null ? fmtNum(session.gps.distanceKm, 2) + ' km' : ni;
  if (spdEl) spdEl.textContent = session.gps && session.gps.avgSpeedKmh !== null ? fmtNum(session.gps.avgSpeedKmh, 1) + ' km/h' : ni;
  if (altEl) altEl.textContent = session.gps && session.gps.maxAltitudeM !== null ? Math.round(session.gps.maxAltitudeM) + ' m' : ni;
}

function readSelectedSymptoms() {
  if (typeof document.querySelectorAll !== 'function') return [];
  const checked = [];
  document.querySelectorAll('#checkin-symptoms input[name="symptom"]').forEach((cb) => {
    if (cb.checked && VALID_SYMPTOMS.includes(cb.value)) checked.push(cb.value);
  });
  return checked;
}

function refreshRedFlagHelpUi(syms) {
  const helpBtn = $('btn-redflag-help');
  const setupBtn = $('btn-redflag-setup');
  if (!helpBtn || !setupBtn) return;
  const c = trustedContact.loadContact(window.localStorage, LS_TRUSTED_CONTACT);
  if (c) {
    helpBtn.textContent = t('trusted.btnNotify').replace('{name}', c.name);
    helpBtn.classList.remove('hidden');
    setupBtn.classList.add('hidden');
  } else {
    helpBtn.classList.add('hidden');
    setupBtn.classList.remove('hidden');
  }
}

function updateRedFlagAlert() {
  const alertEl = $('symptom-redflag-alert');
  if (!alertEl) return;
  const syms = readSelectedSymptoms();
  const hasFlag = hasRedFlagSymptoms(syms);
  alertEl.classList.toggle('hidden', !hasFlag);
  if (hasFlag) refreshRedFlagHelpUi(syms);
}

function updateWeatherDisplay() {
  const temp = parseFiniteInput($('checkin-temp'));
  const hum = parseFiniteInput($('checkin-humidity'));
  const sumEl = $('result-weather-summary');
  const srcEl = $('checkin-weather-source');
  const parts = [];
  if (temp !== null) parts.push(fmtNum(temp, 1) + ' °C');
  if (hum !== null) parts.push(Math.round(hum) + '%');
  if (sumEl) sumEl.textContent = parts.length ? parts.join(' · ') : t('session.notInformed');
  if (srcEl) {
    if (parts.length && checkinWeatherSource === 'open-meteo') {
      srcEl.textContent = t('session.sourceOpenMeteo');
      srcEl.classList.remove('hidden');
    } else if (parts.length && checkinWeatherSource === 'manual') {
      srcEl.textContent = t('session.sourceManual');
      srcEl.classList.remove('hidden');
    } else {
      srcEl.classList.add('hidden');
    }
  }
}

function setRpeSelection(val) {
  checkinRpe = Number.isFinite(val) && val >= 0 && val <= 10 ? Math.round(val) : null;
  const rpeEl = $('checkin-rpe-value');
  if (rpeEl) rpeEl.textContent = checkinRpe !== null ? (checkinRpe + ' / 10') : '—';
  if (typeof document.querySelectorAll === 'function') {
    document.querySelectorAll('#checkin-rpe-scale .rpe-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.getAttribute('data-rpe')) === checkinRpe);
    });
  }
}

function applyCheckinInputs(session, uploadWeather) {
  const tempEl = $('checkin-temp');
  const humEl = $('checkin-humidity');
  const feelEl = $('checkin-feeling');
  const savedMsg = $('checkin-saved-msg');
  if (savedMsg) savedMsg.classList.add('hidden');

  const srcWeather = session && session.weather ? session.weather : uploadWeather;
  const initTemp = srcWeather && srcWeather.temperatureC !== null && srcWeather.temperatureC !== undefined
    ? srcWeather.temperatureC : null;
  const initHum = srcWeather && srcWeather.humidityPct !== null && srcWeather.humidityPct !== undefined
    ? srcWeather.humidityPct : null;
  if (tempEl) tempEl.value = initTemp !== null ? String(initTemp) : '';
  if (humEl) humEl.value = initHum !== null ? String(initHum) : '';
  checkinWeatherSource = (initTemp !== null || initHum !== null)
    ? (session && session.weather && session.weather.source === 'open-meteo' ? 'open-meteo' : 'manual')
    : null;
  updateWeatherDisplay();

  setRpeSelection(session && session.rpe !== null ? session.rpe : null);
  if (feelEl) feelEl.value = session && session.feeling ? session.feeling : '';

  const sessionSyms = session && Array.isArray(session.symptoms) ? session.symptoms : [];
  if (typeof document.querySelectorAll === 'function') {
    document.querySelectorAll('#checkin-symptoms input[name="symptom"]').forEach((cb) => {
      cb.checked = sessionSyms.includes(cb.value);
    });
  }
  updateRedFlagAlert();
}

function buildCheckinPayload() {
  const temp = parseFiniteInput($('checkin-temp'));
  const hum = parseFiniteInput($('checkin-humidity'));
  const feelEl = $('checkin-feeling');
  const feeling = feelEl && feelEl.value.trim() ? feelEl.value.trim().slice(0, 200) : null;
  const symptoms = readSelectedSymptoms();
  const weather = {
    temperatureC: temp,
    humidityPct: hum,
    source: (temp !== null || hum !== null) ? (checkinWeatherSource || 'manual') : null,
  };
  return { rpe: checkinRpe, feeling, symptoms, weather };
}

function getDayPeriod(at) {
  const num = Number(at);
  if (!Number.isFinite(num) || num <= 0) return null;
  const dt = new Date(num);
  if (!Number.isFinite(dt.getTime())) return null;
  const h = dt.getHours();
  if (h >= 5 && h <= 11) return 'morning';
  if (h >= 12 && h <= 17) return 'afternoon';
  return 'night';
}

function renderHistoryLogList(hist) {
  const listEl = $('history-log-list');
  const tipEl = $('history-period-tip');
  if (!listEl || typeof document.createElement !== 'function') return;
  while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
  const allItems = Array.isArray(hist) ? hist : [];
  const periodsSeen = new Set();
  for (const item of allItems) {
    const p = item && item.at ? getDayPeriod(item.at) : null;
    if (p) periodsSeen.add(p);
  }
  if (tipEl) tipEl.classList.toggle('hidden', periodsSeen.size < 2);

  const recent = allItems.slice(-10).reverse();
  if (!recent.length) {
    const emptyLi = document.createElement('li');
    emptyLi.textContent = t('perf.historyEmpty');
    listEl.appendChild(emptyLi);
    return;
  }
  for (const it of recent) {
    const li = document.createElement('li');
    if (Array.isArray(it.symptoms) && hasRedFlagSymptoms(it.symptoms)) {
      li.classList.add('has-redflag');
    }
    const parts = [];
    const dt = it.at ? new Date(it.at) : null;
    const period = getDayPeriod(it.at);
    if (dt && Number.isFinite(dt.getTime())) {
      const dtSpan = document.createElement('span');
      dtSpan.textContent = dt.toLocaleDateString() + ' ' + dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      li.appendChild(dtSpan);
      if (period) {
        const badge = document.createElement('span');
        badge.className = 'history-period-badge period-' + period;
        badge.textContent = t('perf.period.' + period);
        li.appendChild(document.createTextNode(' '));
        li.appendChild(badge);
      }
      li.appendChild(document.createTextNode(' · '));
    }
    if (it.activity) parts.push(t('activity.' + it.activity));
    parts.push('FC: −' + Math.abs(it.drop || 0) + ' bpm (' + it.peak + '→' + it.end + ')');
    if (it.breathing && Number.isFinite(it.breathing.drop)) {
      parts.push('Resp: ' + (it.breathing.drop >= 0 ? '−' : '+') + fmtNum(Math.abs(it.breathing.drop)) + ' ' + t('unit.brMin'));
    } else {
      parts.push('Resp: ' + t('breathing.notMeasured'));
    }
    if (it.weather && (it.weather.temperatureC !== null || it.weather.humidityPct !== null)) {
      const wParts = [];
      if (it.weather.temperatureC !== null) wParts.push(fmtNum(it.weather.temperatureC) + ' °C');
      if (it.weather.humidityPct !== null) wParts.push(Math.round(it.weather.humidityPct) + '%');
      parts.push(wParts.join(' / '));
    }
    if (it.rpe !== null && it.rpe !== undefined) parts.push('RPE ' + it.rpe + '/10');
    if (Array.isArray(it.symptoms) && it.symptoms.length) {
      parts.push(it.symptoms.map((s) => t('symptom.' + s)).join(', '));
    }
    if (it.feeling) parts.push('“' + it.feeling + '”');
    li.appendChild(document.createTextNode(parts.join(' · ')));
    listEl.appendChild(li);
  }
}

function updatePerformanceCard(peak, last, drop, recordEntry, extra = {}) {
  const barPeak = $('perf-bar-peak');
  const barEnd = $('perf-bar-end');
  if (barPeak) barPeak.style.width = peak > 0 ? '100%' : '0%';
  if (barEnd) barEnd.style.width = peak > 0 ? Math.min(100, Math.max(8, (last / peak) * 100)) + '%' : '0%';

  let hist = loadHistory();
  if (recordEntry && !config.demoMode && peak > 0) {
    const at = Date.now();
    currentHistoryAt = at;
    const entry = {
      peak,
      end: last,
      drop,
      at,
      breathing: extra.breathing || null,
      weather: extra.checkin ? extra.checkin.weather : null,
      rpe: extra.checkin ? extra.checkin.rpe : null,
      feeling: extra.checkin ? extra.checkin.feeling : null,
      symptoms: extra.checkin ? extra.checkin.symptoms : [],
      activity: extra.session ? extra.session.activity : null,
      gps: extra.session ? extra.session.gps : null,
    };
    hist.push(entry);
    saveHistory(hist);
  } else if (recordEntry) {
    currentHistoryAt = null;
  }
  const displayList = hist.length ? hist : (peak > 0 ? [{ peak, end: last, drop, at: Date.now() }] : []);
  const count = hist.length;
  const lvl = getJourneyLevel(count);

  const lvlCode = $('perf-level-code');
  const lvlName = $('perf-level-name');
  if (lvlCode) lvlCode.textContent = t('perf.levelPrefix') + ' ' + lvl.code;
  if (lvlName) lvlName.textContent = t('perf.lvl' + lvl.level + 'Name');

  document.querySelectorAll('#perf-levels-list li').forEach((li) => {
    li.classList.toggle('current', Number(li.getAttribute('data-level')) === lvl.level);
  });

  const avgEl = $('perf-avg');
  const totalEl = $('perf-total-tests');
  const firstEl = $('perf-first');
  const latestEl = $('perf-latest');
  const avg = displayList.length
    ? Math.round(displayList.reduce((acc, x) => acc + x.drop, 0) / displayList.length)
    : 0;
  if (avgEl) avgEl.textContent = displayList.length ? (avg >= 0 ? '−' : '+') + Math.abs(avg) + ' bpm' : '—';
  if (totalEl) totalEl.textContent = String(count);
  if (firstEl) firstEl.textContent = displayList.length ? displayList[0].drop + ' bpm' : '—';
  if (latestEl) latestEl.textContent = displayList.length ? displayList[displayList.length - 1].drop + ' bpm' : '—';

  const jCount = $('perf-journey-count');
  const jBar = $('perf-journey-bar');
  const jHint = $('perf-journey-hint');
  if (jCount) jCount.textContent = count + ' / ' + lvl.nextTarget;
  if (jBar) jBar.style.width = Math.min(100, (count / lvl.nextTarget) * 100) + '%';
  if (jHint) {
    const rem = Math.max(0, lvl.nextTarget - count);
    jHint.textContent = count >= 20
      ? t('perf.journeyMax')
      : t('perf.journeyNext').replace('{rem}', String(rem));
  }

  const badgesEl = $('perf-badges');
  if (badgesEl) {
    const unlocked = [
      { min: 1, icon: '🏅', key: 'perf.badge1' },
      { min: 3, icon: '🔥', key: 'perf.badge3' },
      { min: 5, icon: '⭐', key: 'perf.badge5' },
      { min: 10, icon: '🏆', key: 'perf.badge10' },
    ].filter((b) => count >= b.min);
    badgesEl.innerHTML = unlocked
      .map((b) => '<span class="perf-badge-chip">' + b.icon + ' ' + t(b.key) + '</span>')
      .join('');
  }
  drawHistoryChart(displayList.slice(-12));
  renderHistoryLogList(hist);
}

// Preenche o ecrã de resultado a partir de um pico e de um pulso final.
// Partilhado pelo modo ao vivo e pelo upload de vídeo gravado.
function fillResult(peak, last, opts = {}) {
  const drop = peak - last;
  els.resPeak.textContent = peak + ' bpm';
  els.resEnd.textContent = last + ' bpm';
  els.resDrop.textContent = (drop >= 0 ? '−' : '+') + Math.abs(drop) + ' bpm';
  // Percentagem: apenas a descrição aritmética do que foi medido
  // (queda ÷ pulso máximo × 100) — não é uma pontuação de saúde.
  const pct = dropPercent(peak, last);
  const pctEl = document.getElementById('result-drop-pct');
  if (pctEl) pctEl.textContent = (pct >= 0 ? '−' : '+') + Math.abs(pct).toFixed(1).replace('.', ',') + '%';
  els.resRef.textContent = drop <= 12
    ? t('result.refLow')
    : t('result.refHigh');

  currentBreathing = opts.breathing || null;
  renderBreathingResult(currentBreathing);
  renderImportedSession(opts.session || null);
  applyCheckinInputs(opts.session || null, opts.uploadWeather || null);
  const checkin = buildCheckinPayload();
  const recordEntry = opts.recordEntry !== false;
  updatePerformanceCard(peak, last, drop, recordEntry, {
    breathing: currentBreathing,
    session: opts.session || null,
    checkin,
  });
  return drop;
}

function saveCloudHistoryEntry(treino) {
  if (!treino || !treino.result || !Number.isFinite(treino.result.peak)) return null;
  const sessionId = treino.id || treino.sessionId;
  const hist = loadHistory();
  if (sessionId && hist.some((it) => it.sessionId === sessionId)) {
    const existing = hist.find((it) => it.sessionId === sessionId);
    return existing ? existing.at : null;
  }
  const at = treino.result.analyzedAt ? Date.parse(treino.result.analyzedAt) : Date.now();
  const safeAt = Number.isFinite(at) ? at : Date.now();
  const weatherSrc = treino.weather || {};
  const entry = {
    sessionId,
    source: 'hr60play-sync',
    peak: treino.result.peak,
    end: treino.result.end,
    drop: treino.result.drop,
    at: safeAt,
    breathing: treino.result.breathing || null,
    weather: {
      temperatureC: treino.result.temperatureC ?? weatherSrc.temperatureC ?? null,
      humidityPct: treino.result.humidityPct ?? weatherSrc.humidityPct ?? null,
      source: weatherSrc.source || null,
    },
    rpe: treino.result.rpe ?? treino.rpe ?? null,
    feeling: treino.feeling || null,
    symptoms: Array.isArray(treino.symptoms) ? treino.symptoms : [],
    activity: treino.activity || null,
    gps: treino.gps || null,
  };
  hist.push(entry);
  saveHistory(hist);
  renderHistoryLogList(hist);
  return safeAt;
}

function buildSessionFromTreino(tr) {
  if (!tr) return null;
  let durationSec = Number.isFinite(tr.durationSec) ? tr.durationSec : null;
  if (durationSec === null && tr.startedAt && tr.endedAt) {
    const diff = Math.round((Date.parse(tr.endedAt) - Date.parse(tr.startedAt)) / 1000);
    if (Number.isFinite(diff) && diff >= 0) durationSec = diff;
  }
  return {
    app: 'HR60Play',
    version: 1,
    activity: tr.activity || null,
    startedAt: tr.startedAt || null,
    endedAt: tr.endedAt || null,
    durationSec,
    gps: tr.gps || { distanceKm: null, avgSpeedKmh: null, maxAltitudeM: null },
    weather: tr.weather || {
      temperatureC: tr.result ? tr.result.temperatureC : null,
      humidityPct: tr.result ? tr.result.humidityPct : null,
      source: null,
    },
    rpe: tr.rpe ?? (tr.result ? tr.result.rpe : null),
    feeling: tr.feeling || null,
    symptoms: Array.isArray(tr.symptoms) ? tr.symptoms : [],
    videoFile: tr.videoFile || null,
  };
}

function openSyncedResult(tr) {
  if (!tr || !tr.result) return;
  const sess = buildSessionFromTreino(tr);
  importedSession = sess;
  peakPulse = tr.result.peak;
  recoveryEndPulse = tr.result.end;
  samples = [
    { t: 0, pulse: tr.result.peak },
    { t: 60, pulse: tr.result.end },
  ];
  drawChart();
  const savedAt = saveCloudHistoryEntry(tr);
  fillResult(tr.result.peak, tr.result.end, {
    breathing: tr.result.breathing || null,
    session: sess,
    recordEntry: false,
  });
  currentHistoryAt = savedAt;
  phase = 'result';
  const toast = $('cloud-toast');
  if (toast) toast.classList.add('hidden');
  show(els.result);
}

function renderCloudUi(status) {
  if (status) cloudStatusState = { ...cloudStatusState, ...status };
  const loggedOutEl = $('cloud-auth-logged-out');
  const loggedInEl = $('cloud-auth-logged-in');
  const emailEl = $('cloud-user-email');
  const stateEl = $('cloud-sync-state');
  const syncErrEl = $('cloud-sync-error');
  const listEl = $('cloud-treinos-list');

  const signedIn = Boolean(cloudStatusState.signedIn);
  if (loggedOutEl) loggedOutEl.classList.toggle('hidden', signedIn);
  if (loggedInEl) loggedInEl.classList.toggle('hidden', !signedIn);
  if (emailEl) emailEl.textContent = cloudStatusState.email || '—';
  const autoToggle = $('cloud-autosync-toggle');
  if (autoToggle && typeof cloudStatusState.autoSync === 'boolean') {
    autoToggle.checked = cloudStatusState.autoSync;
  }
  if (stateEl) {
    const st = cloudStatusState.syncState || 'idle';
    const key = st === 'idle' && cloudStatusState.autoSync === false ? 'cloud.state.manual' : ('cloud.state.' + st);
    stateEl.textContent = t(key);
  }
  if (syncErrEl) {
    if (cloudStatusState.lastError) {
      syncErrEl.textContent = cloudStatusState.lastError;
      syncErrEl.classList.remove('hidden');
    } else {
      syncErrEl.classList.add('hidden');
    }
  }
  if (!listEl || typeof document.createElement !== 'function') return;
  while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
  const items = Array.isArray(cloudStatusState.items) ? cloudStatusState.items : [];
  if (!items.length) {
    const empty = document.createElement('li');
    empty.className = 'hint';
    empty.textContent = t('cloud.listEmpty');
    listEl.appendChild(empty);
    return;
  }
  for (const tr of items) {
    if (tr.status === 'done' && tr.result) saveCloudHistoryEntry(tr);
    const li = document.createElement('li');
    li.className = 'cloud-treino-item';
    const meta = document.createElement('div');
    meta.className = 'cloud-treino-meta';

    const title = document.createElement('div');
    title.className = 'cloud-treino-title';
    const actText = tr.activity ? t('activity.' + tr.activity) : t('session.notInformed');
    title.textContent = (tr.id || tr.sessionId || '') + ' · ' + actText;
    meta.appendChild(title);

    const sub = document.createElement('div');
    sub.className = 'cloud-treino-sub';
    if (tr.status === 'done' && tr.result) {
      const sign = tr.result.drop >= 0 ? '−' : '+';
      const brTxt = tr.result.breathing && Number.isFinite(tr.result.breathing.drop)
        ? ' · Resp ' + (tr.result.breathing.drop >= 0 ? '−' : '+') + fmtNum(Math.abs(tr.result.breathing.drop)) + ' ' + t('unit.brMin')
        : ' · Resp: ' + t('breathing.notMeasured');
      sub.textContent = tr.result.peak + ' → ' + tr.result.end + ' bpm (' + sign + Math.abs(tr.result.drop) + ' bpm)' + brTxt;
    } else if (tr.gps && Number.isFinite(tr.gps.distanceKm)) {
      sub.textContent = fmtNum(tr.gps.distanceKm, 2) + ' km';
    } else {
      sub.textContent = tr.videoFile || '';
    }
    meta.appendChild(sub);

    if (tr.status === 'failed' && tr.errorReason) {
      const errDiv = document.createElement('div');
      errDiv.className = 'cloud-treino-err';
      errDiv.textContent = tr.errorReason;
      meta.appendChild(errDiv);
    }

    const actions = document.createElement('div');
    actions.className = 'cloud-treino-actions';
    const pill = document.createElement('span');
    const stKey = ['uploaded', 'processing', 'done', 'failed'].includes(tr.status) ? tr.status : 'uploaded';
    pill.className = 'cloud-status-pill ' + stKey;
    pill.textContent = t('cloud.status.' + stKey);
    actions.appendChild(pill);

    if (tr.status === 'done' && tr.result) {
      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'secondary btn-mini';
      viewBtn.textContent = t('cloud.btnViewResult');
      viewBtn.addEventListener('click', () => openSyncedResult(tr));
      actions.appendChild(viewBtn);
    }

    li.appendChild(meta);
    li.appendChild(actions);
    listEl.appendChild(li);
  }
}

async function finishRecovery(opts) {
  await stopMeasurement();
  if (!(opts && opts.keepVoice)) restVoice.stop();
  phase = 'result';
  let finalPeak = peakPulse;
  let last = samples.length >= 3
    ? medianOf(samples.slice(-3).map((s) => s.pulse))
    : (samples.length ? samples[samples.length - 1].pulse : peakPulse);
  if (!config.demoMode && liveRecFrames.length >= 600) {
    const actualFps = Math.max(15, Math.min(35, liveRecFrames.length / Math.max(30, (Date.now() - liveRecStartMs) / 1000)));
    const fused = fuseRecoveryPulse({
      rgbFrames: liveRecFrames,
      motions: liveRecMotions,
      fps: actualFps,
      ssTrace: liveRecTrace,
      ssPulsePoints: liveRecPulse,
    });
    if (fused.ok && fused.samples.length >= 5) {
      const hrs = fused.samples.map((s) => s.pulse);
      const fusedPeak = Math.max.apply(null, hrs.slice(0, Math.max(5, Math.ceil(hrs.length * 0.6))));
      const fusedEnd = medianOf(hrs.slice(-3));
      finalPeak = Math.max(finalPeak, fusedPeak);
      last = fusedEnd;
      samples = fused.samples.map((s) => ({ t: s.t, pulse: s.pulse }));
      drawChart();
    }
  }
  const breathing = summarizeBreathing(liveBreathingSamples, { mode: 'live' });
  peakPulse = finalPeak;
  recoveryEndPulse = last;
  fillResult(finalPeak, last, { breathing });
  show(els.result, opts);
}

// ---- Upload de vídeo gravado -------------------------------------------------
// A pessoa grava o treino no celular (sem computador por perto) e depois sobe
// o vídeo aqui. O SDK SmartSpectra (renderer) aceita qualquer MediaStream
// através de useMediaStream() — os docs citam <canvas>.captureStream() como
// exemplo; aqui usamos <video>.captureStream() do vídeo gravado. O SDK do
// processo principal também tem useFile(), mas o renderer não pode importar
// a entrada principal (koffi/FFI), por isso o caminho é o captureStream().
// Limite honesto: o SDK precisa de alguns segundos para estabilizar depois
// do corte; o pico é o maior pulso medido na janela de 60 s, e pode ficar
// um pouco abaixo do pico real no instante em que a pessoa parou.
let uploadVideo = null;      // elemento <video> de pré-visualização
let uploadStart = 0;         // segundos: início do treino
let uploadCut = 0;           // segundos: momento em que saiu do treino
let uploadDuration = 0;      // segundos: duração total do vídeo
let uploadSamples = [];      // { t, pulse } — t em segundos desde o corte
let uploadBreathingSamples = [];
let uploadSdk = null;
let uploadInterval = null;
let uploadPumpId = null;
let uploadRafId = null;
let uploadFilePath = '';       // caminho real no disco (via webUtils.getPathForFile)
let uploadUnsubscribe = null;
let uploadDemo = null;
let uploadObjectUrl = null;

function fmtClockUpload(totalSeconds) {
  return fmtClock(Math.max(0, Math.floor(totalSeconds)));
}

function updateUploadSummary() {
  const wEl = $('upload-summary-workout');
  const aEl = $('upload-summary-after');
  const anEl = $('upload-summary-analyzed');
  const cEl = $('upload-summary-cut');
  const errEl = $('upload-inline-error');
  if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }
  if (!uploadDuration) {
    if (wEl) { wEl.textContent = '0 s'; wEl.classList.remove('warn'); }
    if (aEl) aEl.textContent = '00:00 → 00:00';
    if (anEl) anEl.textContent = '0 s';
    if (cEl) cEl.textContent = '0 s';
    return;
  }
  const windowSec = Math.max(0, Math.round(uploadCut - uploadStart));
  const cutTotalSec = Math.max(0, Math.round(uploadDuration) - windowSec);
  if (wEl) {
    wEl.textContent = windowSec + ' s' + (windowSec < 60 ? ' (< 60 s)' : '');
    wEl.classList.toggle('warn', windowSec < 60);
  }
  if (aEl) aEl.textContent = fmtClockUpload(uploadStart) + ' → ' + fmtClockUpload(uploadCut);
  if (anEl) anEl.textContent = windowSec + ' s';
  if (cEl) cEl.textContent = cutTotalSec + ' s';
}

function setUploadStart(seconds) {
  uploadStart = Math.max(0, Math.min(uploadDuration || 0, seconds));
  if (uploadCut < uploadStart + 60 && uploadDuration > 0) {
    uploadCut = Math.min(uploadDuration, uploadStart + 60);
    const cutRange = $('upload-cut-range');
    if (cutRange) cutRange.value = String(uploadCut);
    const cutLabel = $('upload-cut-time');
    if (cutLabel) cutLabel.textContent = fmtClockUpload(uploadCut);
  }
  const range = $('upload-start-range');
  if (range) range.value = String(uploadStart);
  const label = $('upload-start-time');
  if (label) label.textContent = fmtClockUpload(uploadStart);
  if (uploadVideo && Number.isFinite(uploadVideo.duration)) {
    uploadVideo.currentTime = uploadStart;
  }
  updateUploadSummary();
}

function setUploadCut(seconds) {
  uploadCut = Math.max(0, Math.min(uploadDuration || 0, seconds));
  if (uploadCut < uploadStart) {
    uploadStart = uploadCut;
    const startRange = $('upload-start-range');
    if (startRange) startRange.value = String(uploadStart);
    const startLabel = $('upload-start-time');
    if (startLabel) startLabel.textContent = fmtClockUpload(uploadStart);
  }
  const range = $('upload-cut-range');
  if (range) range.value = String(uploadCut);
  const label = $('upload-cut-time');
  if (label) label.textContent = fmtClockUpload(uploadCut);
  if (uploadVideo && Number.isFinite(uploadVideo.duration)) {
    uploadVideo.currentTime = uploadCut;
  }
  updateUploadSummary();
}

function stopUploadAnalysis() {
  if (uploadInterval) { clearInterval(uploadInterval); uploadInterval = null; }
  if (uploadPumpId) { clearInterval(uploadPumpId); uploadPumpId = null; }
  if (uploadRafId) { cancelAnimationFrame(uploadRafId); uploadRafId = null; }
  if (uploadUnsubscribe) { try { uploadUnsubscribe(); } catch (e) { /* ignorar */ } uploadUnsubscribe = null; }
  if (window.recuperacao && typeof window.recuperacao.cancelAnalyzeVideoFile === 'function') {
    try { window.recuperacao.cancelAnalyzeVideoFile(); } catch (e) { /* ignorar */ }
  }
  if (uploadSdk) {
    try { uploadSdk.stop(); } catch (e) { /* já parado */ }
    try { uploadSdk.destroy(); } catch (e) { /* ignorar */ }
    uploadSdk = null;
  }
  if (uploadVideo) uploadVideo.pause();
  const pulseBox = $('upload-pulse-box');
  if (pulseBox) pulseBox.classList.remove('is-analyzing');
  const liveBadge = $('upload-live-badge');
  if (liveBadge) liveBadge.classList.add('hidden');
}

function showUploadError(msg) {
  setStatus(msg);
  const errEl = $('upload-inline-error');
  if (errEl) {
    errEl.textContent = msg;
    errEl.classList.remove('hidden');
  }
}

function medianOf(nums) {
  if (!nums.length) return 0;
  const sorted = nums.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function isSignalConsistent(list) {
  if (!list || list.length < 5) return false;
  let jumps = 0;
  for (let i = 1; i < list.length; i += 1) {
    if (Math.abs(list[i].pulse - list[i - 1].pulse) > 20) jumps += 1;
  }
  if (jumps / (list.length - 1) > 0.25) return false;
  return true;
}

function finishUpload(diagnostics, breathingSummary) {
  stopUploadAnalysis();
  const bar = $('upload-bar');
  if (bar) bar.style.width = '100%';
  if (uploadSamples.length < 5) {
    // Sem sinal suficiente ou SNR abaixo do limite de segurança: não inventar resultado.
    const isUnstable = diagnostics && (diagnostics.reason === 'low-snr' || diagnostics.reason === 'non-physiological-rise');
    showUploadError(t(isUnstable ? 'upload.errUnstable' : 'upload.errNoSignal'));
    phase = 'upload';
    updateSteps();
    return;
  }
  if (!isSignalConsistent(uploadSamples)) {
    showUploadError(t('upload.errUnstable'));
    phase = 'upload';
    updateSteps();
    return;
  }
  const hrs = uploadSamples.map((s) => s.pulse);
  const peakWindow = hrs.slice(0, Math.max(5, Math.ceil(hrs.length * 0.6)));
  const peak = Math.max.apply(null, peakWindow);
  const last = medianOf(hrs.slice(-3));
  const drop = peak - last;
  if (last < 45 || drop > 65 || (peak > 0 && (drop / peak) > 0.48)) {
    showUploadError(t('upload.errUnstable'));
    phase = 'upload';
    updateSteps();
    return;
  }
  // Reutiliza o gráfico e o ecrã de resultado do modo ao vivo.
  samples = uploadSamples.map((s) => ({ t: s.t, pulse: s.pulse }));
  peakPulse = peak;
  recoveryEndPulse = last;
  const breathing = breathingSummary !== undefined
    ? breathingSummary
    : summarizeBreathing(uploadBreathingSamples, { mode: 'upload' });
  const upTemp = parseFiniteInput($('upload-temp'));
  const upHum = parseFiniteInput($('upload-humidity'));
  const uploadWeather = (upTemp !== null || upHum !== null)
    ? { temperatureC: upTemp, humidityPct: upHum, source: 'manual' }
    : null;
  drawChart();
  fillResult(peak, last, {
    breathing,
    session: importedSession,
    uploadWeather,
  });
  phase = 'result';
  show(els.result);
}

async function analyzeUpload() {
  if (!uploadVideo || !uploadDuration) return;
  const errEl = $('upload-inline-error');
  if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }
  const windowSec = uploadCut - uploadStart;
  if (windowSec + 0.5 < 60) {
    const minEnd = fmtClockUpload(Math.min(uploadDuration, Math.ceil(uploadStart + 60)));
    const msg = t('upload.errShortDetail')
      .replace('{start}', fmtClockUpload(uploadStart))
      .replace('{cut}', fmtClockUpload(uploadCut))
      .replace('{len}', String(Math.max(0, Math.round(windowSec))))
      .replace('{minEnd}', minEnd);
    showUploadError(msg);
    return;
  }
  uploadSamples = [];
  uploadBreathingSamples = [];
  phase = 'upload-analyzing';
  updateSteps();
  const totalWindow = Math.max(60, windowSec);
  setStatus(t('upload.statusRecovery'));
  const pulseEl = $('upload-pulse-value');
  const pulseBox = $('upload-pulse-box');
  const liveBadge = $('upload-live-badge');
  const bar = $('upload-bar');
  if (pulseEl) pulseEl.textContent = '—';
  if (bar) bar.style.width = '0%';
  if (pulseBox) pulseBox.classList.add('is-analyzing');
  if (liveBadge) {
    liveBadge.textContent = t('upload.analyzingTick').replace('{t}', '0').replace('{total}', String(Math.round(totalWindow)));
    liveBadge.classList.remove('hidden');
  }

  if (config.demoMode) {
    // SIMULAÇÃO: curva plausível — sobe até ao pico e cai na recuperação.
    uploadDemo = makeDemoPulse();
    for (let i = 0; i < 45; i++) uploadDemo.tick();
    uploadDemo.startRecovery();
    uploadVideo.currentTime = uploadStart;
    try { await uploadVideo.play(); } catch (e) { /* reprodução bloqueada — segue na mesma */ }
    uploadInterval = setInterval(() => {
      const now = uploadVideo.currentTime;
      const rel = now - uploadStart;
      if (now >= uploadCut || uploadVideo.ended) { finishUpload(); return; }
      const { pulse, breathingRate } = uploadDemo.tick();
      uploadSamples.push({ t: rel, pulse });
      if (Number.isFinite(breathingRate)) {
        uploadBreathingSamples.push({ t: rel, rate: breathingRate });
      }
      if (pulseEl) pulseEl.textContent = pulse;
      if (bar) bar.style.width = Math.min(100, Math.max(0, rel / totalWindow) * 100) + '%';
    }, 1000);
    return;
  }

  // MODO REAL (caminho rápido nativo): recorta com ffmpeg e analisa via useCustomInput() no main.
  if (uploadFilePath && window.recuperacao && typeof window.recuperacao.analyzeVideoFile === 'function') {
    setStatus(t('upload.statusAnalyzing'));
    if (bar) bar.style.width = '8%';
    // Reproduz o vídeo em sincronia (1x) na pré-visualização para dar feedback visual imediato.
    uploadVideo.currentTime = uploadStart;
    try { await uploadVideo.play(); } catch (e) { /* reprodução bloqueada — segue na mesma */ }
    uploadInterval = setInterval(() => {
      if (uploadVideo && uploadVideo.currentTime >= uploadCut) uploadVideo.pause();
    }, 250);
    if (typeof window.recuperacao.onUploadProgress === 'function') {
      uploadUnsubscribe = window.recuperacao.onUploadProgress((ev) => {
        if (!ev) return;
        if (ev.type === 'pulse') {
          uploadSamples.push({ t: ev.t, pulse: ev.pulse });
          if (pulseEl) pulseEl.textContent = ev.pulse;
          if (liveBadge) {
            liveBadge.textContent = t('upload.analyzingTick')
              .replace('{t}', String(Math.min(Math.round(totalWindow), Math.round(ev.t))))
              .replace('{total}', String(Math.round(totalWindow)));
          }
        } else if (ev.type === 'breathing' && Number.isFinite(ev.rate)) {
          uploadBreathingSamples.push({ t: ev.t, rate: ev.rate });
        } else if (ev.type === 'progress') {
          if (bar) bar.style.width = Math.min(95, Math.max(10, ev.pct || 15)) + '%';
          if (liveBadge && typeof ev.t === 'number') {
            liveBadge.textContent = t('upload.analyzingTick')
              .replace('{t}', String(Math.min(Math.round(totalWindow), Math.round(ev.t))))
              .replace('{total}', String(Math.round(totalWindow)));
          }
        } else if (ev.type === 'hint' && (ev.hint || typeof ev.code === 'number')) {
          const msg = translateSdkHint(ev.code, ev.hint);
          if (msg) setStatus(msg);
        } else if (ev.type === 'error' && ev.message) {
          showUploadError(t('sdkError') + ev.message);
        }
      });
    }
    const res = await window.recuperacao.analyzeVideoFile({
      filePath: uploadFilePath,
      startSec: uploadStart,
      endSec: uploadCut,
    });
    if (uploadUnsubscribe) { try { uploadUnsubscribe(); } catch (e) { /* ignorar */ } uploadUnsubscribe = null; }
    if (!res || !res.fallback) {
      // Usa estritamente os pontos confiáveis devolvidos pelo processo principal.
      if (res && Array.isArray(res.samples)) {
        uploadSamples = res.samples;
      }
      finishUpload(
        res && res.diagnostics ? res.diagnostics : null,
        res && res.breathing !== undefined ? res.breathing : null,
      );
      return;
    }
  }

  // Fallback: desenha o vídeo num <canvas> a 30 fps e alimenta o SDK com
  // canvas.captureStream(30) caso ffmpeg não esteja disponível.
  uploadVideo.currentTime = uploadStart;
  await new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    uploadVideo.addEventListener('seeked', finish, { once: true });
    setTimeout(finish, 400);
  });
  try { await uploadVideo.play(); } catch (e) { /* reprodução bloqueada — segue na mesma */ }

  const vw = uploadVideo.videoWidth || 640;
  const vh = uploadVideo.videoHeight || 480;
  // Reduz para no máximo 640 px no maior lado: vídeos 1080p/4K de celular
  // ficam leves para copiar por IPC a 30 fps sem derrubar o frame rate do SDK.
  const scale = Math.min(1, 640 / Math.max(vw, vh));
  const w = Math.max(160, Math.round(vw * scale));
  const h = Math.max(160, Math.round(vh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.drawImage(uploadVideo, 0, 0, w, h);
  const pumpFrame = () => {
    if (!uploadVideo || uploadVideo.paused || uploadVideo.ended) return;
    ctx.drawImage(uploadVideo, 0, 0, w, h);
    uploadRafId = requestAnimationFrame(pumpFrame);
  };
  uploadRafId = requestAnimationFrame(pumpFrame);
  // Backup caso rAF desacelere em janela em segundo plano
  uploadPumpId = setInterval(() => {
    if (uploadVideo && !uploadVideo.paused && !uploadVideo.ended) {
      ctx.drawImage(uploadVideo, 0, 0, w, h);
    }
  }, 33);

  const { SmartSpectraSDK, cardioMetrics, breathingMetrics } = await import('@smartspectra/node-sdk/renderer');
  const { decodeMetrics } = await import('@smartspectra/node-sdk/messages');
  uploadSdk = new SmartSpectraSDK({
    apiKey: config.apiKey,
    requestedMetrics: [...cardioMetrics, ...breathingMetrics],
  });
  let framesSent = 0;
  uploadSdk.on('frameSentThrough', (sent) => {
    if (sent) framesSent += 1;
  });
  uploadSdk.on('metrics', (buf) => {
    const m = decodeMetrics(buf);
    const rel = uploadVideo.currentTime - uploadStart;
    if (rel < 0) return;
    const pulse = m.cardio && m.cardio.pulseRate && m.cardio.pulseRate.length
      ? m.cardio.pulseRate[m.cardio.pulseRate.length - 1].value
      : null;
    if (pulse) {
      uploadSamples.push({ t: rel, pulse: Math.round(pulse) });
      if (pulseEl) pulseEl.textContent = Math.round(pulse);
    }
    if (m.breathing && Array.isArray(m.breathing.rate)) {
      for (const br of m.breathing.rate) {
        if (!isReliableBreathingPoint(br)) continue;
        uploadBreathingSamples.push({ t: rel, rate: round1(br.value) });
      }
    }
  });
  uploadSdk.on('validationStatus', (code, _ts, hint) => {
    const msg = translateSdkHint(code, hint);
    if (msg) setStatus(msg);
  });
  uploadSdk.on('error', (_code, message) => {
    stopUploadAnalysis();
    phase = 'upload';
    showUploadError(t('sdkError') + message);
  });
  const stream = canvas.captureStream(30);
  uploadSdk.useMediaStream(stream);
  await uploadSdk.start();
  uploadInterval = setInterval(() => {
    const now = uploadVideo.currentTime;
    const rel = now - uploadStart;
    if (bar) bar.style.width = Math.min(100, Math.max(0, rel / totalWindow) * 100) + '%';
    if (framesSent > 0 && uploadSamples.length === 0) {
      setStatus(t('upload.statusRecovery') + ' (' + framesSent + ' frames)');
    }
    if (now >= uploadCut || uploadVideo.ended) finishUpload();
  }, 500);
}

function clearImportedSession() {
  importedSession = null;
  const jsonInput = $('upload-session-json');
  if (jsonInput) jsonInput.value = '';
  const jsonName = $('upload-json-name');
  if (jsonName) {
    jsonName.setAttribute('data-i18n', 'upload.noJson');
    jsonName.textContent = t('upload.noJson');
  }
  const clearBtn = $('btn-upload-json-clear');
  if (clearBtn) clearBtn.classList.add('hidden');
  const badgeEl = $('upload-json-badge');
  if (badgeEl) {
    badgeEl.textContent = '';
    badgeEl.classList.add('hidden');
  }
}

function updateUploadJsonBadge() {
  const badgeEl = $('upload-json-badge');
  if (!badgeEl) return;
  if (!importedSession) {
    badgeEl.classList.add('hidden');
    return;
  }
  const bits = ['HR60Play'];
  if (importedSession.activity) bits.push(t('activity.' + importedSession.activity));
  if (importedSession.durationSec !== null) bits.push(formatDurationShort(importedSession.durationSec));
  if (importedSession.gps && importedSession.gps.distanceKm !== null) {
    bits.push(fmtNum(importedSession.gps.distanceKm, 2) + ' km');
  }
  badgeEl.textContent = bits.join(' · ');
  badgeEl.classList.remove('hidden');
}

function resetUpload() {
  stopUploadAnalysis();
  if (uploadObjectUrl) {
    try { URL.revokeObjectURL(uploadObjectUrl); } catch (e) { /* ignorar */ }
    uploadObjectUrl = null;
  }
  if (uploadVideo) {
    uploadVideo.removeAttribute('src');
    uploadVideo.load();
  }
  uploadStart = 0;
  uploadCut = 0;
  uploadDuration = 0;
  uploadSamples = [];
  uploadBreathingSamples = [];
  uploadDemo = null;
  const startRange = $('upload-start-range');
  if (startRange) { startRange.max = '0'; startRange.value = '0'; startRange.disabled = true; }
  const startTime = $('upload-start-time');
  if (startTime) startTime.textContent = '00:00';
  const markStart = $('btn-upload-mark-start');
  if (markStart) markStart.disabled = true;
  const range = $('upload-cut-range');
  if (range) { range.max = '0'; range.value = '0'; range.disabled = true; }
  const dur = $('upload-duration');
  if (dur) dur.textContent = '00:00';
  const cut = $('upload-cut-time');
  if (cut) cut.textContent = '00:00';
  const pulseEl = $('upload-pulse-value');
  if (pulseEl) pulseEl.textContent = '—';
  const bar = $('upload-bar');
  if (bar) bar.style.width = '0%';
  const mark = $('btn-upload-mark');
  if (mark) mark.disabled = true;
  const analyze = $('btn-upload-analyze');
  if (analyze) analyze.disabled = true;
  const file = $('upload-file');
  if (file) file.value = '';
  const fileNameEl = $('upload-file-name');
  if (fileNameEl) {
    fileNameEl.setAttribute('data-i18n', 'upload.noFile');
    fileNameEl.textContent = t('upload.noFile');
  }
  const upTempEl = $('upload-temp');
  if (upTempEl) upTempEl.value = '';
  const upHumEl = $('upload-humidity');
  if (upHumEl) upHumEl.value = '';
  clearImportedSession();
  uploadFilePath = '';
  updateUploadSummary();
}

function resetAll() {
  phase = 'consent';
  samples = [];
  liveBreathingSamples = [];
  currentBreathing = null;
  currentHistoryAt = null;
  peakPulse = 0;
  els.pulse.textContent = '—';
  els.hrv.textContent = '—';
  updateBreathingReadout(null);
  els.video.srcObject = null;
  resetUpload();
  drawChart();
  show(els.consent);
}

// ---- Arranque ----------------------------------------------------------------
// REGRA DE OURO DO BOOT: nenhum botão espera pela configuração. Todos os
// listeners são ligados PRIMEIRO; a config chega depois, com timeout e
// fallback para SIMULAÇÃO. Se o preload/IPC falhar no Windows
// (window.recuperacao indefinido), a app continua em simulação e mostra o
// erro na linha de status — nunca fica presa em "a carregar…".
function getConfigSafe() {
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000));
  let req;
  try {
    req = (window.recuperacao && typeof window.recuperacao.getConfig === 'function')
      ? window.recuperacao.getConfig()
      : Promise.reject(new Error('IPC indisponível'));
  } catch (e) {
    req = Promise.reject(e);
  }
  return Promise.race([req, timeout]);
}

window.addEventListener('DOMContentLoaded', () => {
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };

  function refreshDynamicStrings() {
    if (config.demoMode) {
      els.badge.textContent = t('badgeDemo');
      els.badge.classList.add('demo');
      els.badge.classList.remove('real', 'hidden');
    } else {
      els.badge.textContent = t('badgeReal');
      els.badge.classList.add('real', 'hidden');
      els.badge.classList.remove('demo');
    }
    if (phase === 'consent') setStatus(t('welcome'));
    else if (phase === 'exercise') setStatus(config.demoMode ? t('statusDemo') : t('statusReal'));
    else if (phase === 'recovery') setStatus(config.demoMode ? t('statusSimRecovery') : t('statusRecovery'));
    else if (phase === 'upload') setStatus(t('upload.statusIdle'));
    const advice = document.getElementById('exercise-advice');
    if (advice && advice.textContent) advice.textContent = t('advice.' + profile);
    if (phase === 'result' && els.resRef.textContent) {
      const drop = peakPulse - (recoveryEndPulse !== null ? recoveryEndPulse : peakPulse);
      els.resRef.textContent = drop <= 12 ? t('result.refLow') : t('result.refHigh');
      renderBreathingResult(currentBreathing);
      renderImportedSession(importedSession);
      updateWeatherDisplay();
      renderHistoryLogList(loadHistory());
    }
    updateUploadJsonBadge();
    renderCloudUi();
    try {
      const savedFile = window.localStorage.getItem(LS_FILE);
      const fileInfoEl = document.getElementById('context-file-info');
      if (savedFile && fileInfoEl) fileInfoEl.textContent = t('fileAssoc') + savedFile;
    } catch (e) { /* ignorar */ }
  }

  // 1. Idioma primeiro, sem depender da config. O selo já sai de
  // "a carregar…" aqui, com o fallback de simulação.
  initLang();
  refreshDynamicStrings();
  updateSteps();

  // 2. TODOS os listeners, antes de qualquer await.
  const navDrawer = $('nav-drawer');
  const navBackdrop = $('nav-backdrop');
  const navToggle = $('btn-nav-toggle');
  function openNav() {
    if (navDrawer) navDrawer.classList.remove('hidden');
    if (navBackdrop) navBackdrop.classList.remove('hidden');
    if (navToggle) navToggle.setAttribute('aria-expanded', 'true');
  }
  function closeNav() {
    if (navDrawer) navDrawer.classList.add('hidden');
    if (navBackdrop) navBackdrop.classList.add('hidden');
    if (navToggle) navToggle.setAttribute('aria-expanded', 'false');
  }
  on('btn-nav-toggle', 'click', () => {
    if (navDrawer && !navDrawer.classList.contains('hidden')) closeNav();
    else openNav();
  });
  on('btn-nav-close', 'click', closeNav);
  on('nav-backdrop', 'click', closeNav);
  if (typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeNav();
    });
  }
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-nav');
      closeNav();
      if (target === 'flow') {
        show(els[lastFlowScreen] || els.consent);
      } else if (target === 'upload') {
        if (phase === 'consent' && $('consent-check') && !$('consent-check').checked) {
          show(els.consent);
          setStatus(t('statusConsentRequired'));
          return;
        }
        if (phase === 'consent') phase = 'upload';
        show(els.upload);
        setStatus(t('upload.statusIdle'));
      } else if (target === 'activities') {
        show(els.activities);
      } else if (target === 'faq') {
        show(els.faq);
      } else if (target === 'roadmap') {
        show(els.roadmap);
      } else if (target === 'about') {
        show(els.about);
      } else if (target === 'cloud') {
        show(els.cloud);
        renderCloudUi();
      } else if (target === 'trusted') {
        show(els.trusted);
        refreshTrustedForm();
      }
    });
  });
  document.querySelectorAll('.btn-back-flow').forEach((btn) => {
    btn.addEventListener('click', () => show(els[lastFlowScreen] || els.consent));
  });
  if (els.consent) {
    els.consent.addEventListener('click', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[href="#screen-faq"]') : null;
      if (a) {
        e.preventDefault();
        show(els.faq);
      }
    });
  }

  // Seletor de idioma (caixa de seleção com bandeiras no header):
  // troca imediata, sem recarregar.
  const langSelect = document.getElementById('lang-select');
  if (langSelect) {
    langSelect.addEventListener('change', () => {
      applyLang(langSelect.value);
      refreshDynamicStrings();
    });
  }

  // Perfil: restaurar o guardado localmente e guardar cada mudança.
  try {
    const saved = window.localStorage.getItem(LS_PROFILE);
    if (saved && PROFILES[saved]) profile = saved;
  } catch (e) { /* armazenamento indisponível — segue com o padrão */ }
  document.querySelectorAll('input[name="profile"]').forEach((radio) => {
    radio.checked = radio.value === profile;
    radio.addEventListener('change', () => {
      profile = radio.value;
      try { window.localStorage.setItem(LS_PROFILE, profile); } catch (e) { /* ignorar */ }
    });
  });

  // "Meu contexto": notas em texto livre + referência ao ficheiro local.
  // Guarda-se SÓ o nome do ficheiro. O conteúdo nunca é lido, analisado
  // ou enviado — a app não verifica medicamentos nem mede placas.
  const notesEl = document.getElementById('context-notes');
  const fileEl = document.getElementById('context-file');
  const fileInfoEl = document.getElementById('context-file-info');
  try {
    const savedNotes = window.localStorage.getItem(LS_NOTES);
    if (savedNotes && notesEl) notesEl.value = savedNotes;
    const savedFile = window.localStorage.getItem(LS_FILE);
    if (savedFile && fileInfoEl) fileInfoEl.textContent = t('fileAssoc') + savedFile;
  } catch (e) { /* ignorar */ }
  if (notesEl) {
    notesEl.addEventListener('input', () => {
      try { window.localStorage.setItem(LS_NOTES, notesEl.value); } catch (e) { /* ignorar */ }
    });
  }
  if (fileEl) {
    fileEl.addEventListener('change', () => {
      const f = fileEl.files && fileEl.files[0];
      if (!f) return;
      const ref = f.name + ' (' + Math.round(f.size / 1024) + ' KB)';
      try { window.localStorage.setItem(LS_FILE, ref); } catch (e) { /* ignorar */ }
      if (fileInfoEl) fileInfoEl.textContent = t('fileAssoc') + ref;
    });
  }

  on('btn-consent', 'click', async () => {
    if (!$('consent-check').checked) {
      setStatus(t('statusConsentRequired'));
      return;
    }
    try {
      await startMeasurement();
    } catch (e) {
      // Se o SDK real falhar (sem câmara, chave inválida...), não travar:
      // cair para SIMULAÇÃO e continuar o fluxo, avisando na status line.
      config.demoMode = true;
      refreshDynamicStrings();
      setStatus(t('sdkError') + (e && e.message ? e.message : ''));
      await startMeasurement();
    }
    startExercise();
  });

  // Subir vídeo gravado: mesmo consentimento, sem ligar a câmara.
  on('btn-consent-upload', 'click', () => {
    if (!$('consent-check').checked) {
      setStatus(t('statusConsentRequired'));
      return;
    }
    phase = 'upload';
    show(els.upload);
    setStatus(t('upload.statusIdle'));
  });

  // ---- Upload de vídeo gravado: ficheiro, corte e análise ------------------
  uploadVideo = $('upload-preview');
  const uploadFileEl = $('upload-file');
  const uploadPickBtn = $('btn-upload-pick');
  if (uploadPickBtn && uploadFileEl) {
    uploadPickBtn.addEventListener('click', () => uploadFileEl.click());
  }
  if (uploadFileEl) {
    uploadFileEl.addEventListener('change', () => {
      const f = uploadFileEl.files && uploadFileEl.files[0];
      if (!f) return;
      const fileNameEl = $('upload-file-name');
      if (fileNameEl) {
        fileNameEl.removeAttribute('data-i18n');
        fileNameEl.textContent = f.name;
      }
      stopUploadAnalysis();
      uploadFilePath = (window.recuperacao && typeof window.recuperacao.getFilePath === 'function')
        ? window.recuperacao.getFilePath(f)
        : (f.path || '');
      if (uploadObjectUrl) {
        try { URL.revokeObjectURL(uploadObjectUrl); } catch (e) { /* ignorar */ }
      }
      uploadObjectUrl = URL.createObjectURL(f);
      uploadVideo.src = uploadObjectUrl;
      uploadVideo.load();
      uploadVideo.onloadedmetadata = () => {
        uploadDuration = uploadVideo.duration || 0;
        const startRange = $('upload-start-range');
        if (startRange) {
          startRange.max = String(uploadDuration);
          startRange.step = '0.1';
          startRange.value = '0';
          startRange.disabled = false;
        }
        const range = $('upload-cut-range');
        if (range) {
          range.max = String(uploadDuration);
          range.step = '0.1';
          range.value = '0';
          range.disabled = false;
        }
        const dur = $('upload-duration');
        if (dur) dur.textContent = fmtClockUpload(uploadDuration);
        const markStart = $('btn-upload-mark-start');
        if (markStart) markStart.disabled = false;
        const mark = $('btn-upload-mark');
        if (mark) mark.disabled = false;
        const analyze = $('btn-upload-analyze');
        if (analyze) analyze.disabled = false;
        const defaultStart = uploadDuration > 62 ? Math.floor(uploadDuration - 62) : 0;
        setUploadStart(defaultStart);
        setUploadCut(uploadDuration);
        if (uploadVideo && Number.isFinite(uploadVideo.duration)) {
          uploadVideo.currentTime = defaultStart;
        }
        setStatus(t('upload.statusIdle'));
      };
    });
  }
  const uploadStartRange = $('upload-start-range');
  if (uploadStartRange) {
    uploadStartRange.addEventListener('input', () => {
      setUploadStart(parseFloat(uploadStartRange.value) || 0);
    });
  }
  on('btn-upload-mark-start', 'click', () => {
    if (!uploadVideo || !Number.isFinite(uploadVideo.currentTime)) return;
    setUploadStart(uploadVideo.currentTime);
  });
  const uploadRange = $('upload-cut-range');
  if (uploadRange) {
    uploadRange.addEventListener('input', () => {
      setUploadCut(parseFloat(uploadRange.value) || 0);
    });
  }
  on('btn-upload-mark', 'click', () => {
    if (!uploadVideo || !Number.isFinite(uploadVideo.currentTime)) return;
    setUploadCut(uploadVideo.currentTime);
  });
  on('btn-upload-analyze', 'click', () => {
    Promise.resolve()
      .then(() => analyzeUpload())
      .catch((e) => showUploadError(t('sdkError') + (e && e.message ? e.message : '')));
  });
  on('btn-upload-back', 'click', resetAll);

  const uploadHelpPanel = $('upload-help-panel');
  const uploadHelpBtn = $('btn-upload-help');
  function toggleUploadHelp(forceOpen) {
    if (!uploadHelpPanel || !uploadHelpBtn) return;
    const shouldOpen = typeof forceOpen === 'boolean'
      ? forceOpen
      : uploadHelpPanel.classList.contains('hidden');
    uploadHelpPanel.classList.toggle('hidden', !shouldOpen);
    uploadHelpBtn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
  }
  on('btn-upload-help', 'click', () => toggleUploadHelp());
  on('btn-upload-help-close', 'click', () => toggleUploadHelp(false));

  const consentHelpPanel = $('consent-help-panel');
  const consentHelpBtn = $('btn-consent-help');
  function toggleConsentHelp(forceOpen) {
    if (!consentHelpPanel || !consentHelpBtn) return;
    const shouldOpen = typeof forceOpen === 'boolean'
      ? forceOpen
      : consentHelpPanel.classList.contains('hidden');
    consentHelpPanel.classList.toggle('hidden', !shouldOpen);
    consentHelpBtn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
  }
  on('btn-consent-help', 'click', () => toggleConsentHelp());
  on('btn-consent-help-close', 'click', () => toggleConsentHelp(false));

  on('btn-stop-exercise', 'click', () => startRecovery());
  on('btn-voice-repeat', 'click', () => restVoice.repeatLast());
  on('btn-restart', 'click', resetAll);
  on('btn-clear-history', 'click', () => {
    try { window.localStorage.removeItem(LS_HISTORY); } catch (e) { /* ignorar */ }
    const last = recoveryEndPulse !== null ? recoveryEndPulse : peakPulse;
    updatePerformanceCard(peakPulse, last, peakPulse - last, false);
  });

  // ---- Folha Pronta para o Cardiologista (PrintSummary) ----
  const LS_PATIENT = 'recuperacao:paciente';
  function renderPrintSheet() {
    const modal = $('print-summary-modal');
    const sheet = $('ps-sheet');
    if (!modal || !sheet) return;
    const periodEl = $('ps-period');
    const nameEl = $('ps-patient-name');
    const hintEl = $('ps-too-many-hint');
    const period = periodEl ? periodEl.value : 'last10';
    const patientName = nameEl ? nameEl.value : '';
    const hist = loadHistory();
    const filtered = printSummary.filterEntries(hist, period);
    if (hintEl) hintEl.classList.toggle('hidden', filtered.length <= 120);
    sheet.innerHTML = printSummary.buildPrintSheetHtml({
      entries: hist,
      period,
      patientName,
      locale: getLang(),
      t,
      appVersion: 'HR60 v0.1.0',
    });
  }
  function openPrintSummary() {
    const modal = $('print-summary-modal');
    if (!modal) return;
    const nameEl = $('ps-patient-name');
    const blockedEl = $('ps-print-blocked');
    if (blockedEl) blockedEl.classList.add('hidden');
    if (nameEl) {
      try { nameEl.value = window.localStorage.getItem(LS_PATIENT) || ''; } catch (_) {}
    }
    renderPrintSheet();
    modal.classList.remove('hidden');
  }
  on('btn-print-summary', 'click', openPrintSummary);
  on('btn-ps-close', 'click', () => {
    const modal = $('print-summary-modal');
    if (modal) modal.classList.add('hidden');
  });
  on('ps-period', 'change', renderPrintSheet);
  if ($('ps-patient-name')) {
    $('ps-patient-name').addEventListener('input', (ev) => {
      try { window.localStorage.setItem(LS_PATIENT, ev.target.value || ''); } catch (_) {}
      renderPrintSheet();
    });
  }
  const getShareText = () => {
    const periodEl = $('ps-period');
    const nameEl = $('ps-patient-name');
    return printSummary.buildShareText({
      entries: loadHistory(),
      period: periodEl ? periodEl.value : 'last10',
      patientName: nameEl ? nameEl.value : '',
      locale: getLang(),
      t,
    });
  };
  const showPsFeedback = (msg) => {
    const fb = $('ps-feedback');
    if (!fb) return;
    fb.textContent = msg;
    fb.classList.remove('hidden');
  };
  const getCardOpts = () => {
    const periodEl = $('ps-period');
    const nameEl = $('ps-patient-name');
    return {
      entries: loadHistory(),
      period: periodEl ? periodEl.value : 'last10',
      patientName: nameEl ? nameEl.value : '',
      locale: getLang(),
      t,
    };
  };
  const copyCardPng = async (blob) => {
    if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem !== 'undefined') {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        return true;
      } catch (_) {}
    }
    return false;
  };
  const downloadCardPng = async (existingBlob) => {
    const blob = existingBlob || await printSummary.summaryCardToBlob(getCardOpts());
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hr60-resumo-consulta.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return blob;
  };
  const shareCardImage = async (channel) => {
    try {
      const blob = await printSummary.summaryCardToBlob(getCardOpts());
      const file = new File([blob], 'hr60-resumo-consulta.png', { type: 'image/png' });
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        try {
          await navigator.share({
            title: t('summary.subtitle'),
            files: [file],
          });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      await copyCardPng(blob);
      await downloadCardPng(blob);
      showPsFeedback(t('summary.imageReady'));
      if (channel === 'wa') {
        window.open('https://web.whatsapp.com/', '_blank', 'noopener');
      } else if (channel === 'email') {
        window.location.href = 'mailto:?subject=' + encodeURIComponent(t('summary.subtitle'));
      }
    } catch (_) {}
  };
  on('btn-ps-share-img', 'click', () => shareCardImage('all'));
  on('btn-ps-wa', 'click', () => shareCardImage('wa'));
  on('btn-ps-email', 'click', () => shareCardImage('email'));
  on('btn-ps-copy-img', 'click', async () => {
    try {
      const blob = await printSummary.summaryCardToBlob(getCardOpts());
      const copied = await copyCardPng(blob);
      if (!copied) await downloadCardPng(blob);
      showPsFeedback(t('summary.imageReady'));
    } catch (_) {}
  });
  on('btn-ps-dl-img', 'click', async () => {
    await downloadCardPng();
    showPsFeedback(t('summary.imageSaved'));
  });
  on('btn-ps-print', 'click', () => {
    const blockedEl = $('ps-print-blocked');
    if (blockedEl) blockedEl.classList.add('hidden');
    try {
      if (typeof window.print !== 'function') throw new Error('no-print');
      window.print();
    } catch (_) {
      if (blockedEl) blockedEl.classList.remove('hidden');
    }
  });

  // ---- Contato de Confiança (botão de ajuda no alerta médico) ----
  function refreshTrustedForm() {
    const c = trustedContact.loadContact(window.localStorage, LS_TRUSTED_CONTACT);
    if ($('trusted-name')) $('trusted-name').value = c ? c.name : '';
    if ($('trusted-phone')) $('trusted-phone').value = c ? (c.rawPhone || c.phone) : '';
    if ($('trusted-status-msg')) $('trusted-status-msg').classList.add('hidden');
    if ($('trusted-err-msg')) $('trusted-err-msg').classList.add('hidden');
  }
  on('btn-trusted-save', 'click', () => {
    const name = $('trusted-name') ? $('trusted-name').value : '';
    const phone = $('trusted-phone') ? $('trusted-phone').value : '';
    const errEl = $('trusted-err-msg');
    const okEl = $('trusted-status-msg');
    if (errEl) errEl.classList.add('hidden');
    if (okEl) okEl.classList.add('hidden');
    const res = trustedContact.saveContact(window.localStorage, LS_TRUSTED_CONTACT, { name, phone });
    if (!res.ok) {
      if (errEl) { errEl.textContent = t('trusted.errInvalid'); errEl.classList.remove('hidden'); }
      return;
    }
    if (okEl) { okEl.textContent = t('trusted.savedOk'); okEl.classList.remove('hidden'); }
    updateRedFlagAlert();
  });
  on('btn-trusted-clear', 'click', () => {
    trustedContact.clearContact(window.localStorage, LS_TRUSTED_CONTACT);
    refreshTrustedForm();
    if ($('trusted-status-msg')) {
      $('trusted-status-msg').textContent = t('trusted.clearedOk');
      $('trusted-status-msg').classList.remove('hidden');
    }
    updateRedFlagAlert();
  });
  on('btn-redflag-setup', 'click', () => {
    show(els.trusted);
    refreshTrustedForm();
  });
  on('btn-redflag-help', 'click', () => {
    const c = trustedContact.loadContact(window.localStorage, LS_TRUSTED_CONTACT);
    if (!c) return;
    let userName = '';
    try { userName = window.localStorage.getItem('recuperacao:paciente') || ''; } catch (_) {}
    const msg = trustedContact.buildHelpMessage({
      contactName: c.name,
      symptoms: readSelectedSymptoms(),
      userName,
      t,
    });
    const url = trustedContact.buildWhatsAppUrl(c.phone, msg, true);
    if (url) window.open(url, '_blank', 'noopener');
  });

  // Upload: sessão HR60Play (.json, opcional)
  const jsonInputEl = $('upload-session-json');
  on('btn-upload-json-pick', 'click', () => { if (jsonInputEl) jsonInputEl.click(); });
  on('btn-upload-json-clear', 'click', () => clearImportedSession());
  if (jsonInputEl) {
    jsonInputEl.addEventListener('change', async () => {
      const f = jsonInputEl.files && jsonInputEl.files[0];
      if (!f) return;
      try {
        const text = typeof f.text === 'function' ? await f.text() : '';
        const parsed = parseSessionJson(text);
        if (!parsed.ok) {
          clearImportedSession();
          showUploadError(t('upload.errInvalidJson'));
          return;
        }
        importedSession = parsed.session;
        const errEl = $('upload-inline-error');
        if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }
        const nameEl = $('upload-json-name');
        if (nameEl) {
          nameEl.removeAttribute('data-i18n');
          nameEl.textContent = f.name;
        }
        const clearBtn = $('btn-upload-json-clear');
        if (clearBtn) clearBtn.classList.remove('hidden');
        updateUploadJsonBadge();
    renderCloudUi();
        if (importedSession.weather) {
          const upTemp = $('upload-temp');
          const upHum = $('upload-humidity');
          if (upTemp && importedSession.weather.temperatureC !== null) upTemp.value = String(importedSession.weather.temperatureC);
          if (upHum && importedSession.weather.humidityPct !== null) upHum.value = String(importedSession.weather.humidityPct);
        }
      } catch (e) {
        clearImportedSession();
        showUploadError(t('upload.errInvalidJson'));
      }
    });
  }

  // Tela de resultado: RPE 0–10, sintomas (com alerta médico), clima e salvamento local
  if (typeof document.querySelectorAll === 'function') {
    document.querySelectorAll('#checkin-rpe-scale .rpe-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.getAttribute('data-rpe'));
        setRpeSelection(checkinRpe === val ? null : val);
      });
    });
    document.querySelectorAll('#checkin-symptoms input[name="symptom"]').forEach((cb) => {
      cb.addEventListener('change', () => {
        if (cb.value === 'nenhum' && cb.checked) {
          document.querySelectorAll('#checkin-symptoms input[name="symptom"]').forEach((other) => {
            if (other !== cb) other.checked = false;
          });
        } else if (cb.value !== 'nenhum' && cb.checked) {
          document.querySelectorAll('#checkin-symptoms input[name="symptom"]').forEach((other) => {
            if (other.value === 'nenhum') other.checked = false;
          });
        }
        updateRedFlagAlert();
      });
    });
  }
  on('checkin-temp', 'input', () => {
    checkinWeatherSource = 'manual';
    updateWeatherDisplay();
  });
  on('checkin-humidity', 'input', () => {
    checkinWeatherSource = 'manual';
    updateWeatherDisplay();
  });
  on('btn-save-checkin', 'click', () => {
    const payload = buildCheckinPayload();
    const savedMsg = $('checkin-saved-msg');
    if (config.demoMode) {
      if (savedMsg) {
        savedMsg.textContent = t('checkin.savedDemo');
        savedMsg.classList.remove('hidden');
      }
      return;
    }
    const hist = loadHistory();
    let idx = currentHistoryAt !== null
      ? hist.findIndex((it) => it.at === currentHistoryAt)
      : -1;
    if (idx === -1 && hist.length > 0) idx = hist.length - 1;
    if (idx >= 0) {
      hist[idx] = {
        ...hist[idx],
        weather: payload.weather,
        rpe: payload.rpe,
        feeling: payload.feeling,
        symptoms: payload.symptoms,
      };
      saveHistory(hist);
      renderHistoryLogList(hist);
    }
    if (savedMsg) {
      savedMsg.textContent = t('checkin.savedOk');
      savedMsg.classList.remove('hidden');
    }
  });

  // Sincronização em nuvem (HR60Play -> HR60 desktop)
  on('btn-cloud-signin', 'click', async () => {
    const email = ($('cloud-email') && $('cloud-email').value || '').trim();
    const password = ($('cloud-password') && $('cloud-password').value) || '';
    const errEl = $('cloud-auth-error');
    if (errEl) errEl.classList.add('hidden');
    if (!window.recuperacao || typeof window.recuperacao.cloudSignIn !== 'function') return;
    const res = await window.recuperacao.cloudSignIn({ email, password });
    if (!res || !res.ok) {
      if (errEl) {
        errEl.textContent = (res && res.error) || 'Falha no login.';
        errEl.classList.remove('hidden');
      }
      return;
    }
    renderCloudUi(res.status);
  });
  on('btn-cloud-signup', 'click', async () => {
    const email = ($('cloud-email') && $('cloud-email').value || '').trim();
    const password = ($('cloud-password') && $('cloud-password').value) || '';
    const errEl = $('cloud-auth-error');
    if (errEl) errEl.classList.add('hidden');
    if (!window.recuperacao || typeof window.recuperacao.cloudSignUp !== 'function') return;
    const res = await window.recuperacao.cloudSignUp({ email, password });
    if (!res || !res.ok) {
      if (errEl) {
        errEl.textContent = (res && res.error) || 'Falha ao criar conta.';
        errEl.classList.remove('hidden');
      }
      return;
    }
    renderCloudUi(res.status);
  });
  on('btn-cloud-signout', 'click', async () => {
    if (!window.recuperacao || typeof window.recuperacao.cloudSignOut !== 'function') return;
    const res = await window.recuperacao.cloudSignOut();
    if (res && res.status) renderCloudUi(res.status);
  });
  on('btn-cloud-check', 'click', async () => {
    if (!window.recuperacao || typeof window.recuperacao.cloudCheck !== 'function') return;
    const res = await window.recuperacao.cloudCheck();
    if (res && res.status) renderCloudUi(res.status);
  });
  on('cloud-autosync-toggle', 'change', async () => {
    const toggle = $('cloud-autosync-toggle');
    if (!toggle || !window.recuperacao || typeof window.recuperacao.cloudSetAutoSync !== 'function') return;
    const res = await window.recuperacao.cloudSetAutoSync(Boolean(toggle.checked));
    if (res && res.status) renderCloudUi(res.status);
  });
  on('btn-cloud-toast-open', 'click', () => {
    if (latestDoneTreino) openSyncedResult(latestDoneTreino);
  });
  on('btn-cloud-toast-close', 'click', () => {
    const toast = $('cloud-toast');
    if (toast) toast.classList.add('hidden');
  });

  if (window.recuperacao && typeof window.recuperacao.onCloudEvent === 'function') {
    window.recuperacao.onCloudEvent((ev) => {
      if (!ev) return;
      if (ev.type === 'auth' || ev.type === 'treinos-list' || ev.type === 'sync-error') {
        renderCloudUi(ev);
      } else if (ev.type === 'sync-state') {
        renderCloudUi({ syncState: ev.syncState });
      } else if (ev.type === 'treino-done' && ev.treino) {
        latestDoneTreino = ev.treino;
        saveCloudHistoryEntry(ev.treino);
        const toast = $('cloud-toast');
        const toastTxt = $('cloud-toast-text');
        if (toastTxt && ev.result) {
          const dropStr = (ev.result.drop >= 0 ? '−' : '+') + Math.abs(ev.result.drop);
          toastTxt.textContent = t('cloud.toastReady')
            .replace('{id}', ev.sessionId || '')
            .replace('{drop}', dropStr);
        }
        if (toast) toast.classList.remove('hidden');
      }
    });
  }
  if (window.recuperacao && typeof window.recuperacao.cloudStatus === 'function') {
    window.recuperacao.cloudStatus().then((st) => renderCloudUi(st)).catch(() => {});
  }

  // 3. Config em segundo plano, com timeout (5 s) e fallback para simulação.
  getConfigSafe().then((cfg) => {
    if (cfg && typeof cfg.demoMode === 'boolean') config = cfg;
    refreshDynamicStrings();
  }).catch(() => {
    config = { demoMode: true, hasApiKey: false, apiKey: '' };
    refreshDynamicStrings();
    setStatus(t('configError'));
  });
  drawChart();
});
