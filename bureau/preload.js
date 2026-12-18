// Le pont entre la page de Brio (servie par FACTORAMA) et l'application : seulement ces quelques gestes.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('brioBureau', {
  interactif: (on) => ipcRenderer.send('brio:interactif', !!on),
  deplacer: (dx, dy) => ipcRenderer.send('brio:deplacer', Number(dx) || 0, Number(dy) || 0),
  finDeplacement: () => ipcRenderer.send('brio:fin-deplacement'),
  ouvrir: (hash) => ipcRenderer.send('brio:ouvrir', String(hash || '')),
  menu: () => ipcRenderer.send('brio:menu'),
  reglages: () => ipcRenderer.send('brio:reglages'),
  signal: (n) => ipcRenderer.send('brio:signal', Number(n) || 0),
});
