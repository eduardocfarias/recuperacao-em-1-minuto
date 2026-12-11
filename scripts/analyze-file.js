// Analisa um trecho [startSec, endSec] de um vídeo usando ffmpeg (raw RGBA)
// + @smartspectra/node-sdk (useCustomInput + sendFrame) sem criar ficheiro temporário.
// Executado via child_process.fork a partir do main.js.
const { execFile, spawn } = require('child_process');
const { SmartSpectraSDK, cardioMetrics, decodeMetrics, PixelFormat } = require('@smartspectra/node-sdk');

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
      '-show_entries', 'stream=width,height:stream_side_data=rotation',
      '-of', 'json',
      path,
    ], { windowsHide: true }, (err, stdout) => {
      if (err) return reject(err);
      try {
        const data = JSON.parse(stdout);
        const st = data.streams && data.streams[0];
        if (!st || !st.width || !st.height) return reject(new Error('Sem stream de vídeo'));
        let width = st.width;
        let height = st.height;
        const rotEntry = Array.isArray(st.side_data_list)
          ? st.side_data_list.find((d) => typeof d.rotation === 'number')
          : null;
        const rot = rotEntry ? Math.abs(rotEntry.rotation) % 360 : 0;
        if (rot === 90 || rot === 270) {
          width = st.height;
          height = st.width;
        }
        resolve({ width, height });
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

  // Enquadra o vídeo dentro de 640×640 com margem inferior/lateral para que
  // close-ups de rosto no celular não falhem a validação de peito/enquadramento.
  const canvasW = 640;
  const canvasH = 640;
  const scale = Math.min(480 / dims.width, 480 / dims.height);
  const innerW = Math.max(160, Math.floor((dims.width * scale) / 2) * 2);
  const innerH = Math.max(160, Math.floor((dims.height * scale) / 2) * 2);
  const padX = Math.floor((canvasW - innerW) / 2);
  const padY = 20;
  const stride = canvasW * 4;
  const frameSize = stride * canvasH;
  const duration = endSec - startSec;

  const sdk = new SmartSpectraSDK({
    apiKey,
    requestedMetrics: cardioMetrics,
    enableAccumulatedOutput: true,
  });

  const samples = [];
  const reliableSamples = [];
  const seenTs = new Set();
  let firstTs = null;

  function pushPoints(pts, fallbackTs) {
    for (const p of pts) {
      if (!p || !Number.isFinite(p.value) || p.value <= 0) continue;
      const pTs = Number(p.timestamp || p.time || fallbackTs || 0);
      if (pTs && seenTs.has(pTs)) continue;
      if (pTs) seenTs.add(pTs);
      if (firstTs === null) firstTs = pTs;
      const tSec = Math.max(0, (pTs - firstTs) / 1e6);
      const rounded = Math.round(p.value);
      const isReliable = Boolean(p.stable) || (typeof p.confidence === 'number' && p.confidence >= 40);
      const item = { t: tSec, pulse: rounded, reliable: isReliable };
      samples.push(item);
      if (isReliable) {
        reliableSamples.push(item);
        emit({ type: 'pulse', t: tSec, pulse: rounded, reliable: true });
      }
    }
  }

  sdk.on('metrics', (buf, ts) => {
    try { pushPoints(extractPulsePoints(decodeMetrics(buf)), ts); } catch (e) { /* ignorar */ }
  });
  sdk.on('accumulatedMetrics', (buf, ts) => {
    try { pushPoints(extractPulsePoints(decodeMetrics(buf)), ts); } catch (e) { /* ignorar */ }
  });
  sdk.on('validationStatus', (_code, _ts, hint) => {
    if (hint) emit({ type: 'hint', hint });
  });
  sdk.on('error', (_code, message) => {
    emit({ type: 'error', message: message || 'Erro desconhecido no SDK.' });
  });

  let sdkReady = false;
  sdk.on('processingStatus', (st) => {
    if (st === 3) sdkReady = true;
  });
  setTimeout(() => { sdkReady = true; }, 5000);

  sdk.useCustomInput();
  sdk.start();

  const ff = spawn('ffmpeg', [
    '-ss', String(startSec),
    '-i', filePath,
    '-t', String(duration),
    '-vf', `scale=${innerW}:${innerH},pad=${canvasW}:${canvasH}:${padX}:${padY}:black`,
    '-r', '30',
    '-f', 'rawvideo',
    '-pix_fmt', 'rgba',
    'pipe:1',
  ], { windowsHide: true });

  let pending = Buffer.alloc(0);
  const queue = [];
  let ffClosed = false;
  let frameIdx = 1;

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
    if (!sdkReady) return;
    if (queue.length > 0) {
    if (queue.length > 0) {
      const frame = queue.shift();
      if (queue.length < 20) ff.stdout.resume();
      try {
        sdk.sendFrame(frame, canvasW, canvasH, stride, PixelFormat.kRGBA, frameIdx * 33333);
      } catch (e) { /* ignorar se já parou */ }
      frameIdx += 1;
      return;
    }
    if (ffClosed) {
      clearInterval(pump);
      await new Promise((r) => setTimeout(r, 3000));
      try { await sdk.stopAsync(); } catch (e) { /* já parado */ }
      try { sdk.destroy(); } catch (e) { /* ignorar */ }
      // Nunca cair para leituras instáveis (conf < 40): se não houver pontos
      // confiáveis suficientes, devolve lista vazia para a UI recusar o resultado.
      emit({ type: 'done', samples: reliableSamples });
      process.exit(0);
    }
  }, 33);
})().catch((e) => {
  emit({ type: 'error', message: e && e.message ? e.message : String(e) });
  process.exit(1);
});
