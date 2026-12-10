// Teste de boot do renderer: simula a falha do Windows
// (window.recuperacao indefinido — preload do SDK falhou) e verifica que:
//  1. o selo sai de "a carregar…"
//  2. os botões são ligados mesmo sem config
//  3. clicar em "Aceito — começar" sem consentimento avisa, e com
//     consentimento inicia o exercício em SIMULAÇÃO.
function makeEl(id) {
  const handlers = {};
  return {
    id, textContent: '', value: '', checked: false, disabled: false,
    style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
    _handlers: handlers,
    addEventListener(ev, fn) { handlers[ev] = fn; },
    getContext() { return { clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} }; },
    setAttribute() {}, getAttribute() { return null; },
    removeAttribute() {}, load() {}, pause() {},
  };
}
const ids = ['screen-consent', 'screen-exercise', 'screen-recovery', 'screen-result',
  'screen-upload', 'mode-badge', 'pulse-value', 'pulse-value-2', 'hrv-value',
  'status-line', 'camera-preview', 'pulse-chart', 'exercise-timer', 'recovery-timer',
  'recovery-bar', 'result-peak', 'result-end', 'result-drop', 'result-drop-pct',
  'result-reference', 'exercise-advice', 'consent-check', 'btn-consent',
  'btn-consent-upload', 'btn-stop-exercise', 'btn-restart', 'context-notes',
  'context-file', 'context-file-info', 'upload-file', 'upload-preview',
  'upload-cut-range', 'upload-duration', 'upload-cut-time', 'btn-upload-mark',
  'btn-upload-analyze', 'btn-upload-back', 'upload-pulse-value', 'upload-bar'];
const els = {};
for (const id of ids) els[id] = makeEl(id);
els['pulse-chart'].width = 900; els['pulse-chart'].height = 220;

const listeners = {};
global.window = {
  // SEM window.recuperacao — simula o preload quebrado no Windows.
  localStorage: { getItem: () => null, setItem: () => {} },
  addEventListener(ev, fn) { listeners[ev] = fn; },
};
global.document = {
  getElementById: (id) => els[id] || null,
  querySelectorAll: () => [],
  documentElement: { lang: '' },
  title: '',
};
global.URL = { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} };

require(require('path').join(__dirname, '..', 'dist', 'renderer.bundle.js'));

let failures = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS' : 'FAIL') + ' — ' + name + (detail ? ' (' + detail + ')' : ''));
  if (!ok) failures += 1;
}

(async () => {
  listeners.DOMContentLoaded();
  await new Promise((r) => setTimeout(r, 50));
  check('selo sai de "a carregar…"', !els['mode-badge'].textContent.includes('carregar'), els['mode-badge'].textContent);
  check('selo mostra SIMULAÇÃO (fallback)', /SIMULA/.test(els['mode-badge'].textContent), els['mode-badge'].textContent);
  check('botão Aceito tem handler de clique', typeof els['btn-consent']._handlers.click === 'function');
  check('botão upload tem handler de clique', typeof els['btn-consent-upload']._handlers.click === 'function');
  check('seletor de idioma não quebra sem botões', true);
  check('status mostra erro de config (não trava)', /configura/i.test(els['status-line'].textContent), els['status-line'].textContent);

  // Clicar sem consentimento -> aviso, sem travar.
  els['consent-check'].checked = false;
  await els['btn-consent']._handlers.click();
  check('sem consentimento mostra aviso', /consentimento/i.test(els['status-line'].textContent), els['status-line'].textContent);

  // Clicar com consentimento -> inicia o exercício em simulação.
  els['consent-check'].checked = true;
  await els['btn-consent']._handlers.click();
  await new Promise((r) => setTimeout(r, 1200));
  check('com consentimento o pulso começa a ser medido', els['pulse-value'].textContent !== '—', els['pulse-value'].textContent);

  if (failures > 0) { console.error(failures + ' falha(s).'); process.exit(1); }
  console.log('BOOT TEST OK — botões funcionam mesmo com IPC indisponível.');
  process.exit(0);
})().catch((e) => { console.error('ERRO no teste:', e); process.exit(1); });
