// Sincronização em nuvem (Firebase Auth + Firestore + Storage) para o HR60 desktop.
// Usa fetch nativo do Node 20 contra as APIs REST oficiais do Firebase (sem dependências
// extras no npm e sem expor chaves no repositório: lê a config pública do Hosting).
const fs = require('fs');
const path = require('path');
const { execFile, fork } = require('child_process');
const { dropPercent } = require('./profiles');
const { parseSessionJson } = require('./session-json');

const DEFAULT_CONFIG_URL = 'https://hr60play.web.app/__/firebase/init.json';
const DEFAULT_POLL_MS = 5 * 60 * 1000;

function formatSessionId(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(Math.max(0, Math.trunc(n))).padStart(2, '0');
  return (
    d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    '_' + pad(d.getHours()) + '-' + pad(d.getMinutes()) + '-' + pad(d.getSeconds())
  );
}

function toFirestoreValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return { nullValue: null };
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) {
    return { arrayValue: { values: v.map(toFirestoreValue) } };
  }
  if (typeof v === 'object') {
    return { mapValue: { fields: toFirestoreFields(v) } };
  }
  return { stringValue: String(v) };
}

function toFirestoreFields(obj) {
  const fields = {};
  if (!obj || typeof obj !== 'object') return fields;
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    fields[k] = toFirestoreValue(v);
  }
  return fields;
}

function fromFirestoreValue(fv) {
  if (!fv || typeof fv !== 'object') return null;
  if ('nullValue' in fv) return null;
  if ('booleanValue' in fv) return Boolean(fv.booleanValue);
  if ('integerValue' in fv) return Number(fv.integerValue);
  if ('doubleValue' in fv) return Number(fv.doubleValue);
  if ('stringValue' in fv) return fv.stringValue;
  if ('timestampValue' in fv) return fv.timestampValue;
  if ('arrayValue' in fv) {
    const vals = fv.arrayValue && Array.isArray(fv.arrayValue.values) ? fv.arrayValue.values : [];
    return vals.map(fromFirestoreValue);
  }
  if ('mapValue' in fv) {
    const fields = fv.mapValue && fv.mapValue.fields ? fv.mapValue.fields : {};
    const out = {};
    for (const [k, val] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(val);
    }
    return out;
  }
  return null;
}

function fromFirestoreDoc(doc) {
  if (!doc || typeof doc !== 'object' || !doc.fields) return null;
  const out = {};
  for (const [k, fv] of Object.entries(doc.fields)) {
    out[k] = fromFirestoreValue(fv);
  }
  if (typeof doc.name === 'string') {
    const parts = doc.name.split('/');
    out.id = parts[parts.length - 1];
  }
  return out;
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
  return jumps / (list.length - 1) <= 0.25;
}

function evaluatePulseSamples(samples) {
  if (!Array.isArray(samples) || samples.length < 5) {
    return { ok: false, reason: 'no-signal' };
  }
  if (!isSignalConsistent(samples)) {
    return { ok: false, reason: 'unstable' };
  }
  const hrs = samples.map((s) => s.pulse);
  const peakWindow = hrs.slice(0, Math.max(5, Math.ceil(hrs.length * 0.6)));
  const peak = Math.max.apply(null, peakWindow);
  const end = medianOf(hrs.slice(-3));
  const drop = peak - end;
  if (end < 45 || drop > 65 || (peak > 0 && drop / peak > 0.48)) {
    return { ok: false, reason: 'unstable' };
  }
  const dropPct = Math.round(dropPercent(peak, end) * 10) / 10;
  return { ok: true, peak, end, drop, dropPct };
}

function buildResultSummaryText(r = {}) {
  const dropSign = (r.drop || 0) >= 0 ? '−' : '+';
  const pctStr = Number.isFinite(r.dropPct) ? String(r.dropPct).replace('.', ',') : '0,0';
  let brText = 'Respiração: não medido.';
  if (r.breathing && Number.isFinite(r.breathing.peak) && Number.isFinite(r.breathing.end)) {
    const bSign = r.breathing.drop >= 0 ? '−' : '+';
    brText =
      'Respiração: pico ' + String(r.breathing.peak).replace('.', ',') + ' resp/min → ' +
      String(r.breathing.end).replace('.', ',') + ' resp/min aos 60 s (' +
      bSign + String(Math.abs(r.breathing.drop)).replace('.', ',') + ' resp/min).';
  }
  const extra = [];
  if (r.rpe !== null && r.rpe !== undefined) extra.push('RPE ' + r.rpe + '/10');
  if (r.temperatureC !== null && r.temperatureC !== undefined) extra.push(String(r.temperatureC).replace('.', ',') + ' °C');
  if (r.humidityPct !== null && r.humidityPct !== undefined) extra.push(Math.round(r.humidityPct) + '% umidade');
  const ctxLine = extra.length ? ' Contexto: ' + extra.join(', ') + '.' : '';
  return (
    'Pulso máximo ' + r.peak + ' bpm → ' + r.end + ' bpm aos 60 s (' +
    dropSign + Math.abs(r.drop || 0) + ' bpm / ' + dropSign + pctStr + '%). ' +
    brText + ctxLine +
    ' Informação educativa (não é diagnóstico; interprete com seu cardiologista).'
  );
}

function formatFailureReason(reason, diagnostics) {
  if (diagnostics && diagnostics.reason === 'sdk-validation-failed') {
    return 'Não foi possível confirmar o rosto ou estabilidade no vídeo. Verifique iluminação frontal e enquadramento.';
  }
  if (reason === 'unstable' || (diagnostics && (diagnostics.reason === 'low-snr' || diagnostics.reason === 'non-physiological-rise'))) {
    return 'Leitura instável neste vídeo (movimento, reflexo ou baixa relação sinal-ruído). Nenhum número estimado foi exibido.';
  }
  return 'Não foi possível medir o pulso neste vídeo (sinal insuficiente). Verifique luz frontal e mantenha o rosto parado por 60 s.';
}

class FirebaseCloudSync {
  constructor(opts = {}) {
    this.userDataDir = opts.userDataDir || process.cwd();
    this.analyzeScriptPath = opts.analyzeScriptPath || '';
    this.getApiKey = opts.getApiKey || (() => '');
    this.isDemoMode = opts.isDemoMode || (() => true);
    this.encryptSecret = opts.encryptSecret || ((s) => s);
    this.decryptSecret = opts.decryptSecret || ((s) => s);
    this.onEvent = opts.onEvent || (() => {});
    this.configUrl = opts.configUrl || DEFAULT_CONFIG_URL;

    this.sessionFile = path.join(this.userDataDir, 'hr60-cloud-session.json');
    this.treinosDir = path.join(this.userDataDir, 'treinos');

    this.config = null;
    this.auth = null; // { email, uid, refreshToken, idToken, expiresAtMs }
    this.busy = false;
    this.autoSync = true;
    this.pollTimer = null;
    this.recentItems = [];
    this.lastError = null;
    this.syncState = 'idle'; // 'idle' | 'checking' | 'downloading' | 'analyzing'
  }

  emit(ev) {
    try { this.onEvent(ev); } catch (_) {}
  }

  getStatusSnapshot() {
    return {
      signedIn: Boolean(this.auth && this.auth.uid),
      email: this.auth ? this.auth.email : null,
      uid: this.auth ? this.auth.uid : null,
      busy: this.busy,
      autoSync: this.autoSync,
      polling: Boolean(this.pollTimer),
      pollIntervalMin: Math.round(DEFAULT_POLL_MS / 60000),
      syncState: this.syncState,
      items: this.recentItems,
      configReady: Boolean(this.config),
      lastError: this.lastError,
    };
  }

  async loadConfig() {
    if (this.config) return this.config;
    const envKey = (process.env.FIREBASE_WEB_API_KEY || '').trim();
    const envProject = (process.env.FIREBASE_PROJECT_ID || '').trim();
    const envBucket = (process.env.FIREBASE_STORAGE_BUCKET || '').trim();
    if (envKey && envProject && envBucket) {
      this.config = { apiKey: envKey, projectId: envProject, storageBucket: envBucket };
      return this.config;
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    try {
      const resp = await fetch(this.configUrl, { signal: ctrl.signal });
      if (!resp.ok) throw new Error('Falha ao obter configuração Firebase (' + resp.status + ')');
      const data = await resp.json();
      if (!data || !data.apiKey || !data.projectId || !data.storageBucket) {
        throw new Error('Configuração Firebase incompleta (verifique o Web App no Console).');
      }
      this.config = {
        apiKey: data.apiKey,
        projectId: data.projectId,
        storageBucket: data.storageBucket,
        authDomain: data.authDomain || '',
      };
      return this.config;
    } finally {
      clearTimeout(timer);
    }
  }

  saveSessionToDisk() {
    if (!this.auth || !this.auth.refreshToken) return;
    try {
      fs.mkdirSync(this.userDataDir, { recursive: true });
      const payload = {
        email: this.auth.email,
        uid: this.auth.uid,
        autoSync: this.autoSync,
        encryptedToken: this.encryptSecret(this.auth.refreshToken),
      };
      fs.writeFileSync(this.sessionFile, JSON.stringify(payload), 'utf8');
    } catch (_) {}
  }

  clearSessionFromDisk() {
    try {
      if (fs.existsSync(this.sessionFile)) fs.unlinkSync(this.sessionFile);
    } catch (_) {}
  }

  async authWithPassword(endpoint, email, password) {
    const cfg = await this.loadConfig();
    const url = 'https://identitytoolkit.googleapis.com/v1/accounts:' + endpoint + '?key=' + encodeURIComponent(cfg.apiKey);
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: String(email || '').trim(), password: String(password || ''), returnSecureToken: true }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      const code = data && data.error && data.error.message ? data.error.message : 'AUTH_ERROR';
      throw new Error(code);
    }
    this.auth = {
      email: data.email,
      uid: data.localId,
      refreshToken: data.refreshToken,
      idToken: data.idToken,
      expiresAtMs: Date.now() + (Number(data.expiresIn || 3600) * 1000),
    };
    this.lastError = null;
    this.saveSessionToDisk();
    this.emit({ type: 'auth', ...this.getStatusSnapshot() });
    if (this.autoSync) this.startPolling();
    this.checkNow().catch(() => {});
    return this.getStatusSnapshot();
  }

  signIn(email, password) {
    return this.authWithPassword('signInWithPassword', email, password);
  }

  signUp(email, password) {
    return this.authWithPassword('signUp', email, password);
  }

  signOut() {
    this.stopPolling();
    this.auth = null;
    this.recentItems = [];
    this.lastError = null;
    this.syncState = 'idle';
    this.clearSessionFromDisk();
    this.emit({ type: 'auth', ...this.getStatusSnapshot() });
    return this.getStatusSnapshot();
  }

  async refreshIdToken() {
    if (!this.auth || !this.auth.refreshToken) throw new Error('Sessão não autenticada.');
    const cfg = await this.loadConfig();
    const url = 'https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(cfg.apiKey);
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: this.auth.refreshToken,
    });
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const data = await resp.json();
    if (!resp.ok || !data.id_token) {
      throw new Error((data && data.error && data.error.message) || 'TOKEN_REFRESH_FAILED');
    }
    this.auth.idToken = data.id_token;
    this.auth.refreshToken = data.refresh_token || this.auth.refreshToken;
    this.auth.uid = data.user_id || this.auth.uid;
    this.auth.expiresAtMs = Date.now() + (Number(data.expires_in || 3600) * 1000);
    this.saveSessionToDisk();
    return this.auth.idToken;
  }

  async ensureValidToken() {
    if (!this.auth) throw new Error('Não autenticado.');
    if (!this.auth.idToken || Date.now() >= (this.auth.expiresAtMs - 60_000)) {
      return await this.refreshIdToken();
    }
    return this.auth.idToken;
  }

  async restoreSession() {
    if (!fs.existsSync(this.sessionFile)) return false;
    try {
      const raw = JSON.parse(fs.readFileSync(this.sessionFile, 'utf8'));
      if (typeof raw.autoSync === 'boolean') this.autoSync = raw.autoSync;
      const refreshToken = this.decryptSecret(raw.encryptedToken);
      if (!refreshToken || !raw.uid) return false;
      this.auth = {
        email: raw.email || '',
        uid: raw.uid,
        refreshToken,
        idToken: null,
        expiresAtMs: 0,
      };
      await this.refreshIdToken();
      this.emit({ type: 'auth', ...this.getStatusSnapshot() });
      if (this.autoSync) this.startPolling();
      this.checkNow().catch(() => {});
      return true;
    } catch (e) {
      this.lastError = e && e.message ? e.message : String(e);
      return false;
    }
  }

  async queryTreinos({ onlyUploaded = false } = {}) {
    const cfg = await this.loadConfig();
    const token = await this.ensureValidToken();
    const url = 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(cfg.projectId) + '/databases/(default)/documents:runQuery';

    const filters = [
      {
        fieldFilter: {
          field: { fieldPath: 'ownerUid' },
          op: 'EQUAL',
          value: { stringValue: this.auth.uid },
        },
      },
    ];
    if (onlyUploaded) {
      filters.push({
        fieldFilter: {
          field: { fieldPath: 'status' },
          op: 'EQUAL',
          value: { stringValue: 'uploaded' },
        },
      });
    }

    const where = filters.length === 1
      ? filters[0]
      : { compositeFilter: { op: 'AND', filters } };

    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token,
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'treinos' }],
          where,
          limit: 30,
        },
      }),
    });
    const rows = await resp.json();
    if (!resp.ok) {
      const msg = rows && rows.error && rows.error.message ? rows.error.message : ('HTTP ' + resp.status);
      throw new Error(msg);
    }
    if (!Array.isArray(rows)) return [];
    const items = rows
      .filter((r) => r && r.document)
      .map((r) => fromFirestoreDoc(r.document))
      .filter(Boolean);
    items.sort((a, b) => String(b.createdAt || b.id || '').localeCompare(String(a.createdAt || a.id || '')));
    return items;
  }

  async patchTreino(sessionId, fieldsObj) {
    const cfg = await this.loadConfig();
    const token = await this.ensureValidToken();
    const keys = Object.keys(fieldsObj);
    const mask = keys.map((k) => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
    const url =
      'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(cfg.projectId) +
      '/databases/(default)/documents/treinos/' + encodeURIComponent(sessionId) + '?' + mask;
    const resp = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token,
      },
      body: JSON.stringify({ fields: toFirestoreFields(fieldsObj) }),
    });
    if (!resp.ok) {
      let msg = 'HTTP ' + resp.status;
      try {
        const err = await resp.json();
        if (err && err.error && err.error.message) msg = err.error.message;
      } catch (_) {}
      throw new Error('Firestore update falhou: ' + msg);
    }
    return await resp.json();
  }

  async downloadStorageObject(storagePath, destPath) {
    const cfg = await this.loadConfig();
    const token = await this.ensureValidToken();
    const url =
      'https://firebasestorage.googleapis.com/v0/b/' + encodeURIComponent(cfg.storageBucket) +
      '/o/' + encodeURIComponent(storagePath) + '?alt=media';
    const resp = await fetch(url, {
      headers: { Authorization: 'Bearer ' + token },
    });
    if (!resp.ok) {
      throw new Error('Download falhou (' + storagePath + ', HTTP ' + resp.status + ')');
    }
    const buf = Buffer.from(await resp.arrayBuffer());
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, buf);
    return destPath;
  }

  probeDurationSec(videoPath) {
    return new Promise((resolve, reject) => {
      execFile('ffprobe', [
        '-v', 'error',
        '-show_entries', 'format=duration',
        '-of', 'default=noprint_wrappers=1:nokey=1',
        videoPath,
      ], { windowsHide: true }, (err, stdout) => {
        if (err) return reject(err);
        const dur = Number(String(stdout || '').trim());
        if (!Number.isFinite(dur) || dur <= 0) return reject(new Error('Duração inválida do vídeo.'));
        resolve(dur);
      });
    });
  }

  runAnalysis(videoPath, durationSec) {
    return new Promise((resolve) => {
      const apiKey = (this.getApiKey() || '').trim();
      const child = fork(
        this.analyzeScriptPath,
        [videoPath, '0', String(durationSec)],
        {
          env: { ...process.env, SMARTSPECTRA_API_KEY: apiKey },
          stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
        },
      );
      let settled = false;
      child.on('message', (msg) => {
        if (!msg) return;
        if (msg.type === 'fallback' && !settled) {
          settled = true;
          resolve({ ok: false, reason: msg.reason || 'ffmpeg-unavailable', samples: [] });
        } else if (msg.type === 'error' && !settled) {
          settled = true;
          resolve({ ok: false, reason: 'sdk-error', error: msg.message, samples: [] });
        } else if (msg.type === 'done' && !settled) {
          settled = true;
          resolve({
            ok: true,
            samples: msg.samples || [],
            breathing: msg.breathing || null,
            diagnostics: msg.diagnostics || null,
          });
        }
      });
      child.on('exit', (code) => {
        if (!settled) {
          settled = true;
          resolve({ ok: false, reason: 'exit-' + code, samples: [] });
        }
      });
    });
  }

  async processOneTreino(treino) {
    const sessionId = treino.id || treino.sessionId;
    if (!sessionId || !treino.videoPath) return;

    const localFolder = path.join(this.treinosDir, sessionId);
    const videoExt = treino.videoPath.endsWith('.webm') ? '.webm' : '.mp4';
    const localVideo = path.join(localFolder, 'video' + videoExt);
    const localJson = path.join(localFolder, 'session.json');

    try {
      this.syncState = 'downloading';
      this.emit({ type: 'sync-state', syncState: this.syncState, sessionId });

      await this.downloadStorageObject(treino.videoPath, localVideo);
      let sessionObj = null;
      if (treino.sessionPath) {
        await this.downloadStorageObject(treino.sessionPath, localJson);
        const parsed = parseSessionJson(fs.readFileSync(localJson, 'utf8'));
        if (parsed.ok) sessionObj = parsed.session;
      }

      await this.patchTreino(sessionId, {
        status: 'processing',
        updatedAt: new Date().toISOString(),
        errorReason: null,
      });

      if (this.isDemoMode() || !(this.getApiKey() || '').trim()) {
        const msg = 'HR60 desktop em modo SIMULAÇÃO ou sem chave SMARTSPECTRA_API_KEY no .env — resultados simulados não são enviados.';
        await this.patchTreino(sessionId, {
          status: 'failed',
          updatedAt: new Date().toISOString(),
          errorReason: msg,
        });
        this.emit({ type: 'treino-failed', sessionId, errorReason: msg });
        return;
      }

      let durationSec = 62;
      try {
        durationSec = await this.probeDurationSec(localVideo);
      } catch (e) {
        const msg = 'Não foi possível ler o vídeo com ffprobe (' + (e.message || 'erro') + ').';
        await this.patchTreino(sessionId, {
          status: 'failed',
          updatedAt: new Date().toISOString(),
          errorReason: msg,
        });
        this.emit({ type: 'treino-failed', sessionId, errorReason: msg });
        return;
      }

      if (durationSec + 0.5 < 58) {
        const msg = 'Vídeo tem apenas ' + Math.round(durationSec) + ' s; são necessários ~60 s de recuperação.';
        await this.patchTreino(sessionId, {
          status: 'failed',
          updatedAt: new Date().toISOString(),
          errorReason: msg,
        });
        this.emit({ type: 'treino-failed', sessionId, errorReason: msg });
        return;
      }

      this.syncState = 'analyzing';
      this.emit({ type: 'sync-state', syncState: this.syncState, sessionId });

      const analysis = await this.runAnalysis(localVideo, durationSec);
      const pulseEval = evaluatePulseSamples(analysis.samples);
      if (!analysis.ok || !pulseEval.ok) {
        const reasonText = analysis.error
          ? 'Erro do SDK SmartSpectra: ' + analysis.error
          : formatFailureReason(pulseEval.reason, analysis.diagnostics);
        await this.patchTreino(sessionId, {
          status: 'failed',
          updatedAt: new Date().toISOString(),
          errorReason: reasonText,
        });
        this.emit({ type: 'treino-failed', sessionId, errorReason: reasonText });
        return;
      }

      const analyzedAt = new Date().toISOString();
      const weatherSrc = (sessionObj && sessionObj.weather) || treino.weather || {};
      const rpeVal = sessionObj && sessionObj.rpe !== undefined ? sessionObj.rpe : (treino.rpe ?? null);
      const resultPayload = {
        peak: pulseEval.peak,
        end: pulseEval.end,
        drop: pulseEval.drop,
        dropPct: pulseEval.dropPct,
        breathing: analysis.breathing || null,
        rpe: rpeVal,
        temperatureC: weatherSrc.temperatureC ?? null,
        humidityPct: weatherSrc.humidityPct ?? null,
        analyzedAt,
      };
      resultPayload.summaryText = buildResultSummaryText(resultPayload);

      await this.patchTreino(sessionId, {
        status: 'done',
        analyzedAt,
        updatedAt: analyzedAt,
        errorReason: null,
        result: resultPayload,
      });

      this.emit({
        type: 'treino-done',
        sessionId,
        result: resultPayload,
        session: sessionObj,
        treino: { ...treino, status: 'done', analyzedAt, result: resultPayload },
      });
    } catch (e) {
      const errMsg = e && e.message ? e.message : String(e);
      try {
        await this.patchTreino(sessionId, {
          status: 'failed',
          updatedAt: new Date().toISOString(),
          errorReason: errMsg,
        });
      } catch (_) {}
      this.emit({ type: 'treino-failed', sessionId, errorReason: errMsg });
    }
  }

  async checkNow() {
    if (!this.auth || !this.auth.uid) return this.getStatusSnapshot();
    if (this.busy) return this.getStatusSnapshot();
    this.busy = true;
    this.syncState = 'checking';
    this.lastError = null;
    this.emit({ type: 'sync-state', syncState: 'checking' });
    try {
      const uploaded = await this.queryTreinos({ onlyUploaded: true });
      for (const tr of uploaded) {
        await this.processOneTreino(tr);
      }
      this.recentItems = await this.queryTreinos({ onlyUploaded: false });
      this.syncState = 'idle';
      this.emit({ type: 'treinos-list', ...this.getStatusSnapshot() });
      return this.getStatusSnapshot();
    } catch (e) {
      this.lastError = e && e.message ? e.message : String(e);
      this.syncState = 'idle';
      this.emit({ type: 'sync-error', error: this.lastError, ...this.getStatusSnapshot() });
      return this.getStatusSnapshot();
    } finally {
      this.busy = false;
    }
  }

  setAutoSync(enabled) {
    this.autoSync = Boolean(enabled);
    if (this.auth && this.auth.uid) {
      this.saveSessionToDisk();
      if (this.autoSync) this.startPolling();
      else this.stopPolling();
    } else if (!this.autoSync) {
      this.stopPolling();
    }
    const snap = this.getStatusSnapshot();
    this.emit({ type: 'auth', ...snap });
    return snap;
  }

  startPolling(intervalMs = DEFAULT_POLL_MS) {
    this.stopPolling();
    if (!this.autoSync) return;
    this.pollTimer = setInterval(() => {
      this.checkNow().catch(() => {});
    }, intervalMs);
  }

  stopPolling() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }
}

module.exports = {
  formatSessionId,
  toFirestoreValue,
  toFirestoreFields,
  fromFirestoreValue,
  fromFirestoreDoc,
  evaluatePulseSamples,
  buildResultSummaryText,
  FirebaseCloudSync,
};
