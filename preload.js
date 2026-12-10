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

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('recuperacao', {
  // Devolve { demoMode, hasApiKey, apiKey } — a chave vive só em memória.
  getConfig: () => ipcRenderer.invoke('recuperacao:get-config'),
});
