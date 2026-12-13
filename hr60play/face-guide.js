// Guia visual de rosto em tempo real para o HR60Play (apenas no visor; NÃO altera o vídeo gravado).
// Desenha cantoneiras + guia oval + malha geométrica leve usando MediaPipe FaceLandmarker quando disponível,
// com fallback automático para a guia oval estática caso WebGL/CDN esteja indisponível.

const MESH_NODES = [
  10, 109, 67, 103, 54, 21, 162, 127, 234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152,
  377, 400, 378, 379, 365, 397, 288, 361, 323, 454, 356, 389, 251, 284, 332, 297, 338,
  // Sobrancelhas, olhos, nariz, maçãs e boca (estilo geométrico limpo)
  70, 105, 107, 336, 334, 300,
  33, 133, 362, 263,
  168, 1, 205, 425, 61, 291,
];

const MESH_EDGES = [
  // Testa e têmporas
  [10, 67], [67, 21], [21, 234], [10, 297], [297, 251], [251, 454],
  // Sobrancelhas e ponte nasal
  [67, 105], [105, 107], [107, 168], [297, 334], [334, 336], [336, 168],
  [70, 105], [70, 33], [105, 33], [107, 133], [300, 334], [300, 263], [334, 263], [336, 362],
  // Olhos e nariz
  [33, 133], [362, 263], [168, 1], [133, 1], [362, 1],
  // Maçãs e maxilar
  [234, 33], [234, 205], [33, 205], [1, 205], [205, 61], [234, 132], [132, 61],
  [454, 263], [454, 425], [263, 425], [1, 425], [425, 291], [454, 361], [361, 291],
  // Boca e queixo
  [1, 61], [1, 291], [61, 291], [61, 172], [172, 152], [61, 152],
  [291, 397], [397, 152], [291, 152],
];

let landmarkerPromise = null;

async function loadFaceLandmarker() {
  if (landmarkerPromise) return landmarkerPromise;
  landmarkerPromise = (async () => {
    const vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm');
    const fileset = await vision.FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
    );
    const lm = await vision.FaceLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numFaces: 1,
      minFaceDetectionConfidence: 0.5,
      minFacePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    return lm;
  })();
  return landmarkerPromise;
}

export function startFaceGuide(videoEl, canvasEl, onStatus) {
  let active = true;
  let rafId = null;
  let landmarker = null;
  let lastDetectMs = 0;
  let lastNose = null;
  let lastLandmarks = null;
  let faceOk = false;

  loadFaceLandmarker()
    .then((lm) => { if (active) landmarker = lm; })
    .catch(() => { /* fallback silencioso: mantém guia oval */ });

  function drawOverlay(w, h) {
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h * 0.47;
    const rx = Math.min(w * 0.34, h * 0.27);
    const ry = rx * 1.32;

    // Máscara escura sutil fora do oval para orientar o enquadramento
    ctx.save();
    ctx.fillStyle = 'rgba(2, 11, 22, 0.32)';
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.restore();

    // Guia oval + cantoneiras (verde quando o rosto está centrado e estável)
    const strokeColor = faceOk ? '#22c55e' : 'rgba(255, 255, 255, 0.88)';
    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Cantoneiras estilo scanner
    const bx0 = cx - rx - 10;
    const bx1 = cx + rx + 10;
    const by0 = cy - ry - 10;
    const by1 = cy + ry + 10;
    const cLen = 18;
    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx0, by0 + cLen); ctx.lineTo(bx0, by0); ctx.lineTo(bx0 + cLen, by0);
    ctx.moveTo(bx1 - cLen, by0); ctx.lineTo(bx1, by0); ctx.lineTo(bx1, by0 + cLen);
    ctx.moveTo(bx0, by1 - cLen); ctx.lineTo(bx0, by1); ctx.lineTo(bx0 + cLen, by1);
    ctx.moveTo(bx1 - cLen, by1); ctx.lineTo(bx1, by1); ctx.lineTo(bx1, by1 - cLen);
    ctx.stroke();
    ctx.restore();

    // Malha geométrica facial (somente exibição, nunca gravada no vídeo)
    if (lastLandmarks && lastLandmarks.length > 455 && videoEl && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
      const vw = videoEl.videoWidth;
      const vh = videoEl.videoHeight;
      const scale = Math.max(w / vw, h / vh);
      const drawnW = vw * scale;
      const drawnH = vh * scale;
      const offX = (w - drawnW) / 2;
      const offY = (h - drawnH) / 2;
      const mapX = (nx) => offX + nx * drawnW;
      const mapY = (ny) => offY + ny * drawnH;

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (const [a, b] of MESH_EDGES) {
        const pa = lastLandmarks[a];
        const pb = lastLandmarks[b];
        if (!pa || !pb) continue;
        ctx.moveTo(mapX(pa.x), mapY(pa.y));
        ctx.lineTo(mapX(pb.x), mapY(pb.y));
      }
      ctx.stroke();

      ctx.fillStyle = faceOk ? '#86efac' : '#ffffff';
      for (const idx of MESH_NODES) {
        const pt = lastLandmarks[idx];
        if (!pt) continue;
        ctx.beginPath();
        ctx.arc(mapX(pt.x), mapY(pt.y), 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function loop(now) {
    if (!active) return;
    const rect = canvasEl.getBoundingClientRect();
    const w = Math.max(180, Math.round(rect.width || 300));
    const h = Math.max(240, Math.round(rect.height || 400));
    if (canvasEl.width !== w || canvasEl.height !== h) {
      canvasEl.width = w;
      canvasEl.height = h;
    }

    if (landmarker && videoEl && videoEl.readyState >= 2 && now - lastDetectMs >= 75) {
      lastDetectMs = now;
      try {
        const res = landmarker.detectForVideo(videoEl, now);
        const lm = res && res.faceLandmarks && res.faceLandmarks[0] ? res.faceLandmarks[0] : null;
        lastLandmarks = lm;
        if (lm && lm[1] && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
          const vw = videoEl.videoWidth;
          const vh = videoEl.videoHeight;
          const scale = Math.max(w / vw, h / vh);
          const drawnW = vw * scale;
          const drawnH = vh * scale;
          const visX = ((w - drawnW) / 2 + lm[1].x * drawnW) / w;
          const visY = ((h - drawnH) / 2 + lm[1].y * drawnH) / h;
          const centered = Math.abs(visX - 0.5) < 0.14 && Math.abs(visY - 0.47) < 0.17;
          const still = !lastNose || Math.hypot(visX - lastNose.x, visY - lastNose.y) < 0.015;
          lastNose = { x: visX, y: visY };
          faceOk = centered && still;
          if (typeof onStatus === 'function') {
            onStatus(faceOk ? 'ok' : (centered ? 'move' : 'center'));
          }
        } else {
          faceOk = false;
          lastNose = null;
          if (typeof onStatus === 'function') onStatus('none');
        }
      } catch (_) {}
    }

    drawOverlay(w, h);
    rafId = requestAnimationFrame(loop);
  }

  rafId = requestAnimationFrame(loop);
  return () => {
    active = false;
    if (rafId) cancelAnimationFrame(rafId);
    const ctx = canvasEl.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
  };
}
