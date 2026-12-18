// Fenêtre FACTORAMA : quand on tape une recherche, on prévient Brio (il lévite avec sa loupe). Rien d'autre.
const { ipcRenderer } = require('electron');

window.addEventListener('factorama:recherche-on', () => ipcRenderer.send('factorama:recherche', true));
window.addEventListener('factorama:recherche-off', () => ipcRenderer.send('factorama:recherche', false));
