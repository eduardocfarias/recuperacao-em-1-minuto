// Processamento espectral de recuperação cardíaca (HRR60) em JS puro (sem dependências externas).
// Combina os sinais ao vivo do SmartSpectra SDK (arterialPressureTrace + pulseRate confiável)
// com extração cromática POS/CHROM nos mesmos quadros faciais enviados ao SDK, resolvendo
// travamentos sub-harmónicos (f/2) e pulsos de keyframe H.264 (1 Hz) em frequências pós-esforço (>115 bpm).
'use strict';

const MIN_BPM = 52;
const MAX_BPM = 188;
const BPM_BINS = MAX_BPM - MIN_BPM + 1;

// Extrai média RGB da pele facial (inclusivo para todos os fototipos Fitzpatrick I-VI,
// rejeitando brilho especular de suor/luz direta e sombras extremas) + energia de movimento.
function extractFrameStats(rgbaBuf, width, height, cropRect, prevLuma) {
  const rx0 = cropRect ? cropRect.x0 : 0;
  const ry0 = cropRect ? cropRect.y0 : 0;
  const rw = cropRect ? cropRect.w : width;
  const rh = cropRect ? cropRect.h : height;

  // Região facial superior-central do vídeo útil (ignora barras de padding)
  const fx0 = rx0 + Math.floor(rw * 0.12);
  const fx1 = rx0 + Math.floor(rw * 0.88);
  const fy0 = ry0 + Math.floor(rh * 0.06);
  const fy1 = ry0 + Math.floor(rh * 0.68);

  let sR = 0, sG = 0, sB = 0, sCount = 0;
  let fbR = 0, fbG = 0, fbB = 0, fbCount = 0;

  const cX0 = rx0 + Math.floor(rw * 0.30);
  const cX1 = rx0 + Math.floor(rw * 0.70);
  const cY0 = ry0 + Math.floor(rh * 0.15);
  const cY1 = ry0 + Math.floor(rh * 0.50);

  const step = rw > 320 ? 3 : 2;
  for (let y = fy0; y < fy1; y += step) {
    const rowOff = y * width * 4;
    const inCenterY = y >= cY0 && y < cY1;
    for (let x = fx0; x < fx1; x += step) {
      const idx = rowOff + x * 4;
      const r = rgbaBuf[idx];
      const g = rgbaBuf[idx + 1];
      const b = rgbaBuf[idx + 2];

      if (inCenterY && x >= cX0 && x < cX1) {
        fbR += r; fbG += g; fbB += b; fbCount += 1;
      }

      // Rejeita brilho especular (suor/ring-light saturado)
      if (r > 245 && g > 245 && b > 245) continue;

      const Y = 0.299 * r + 0.587 * g + 0.114 * b;
      if (Y < 30 || Y > 220) continue;

      const Cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      const Cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      if (Cr >= 131 && Cr <= 176 && Cb >= 77 && Cb <= 130) {
        sR += r; sG += g; sB += b; sCount += 1;
      }
    }
  }

  let rMean, gMean, bMean, skinRatio;
  const totalSampled = Math.max(1, Math.ceil((fx1 - fx0) / step) * Math.ceil((fy1 - fy0) / step));
  if (sCount >= 60) {
    rMean = sR / sCount;
    gMean = sG / sCount;
    bMean = sB / sCount;
    skinRatio = sCount / totalSampled;
  } else if (fbCount > 0) {
    rMean = fbR / fbCount;
    gMean = fbG / fbCount;
    bMean = fbB / fbCount;
    skinRatio = 0;
  } else {
    rMean = 0; gMean = 0; bMean = 0; skinRatio = 0;
  }

  // Grade grosseira 24x24 de luminância para medir movimento frame-a-frame
  const G = 24;
  const curLuma = new Float32Array(G * G);
  let motSum = 0;
  for (let gy = 0; gy < G; gy += 1) {
    const py = ry0 + Math.min(rh - 1, Math.floor(((gy + 0.5) * rh) / G));
    const rowOff = py * width * 4;
    for (let gx = 0; gx < G; gx += 1) {
      const px = rx0 + Math.min(rw - 1, Math.floor(((gx + 0.5) * rw) / G));
      const idx = rowOff + px * 4;
      const lum = rgbaBuf[idx + 1]; // canal verde como proxy rápido de luminância
      const gi = gy * G + gx;
      curLuma[gi] = lum;
      if (prevLuma) motSum += Math.abs(lum - prevLuma[gi]);
    }
  }
  const motion = prevLuma ? motSum / (G * G) : 0;

  return { r: rMean, g: gMean, b: bMean, skinRatio, motion, luma: curLuma };
}

// Identifica início e fim da janela estacionária (descarta segundos iniciais ainda a parar
// o exercício e os últimos 1-3 s quando a pessoa estica a mão para parar a gravação).
function findStationaryRange(motions, fps) {
  const N = motions.length;
  const nSec = Math.floor(N / fps);
  if (nSec < 25) return { startIdx: 0, endIdx: N, startSec: 0, endSec: N / fps };

  const secMot = new Float64Array(nSec);
  for (let s = 0; s < nSec; s += 1) {
    let sum = 0;
    const i0 = Math.floor(s * fps);
    const i1 = Math.min(N, Math.floor((s + 1) * fps));
    for (let i = i0; i < i1; i += 1) sum += motions[i];
    secMot[s] = sum / Math.max(1, i1 - i0);
  }

  const sorted = Array.from(secMot).sort((a, b) => a - b);
  const baseMot = sorted[Math.floor(sorted.length * 0.35)] || 0.8;
  const hiThresh = Math.max(2.4, baseMot * 2.8);

  // Recorta início ainda em movimento (até 14 s, preservando ao menos 42 s)
  let trimStartSec = 0;
  const maxLeadTrim = Math.min(14, Math.max(0, nSec - 42));
  for (let s = 0; s < maxLeadTrim; s += 1) {
    if (secMot[s] > hiThresh) {
      trimStartSec = s + 1;
    } else if (s + 1 < nSec && secMot[s + 1] <= hiThresh) {
      break;
    }
  }

  // Recorta fim (mão a alcançar o botão de parar gravação nos últimos 3 s)
  let trimEndSec = nSec;
  const minEndSec = trimStartSec + 40;
  for (let s = nSec - 1; s >= Math.max(minEndSec, nSec - 4); s -= 1) {
    if (secMot[s] > hiThresh) {
      trimEndSec = s;
    } else {
      break;
    }
  }

  return {
    startIdx: Math.floor(trimStartSec * fps),
    endIdx: Math.min(N, Math.floor(trimEndSec * fps)),
    startSec: trimStartSec,
    endSec: trimEndSec,
  };
}

// POS (Plane-Orthogonal-to-Skin — Wang et al., IEEE TBME 2017)
function computePOS(rgbFrames, fps) {
  const N = rgbFrames.length;
  const L = Math.max(16, Math.round(1.6 * fps));
  const H = new Float64Array(N);
  if (N <= L) return H;

  const s1 = new Float64Array(L);
  const s2 = new Float64Array(L);

  for (let t = 0; t <= N - L; t += 1) {
    let mR = 0, mG = 0, mB = 0;
    for (let k = 0; k < L; k += 1) {
      const f = rgbFrames[t + k];
      mR += f.r; mG += f.g; mB += f.b;
    }
    mR = mR / L || 1;
    mG = mG / L || 1;
    mB = mB / L || 1;

    let mean1 = 0, mean2 = 0;
    for (let k = 0; k < L; k += 1) {
      const f = rgbFrames[t + k];
      const r = f.r / mR;
      const g = f.g / mG;
      const b = f.b / mB;
      const v1 = g - b;
      const v2 = g + b - 2 * r;
      s1[k] = v1;
      s2[k] = v2;
      mean1 += v1;
      mean2 += v2;
    }
    mean1 /= L;
    mean2 /= L;

    let var1 = 0, var2 = 0;
    for (let k = 0; k < L; k += 1) {
      const d1 = s1[k] - mean1;
      const d2 = s2[k] - mean2;
      var1 += d1 * d1;
      var2 += d2 * d2;
    }
    const std1 = Math.sqrt(var1 / L);
    const std2 = Math.sqrt(var2 / L);
    const alpha = std2 > 1e-8 ? std1 / std2 : 0;

    let meanH = 0;
    for (let k = 0; k < L; k += 1) meanH += s1[k] + alpha * s2[k];
    meanH /= L;
    for (let k = 0; k < L; k += 1) {
      H[t + k] += (s1[k] + alpha * s2[k]) - meanH;
    }
  }
  return H;
}

// CHROM (De Haan & Jeanne, IEEE TBME 2013)
function computeCHROM(rgbFrames, fps) {
  const N = rgbFrames.length;
  const L = Math.max(16, Math.round(1.6 * fps));
  const H = new Float64Array(N);
  if (N <= L) return H;

  const xs = new Float64Array(L);
  const ys = new Float64Array(L);

  for (let t = 0; t <= N - L; t += 1) {
    let mR = 0, mG = 0, mB = 0;
    for (let k = 0; k < L; k += 1) {
      const f = rgbFrames[t + k];
      mR += f.r; mG += f.g; mB += f.b;
    }
    mR = mR / L || 1;
    mG = mG / L || 1;
    mB = mB / L || 1;

    let meanX = 0, meanY = 0;
    for (let k = 0; k < L; k += 1) {
      const f = rgbFrames[t + k];
      const r = f.r / mR;
      const g = f.g / mG;
      const b = f.b / mB;
      const vx = 3 * r - 2 * g;
      const vy = 1.5 * r + g - 1.5 * b;
      xs[k] = vx;
      ys[k] = vy;
      meanX += vx;
      meanY += vy;
    }
    meanX /= L;
    meanY /= L;

    let varX = 0, varY = 0;
    for (let k = 0; k < L; k += 1) {
      const dx = xs[k] - meanX;
      const dy = ys[k] - meanY;
      varX += dx * dx;
      varY += dy * dy;
    }
    const stdX = Math.sqrt(varX / L);
    const stdY = Math.sqrt(varY / L);
    const alpha = stdY > 1e-8 ? stdX / stdY : 0;

    let meanS = 0;
    for (let k = 0; k < L; k += 1) meanS += xs[k] - alpha * ys[k];
    meanS /= L;
    for (let k = 0; k < L; k += 1) {
      H[t + k] += (xs[k] - alpha * ys[k]) - meanS;
    }
  }
  return H;
}

// Filtro biquad Butterworth de 2.ª ordem com passagem frente + trás (zero-phase, 4.ª ordem efetiva)
function applyBiquad(x, b0, b1, b2, a1, a2) {
  const N = x.length;
  const y = new Float64Array(N);
  let z1 = 0, z2 = 0;
  for (let i = 0; i < N; i += 1) {
    const xi = x[i];
    const yi = b0 * xi + z1;
    z1 = b1 * xi - a1 * yi + z2;
    z2 = b2 * xi - a2 * yi;
    y[i] = yi;
  }
  return y;
}

function filtfiltBiquad(sig, b0, b1, b2, a1, a2) {
  const N = sig.length;
  if (N < 12) return Float64Array.from(sig);
  const pad = Math.min(36, N - 1);
  const ext = new Float64Array(N + 2 * pad);
  const x0 = sig[0];
  const xEnd = sig[N - 1];
  for (let i = 0; i < pad; i += 1) ext[i] = 2 * x0 - sig[pad - i];
  for (let i = 0; i < N; i += 1) ext[pad + i] = sig[i];
  for (let i = 0; i < pad; i += 1) ext[pad + N + i] = 2 * xEnd - sig[N - 2 - i];

  const fwd = applyBiquad(ext, b0, b1, b2, a1, a2);
  fwd.reverse();
  const bwd = applyBiquad(fwd, b0, b1, b2, a1, a2);
  bwd.reverse();
  return bwd.subarray(pad, pad + N);
}

function bandpassZeroPhase(sig, fps, loHz = 0.85, hiHz = 3.25) {
  const SQRT2 = Math.SQRT2;
  // Passa-alta Butterworth 2.ª ordem
  const kh = Math.tan((Math.PI * loHz) / fps);
  const nh = 1 / (1 + SQRT2 * kh + kh * kh);
  const hp = filtfiltBiquad(sig, nh, -2 * nh, nh, 2 * (kh * kh - 1) * nh, (1 - SQRT2 * kh + kh * kh) * nh);

  // Passa-baixa Butterworth 2.ª ordem
  const kl = Math.tan((Math.PI * Math.min(hiHz, fps * 0.48)) / fps);
  const nl = 1 / (1 + SQRT2 * kl + kl * kl);
  const b0 = kl * kl * nl;
  return filtfiltBiquad(hp, b0, 2 * b0, b0, 2 * (kl * kl - 1) * nl, (1 - SQRT2 * kl + kl * kl) * nl);
}

// FFT radix-2 iterativa (em lugar)
function fftRadix2(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let tmp = re[i]; re[i] = re[j]; re[j] = tmp;
      tmp = im[i]; im[i] = im[j]; im[j] = tmp;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let wRe = 1, wIm = 0;
      for (let j = 0; j < half; j += 1) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextWRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextWRe;
      }
    }
  }
}

// Calcula espectro de potência normalizado na grade inteira [MIN_BPM..MAX_BPM]
function windowBpmSpectrum(sig, startIdx, winLen, fps, hannWin, nfft = 4096) {
  let mean = 0;
  for (let k = 0; k < winLen; k += 1) mean += sig[startIdx + k];
  mean /= winLen;

  const re = new Float64Array(nfft);
  const im = new Float64Array(nfft);
  for (let k = 0; k < winLen; k += 1) {
    re[k] = (sig[startIdx + k] - mean) * hannWin[k];
  }
  fftRadix2(re, im);

  const dfBpm = (fps / nfft) * 60;
  const out = new Float64Array(BPM_BINS);
  let sum = 0;
  for (let b = 0; b < BPM_BINS; b += 1) {
    const bpm = MIN_BPM + b;
    const fIdx = bpm / dfBpm;
    const k0 = Math.floor(fIdx);
    const k1 = Math.min((nfft >> 1), k0 + 1);
    const frac = fIdx - k0;
    const p0 = re[k0] * re[k0] + im[k0] * im[k0];
    const p1 = re[k1] * re[k1] + im[k1] * im[k1];
    const p = p0 * (1 - frac) + p1 * frac;
    out[b] = p;
    sum += p;
  }
  const inv = sum > 1e-12 ? 1 / sum : 0;
  for (let b = 0; b < BPM_BINS; b += 1) out[b] *= inv;
  return out;
}

// Reamostra o arterialPressureTrace do SmartSpectra para a grade uniforme de 30 Hz
function resampleSmartSpectraTrace(tracePts, nFrames, fps) {
  const vals = new Float64Array(nFrames);
  const valid = new Uint8Array(nFrames);
  if (!Array.isArray(tracePts) || tracePts.length < 60) return { vals, valid };

  const sorted = tracePts
    .filter((p) => p && Number.isFinite(p.t) && Number.isFinite(p.v))
    .slice()
    .sort((a, b) => a.t - b.t);
  if (sorted.length < 60) return { vals, valid };

  let j = 0;
  for (let i = 0; i < nFrames; i += 1) {
    const t = i / fps;
    while (j + 1 < sorted.length && sorted[j + 1].t < t) j += 1;
    if (t < sorted[0].t || t > sorted[sorted.length - 1].t) continue;
    const a = sorted[j];
    const b = sorted[Math.min(sorted.length - 1, j + 1)];
    const dt = b.t - a.t;
    if (dt > 0.5) continue;
    vals[i] = dt > 1e-6 ? a.v + ((t - a.t) / dt) * (b.v - a.v) : a.v;
    valid[i] = 1;
  }
  return { vals, valid };
}

function localMaxAround(arr, centerIdx, radius) {
  const lo = Math.max(0, centerIdx - radius);
  const hi = Math.min(arr.length - 1, centerIdx + radius);
  let mx = 0;
  for (let i = lo; i <= hi; i += 1) {
    if (arr[i] > mx) mx = arr[i];
  }
  return mx;
}

// Funde o sinal do SmartSpectra (arterialPressureTrace + pulseRate confiável) com POS+CHROM
// usando programação dinâmica (Viterbi) simétrica e consciente de sub-harmónicos (f/2).
function fuseRecoveryPulse({ rgbFrames, motions, fps = 30, ssTrace = [], ssPulsePoints = [] }) {
  const N = rgbFrames.length;
  if (N < Math.round(fps * 20)) return { ok: false, reason: 'too-short', samples: [] };

  const range = motions && motions.length === N
    ? findStationaryRange(motions, fps)
    : { startIdx: 0, endIdx: N, startSec: 0, endSec: N / fps };

  const subRgb = rgbFrames.slice(range.startIdx, range.endIdx);
  const M = subRgb.length;
  if (M < Math.round(fps * 18)) return { ok: false, reason: 'too-short', samples: [] };

  const posBp = bandpassZeroPhase(computePOS(subRgb, fps), fps, 0.85, 3.25);
  const chrBp = bandpassZeroPhase(computeCHROM(subRgb, fps), fps, 0.85, 3.25);

  // Reamostra e filtra arterialPressureTrace do SmartSpectra na mesma faixa estacionária
  const ssRes = resampleSmartSpectraTrace(ssTrace, N, fps);
  const ssSlice = ssRes.vals.subarray(range.startIdx, range.endIdx);
  const ssValid = ssRes.valid.subarray(range.startIdx, range.endIdx);
  let ssValidCount = 0;
  for (let i = 0; i < M; i += 1) ssValidCount += ssValid[i];
  const ssBp = ssValidCount > fps * 15 ? bandpassZeroPhase(ssSlice, fps, 0.85, 3.25) : null;

  const winLen = Math.round(10 * fps);
  const stepLen = Math.round(1 * fps);
  if (M < winLen + stepLen * 4) return { ok: false, reason: 'too-short', samples: [] };

  const hann = new Float64Array(winLen);
  for (let k = 0; k < winLen; k += 1) hann[k] = 0.5 * (1 - Math.cos((2 * Math.PI * k) / (winLen - 1)));

  const specs = [];
  const centers = [];

  for (let i0 = 0; i0 <= M - winLen; i0 += stepLen) {
    const pPos = windowBpmSpectrum(posBp, i0, winLen, fps, hann);
    const pChr = windowBpmSpectrum(chrBp, i0, winLen, fps, hann);

    // Média geométrica POS × CHROM reforça picos cardíacos verdadeiros e rejeita ruído de movimento
    const pChrom = new Float64Array(BPM_BINS);
    let sumC = 0;
    for (let b = 0; b < BPM_BINS; b += 1) {
      const v = Math.sqrt(pPos[b] * pChr[b]);
      pChrom[b] = v;
      sumC += v;
    }
    if (sumC > 1e-12) {
      for (let b = 0; b < BPM_BINS; b += 1) pChrom[b] /= sumC;
    }

    // Mistura o espectro do arterialPressureTrace do SmartSpectra quando disponível na janela
    const pComb = Float64Array.from(pChrom);
    if (ssBp) {
      let vc = 0;
      for (let k = 0; k < winLen; k += 1) vc += ssValid[i0 + k];
      if (vc >= winLen * 0.8) {
        const pSs = windowBpmSpectrum(ssBp, i0, winLen, fps, hann);
        for (let b = 0; b < BPM_BINS; b += 1) {
          pComb[b] = 0.78 * pChrom[b] + 0.22 * pSs[b];
        }
      }
    }

    // Atenuação de sub-harmónico f/2: se há forte energia cardíaca em 2f (104-188 bpm),
    // reduz o peso do sub-harmónico f (<= 94 bpm) para evitar travamento em metade do pulso.
    for (let b = 0; b < BPM_BINS; b += 1) {
      const bpm = MIN_BPM + b;
      if (bpm <= 94) {
        const idx2 = 2 * bpm - MIN_BPM;
        if (idx2 >= 0 && idx2 < BPM_BINS) {
          const e2 = localMaxAround(pChrom, idx2, 3);
          if (e2 > 0.35 * pChrom[b]) {
            pComb[b] *= 0.42;
          }
        }
      }
    }

    // Âncora única por janela a partir das leituras confiáveis do SmartSpectra (média ponderada,
    // sem multiplicar em cadeia). O timestamp emitido pelo SmartSpectra marca o fim da sua janela
    // deslizante (~10 s), logo o centro temporal da estimativa fica ~5 s antes de sp.t.
    const tCenterAbs = range.startSec + (i0 + winLen / 2) / fps;
    if (Array.isArray(ssPulsePoints) && ssPulsePoints.length) {
      let wSum = 0;
      let pSum = 0;
      let maxConf = 0;
      for (const sp of ssPulsePoints) {
        if (!sp || !sp.reliable) continue;
        const conf = typeof sp.confidence === 'number' ? sp.confidence : 0;
        if (conf < 65) continue;
        const spCenter = Math.max(0, sp.t - 5.0);
        if (Math.abs(spCenter - tCenterAbs) > 3.0) continue;
        const pVal = sp.pulse;
        if (pVal < MIN_BPM || pVal > MAX_BPM) continue;
        const w = (conf - 55) / 45;
        wSum += w;
        pSum += pVal * w;
        if (conf > maxConf) maxConf = conf;
      }
      if (wSum > 0) {
        const anchorBpm = pSum / wSum;
        // Se o SmartSpectra relata <= 95 bpm mas pChrom mostra energia cardíaca forte na
        // banda pós-esforço (1.55x..2.35x, >= 105 bpm), é travamento sub-harmónico (f/2).
        let isSubharmonic = false;
        if (anchorBpm <= 95) {
          const idx1 = Math.round(anchorBpm) - MIN_BPM;
          const e1 = localMaxAround(pChrom, idx1, 4);
          const hiLo = Math.max(105 - MIN_BPM, Math.round(1.55 * anchorBpm) - MIN_BPM);
          const hiHi = Math.min(BPM_BINS - 1, Math.round(2.35 * anchorBpm) - MIN_BPM);
          let eHigh = 0;
          for (let k = hiLo; k <= hiHi; k += 1) {
            if (pChrom[k] > eHigh) eHigh = pChrom[k];
          }
          if (eHigh > 0.28 * Math.max(e1, 1e-9)) isSubharmonic = true;
        }
        if (!isSubharmonic) {
          const weight = 1.8 * Math.min(1, Math.max(0, (maxConf - 55) / 45));
          for (let b = 0; b < BPM_BINS; b += 1) {
            const d = (MIN_BPM + b) - anchorBpm;
            pComb[b] *= 1 + weight * Math.exp(-0.5 * (d / 4.5) * (d / 4.5));
          }
        }
      }
    }

    // Normaliza espectro final da janela
    let sumF = 0;
    for (let b = 0; b < BPM_BINS; b += 1) sumF += pComb[b];
    if (sumF > 1e-12) {
      for (let b = 0; b < BPM_BINS; b += 1) pComb[b] /= sumF;
    }

    specs.push(pComb);
    centers.push(tCenterAbs);
  }

  const T = specs.length;
  if (T < 5) return { ok: false, reason: 'too-short', samples: [] };

  // Programação dinâmica (Viterbi) simétrica: permite quedas suaves de recuperação
  // e também mantém leituras planas honestas (zero viés artificial de queda).
  const dp = Array.from({ length: T }, () => new Float64Array(BPM_BINS).fill(-1e18));
  const prev = Array.from({ length: T }, () => new Int16Array(BPM_BINS));

  for (let b = 0; b < BPM_BINS; b += 1) {
    dp[0][b] = Math.log(specs[0][b] + 1e-9);
  }

  const maxStep = 5; // até +-5 bpm por segundo
  for (let t = 1; t < T; t += 1) {
    const prevDp = dp[t - 1];
    const curDp = dp[t];
    const curPrev = prev[t];
    const curSpec = specs[t];
    for (let b = 0; b < BPM_BINS; b += 1) {
      const lo = Math.max(0, b - maxStep);
      const hi = Math.min(BPM_BINS - 1, b + maxStep);
      let bestScore = -1e18;
      let bestK = b;
      for (let k = lo; k <= hi; k += 1) {
        const d = k - b;
        const sc = prevDp[k] - 0.12 * d * d;
        if (sc > bestScore) {
          bestScore = sc;
          bestK = k;
        }
      }
      curDp[b] = bestScore + Math.log(curSpec[b] + 1e-9);
      curPrev[b] = bestK;
    }
  }

  // Backtracking
  const path = new Int16Array(T);
  let lastBest = 0;
  let lastScore = -1e18;
  for (let b = 0; b < BPM_BINS; b += 1) {
    if (dp[T - 1][b] > lastScore) {
      lastScore = dp[T - 1][b];
      lastBest = b;
    }
  }
  path[T - 1] = lastBest;
  for (let t = T - 2; t >= 0; t -= 1) {
    path[t] = prev[t + 1][path[t + 1]];
  }

  // Confiança espectral média ao longo da trilha (fração da energia em +-4 bpm do pico escolhido)
  let confSum = 0;
  const samples = [];
  for (let t = 0; t < T; t += 1) {
    const bin = path[t];
    let localE = 0;
    for (let k = Math.max(0, bin - 4); k <= Math.min(BPM_BINS - 1, bin + 4); k += 1) {
      localE += specs[t][k];
    }
    confSum += localE;
    samples.push({
      t: Number((centers[t] - centers[0]).toFixed(1)),
      pulse: MIN_BPM + bin,
      reliable: true,
      ridgeConf: Number(localE.toFixed(3)),
    });
  }
  const meanRidgeConf = confSum / T;

  // Verificação fisiológica: numa recuperação estacionária, um salto ascendente
  // contínuo (> 18 bpm acima do início) indica que os primeiros segundos travaram
  // num sub-harmónico ou artefato de luz/suor.
  const startMedian = samples.slice(0, Math.min(3, samples.length))
    .map((s) => s.pulse)
    .sort((a, b) => a - b)[Math.min(1, Math.floor(Math.min(3, samples.length) / 2))];
  let maxLateRise = 0;
  for (let i = Math.floor(T * 0.25); i < T; i += 1) {
    const rise = samples[i].pulse - startMedian;
    if (rise > maxLateRise) maxLateRise = rise;
  }

  const ok = meanRidgeConf >= 0.20 && maxLateRise <= 18;
  const reason = meanRidgeConf < 0.20
    ? 'low-snr'
    : (maxLateRise > 18 ? 'non-physiological-rise' : 'ok');

  return {
    ok,
    reason,
    meanRidgeConf: Number(meanRidgeConf.toFixed(3)),
    maxLateRise,
    trimmedStartSec: range.startSec,
    trimmedEndSec: range.endSec,
    samples,
  };
}

module.exports = {
  extractFrameStats,
  findStationaryRange,
  computePOS,
  computeCHROM,
  bandpassZeroPhase,
  fuseRecoveryPulse,
};
