// Utilitários puros para frequência respiratória do SDK SmartSpectra (ou simulação).
// Zero dependências externas: funciona em Node (CLI) e no bundle do browser.
// Nunca inventa ou estima valores: sem amostras confiáveis suficientes, devolve null.

function round1(n) {
  return Math.round(Number(n) * 10) / 10;
}

function medianFloat(nums) {
  if (!Array.isArray(nums) || !nums.length) return 0;
  const sorted = nums.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Valida se um ponto `m.breathing.rate` do SDK SmartSpectra é confiável.
 * @param {object} p
 * @returns {boolean}
 */
function isReliableBreathingPoint(p) {
  if (!p || !Number.isFinite(p.value) || p.value < 4 || p.value > 60) {
    return false;
  }
  const conf = typeof p.confidence === 'number' ? p.confidence : 0;
  return Boolean(p.stable) || conf >= 45;
}

/**
 * Resume pico, valor aos 60 s e queda da frequência respiratória.
 * @param {Array<{t: number, rate: number, phase?: string}>} samples
 * @param {{mode?: 'live'|'upload', minSpanSec?: number}} [opts]
 * @returns {{peak: number, end: number, drop: number, sampleCount: number, spanSec: number}|null}
 */
function summarizeBreathing(samples, opts = {}) {
  if (!Array.isArray(samples) || samples.length < 2) return null;

  const valid = samples
    .filter((s) => s && Number.isFinite(s.t) && Number.isFinite(s.rate) && s.rate >= 4 && s.rate <= 60)
    .slice()
    .sort((a, b) => a.t - b.t);

  if (valid.length < 2) return null;

  const first = valid[0];
  const last = valid[valid.length - 1];
  const spanSec = last.t - first.t;
  const minSpanSec = typeof opts.minSpanSec === 'number' ? opts.minSpanSec : 10;
  if (spanSec < minSpanSec) return null;

  let peakPool;
  let endPool;

  if (opts.mode === 'live') {
    const recSamples = valid.filter((s) => s.phase === 'recovery');
    if (recSamples.length < 1) return null;

    const exSamples = valid.filter((s) => s.phase === 'exercise');
    const recStartT = recSamples[0].t;
    const lastExPool = exSamples.length
      ? exSamples.filter((s) => s.t >= exSamples[exSamples.length - 1].t - 30)
      : [];
    const earlyRecPool = recSamples.filter((s) => s.t <= recStartT + 30);
    const combinedPeak = lastExPool.concat(earlyRecPool);

    peakPool = combinedPeak.length
      ? combinedPeak
      : valid.slice(0, Math.max(1, Math.ceil(valid.length * 0.6)));
    endPool = recSamples.slice(-Math.min(3, recSamples.length));
  } else {
    peakPool = valid.slice(0, Math.max(1, Math.ceil(valid.length * 0.6)));
    endPool = valid.slice(-Math.min(3, valid.length));
  }

  if (!peakPool.length || !endPool.length) return null;

  const peak = round1(Math.max.apply(null, peakPool.map((s) => s.rate)));
  const end = round1(medianFloat(endPool.map((s) => s.rate)));
  const drop = round1(peak - end);

  return {
    peak,
    end,
    drop,
    sampleCount: valid.length,
    spanSec: Math.round(spanSec),
  };
}

module.exports = { isReliableBreathingPoint, summarizeBreathing, round1 };
