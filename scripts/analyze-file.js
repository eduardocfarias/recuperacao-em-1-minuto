// Analisa um trecho [startSec, endSec] de um vídeo usando ffmpeg (raw RGBA)
// + @smartspectra/node-sdk (useCustomInput + sendFrame) sem criar ficheiro temporário.
// Executado via child_process.fork a partir do main.js.
const { execFile, spawn } = require('child_process');
const { SmartSpectraSDK, breathingMetrics, cardioMetrics, decodeMetrics, PixelFormat } = require('@smartspectra/node-sdk');

const filePath = process.argv[2];
const startSec = Math.max(0, Number(process.argv[3]) || 0);
const endSec = Math.max(startSec + 1, Number(process.argv[4]) || startSec + 60);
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

function probeSize(path) {
  return new Promise((resolve, reject) => {
    execFile('ffprobe', [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height',
      '-of', 'json',
      path,
    ], { windowsHide: true }, (err, stdout) => {
      if (err) return reject(err);
      try {
        const data = JSON.parse(stdout);
        const st = data.streams && data.streams[0];
        if (!st || !st.width || !st.height) return reject(new Error('Sem stream de vídeo'));
        resolve({ width: st.width, height: st.height });
      } catch (e) {
        reject(e);
      }
    });
  });
}

(async () => {
  if (!filePath || !apiKey) {
    emit({ type: 'error', message: 'Parâmetros inválidos para análise de ficheiro.' });
    process.exit(1);
  }

  let dims;
  try {
    dims = await probeSize(filePath);
  } catch (e) {
    emit({ type: 'fallback', reason: 'ffprobe-unavailable' });
    process.exit(0);
  }

  const scale = Math.min(1, 640 / Math.max(dims.width, dims.height));
  const w = Math.max(160, Math.floor((dims.width * scale) / 2) * 2);
  const h = Math.max(160, Math.floor((dims.height * scale) / 2) * 2);
  const stride = w * 4;
  const frameSize = stride * h;
  const duration = endSec - startSec;

  const sdk = new SmartSpectraSDK({
    apiKey,
    requestedMetrics: [...breathingMetrics, ...cardioMetrics],
  });

  const samples = [];
  let firstTs = null;

  function recordFromMetrics(buf, tsUs) {
    let m;
    try { m = decodeMetrics(buf); } catch (e) { return; }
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
    try { m = decodeMetrics(buf); } catch (e) { return; }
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

  sdk.useCustomInput();
  sdk.start();

  const ff = spawn('ffmpeg', [
    '-ss', String(startSec),
    '-i', filePath,
    '-t', String(duration),
    '-vf', `scale=${w}:${h}`,
    '-r', '30',
    '-f', 'rawvideo',
    '-pix_fmt', 'rgba',
    'pipe:1',
  ], { windowsHide: true });

  let pending = Buffer.alloc(0);
  const queue = [];
  let ffClosed = false;
  let frameIdx = 0;

  ff.stdout.on('data', (chunk) => {
    pending = Buffer.concat([pending, chunk]);
    while (pending.length >= frameSize) {
      queue.push(pending.subarray(0, frameSize));
      pending = pending.subarray(frameSize);
    }
    if (queue.length > 60) ff.stdout.pause();
  });

  ff.on('error', () => {
    emit({ type: 'fallback', reason: 'ffmpeg-unavailable' });
    try { sdk.destroy(); } catch (_) {}
    process.exit(0);
  });

  ff.on('close', () => { ffClosed = true; });

  const pump = setInterval(async () => {
    if (queue.length > 0) {
      const frame = queue.shift();
      if (queue.length < 20) ff.stdout.resume();
      try {
        sdk.sendFrame(frame, w, h, stride, PixelFormat.kRGBA, frameIdx * 33333);
      } catch (e) { /* ignorar se já parou */ }
      frameIdx += 1;
      return;
    }
    if (ffClosed) {
      clearInterval(pump);
      await new Promise((r) => setTimeout(r, 2000));
      try { await sdk.stopAsync(); } catch (e) { /* já parado */ }
      try { sdk.destroy(); } catch (e) { /* ignorar */ }
      emit({ type: 'done', samples });
      process.exit(0);
    }
  }, 20);
})().catch((e) => {
  emit({ type: 'error', message: e && e.message ? e.message : String(e) });
  process.exit(1);
});
