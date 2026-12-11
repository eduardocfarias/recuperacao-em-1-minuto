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
  Array.from(html.matchAll(/data-i18n(?:-html)?="([^"]+)"/g), (m) => m[1])
));
for (const lang of ['pt', 'en', 'es', 'zh']) {
  const missingHtml = htmlI18nKeys.filter((k) => STRINGS[lang][k] === undefined);
  check('i18n: todas as chaves do HTML existem em ' + lang, missingHtml.length === 0, missingHtml.join(','));
}
for (const id of ['screen-upload', 'upload-file', 'upload-preview', 'upload-cut-range',
  'upload-cut-time', 'upload-duration', 'btn-upload-mark', 'btn-upload-analyze',
  'btn-upload-back', 'btn-consent-upload']) {
  check('upload: HTML tem #' + id, html.includes('id="' + id + '"'));
}
check('upload: CSP permite blob: para o vídeo', /media-src[^>]*blob:/.test(html));
check('upload: renderer tem analyzeUpload', fs.readFileSync(path.join(root, 'src/renderer.js'), 'utf8').includes('captureStream()'));

// 1. Curva simulada: sobe no exercício e cai na recuperação.
const demo = makeDemoPulse();
let last = 0;
for (let i = 0; i < 45; i++) last = demo.tick().pulse;
const peak = demo.getPeak();
check('pulso simulado sobe no exercício', peak > 120 && last > 110, 'pico=' + peak + ', último=' + last);
demo.startRecovery();
let end = last;
for (let i = 0; i < 60; i++) end = demo.tick().pulse;
const drop = peak - end;
check('pulso simulado cai na recuperação', end < last && drop > 5, 'queda=' + drop + ' bpm em 60 s');
check('queda simulada é plausível (10–45 bpm)', drop >= 10 && drop <= 45, 'queda=' + drop);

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

// 2. Syntax check dos ficheiros Node.
for (const f of ['main.js', 'preload.js', 'src/demo-pulse.js', 'src/profiles.js', 'src/recovery-rppg.js', 'scripts/analyze-file.js']) {
  try {
    execSync('node --check ' + path.join(root, f), { stdio: 'pipe' });
    check('syntax OK: ' + f, true);
  } catch (e) {
    check('syntax OK: ' + f, false, e.message);
  }
}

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
