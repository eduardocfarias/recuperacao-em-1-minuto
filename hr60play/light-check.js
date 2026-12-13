// Teste rápido de Luz e Câmera (5 segundos) para o HR60Play antes do treino.
// 100% local, sem gravar vídeo, sem salvar nada e sem inventar métricas médicas.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HR60PlayLightCheck = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function analyzeFrameData(rgbaData, width, height) {
    const w = Math.max(1, Math.trunc(width));
    const h = Math.max(1, Math.trunc(height));
    const x0 = Math.floor(w * 0.25);
    const x1 = Math.ceil(w * 0.75);
    const y0 = Math.floor(h * 0.18);
    const y1 = Math.ceil(h * 0.78);

    let sumLuma = 0;
    let count = 0;
    let clipped = 0;

    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const idx = (y * w + x) * 4;
        const r = rgbaData[idx];
        const g = rgbaData[idx + 1];
        const b = rgbaData[idx + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        sumLuma += luma;
        count += 1;
        if (luma >= 245 || (r >= 248 && g >= 248 && b >= 248)) {
          clipped += 1;
        }
      }
    }

    if (count === 0) return { meanLuma: 0, clippedRatio: 0 };
    return {
      meanLuma: sumLuma / count,
      clippedRatio: clipped / count,
    };
  }

  function evaluateLightSamples(samples, faceDetectedCount) {
    const list = Array.isArray(samples) ? samples.filter((s) => s && Number.isFinite(s.meanLuma)) : [];
    if (list.length === 0) {
      return { status: 'no_frames', key: 'light.resNoFrames', ok: false };
    }

    const avgLuma = list.reduce((acc, s) => acc + s.meanLuma, 0) / list.length;
    const sortedClip = list.map((s) => s.clippedRatio || 0).sort((a, b) => a - b);
    const p90Clipped = sortedClip[Math.min(sortedClip.length - 1, Math.floor(sortedClip.length * 0.9))];

    let deltaSum = 0;
    let flickerCount = 0;
    for (let i = 1; i < list.length; i += 1) {
      const d = Math.abs(list[i].meanLuma - list[i - 1].meanLuma);
      deltaSum += d;
      if (d >= 6.5) flickerCount += 1;
    }
    const pairs = Math.max(1, list.length - 1);
    const meanDelta = deltaSum / pairs;
    const flickerRatio = flickerCount / pairs;

    if (faceDetectedCount !== null && faceDetectedCount !== undefined && faceDetectedCount === 0) {
      return { status: 'no_face', key: 'light.resNoFace', ok: false, avgLuma, p90Clipped, meanDelta };
    }
    if (avgLuma < 52) {
      return { status: 'dark', key: 'light.resDark', ok: false, avgLuma, p90Clipped, meanDelta };
    }
    if (avgLuma > 225 || p90Clipped > 0.14 || flickerRatio > 0.28 || meanDelta > 7.5) {
      return { status: 'glare_flicker', key: 'light.resGlareFlicker', ok: false, avgLuma, p90Clipped, meanDelta };
    }
    return { status: 'ok', key: 'light.resOk', ok: true, avgLuma, p90Clipped, meanDelta };
  }

  function startSession(opts) {
    const o = opts || {};
    const videoEl = o.videoEl;
    const overlayEl = o.overlayEl;
    const durationSec = Number(o.durationSec) > 0 ? Number(o.durationSec) : 5;

    let stopped = false;
    let stream = null;
    let stopGuide = null;
    let sampleTimer = null;
    let countTimer = null;
    let faceSeenFrames = null;
    const samples = [];

    const capCanvas = document.createElement('canvas');
    capCanvas.width = 96;
    capCanvas.height = 128;
    const capCtx = capCanvas.getContext('2d', { willReadFrequently: true });

    function cleanup() {
      stopped = true;
      if (sampleTimer) { clearInterval(sampleTimer); sampleTimer = null; }
      if (countTimer) { clearInterval(countTimer); countTimer = null; }
      if (stopGuide) { try { stopGuide(); } catch (_) {} stopGuide = null; }
      if (stream) {
        for (const tr of stream.getTracks()) {
          try { tr.stop(); } catch (_) {}
        }
        stream = null;
      }
      if (videoEl) videoEl.srcObject = null;
    }

    async function openFrontCamera() {
      const attempts = [
        { video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 1280 }, frameRate: { ideal: 30 } }, audio: false },
        { video: { facingMode: 'user' }, audio: false },
        { video: true, audio: false },
      ];
      let lastErr = null;
      for (const constraints of attempts) {
        try {
          return await navigator.mediaDevices.getUserMedia(constraints);
        } catch (err) {
          lastErr = err;
          if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
            throw err;
          }
        }
      }
      throw lastErr || new Error('Camera unavailable');
    }

    (async () => {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        if (typeof o.onError === 'function') o.onError('getUserMedia unavailable');
        return;
      }
      try {
        stream = await openFrontCamera();
        if (stopped) { cleanup(); return; }
        if (videoEl) {
          videoEl.srcObject = stream;
          try { await videoEl.play(); } catch (_) {}
        }

        const faceGuide = typeof window !== 'undefined' ? window.HR60PlayFaceGuide : null;
        if (videoEl && overlayEl && faceGuide && typeof faceGuide.startFaceGuide === 'function') {
          try {
            faceSeenFrames = 0;
            stopGuide = faceGuide.startFaceGuide(videoEl, overlayEl, (state) => {
              if (state === 'ok' || state === 'move' || state === 'center') {
                faceSeenFrames = (faceSeenFrames || 0) + 1;
              }
              if (typeof o.onFaceState === 'function') o.onFaceState(state);
            });
          } catch (_) {
            faceSeenFrames = null;
          }
        }

        let remaining = durationSec;
        if (typeof o.onTick === 'function') o.onTick(remaining);

        sampleTimer = setInterval(() => {
          if (stopped || !videoEl || videoEl.readyState < 2 || !capCtx) return;
          try {
            capCtx.drawImage(videoEl, 0, 0, capCanvas.width, capCanvas.height);
            const img = capCtx.getImageData(0, 0, capCanvas.width, capCanvas.height);
            samples.push(analyzeFrameData(img.data, capCanvas.width, capCanvas.height));
          } catch (_) {}
        }, 120);

        countTimer = setInterval(() => {
          if (stopped) return;
          remaining -= 1;
          if (typeof o.onTick === 'function') o.onTick(Math.max(0, remaining));
          if (remaining <= 0) {
            const evalRes = evaluateLightSamples(samples, faceSeenFrames);
            cleanup();
            if (typeof o.onComplete === 'function') o.onComplete(evalRes);
          }
        }, 1000);
      } catch (err) {
        cleanup();
        const detail = err && err.name ? (err.name + (err.message ? ': ' + err.message : '')) : 'cam';
        if (typeof o.onError === 'function') o.onError(detail);
      }
    })();

    return cleanup;
  }

  return {
    analyzeFrameData,
    evaluateLightSamples,
    startSession,
  };
});
