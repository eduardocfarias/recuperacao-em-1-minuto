// Recuperação em 1 minuto — processo principal (Electron)
// Lê a chave da API do .env (nunca embutida no código nem no bundle do renderer)
// e entrega-a ao renderer apenas em memória, via IPC, depois do consentimento.
// Sem chave (ou com DEMO_MODE=1) a app corre em modo SIMULAÇÃO.
const { app, BrowserWindow, ipcMain, session } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { execFile, fork } = require('child_process');
const { bindSmartSpectraIpc } = require('@smartspectra/node-sdk/main');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const API_KEY = (process.env.SMARTSPECTRA_API_KEY || '').trim();
const DEMO_MODE = process.env.DEMO_MODE === '1' || !API_KEY;

let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1100,
    height: 800,
    title: 'Recuperação em 1 minuto',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      // @smartspectra/node-sdk/preload é um módulo em node_modules e lê process.env;
      // com sandbox: true o Electron bloqueia require() de pacotes externos no preload.
      sandbox: false,
    },
  });

  // A ponte do SDK (bindSmartSpectraIpc) precisa da janela criada.
  bindSmartSpectraIpc(win);

  // Permissão de câmara: só vídeo, só para a nossa página local (file://).
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    const url = (details && details.requestingUrl) || (wc && wc.getURL()) || '';
    callback(permission === 'media' && url.startsWith('file://'));
  });

  win.loadFile('index.html');
}

// O renderer pede a configuração (em memória, nunca escrita em ficheiro).
ipcMain.handle('recuperacao:get-config', () => ({
  demoMode: DEMO_MODE,
  hasApiKey: Boolean(API_KEY),
  apiKey: DEMO_MODE ? '' : API_KEY,
}));

console.log('[recuperacao] config:', { demoMode: DEMO_MODE, hasApiKey: Boolean(API_KEY) });

let activeAnalyzeChild = null;
ipcMain.handle('recuperacao:cancel-analyze-video-file', () => {
  if (activeAnalyzeChild) {
    try { activeAnalyzeChild.kill(); } catch (e) { /* ignorar */ }
    activeAnalyzeChild = null;
  }
});

// Recorta o trecho [startSec, endSec] com ffmpeg (se disponível) e analisa
// nativamente com @smartspectra/node-sdk useFile() num processo filho.
ipcMain.handle('recuperacao:analyze-video-file', async (_ev, opts) => {
  if (DEMO_MODE || !API_KEY) return { fallback: true, reason: 'demo-mode' };
  const { filePath, startSec, endSec } = opts || {};
  if (!filePath || !fs.existsSync(filePath)) return { fallback: true, reason: 'no-file' };
  const duration = Math.max(1, Number(endSec) - Number(startSec));
  const tmpFile = path.join(os.tmpdir(), `hr60-cut-${Date.now()}.mp4`);

  const sendProgress = (data) => {
    if (win && !win.isDestroyed()) win.webContents.send('recuperacao:upload-progress', data);
  };

  try {
    await new Promise((resolve, reject) => {
      execFile('ffmpeg', [
        '-y',
        '-ss', String(Math.max(0, Number(startSec) || 0)),
        '-i', filePath,
        '-t', String(duration),
        '-vf', 'scale=640:-2',
        '-r', '30',
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-pix_fmt', 'yuv420p',
        '-an',
        tmpFile,
      ], { windowsHide: true }, (err) => (err ? reject(err) : resolve()));
    });
  } catch (e) {
    try { fs.unlinkSync(tmpFile); } catch (_) { /* ignorar */ }
    return { fallback: true, reason: 'ffmpeg-unavailable' };
  }

  return await new Promise((resolve) => {
    const child = fork(path.join(__dirname, 'scripts', 'analyze-file.js'), [tmpFile], {
      env: { ...process.env, SMARTSPECTRA_API_KEY: API_KEY },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    activeAnalyzeChild = child;
    let settled = false;
    const cleanup = () => {
      activeAnalyzeChild = null;
      try { fs.unlinkSync(tmpFile); } catch (_) { /* ignorar */ }
    };
    child.on('message', (msg) => {
      if (!msg) return;
      if (msg.type === 'pulse' || msg.type === 'hint') {
        sendProgress(msg);
      } else if (msg.type === 'error') {
        sendProgress(msg);
      } else if (msg.type === 'done' && !settled) {
        settled = true;
        cleanup();
        resolve({ ok: true, samples: msg.samples || [] });
      }
    });
    child.on('exit', (code) => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve({ ok: code === 0, samples: [] });
      }
    });
  });
});

app.whenReady().then(createWindow);

// Verificação de arranque sem interação: SMOKE_WINDOW=1 fecha a app ao fim
// de 5 s com saída limpa (só para testes automatizados).
if (process.env.SMOKE_WINDOW === '1') {
  app.whenReady().then(() => setTimeout(() => app.quit(), 5000));
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
