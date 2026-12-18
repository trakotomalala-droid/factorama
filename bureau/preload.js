// Le pont entre la page de Brio (servie par FACTORAMA) et l'application : seulement ces quelques gestes.
const { contextBridge, ipcRenderer } = require('electron');

const ecoute = (canal) => (cb) => { const f = (_e, v) => cb(v); ipcRenderer.on(canal, f); return () => ipcRenderer.removeListener(canal, f); };
contextBridge.exposeInMainWorld('brioBureau', {
  interactif: (on) => ipcRenderer.send('brio:interactif', !!on),
  deplacer: (dx, dy) => ipcRenderer.send('brio:deplacer', Number(dx) || 0, Number(dy) || 0),
  finDeplacement: () => ipcRenderer.send('brio:fin-deplacement'),
  ouvrir: (hash) => ipcRenderer.send('brio:ouvrir', String(hash || '')),
  menu: () => ipcRenderer.send('brio:menu'),
  reglages: () => ipcRenderer.send('brio:reglages'),
  signal: (n) => ipcRenderer.send('brio:signal', Number(n) || 0),
  etat: (v) => ipcRenderer.send('brio:etat', { voice: !!v?.voice, dnd: !!v?.dnd, level: String(v?.level || 'normal') }),
  voler: (ms) => ipcRenderer.invoke('brio:voler', Number(ms) || 3600),
  onLayout: ecoute('brio:layout'),
  onInactif: ecoute('brio:inactif'),
  onRecherche: ecoute('brio:recherche'),
  onAction: ecoute('brio:action'),
});
