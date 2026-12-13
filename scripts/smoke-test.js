// Teste de fumo (headless, sem janela): verifica o que é verificável sem chave/câmara.
// - a lógica da curva de pulso simulada é plausível (sobe no exercício, cai na recuperação)
// - o bundle do renderer é gerado pelo esbuild
// - main.js e preload.js fazem parse sem erro (syntax check via node --check)
// - package.json tem os scripts e as dependências esperadas
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { makeDemoPulse } = require('../src/demo-pulse');
const { PROFILES, dropPercent } = require('../src/profiles');
const { fuseRecoveryPulse } = require('../src/recovery-rppg');
const { isReliableBreathingPoint, summarizeBreathing } = require('../src/breathing');
const { parseSessionJson, buildSessionJson, hasRedFlagSymptoms } = require('../src/session-json');
const { formatSessionId, toFirestoreFields, fromFirestoreDoc, evaluatePulseSamples, buildResultSummaryText } = require('../src/cloud-sync');

const root = path.join(__dirname, '..');
let failures = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS' : 'FAIL') + ' — ' + name + (detail ? ' (' + detail + ')' : ''));
  if (!ok) failures += 1;
}

// 1b. Perfis: três opções, e os dois perfis não-atleta pedem ritmo leve a
// moderado (começar devagar), paragem em caso de mal-estar e exercício só
// com liberação médica.
// O perfil NÃO muda thresholds — não há nenhum threshold por perfil aqui.
for (const key of ['sedentario', 'cardiopata', 'atleta']) {
  check('perfil existe: ' + key, Boolean(PROFILES[key] && PROFILES[key].exerciseAdvice));
}
check('cardiopata: ritmo leve a moderado + parar + liberação médica',
  /comece devagar/.test(PROFILES.cardiopata.exerciseAdvice) &&
  /pare imediatamente/.test(PROFILES.cardiopata.exerciseAdvice) &&
  /médico já liberou exercício/.test(PROFILES.cardiopata.exerciseAdvice));
check('sedentário: ritmo leve a moderado + parar + liberação médica',
  /comece devagar/.test(PROFILES.sedentario.exerciseAdvice) &&
  /pare e descanse/.test(PROFILES.sedentario.exerciseAdvice) &&
  /médico já liberou exercício/.test(PROFILES.sedentario.exerciseAdvice));

// 1c. Queda em percentagem: (queda ÷ pico) × 100, descrição aritmética.
check('dropPercent(150, 120) = 20%', Math.abs(dropPercent(150, 120) - 20) < 0.001);
check('dropPercent(148, 118) ≈ 20,3%', Math.abs(dropPercent(148, 118) - 20.27027) < 0.001);
check('dropPercent com pico 0 devolve 0', dropPercent(0, 0) === 0);

// 1d. Upload de vídeo: as chaves novas existem nos 4 idiomas e a tela de
// upload está no HTML (com o seletor de corte e o botão de análise).
const { STRINGS } = require('../src/i18n');
const uploadKeys = ['consent.btnUpload', 'upload.title', 'upload.warning', 'upload.how',
  'upload.step1', 'upload.step2', 'upload.step3', 'upload.before', 'upload.fileLabel', 'upload.cutHint',
  'upload.cutLabel', 'upload.btnMark', 'upload.btnAnalyze', 'upload.note', 'upload.btnBack',
  'upload.statusIdle', 'upload.statusAnalyzing', 'upload.errShort', 'upload.errNoSignal'];
for (const lang of ['pt', 'en', 'es', 'zh']) {
  const missing = uploadKeys.filter((k) => STRINGS[lang][k] === undefined);
  check('upload: chaves i18n em ' + lang, missing.length === 0, missing.join(','));
}
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const htmlI18nKeys = Array.from(new Set(
  Array.from(html.matchAll(/data-i18n(?:-html|-placeholder)?="([^"]+)"/g), (m) => m[1])
));
for (const lang of ['pt', 'en', 'es', 'zh']) {
  const missingHtml = htmlI18nKeys.filter((k) => STRINGS[lang][k] === undefined);
  check('i18n: todas as chaves do HTML existem em ' + lang, missingHtml.length === 0, missingHtml.join(','));
}
for (const id of ['screen-upload', 'upload-file', 'upload-preview', 'upload-cut-range',
  'upload-cut-time', 'upload-duration', 'btn-upload-mark', 'btn-upload-analyze',
  'btn-upload-back', 'btn-consent-upload', 'upload-session-json', 'result-br-peak',
  'result-br-end', 'result-br-drop', 'hr60play-summary-card', 'checkin-rpe-scale',
  'checkin-feeling', 'checkin-symptoms', 'symptom-redflag-alert', 'checkin-temp',
  'checkin-humidity', 'btn-save-checkin', 'screen-cloud', 'btn-cloud-check',
  'cloud-treinos-list', 'cloud-toast']) {
  check('HTML tem #' + id, html.includes('id="' + id + '"'));
}
check('seletor de idioma HR60 mantém PT/EN/ES/中文',
  /<option value="pt">PT<\/option>/.test(html) &&
  /<option value="en">EN<\/option>/.test(html) &&
  /<option value="es">ES<\/option>/.test(html) &&
  /<option value="zh">中文<\/option>/.test(html));
check('upload: CSP permite blob: para o vídeo', /media-src[^>]*blob:/.test(html));
check('upload: renderer tem analyzeUpload', fs.readFileSync(path.join(root, 'src/renderer.js'), 'utf8').includes('captureStream()'));

// 1. Curva simulada: sobe no exercício e cai na recuperação (pulso e respiração).
const demo = makeDemoPulse();
let last = 0;
let lastBr = 0;
for (let i = 0; i < 45; i++) {
  const tk = demo.tick();
  last = tk.pulse;
  lastBr = tk.breathingRate;
}
const peak = demo.getPeak();
check('pulso simulado sobe no exercício', peak > 120 && last > 110, 'pico=' + peak + ', último=' + last);
check('respiração simulada sobe no exercício', lastBr > 20, lastBr + ' resp/min');
demo.startRecovery();
let end = last;
let endBr = lastBr;
for (let i = 0; i < 60; i++) {
  const tk = demo.tick();
  end = tk.pulse;
  endBr = tk.breathingRate;
}
const drop = peak - end;
check('pulso simulado cai na recuperação', end < last && drop > 5, 'queda=' + drop + ' bpm em 60 s');
check('queda simulada é plausível (10–45 bpm)', drop >= 10 && drop <= 45, 'queda=' + drop);
check('respiração simulada cai na recuperação', endBr < lastBr, endBr + ' < ' + lastBr);

// 1f. Respiração (Ideia 2): resumo honesto e rejeição quando faltam dados confiáveis.
check('respiração: aceita ponto estável / conf >= 45 e rejeita conf baixa',
  isReliableBreathingPoint({ value: 20.5, confidence: 82, stable: true }) &&
  isReliableBreathingPoint({ value: 18, confidence: 50, stable: false }) &&
  !isReliableBreathingPoint({ value: 21.4, confidence: 0, stable: false }) &&
  !isReliableBreathingPoint({ value: 100, confidence: 90, stable: true }));
check('respiração: devolve null quando < 2 amostras ou janela < 10 s',
  summarizeBreathing([{ t: 0, rate: 20 }]) === null &&
  summarizeBreathing([{ t: 0, rate: 20 }, { t: 5, rate: 18 }]) === null);
const brUpload = summarizeBreathing([
  { t: 2, rate: 24.0 },
  { t: 15, rate: 22.0 },
  { t: 45, rate: 17.5 },
  { t: 58, rate: 16.0 },
  { t: 60, rate: 16.0 },
], { mode: 'upload' });
check('respiração (upload): calcula pico, 60 s e queda corretamente',
  brUpload && brUpload.peak === 24 && brUpload.end === 16 && brUpload.drop === 8,
  brUpload ? brUpload.peak + '→' + brUpload.end + ' (−' + brUpload.drop + ')' : 'null');
const brLive = summarizeBreathing([
  { t: 80, rate: 26.0, phase: 'exercise' },
  { t: 95, rate: 24.0, phase: 'recovery' },
  { t: 135, rate: 17.0, phase: 'recovery' },
  { t: 145, rate: 17.0, phase: 'recovery' },
  { t: 150, rate: 16.0, phase: 'recovery' },
], { mode: 'live' });
check('respiração (ao vivo): usa pico do esforço e mediana do fim da recuperação',
  brLive && brLive.peak === 26 && brLive.end === 17 && brLive.drop === 9,
  brLive ? brLive.peak + '→' + brLive.end : 'null');

// 1g. JSON de sessão HR60Play (Parte B) + alertas de sintomas (Ideia 8).
const validSampleJson = JSON.stringify({
  app: 'HR60Play',
  version: 1,
  activity: 'esteira',
  startedAt: '2026-12-20T10:00:00-03:00',
  endedAt: '2026-12-20T10:05:00-03:00',
  gps: { distanceKm: 1.25, avgSpeedKmh: 15.0, maxAltitudeM: 42 },
  weather: { temperatureC: 28, humidityPct: 65, source: 'open-meteo' },
  rpe: 6,
  feeling: 'esforço controlado',
  symptoms: ['cansaço'],
  videoFile: 'rec.mp4',
});
const parsedOk = parseSessionJson(validSampleJson);
check('HR60Play JSON válido faz parse e calcula duração 300 s',
  parsedOk.ok && parsedOk.session.durationSec === 300 && parsedOk.session.symptoms[0] === 'cansaco' &&
  parsedOk.session.gps.distanceKm === 1.25 && parsedOk.session.weather.source === 'open-meteo');
const sparseBuilt = buildSessionJson({ activity: 'remo' });
const parsedSparse = parseSessionJson(sparseBuilt);
check('HR60Play JSON ausente mantém null sem fabricar dados',
  parsedSparse.ok && parsedSparse.session.gps.distanceKm === null &&
  parsedSparse.session.weather.temperatureC === null && parsedSparse.session.rpe === null);
check('HR60Play JSON rejeita sintaxe ou app inválido',
  !parseSessionJson('{bad').ok && !parseSessionJson({ app: 'OutroApp', version: 1 }).ok);
check('Sintomas de alerta médico acionam aviso',
  hasRedFlagSymptoms(['dor no peito']) && hasRedFlagSymptoms(['tontura']) &&
  hasRedFlagSymptoms(['falta_de_ar']) && hasRedFlagSymptoms(['palpitacao']) &&
  !hasRedFlagSymptoms(['cansaco']) && !hasRedFlagSymptoms(['nenhum']));

// 1h. Sincronização HR60Play -> HR60 desktop (Parte 1, 2 e 3).
const sid = formatSessionId(new Date(2026, 11, 20, 10, 5, 7));
check('cloud: formatSessionId gera YYYY-MM-DD_HH-MM-SS', sid === '2026-12-20_10-05-07', sid);
const rawDocObj = {
  ownerUid: 'u1',
  status: 'done',
  rpe: 7,
  gps: { distanceKm: 1.5, maxAltitudeM: null },
  symptoms: ['cansaco'],
  hasRedFlagSymptoms: false,
};
const roundTrip = fromFirestoreDoc({ name: 'projects/hr60play/databases/(default)/documents/treinos/' + sid, fields: toFirestoreFields(rawDocObj) });
check('cloud: Firestore REST toFirestoreFields/fromFirestoreDoc preserva objetos, arrays e null',
  roundTrip && roundTrip.id === sid && roundTrip.ownerUid === 'u1' &&
  roundTrip.gps.distanceKm === 1.5 && roundTrip.gps.maxAltitudeM === null &&
  roundTrip.symptoms[0] === 'cansaco' && roundTrip.hasRedFlagSymptoms === false);
const goodPulse = evaluatePulseSamples([
  { pulse: 155 }, { pulse: 152 }, { pulse: 146 }, { pulse: 138 },
  { pulse: 129 }, { pulse: 121 }, { pulse: 117 }, { pulse: 117 },
]);
const badPulse = evaluatePulseSamples([{ pulse: 150 }, { pulse: 90 }, { pulse: 145 }, { pulse: 85 }, { pulse: 140 }]);
check('cloud: evaluatePulseSamples aceita queda válida e rejeita leitura instável',
  goodPulse.ok && goodPulse.peak === 155 && goodPulse.end === 117 && goodPulse.drop === 38 &&
  !badPulse.ok && !evaluatePulseSamples([{ pulse: 120 }]).ok);
const sumNoBr = buildResultSummaryText({ peak: 155, end: 117, drop: 38, dropPct: 24.5, breathing: null, rpe: 6 });
check('cloud: buildResultSummaryText mostra "não medido" quando respiração é null e não diagnostica',
  /155 bpm/.test(sumNoBr) && /não medido/.test(sumNoBr) && /não é diagnóstico/.test(sumNoBr));

// 1e. Fusão espectral rPPG (honestidade: pulso constante fica plano, queda real é rastreada).
function synthRgb(bpmFn, durSec = 60, fps = 30) {
  const N = durSec * fps;
  const rgbFrames = [];
  let ph = 0;
  for (let i = 0; i < N; i += 1) {
    const t = i / fps;
    ph += (2 * Math.PI * (bpmFn(t) / 60)) / fps;
    const p = Math.sin(ph);
    const flicker = 1 + 0.015 * Math.sin(2 * Math.PI * 1.0 * t); // simula keyframe H.264 1 Hz
    rgbFrames.push({ r: (170 + 0.25 * p) * flicker, g: (125 + 1.1 * p) * flicker, b: (100 + 0.55 * p) * flicker });
  }
  return { rgbFrames, motions: new Array(N).fill(0.5) };
}
const flat148 = fuseRecoveryPulse(synthRgb(() => 148));
check('rPPG fusão: pulso plano 148 bpm mantém 0 de queda',
  flat148.ok && flat148.samples[0].pulse === 148 && flat148.samples[flat148.samples.length - 1].pulse === 148,
  'conf=' + flat148.meanRidgeConf);
const ramp162 = fuseRecoveryPulse(synthRgb((t) => 162 - (45 * t) / 60));
const rFirst = ramp162.samples[0] ? ramp162.samples[0].pulse : 0;
const rLast = ramp162.samples.length ? ramp162.samples[ramp162.samples.length - 1].pulse : 0;
check('rPPG fusão: rampa 162→117 bpm rastreia queda real mesmo com artefato 1 Hz',
  ramp162.ok && rFirst >= 153 && rLast <= 125 && (rFirst - rLast) >= 30,
  rFirst + '→' + rLast + ' bpm');

// 2. Syntax check dos ficheiros Node e HR60Play.
for (const f of ['main.js', 'preload.js', 'src/demo-pulse.js', 'src/profiles.js', 'src/recovery-rppg.js', 'src/breathing.js', 'src/session-json.js', 'src/cloud-sync.js', 'scripts/analyze-file.js', 'scripts/serve-hr60play.js', 'hr60play/app.js']) {
  try {
    execSync('node --check ' + path.join(root, f), { stdio: 'pipe' });
    check('syntax OK: ' + f, true);
  } catch (e) {
    check('syntax OK: ' + f, false, e.message);
  }
}

// 2a. Regras Firebase fechadas e zero segredos/chaves Firebase hardcoded.
const fsRules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
const stRules = fs.readFileSync(path.join(root, 'storage.rules'), 'utf8');
const fbJson = JSON.parse(fs.readFileSync(path.join(root, 'firebase.json'), 'utf8'));
check('Firebase rules fechadas por autenticação (firestore.rules + storage.rules + firebase.json)',
  fsRules.includes('request.auth != null') && fsRules.includes('ownerUid == request.auth.uid') &&
  stRules.includes('request.auth.uid == uid') && fbJson.firestore && fbJson.storage && fbJson.hosting);
const cloudModuleSrc = fs.readFileSync(path.join(root, 'hr60play', 'cloud-sync.js'), 'utf8');
const nodeCloudSrc = fs.readFileSync(path.join(root, 'src', 'cloud-sync.js'), 'utf8');
check('Nenhum segredo ou chave AIzaSy embutida nos clientes cloud',
  !/AIza[0-9A-Za-z_-]{20,}/.test(cloudModuleSrc) && !/AIza[0-9A-Za-z_-]{20,}/.test(nodeCloudSrc));

// 2b. HR60Play: todas as chaves HTML existem nos 4 idiomas e seletor mantém PT/EN/ES/中文.
const hpHtml = fs.readFileSync(path.join(root, 'hr60play', 'index.html'), 'utf8');
const { STRINGS: HP_STRINGS } = require('../hr60play/app.js');
const hpHtmlKeys = Array.from(new Set(
  Array.from(hpHtml.matchAll(/data-i18n(?:-html|-placeholder)?="([^"]+)"/g), (m) => m[1])
));
for (const lang of ['pt', 'en', 'es', 'zh']) {
  const missingHp = hpHtmlKeys.filter((k) => HP_STRINGS[lang][k] === undefined);
  check('HR60Play i18n: chaves HTML em ' + lang, missingHp.length === 0, missingHp.join(','));
}
check('HR60Play mantém seletor PT/EN/ES/中文',
  /<option value="pt">PT<\/option>/.test(hpHtml) &&
  /<option value="en">EN<\/option>/.test(hpHtml) &&
  /<option value="es">ES<\/option>/.test(hpHtml) &&
  /<option value="zh">中文<\/option>/.test(hpHtml));
for (const id of ['hp-cloud-card', 'hp-cloud-consent', 'hp-preview-box', 'hp-voice-banner', 'hp-voice-caption', 'hp-voice-unavailable']) {
  check('HR60Play HTML tem #' + id, hpHtml.includes('id="' + id + '"'));
}
for (const id of ['voice-banner', 'voice-caption', 'voice-unavailable', 'btn-voice-repeat', 'btn-print-summary', 'print-summary-modal', 'ps-sheet', 'btn-ps-share-img', 'btn-ps-dl-img', 'btn-ps-wa', 'btn-ps-email', 'btn-ps-copy-img', 'screen-trusted', 'trusted-name', 'trusted-phone', 'btn-redflag-help', 'btn-redflag-setup', 'history-period-tip']) {
  check('HR60 HTML tem #' + id, html.includes('id="' + id + '"'));
}
for (const id of ['hp-btn-print-summary', 'hp-print-summary-modal', 'hp-ps-sheet', 'hp-btn-ps-share-img', 'hp-btn-ps-dl-img', 'hp-btn-ps-wa', 'hp-btn-ps-email', 'hp-btn-ps-copy-img', 'hp-btn-light-check', 'hp-light-modal', 'hp-light-video', 'hp-trusted-details', 'hp-trusted-name', 'hp-trusted-phone', 'hp-btn-redflag-help', 'hp-btn-redflag-setup']) {
  check('HR60Play HTML tem #' + id, hpHtml.includes('id="' + id + '"'));
}

// 2e. printSummary (Folha Pronta para o Cardiologista)
const printSummary = require('../src/print-summary');
const sampleEntries = [
  { at: 1797100000000, peak: 155, end: 120, drop: 35, weather: { temperatureC: 27.5 }, position: 'standing', symptoms: ['cansaco'], feeling: 'ok' },
  { at: 1797000000000, peak: null, end: undefined, drop: null },
];
const row1 = printSummary.buildRowData(sampleEntries[0], 'pt-BR', (k) => k);
const row2 = printSummary.buildRowData(sampleEntries[1], 'pt-BR', (k) => k);
check('printSummary: formata valores e substitui ausentes por —',
  row1.peak === '155 bpm' &&
  row1.recovery1min === '120 bpm' &&
  row1.drop === '−35 bpm' &&
  row1.temperature.includes('°C') &&
  row2.peak === '—' &&
  row2.recovery1min === '—' &&
  row2.drop === '—' &&
  row2.temperature === '—' &&
  row2.position === '—' &&
  row2.symptoms === '—');
const emptySheetHtml = printSummary.buildPrintSheetHtml({ entries: [], locale: 'zh', t: (k) => k });
check('printSummary: histórico vazio gera folha com cabeçalho e summary.empty',
  emptySheetHtml.includes('summary.title') && emptySheetHtml.includes('summary.empty'));
const shareText = printSummary.buildShareText({ entries: sampleEntries, locale: 'pt', t: (k) => k });
check('printSummary: buildShareText inclui título, dados e rodapé',
  shareText.includes('summary.title') && shareText.includes('155 bpm') && shareText.includes('summary.footer'));
check('printSummary: exporta renderSummaryCardCanvas e summaryCardToBlob',
  typeof printSummary.renderSummaryCardCanvas === 'function' &&
  typeof printSummary.summaryCardToBlob === 'function');
const rootCss = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
check('printSummary: CSS tem @media print A4, >= 14pt e fonte CJK',
  rootCss.includes('@media print') &&
  rootCss.includes('size: A4') &&
  rootCss.includes('font-size: 14pt') &&
  rootCss.includes('Noto Sans SC'));

// 2d. speechGuide (narração por voz guiada offline nos 60 s de recuperação)
const speechGuide = require('../src/speech-guide');
check('speechGuide: normalizeLocale aceita variações (pt-PT, en-GB, es-MX, zh-TW)',
  speechGuide.normalizeLocale('pt-PT').bcp47 === 'pt-BR' &&
  speechGuide.normalizeLocale('en-GB').bcp47 === 'en-US' &&
  speechGuide.normalizeLocale('es-MX').bcp47 === 'es-ES' &&
  speechGuide.normalizeLocale('zh-TW').bcp47 === 'zh-CN');
check('speechGuide: rate é 0.8 em zh e 0.9 em pt/en/es',
  speechGuide.getRateForLocale('zh') === 0.8 &&
  speechGuide.getRateForLocale('pt') === 0.9 &&
  speechGuide.getRateForLocale('en') === 0.9 &&
  speechGuide.getRateForLocale('es') === 0.9);
check('speechGuide: cascata de voz (exata -> prefixo -> padrão -> visual)',
  speechGuide.selectVoice([{ lang: 'en-US', name: 'A' }, { lang: 'pt-BR', name: 'B' }], 'pt-BR').voice.name === 'B' &&
  speechGuide.selectVoice([{ lang: 'es-MX', name: 'C' }], 'es-ES').voice.name === 'C' &&
  speechGuide.selectVoice([{ lang: 'en-US', name: 'D', default: true }], 'zh-CN').languageMatched === false &&
  speechGuide.selectVoice([], 'pt-BR').voice === null);
check('speechGuide: marcos 60/30/10/0 mapeados e silencioso entre marcos',
  speechGuide.getMilestoneKey(60) === 'rest.voice.holdStill' &&
  speechGuide.getMilestoneKey(30) === 'rest.voice.30s' &&
  speechGuide.getMilestoneKey(10) === 'rest.voice.10s' &&
  speechGuide.getMilestoneKey(0) === 'rest.voice.done' &&
  speechGuide.getMilestoneKey(45) === null);

// 2f. lightCheck (teste rápido de 5 s de luz e câmera no HR60Play)
const lightCheck = require('../hr60play/light-check');
const darkFrame = new Uint8Array(10 * 10 * 4).fill(20);
const darkStats = lightCheck.analyzeFrameData(darkFrame, 10, 10);
check('lightCheck: detecta ambiente escuro, reflexo/flicker, rosto ausente e boa luz',
  darkStats.meanLuma < 30 &&
  lightCheck.evaluateLightSamples([{ meanLuma: 25, clippedRatio: 0 }, { meanLuma: 26, clippedRatio: 0 }], 5).status === 'dark' &&
  lightCheck.evaluateLightSamples([{ meanLuma: 140, clippedRatio: 0.25 }, { meanLuma: 142, clippedRatio: 0.22 }], 5).status === 'glare_flicker' &&
  lightCheck.evaluateLightSamples([{ meanLuma: 110, clippedRatio: 0 }, { meanLuma: 140, clippedRatio: 0 }], 5).status === 'glare_flicker' &&
  lightCheck.evaluateLightSamples([{ meanLuma: 130, clippedRatio: 0 }, { meanLuma: 131, clippedRatio: 0 }], 0).status === 'no_face' &&
  lightCheck.evaluateLightSamples([{ meanLuma: 130, clippedRatio: 0.01 }, { meanLuma: 131, clippedRatio: 0.01 }], 5).status === 'ok');

// 2g. trustedContact (contato de confiança e botão de ajuda no alerta médico)
const tc = require('../src/trusted-contact');
const memStore = { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = v; }, removeItem(k) { delete this._m[k]; } };
const savedTc = tc.saveContact(memStore, 'k', { name: 'Maria', phone: '(21) 99999-8888' });
const loadedTc = tc.loadContact(memStore, 'k');
const tcMsg = tc.buildHelpMessage({ contactName: 'Maria', symptoms: ['dor_no_peito'], userName: 'Eduardo', t: (k) => (k === 'trusted.waMessage' ? 'Oi, {contact} ({symptoms}){user}' : k) });
check('trustedContact: normaliza DDD BR, salva/carrega/remove e gera links WhatsApp sem enviar sozinho',
  savedTc.ok &&
  loadedTc && loadedTc.phone === '5521999998888' &&
  tcMsg.includes('Maria') && tcMsg.includes('Eduardo') && tcMsg.includes('dor_no_peito') &&
  tc.buildWhatsAppUrl('5521999998888', tcMsg, false).startsWith('https://wa.me/5521999998888?text=') &&
  tc.buildWhatsAppUrl('5521999998888', tcMsg, true).startsWith('https://web.whatsapp.com/send?phone=5521999998888&text='));
tc.clearContact(memStore, 'k');
check('trustedContact: remove contato corretamente', tc.loadContact(memStore, 'k') === null);

// 3. package.json: scripts e dependências.
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
check('script npm start existe', Boolean(pkg.scripts && pkg.scripts.start));
check('script npm run dev existe', Boolean(pkg.scripts && pkg.scripts.dev));
check('dependência @smartspectra/node-sdk', Boolean(pkg.dependencies && pkg.dependencies['@smartspectra/node-sdk']));
check('.env.example existe', fs.existsSync(path.join(root, '.env.example')));
check('.gitignore ignora .env', fs.readFileSync(path.join(root, '.gitignore'), 'utf8').includes('.env'));

// 4. Bundle do renderer.
try {
  execSync('npx esbuild src/renderer.js --bundle --outfile=dist/renderer.bundle.js --format=iife --platform=browser', { cwd: root, stdio: 'pipe' });
  const size = fs.statSync(path.join(root, 'dist/renderer.bundle.js')).size;
  check('bundle do renderer gerado', size > 10000, size + ' bytes');
} catch (e) {
  check('bundle do renderer gerado', false, e.message);
}

// 5. Boot à prova de falha (regressão do bug do Windows, 2026-12-10):
// com o IPC indisponível (preload do SDK falhou), o selo tem de sair de
// "a carregar…" e os botões têm de funcionar em SIMULAÇÃO.
try {
  execSync('node scripts/boot-test.js', { cwd: root, stdio: 'pipe' });
  check('boot sem IPC: selo + botões funcionam', true);
} catch (e) {
  check('boot sem IPC: selo + botões funcionam', false, e.message);
}

if (failures > 0) {
  console.error(failures + ' verificação(ões) falharam.');
  process.exit(1);
}
console.log('Smoke test OK — fluxo de demonstração verificado sem chave nem câmara.');
