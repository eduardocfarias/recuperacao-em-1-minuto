// Preload: ponte do SDK + ponte própria da app (contextBridge, sandbox seguro).
// A ponte do SDK é obrigatória para o SmartSpectra funcionar no renderer.
// MAS: se o require do SDK falhar no Windows (módulo nativo), a ponte
// própria da app TEM de continuar a existir — senão o renderer morre no
// arranque e nenhum botão funciona. Por isso o require está em try/catch.
try {
  require('@smartspectra/node-sdk/preload');
} catch (e) {
  console.error('[recuperacao] SmartSpectra preload falhou, a seguir sem SDK:', e);
}

const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('recuperacao', {
  // Devolve { demoMode, hasApiKey, apiKey } — a chave vive só em memória.
  getConfig: () => ipcRenderer.invoke('recuperacao:get-config'),
  getFilePath: (file) => (webUtils && typeof webUtils.getPathForFile === 'function' ? webUtils.getPathForFile(file) : ''),
  analyzeVideoFile: (opts) => ipcRenderer.invoke('recuperacao:analyze-video-file', opts),
  cancelAnalyzeVideoFile: () => ipcRenderer.invoke('recuperacao:cancel-analyze-video-file'),
  onUploadProgress: (cb) => {
    const handler = (_ev, data) => cb(data);
    ipcRenderer.on('recuperacao:upload-progress', handler);
    return () => ipcRenderer.removeListener('recuperacao:upload-progress', handler);
  },
  cloudStatus: () => ipcRenderer.invoke('recuperacao:cloud-status'),
  cloudSignIn: (creds) => ipcRenderer.invoke('recuperacao:cloud-signin', creds),
  cloudSignUp: (creds) => ipcRenderer.invoke('recuperacao:cloud-signup', creds),
  cloudSignOut: () => ipcRenderer.invoke('recuperacao:cloud-signout'),
  cloudCheck: () => ipcRenderer.invoke('recuperacao:cloud-check'),
  cloudSetAutoSync: (enabled) => ipcRenderer.invoke('recuperacao:cloud-set-autosync', enabled),
  onCloudEvent: (cb) => {
    const handler = (_ev, data) => cb(data);
    ipcRenderer.on('recuperacao:cloud-event', handler);
    return () => ipcRenderer.removeListener('recuperacao:cloud-event', handler);
  },
});
