// HR60 — processo principal (Electron)
// Lê a chave da API do .env (nunca embutida no código nem no bundle do renderer)
// e entrega-a ao renderer apenas em memória, via IPC, depois do consentimento.
// Sem chave (ou com DEMO_MODE=1) a app corre em modo SIMULAÇÃO.
const { app, BrowserWindow, ipcMain, session, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const { fork } = require('child_process');
const { bindSmartSpectraIpc } = require('@smartspectra/node-sdk/main');
const { FirebaseCloudSync } = require('./src/cloud-sync');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const API_KEY = (process.env.SMARTSPECTRA_API_KEY || '').trim();
const DEMO_MODE = process.env.DEMO_MODE === '1' || !API_KEY;

let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1100,
    height: 800,
    title: 'HR60',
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

// Analisa o trecho [startSec, endSec] via ffmpeg rawvideo + useCustomInput()
// num processo filho (scripts/analyze-file.js), sem bloquear a UI.
ipcMain.handle('recuperacao:analyze-video-file', async (_ev, opts) => {
  if (DEMO_MODE || !API_KEY) return { fallback: true, reason: 'demo-mode' };
  const { filePath, startSec, endSec } = opts || {};
  if (!filePath || !fs.existsSync(filePath)) return { fallback: true, reason: 'no-file' };

  const sendProgress = (data) => {
    if (win && !win.isDestroyed()) win.webContents.send('recuperacao:upload-progress', data);
  };

  return await new Promise((resolve) => {
    const child = fork(
      path.join(__dirname, 'scripts', 'analyze-file.js'),
      [filePath, String(startSec || 0), String(endSec || 60)],
      {
        env: { ...process.env, SMARTSPECTRA_API_KEY: API_KEY },
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      },
    );
    activeAnalyzeChild = child;
    let settled = false;
    const cleanup = () => { activeAnalyzeChild = null; };
    child.on('message', (msg) => {
      if (!msg) return;
      if (msg.type === 'fallback' && !settled) {
        settled = true;
        cleanup();
        resolve({ fallback: true, reason: msg.reason });
      } else if (msg.type === 'pulse' || msg.type === 'breathing' || msg.type === 'progress' || msg.type === 'hint' || msg.type === 'error') {
        sendProgress(msg);
      } else if (msg.type === 'done' && !settled) {
        settled = true;
        cleanup();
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
        cleanup();
        resolve({ ok: code === 0, samples: [] });
      }
    });
  });
});

function encryptTokenSafe(plain) {
  try {
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      return 'safe:' + safeStorage.encryptString(String(plain)).toString('base64');
    }
  } catch (_) {}
  return 'raw:' + Buffer.from(String(plain), 'utf8').toString('base64');
}

function decryptTokenSafe(stored) {
  if (!stored || typeof stored !== 'string') return '';
  if (stored.startsWith('safe:') && safeStorage && safeStorage.isEncryptionAvailable()) {
    return safeStorage.decryptString(Buffer.from(stored.slice(5), 'base64'));
  }
  if (stored.startsWith('raw:')) {
    return Buffer.from(stored.slice(4), 'base64').toString('utf8');
  }
  return stored;
}

let cloudSync = null;
function initCloudSync() {
  if (cloudSync) return cloudSync;
  cloudSync = new FirebaseCloudSync({
    userDataDir: app.getPath('userData'),
    analyzeScriptPath: path.join(__dirname, 'scripts', 'analyze-file.js'),
    getApiKey: () => API_KEY,
    isDemoMode: () => DEMO_MODE,
    encryptSecret: encryptTokenSafe,
    decryptSecret: decryptTokenSafe,
    onEvent: (ev) => {
      if (win && !win.isDestroyed()) {
        win.webContents.send('recuperacao:cloud-event', ev);
      }
    },
  });
  return cloudSync;
}

ipcMain.handle('recuperacao:cloud-status', () => initCloudSync().getStatusSnapshot());
ipcMain.handle('recuperacao:cloud-signin', async (_ev, creds) => {
  try {
    const snap = await initCloudSync().signIn(creds && creds.email, creds && creds.password);
    return { ok: true, status: snap };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e) };
  }
});
ipcMain.handle('recuperacao:cloud-signup', async (_ev, creds) => {
  try {
    const snap = await initCloudSync().signUp(creds && creds.email, creds && creds.password);
    return { ok: true, status: snap };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e) };
  }
});
ipcMain.handle('recuperacao:cloud-signout', () => ({ ok: true, status: initCloudSync().signOut() }));
ipcMain.handle('recuperacao:cloud-check', async () => {
  const snap = await initCloudSync().checkNow();
  return { ok: true, status: snap };
});
ipcMain.handle('recuperacao:cloud-set-autosync', (_ev, enabled) => {
  const snap = initCloudSync().setAutoSync(Boolean(enabled));
  return { ok: true, status: snap };
});

app.whenReady().then(() => {
  createWindow();
  initCloudSync().restoreSession().catch(() => {});
});

app.on('before-quit', () => {
  if (cloudSync) cloudSync.stopPolling();
});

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
