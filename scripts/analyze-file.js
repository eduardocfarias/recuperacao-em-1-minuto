// Analisa um ficheiro de vídeo recortado usando @smartspectra/node-sdk (useFile).
// Executado via child_process.fork a partir do main.js para não bloquear a UI.
const { SmartSpectraSDK, breathingMetrics, cardioMetrics, decodeMetrics } = require('@smartspectra/node-sdk');

const videoPath = process.argv[2];
const apiKey = (process.env.SMARTSPECTRA_API_KEY || '').trim();

function emit(obj) {
  if (typeof process.send === 'function') process.send(obj);
}

function extractPulsePoints(m) {
  if (!m) return [];
  const cardio = m.cardio && Array.isArray(m.cardio.pulseRate) ? m.cardio.pulseRate : [];
  const pulse = m.pulse && Array.isArray(m.pulse.rate) ? m.pulse.rate : [];
  return cardio.length ? cardio : pulse;
}

(async () => {
  if (!videoPath || !apiKey) {
    emit({ type: 'error', message: 'Parâmetros inválidos para análise de ficheiro.' });
    process.exit(1);
  }
  const sdk = new SmartSpectraSDK({
    apiKey,
    requestedMetrics: [...breathingMetrics, ...cardioMetrics],
  });

  const samples = [];
  let firstTs = null;

  function recordFromMetrics(buf, tsUs) {
    let m;
    try {
      m = decodeMetrics(buf);
    } catch (e) {
      return;
    }
    const pts = extractPulsePoints(m);
    if (!pts.length) return;
    const last = pts[pts.length - 1];
    if (!last || !Number.isFinite(last.value) || last.value <= 0) return;
    if (firstTs === null) firstTs = tsUs || 0;
    const tSec = Math.max(0, ((tsUs || 0) - firstTs) / 1e6);
    const rounded = Math.round(last.value);
    samples.push({ t: tSec, pulse: rounded });
    emit({ type: 'pulse', t: tSec, pulse: rounded });
  }

  sdk.on('metrics', (buf, ts) => recordFromMetrics(buf, ts));
  sdk.on('accumulatedMetrics', (buf, ts) => {
    let m;
    try {
      m = decodeMetrics(buf);
    } catch (e) {
      return;
    }
    const pts = extractPulsePoints(m);
    if (!pts.length || samples.length >= 5) return;
    const baseTs = pts[0] && pts[0].time ? pts[0].time : (ts || 0);
    for (const p of pts) {
      if (!p || !Number.isFinite(p.value) || p.value <= 0) continue;
      const tSec = p.time ? Math.max(0, (p.time - baseTs) / 1e6) : samples.length;
      const rounded = Math.round(p.value);
      samples.push({ t: tSec, pulse: rounded });
      emit({ type: 'pulse', t: tSec, pulse: rounded });
    }
  });
  sdk.on('validationStatus', (_code, _ts, hint) => {
    if (hint) emit({ type: 'hint', hint });
  });
  sdk.on('error', (_code, message) => {
    emit({ type: 'error', message: message || 'Erro desconhecido no SDK.' });
  });

  sdk.useFile(videoPath);
  sdk.start();
  sdk.waitUntilComplete(180000);
  try { await sdk.stopAsync(); } catch (e) { /* já parado */ }
  try { sdk.destroy(); } catch (e) { /* ignorar */ }
  emit({ type: 'done', samples });
  process.exit(0);
})().catch((e) => {
  emit({ type: 'error', message: e && e.message ? e.message : String(e) });
  process.exit(1);
});
