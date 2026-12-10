// Preload: ponte do SDK + ponte própria da app (contextBridge, sandbox seguro).
// A ponte do SDK é obrigatória para o SmartSpectra funcionar no renderer.
require('@smartspectra/node-sdk/preload');

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('recuperacao', {
  // Devolve { demoMode, hasApiKey, apiKey } — a chave vive só em memória.
  getConfig: () => ipcRenderer.invoke('recuperacao:get-config'),
});
