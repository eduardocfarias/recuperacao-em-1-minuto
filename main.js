// Recuperação em 1 minuto — processo principal (Electron)
// Lê a chave da API do .env (nunca embutida no código nem no bundle do renderer)
// e entrega-a ao renderer apenas em memória, via IPC, depois do consentimento.
// Sem chave (ou com DEMO_MODE=1) a app corre em modo SIMULAÇÃO.
const { app, BrowserWindow, ipcMain, session } = require('electron');
const path = require('path');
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
