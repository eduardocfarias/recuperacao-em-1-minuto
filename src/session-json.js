// Validação, normalização e criação do JSON de sessão do HR60Play.
// Zero dependências externas: funciona em Node (smoke tests) e no bundle do renderer.
// Campos ausentes permanecem estritamente como `null`, nunca fabricados.

const VALID_ACTIVITIES = Object.freeze(['remo', 'esteira', 'bike', 'outra']);
const VALID_SYMPTOMS = Object.freeze([
  'cansaco',
  'falta_de_ar',
  'tontura',
  'dor_no_peito',
  'palpitacao',
  'nenhum',
]);
const RED_FLAG_SYMPTOMS = Object.freeze([
  'dor_no_peito',
  'falta_de_ar',
  'tontura',
  'palpitacao',
]);

const SYMPTOM_ALIASES = {
  cansaco: 'cansaco',
  'cansaço': 'cansaco',
  fatigue: 'cansaco',
  falta_de_ar: 'falta_de_ar',
  'falta de ar': 'falta_de_ar',
  'shortness of breath': 'falta_de_ar',
  tontura: 'tontura',
  dizziness: 'tontura',
  dor_no_peito: 'dor_no_peito',
  'dor no peito': 'dor_no_peito',
  'chest pain': 'dor_no_peito',
  palpitacao: 'palpitacao',
  'palpitação': 'palpitacao',
  'palpitacoes': 'palpitacao',
  'palpitações': 'palpitacao',
  palpitations: 'palpitacao',
  nenhum: 'nenhum',
  none: 'nenhum',
};

function finiteOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function nonEmptyStringOrNull(v, maxLen = 300) {
  if (typeof v !== 'string') return null;
  const trimmed = v.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function validIsoOrNull(v) {
  if (typeof v !== 'string' || !v.trim()) return null;
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? v.trim() : null;
}

/**
 * Normaliza um sintoma (canónico ou com acento) para a chave interna.
 * @param {string} s
 * @returns {string|null}
 */
function normalizeSymptom(s) {
  if (typeof s !== 'string') return null;
  const key = s.trim().toLowerCase().replace(/\s+/g, ' ');
  return SYMPTOM_ALIASES[key] || null;
}

/**
 * Indica se há sintomas de alerta médico (procurar avaliação e não repetir sem liberação).
 * @param {string[]} symptoms
 * @returns {boolean}
 */
function hasRedFlagSymptoms(symptoms) {
  if (!Array.isArray(symptoms)) return false;
  return symptoms.some((s) => RED_FLAG_SYMPTOMS.includes(normalizeSymptom(s)));
}

function normalizeSymptomsArray(arr) {
  if (!Array.isArray(arr)) return [];
  const set = new Set();
  for (const item of arr) {
    const norm = normalizeSymptom(item);
    if (norm) set.add(norm);
  }
  if (set.size > 1 && set.has('nenhum')) {
    set.delete('nenhum');
  }
  return Array.from(set);
}

/**
 * Faz parse e valida o JSON exportado pelo HR60Play sem fabricar campos ausentes.
 * @param {string|object} input
 * @returns {{ok: true, session: object} | {ok: false, errorCode: string}}
 */
function parseSessionJson(input) {
  let obj = input;
  if (typeof input === 'string') {
    try {
      obj = JSON.parse(input);
    } catch (e) {
      return { ok: false, errorCode: 'invalid-json' };
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errorCode: 'invalid-json' };
  }
  if (obj.app !== 'HR60Play' || obj.version !== 1) {
    return { ok: false, errorCode: 'invalid-schema' };
  }

  const activityRaw = typeof obj.activity === 'string' ? obj.activity.trim().toLowerCase() : '';
  const activity = VALID_ACTIVITIES.includes(activityRaw) ? activityRaw : null;

  const startedAt = validIsoOrNull(obj.startedAt);
  const endedAt = validIsoOrNull(obj.endedAt);
  let durationSec = null;
  if (startedAt && endedAt) {
    const diff = Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 1000);
    if (Number.isFinite(diff) && diff >= 0) durationSec = diff;
  }

  const g = obj.gps && typeof obj.gps === 'object' ? obj.gps : {};
  const gps = {
    distanceKm: finiteOrNull(g.distanceKm),
    avgSpeedKmh: finiteOrNull(g.avgSpeedKmh),
    maxAltitudeM: finiteOrNull(g.maxAltitudeM),
  };

  const w = obj.weather && typeof obj.weather === 'object' ? obj.weather : {};
  const srcRaw = typeof w.source === 'string' ? w.source.trim().toLowerCase() : '';
  const weather = {
    temperatureC: finiteOrNull(w.temperatureC),
    humidityPct: finiteOrNull(w.humidityPct),
    source: (srcRaw === 'open-meteo' || srcRaw === 'manual') ? srcRaw : null,
  };

  const rpeNum = finiteOrNull(obj.rpe);
  const rpe = rpeNum !== null && rpeNum >= 0 && rpeNum <= 10 ? Math.round(rpeNum) : null;

  const feeling = nonEmptyStringOrNull(obj.feeling, 300);
  const symptoms = normalizeSymptomsArray(obj.symptoms);
  const videoFile = nonEmptyStringOrNull(obj.videoFile, 260);

  const session = {
    app: 'HR60Play',
    version: 1,
    activity,
    startedAt,
    endedAt,
    durationSec,
    gps,
    weather,
    rpe,
    feeling,
    symptoms,
    videoFile,
  };

  if (obj.motion && typeof obj.motion === 'object') {
    session.motion = {
      detected: typeof obj.motion.detected === 'boolean' ? obj.motion.detected : null,
      sampleCount: finiteOrNull(obj.motion.sampleCount),
    };
  }

  return { ok: true, session };
}

/**
 * Constrói um objeto JSON compatível com a especificação do HR60Play.
 * Campos ausentes ficam estritamente como `null`.
 * @param {object} data
 * @returns {object}
 */
function buildSessionJson(data = {}) {
  const activityRaw = typeof data.activity === 'string' ? data.activity.trim().toLowerCase() : '';
  const g = data.gps && typeof data.gps === 'object' ? data.gps : {};
  const w = data.weather && typeof data.weather === 'object' ? data.weather : {};
  const temp = finiteOrNull(w.temperatureC);
  const hum = finiteOrNull(w.humidityPct);
  const srcRaw = typeof w.source === 'string' ? w.source.trim().toLowerCase() : '';
  const rpeNum = finiteOrNull(data.rpe);

  return {
    app: 'HR60Play',
    version: 1,
    activity: VALID_ACTIVITIES.includes(activityRaw) ? activityRaw : null,
    startedAt: validIsoOrNull(data.startedAt),
    endedAt: validIsoOrNull(data.endedAt),
    gps: {
      distanceKm: finiteOrNull(g.distanceKm),
      avgSpeedKmh: finiteOrNull(g.avgSpeedKmh),
      maxAltitudeM: finiteOrNull(g.maxAltitudeM),
    },
    weather: {
      temperatureC: temp,
      humidityPct: hum,
      source: (temp !== null || hum !== null) && (srcRaw === 'open-meteo' || srcRaw === 'manual')
        ? srcRaw
        : null,
    },
    rpe: rpeNum !== null && rpeNum >= 0 && rpeNum <= 10 ? Math.round(rpeNum) : null,
    feeling: nonEmptyStringOrNull(data.feeling, 300),
    symptoms: normalizeSymptomsArray(data.symptoms),
    videoFile: nonEmptyStringOrNull(data.videoFile, 260),
  };
}

module.exports = {
  VALID_ACTIVITIES,
  VALID_SYMPTOMS,
  RED_FLAG_SYMPTOMS,
  normalizeSymptom,
  hasRedFlagSymptoms,
  parseSessionJson,
  buildSessionJson,
};
