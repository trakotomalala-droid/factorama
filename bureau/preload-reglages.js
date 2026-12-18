const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('reglages', {
  lire: () => ipcRenderer.invoke('reglages:lire'),
  essayer: (a) => ipcRenderer.invoke('reglages:essayer', String(a || '')),
  enregistrer: (a) => ipcRenderer.invoke('reglages:enregistrer', String(a || '')),
});
