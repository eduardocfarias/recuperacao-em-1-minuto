// Analisa um trecho [startSec, endSec] de um vídeo usando ffmpeg (raw RGBA)
// + @smartspectra/node-sdk (useCustomInput + sendFrame a 30.00 fps reais via hrtime)
// + fusão espectral SmartSpectra (arterialPressureTrace + pulseRate) com POS/CHROM
// (src/recovery-rppg.js) sem criar ficheiro temporário.
// Executado via child_process.fork a partir do main.js.
const { execFile, spawn } = require('child_process');
const { SmartSpectraSDK, cardioMetrics, breathingMetrics, decodeMetrics, PixelFormat } = require('@smartspectra/node-sdk');
const { extractFrameStats, fuseRecoveryPulse } = require('../src/recovery-rppg');
const { isReliableBreathingPoint, summarizeBreathing, round1 } = require('../src/breathing');

const filePath = process.argv[2];
const startSec = Math.max(0, Number(process.argv[3]) || 0);
const endSec = Math.max(startSec + 1, Number(process.argv[4]) || startSec + 60);
const apiKey = (process.env.SMARTSPECTRA_API_KEY || '').trim();

function emit(obj) {
  if (typeof process.send === 'function') {
    process.send(obj);
  } else if (process.env.ANALYZE_STDOUT === '1') {
    if (obj.type === 'done' || obj.type === 'error') {
      console.log(JSON.stringify(obj));
    }
  }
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
  // close-ups de rosto e ângulos de remo/bike no celular não falhem a validação de peito.
  const canvasW = 640;
  const canvasH = 640;
  const scale = Math.min(480 / dims.width, 480 / dims.height);
  const innerW = Math.max(160, Math.floor((dims.width * scale) / 2) * 2);
  const innerH = Math.max(160, Math.floor((dims.height * scale) / 2) * 2);
  const padX = Math.floor((canvasW - innerW) / 2);
  const padY = 20;
  const cropRect = { x0: padX, y0: padY, w: innerW, h: innerH };
  const stride = canvasW * 4;
  const frameSize = stride * canvasH;
  const fps = 30;
  const duration = endSec - startSec;
  const expectedFrames = Math.max(1, Math.round(duration * fps));

  const sdk = new SmartSpectraSDK({
    apiKey,
    requestedMetrics: [...cardioMetrics, ...breathingMetrics],
    enableAccumulatedOutput: true,
    enableTelemetry: false,
  });

  const ssReliableSamples = [];
  const ssTracePts = [];
  const ssBreathingSamples = [];
  const seenPulseTs = new Set();
  const seenTraceTs = new Set();
  const seenBreathingTs = new Set();
  let baseEpochUs = null;
  let okValidations = 0;
  let totalValidations = 0;

  function ingestMetrics(buf, fallbackTs, isAccumulated) {
    let m;
    try {
      m = decodeMetrics(buf);
    } catch (e) {
      return;
    }
    if (!m) return;

    const pts = extractPulsePoints(m);
    for (const p of pts) {
      if (!p || !Number.isFinite(p.value) || p.value <= 0) continue;
      const pTs = Number(p.timestamp || p.time || fallbackTs || 0);
      if (pTs && seenPulseTs.has(pTs)) continue;
      if (pTs) seenPulseTs.add(pTs);
      const tSec = baseEpochUs !== null && pTs > 0
        ? Math.max(0, (pTs - Number(baseEpochUs)) / 1e6)
        : 0;
      const rounded = Math.round(p.value);
      const conf = typeof p.confidence === 'number' ? p.confidence : 0;
      const isReliable = Boolean(p.stable) || conf >= 40;
      if (isReliable) {
        const item = { t: tSec, pulse: rounded, confidence: conf, reliable: true };
        ssReliableSamples.push(item);
        emit({ type: 'pulse', t: tSec, pulse: rounded, reliable: true });
      }
    }

    if (!isAccumulated && m.cardio && Array.isArray(m.cardio.arterialPressureTrace)) {
      for (const tp of m.cardio.arterialPressureTrace) {
        if (!tp || !Number.isFinite(tp.value)) continue;
        const tUs = Number(tp.timestamp || 0);
        if (!tUs || seenTraceTs.has(tUs)) continue;
        seenTraceTs.add(tUs);
        const tSec = baseEpochUs !== null ? (tUs - Number(baseEpochUs)) / 1e6 : 0;
        if (tSec >= -1) {
          ssTracePts.push({ t: Math.max(0, tSec), v: tp.value });
        }
      }
    }

    if (m.breathing && Array.isArray(m.breathing.rate)) {
      for (const r of m.breathing.rate) {
        if (!isReliableBreathingPoint(r)) continue;
        const rTs = Number(r.timestamp || r.time || fallbackTs || 0);
        if (rTs && seenBreathingTs.has(rTs)) continue;
        if (rTs) seenBreathingTs.add(rTs);
        const tSec = baseEpochUs !== null && rTs > 0
          ? Math.max(0, (rTs - Number(baseEpochUs)) / 1e6)
          : 0;
        const rate = round1(r.value);
        const conf = typeof r.confidence === 'number' ? r.confidence : 0;
        ssBreathingSamples.push({ t: tSec, rate, confidence: conf });
        emit({ type: 'breathing', t: tSec, rate, reliable: true });
      }
    }
  }

  sdk.on('metrics', (buf, ts) => ingestMetrics(buf, ts, false));
  sdk.on('accumulatedMetrics', (buf, ts) => ingestMetrics(buf, ts, true));
  sdk.on('validationStatus', (code, _ts, hint) => {
    totalValidations += 1;
    if (code === 0) okValidations += 1;
    if (hint || typeof code === 'number') emit({ type: 'hint', code, hint });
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
    '-v', 'error',
    '-ss', String(startSec),
    '-i', filePath,
    '-t', String(duration),
    '-vf', `scale=${innerW}:${innerH},pad=${canvasW}:${canvasH}:${padX}:${padY}:black`,
    '-r', String(fps),
    '-f', 'rawvideo',
    '-pix_fmt', 'rgba',
    'pipe:1',
  ], { windowsHide: true });

  const queue = [];
  let frameFill = Buffer.allocUnsafe(frameSize);
  let filled = 0;
  let ffClosed = false;

  ff.stdout.on('data', (chunk) => {
    let off = 0;
    while (off < chunk.length) {
      const take = Math.min(frameSize - filled, chunk.length - off);
      chunk.copy(frameFill, filled, off, off + take);
      filled += take;
      off += take;
      if (filled === frameSize) {
        queue.push(frameFill);
        frameFill = Buffer.allocUnsafe(frameSize);
        filled = 0;
      }
    }
    if (queue.length > 45) ff.stdout.pause();
  });

  ff.on('error', () => {
    emit({ type: 'fallback', reason: 'ffmpeg-unavailable' });
    try { sdk.destroy(); } catch (_) {}
    process.exit(0);
  });

  ff.on('close', () => { ffClosed = true; });

  // Aguarda kRunning do SDK e o primeiro frame decodificado
  const readyWaitStart = Date.now();
  while ((!sdkReady || (queue.length === 0 && !ffClosed)) && Date.now() - readyWaitStart < 10000) {
    await new Promise((r) => setTimeout(r, 20));
  }

  // Envia quadros em ritmo real exato de 30.00 fps usando hrtime (corrige o drift
  // do setInterval(33) no Windows que rodava a ~21.3 fps) com timestamps epoch em µs.
  const frameStepNs = BigInt(Math.round(1e9 / fps));
  const frameStepUs = BigInt(Math.round(1e6 / fps));
  baseEpochUs = BigInt(Date.now()) * 1000n;
  const pumpOriginNs = process.hrtime.bigint();

  const rgbFrames = [];
  const motions = [];
  let prevLuma = null;
  let frameIdx = 0;

  while (true) {
    if (queue.length === 0) {
      if (ffClosed) break;
      await new Promise((r) => setTimeout(r, 5));
      continue;
    }

    const targetNs = pumpOriginNs + BigInt(frameIdx) * frameStepNs;
    while (true) {
      const remNs = targetNs - process.hrtime.bigint();
      if (remNs <= 0n) break;
      if (remNs > 18_000_000n) {
        await new Promise((r) => setTimeout(r, 1));
      } else {
        await new Promise((r) => setImmediate(r));
      }
    }

    const frame = queue.shift();
    if (queue.length < 18 && !ffClosed) ff.stdout.resume();

    // Extrai média cromática facial + movimento no mesmo buffer enviado ao SDK
    const stats = extractFrameStats(frame, canvasW, canvasH, cropRect, prevLuma);
    rgbFrames.push({ r: stats.r, g: stats.g, b: stats.b });
    motions.push(stats.motion);
    prevLuma = stats.luma;

    const tsUs = baseEpochUs + BigInt(frameIdx + 1) * frameStepUs;
    try {
      sdk.sendFrame(frame, canvasW, canvasH, stride, PixelFormat.kRGBA, tsUs);
    } catch (e) { /* ignorar se já parou */ }

    frameIdx += 1;
    if (frameIdx % 30 === 0) {
      emit({ type: 'progress', t: frameIdx / fps, pct: Math.min(95, Math.round((frameIdx / expectedFrames) * 90)) });
    }
  }

  await new Promise((r) => setTimeout(r, 3000));
  try { await sdk.stopAsync(); } catch (e) { /* já parado */ }
  try { await sdk.destroy(); } catch (e) { /* ignorar */ }

  // Portão 1: o SmartSpectra SDK precisa ter validado rosto real no vídeo
  const okRatio = totalValidations > 0 ? okValidations / totalValidations : 0;
  const hasSdkCardio = ssTracePts.length >= 250 || ssReliableSamples.length >= 3;
  if (okRatio < 0.35 || !hasSdkCardio) {
    emit({
      type: 'done',
      samples: [],
      diagnostics: {
        reason: 'sdk-validation-failed',
        okRatio: Number(okRatio.toFixed(3)),
        tracePts: ssTracePts.length,
        ssReliable: ssReliableSamples.length,
      },
    });
    process.exit(0);
  }

  // Portão 2: fusão espectral SmartSpectra (trace + pulseRate confiável) + POS/CHROM
  const fused = fuseRecoveryPulse({
    rgbFrames,
    motions,
    fps,
    ssTrace: ssTracePts,
    ssPulsePoints: ssReliableSamples,
  });

  if (!fused.ok) {
    emit({
      type: 'done',
      samples: [],
      diagnostics: {
        reason: fused.reason,
        meanRidgeConf: fused.meanRidgeConf,
        maxLateRise: fused.maxLateRise,
        okRatio: Number(okRatio.toFixed(3)),
        tracePts: ssTracePts.length,
        ssReliable: ssReliableSamples.length,
      },
    });
    process.exit(0);
  }

  const breathing = summarizeBreathing(ssBreathingSamples, { mode: 'upload' });

  emit({
    type: 'done',
    samples: fused.samples,
    breathing,
    diagnostics: {
      reason: 'ok',
      meanRidgeConf: fused.meanRidgeConf,
      maxLateRise: fused.maxLateRise,
      trimmedStartSec: fused.trimmedStartSec,
      trimmedEndSec: fused.trimmedEndSec,
      okRatio: Number(okRatio.toFixed(3)),
      tracePts: ssTracePts.length,
      ssReliable: ssReliableSamples.length,
      breathingPts: ssBreathingSamples.length,
    },
  });
  process.exit(0);
})().catch((e) => {
  emit({ type: 'error', message: e && e.message ? e.message : String(e) });
  process.exit(1);
});
