// Brio sur le bureau : la petite application qui garde Brio en bas à gauche de l'écran, par-dessus
// Illustrator, InDesign ou Photoshop. Elle affiche la page /?compagnon du serveur FACTORAMA du bureau
// dans une fenêtre transparente, et ouvre FACTORAMA dans sa propre fenêtre quand on clique sur une notification.
// Rien ne sort du bureau : l'application ne parle qu'au serveur FACTORAMA dont on lui donne l'adresse.
const { app, BrowserWindow, ipcMain, Menu, Tray, screen, shell, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const W = 380; const H = 560; // la fenêtre de Brio (Brio en bas à gauche, ses bulles au-dessus)
const MARGIN = 8;

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

/* ---------- Réglages (adresse du serveur, position de Brio) ---------- */
const CONF = () => path.join(app.getPath('userData'), 'brio.json');
let conf = { server: '', pos: null, demarrage: true };
try { conf = { ...conf, ...JSON.parse(fs.readFileSync(CONF(), 'utf8')) }; } catch { /* premier lancement */ }
const save = () => { try { fs.writeFileSync(CONF(), JSON.stringify(conf, null, 2)); } catch { /* disque plein ? tant pis */ } };
const origin = () => { try { return new URL(conf.server).origin; } catch { return null; } };

let brio = null; let factorama = null; let reglages = null; let tray = null;

/* ---------- La fenêtre de Brio ---------- */
function coinBasGauche(display = screen.getPrimaryDisplay()) {
  const a = display.workArea;
  return { x: a.x + MARGIN, y: a.y + a.height - H - MARGIN };
}
/** Garde Brio dans l'écran (après un changement d'écran ou de résolution). */
function dansEcran(p) {
  const d = screen.getDisplayNearestPoint({ x: p.x + 100, y: p.y + H - 100 });
  const a = d.workArea;
  return {
    x: Math.round(Math.min(Math.max(p.x, a.x - 40), a.x + a.width - 200)),
    y: Math.round(Math.min(Math.max(p.y, a.y - H + 240), a.y + a.height - H)),
  };
}

function creerBrio() {
  const p = dansEcran(conf.pos || coinBasGauche());
  brio = new BrowserWindow({
    x: p.x, y: p.y, width: W, height: H,
    transparent: true, frame: false, resizable: false, movable: true, minimizable: false, maximizable: false, fullscreenable: false,
    hasShadow: false, skipTaskbar: true, alwaysOnTop: true, focusable: true, show: false, backgroundColor: '#00000000',
    title: 'Brio',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true,
      backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required',
    },
  });
  // Au-dessus de tout, même des logiciels en plein écran, sur tous les bureaux.
  brio.setAlwaysOnTop(true, 'screen-saver');
  brio.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  brio.setIgnoreMouseEvents(true, { forward: true }); // les clics traversent, sauf sur Brio et ses bulles
  brio.loadURL(`${conf.server}/?compagnon`);
  brio.once('ready-to-show', () => brio.showInactive());
  brio.webContents.on('did-fail-load', (_e, code) => { if (code !== -3) setTimeout(() => brio?.reload(), 10000); });
  garder(brio.webContents);
  brio.on('closed', () => { brio = null; });
}

/* ---------- La fenêtre FACTORAMA ---------- */
function ouvrirFactorama(hash = '') {
  const url = `${conf.server}/${hash}`;
  if (factorama) {
    if (hash) factorama.webContents.executeJavaScript(`location.hash = ${JSON.stringify(hash)}`).catch(() => factorama.loadURL(url));
    if (factorama.isMinimized()) factorama.restore();
    factorama.show(); factorama.focus(); app.focus?.({ steal: true });
    return;
  }
  const d = screen.getPrimaryDisplay().workArea;
  factorama = new BrowserWindow({
    width: Math.min(1440, d.width - 60), height: Math.min(940, d.height - 40), minWidth: 900, minHeight: 600,
    title: 'FACTORAMA', backgroundColor: '#F6F1F2', show: false,
    icon: path.join(__dirname, 'icone.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  factorama.loadURL(url);
  factorama.once('ready-to-show', () => { factorama.show(); factorama.focus(); app.focus?.({ steal: true }); });
  garder(factorama.webContents);
  factorama.on('page-title-updated', (e) => e.preventDefault());
  factorama.on('closed', () => { factorama = null; });
}

/** Les pages ne quittent jamais le serveur FACTORAMA ; un lien vers ailleurs s'ouvre dans le navigateur. */
function garder(wc) {
  wc.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(`${origin()}/`)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } } };
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => {
    if (!url.startsWith(`${origin()}/`)) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); }
  });
}

/* ---------- Le petit écran de réglage (adresse du serveur) ---------- */
function ouvrirReglages() {
  if (reglages) { reglages.show(); reglages.focus(); return; }
  reglages = new BrowserWindow({
    width: 520, height: 470, resizable: false, minimizable: false, maximizable: false, title: 'Brio : réglages',
    backgroundColor: '#FFFFFF', autoHideMenuBar: true, show: false, alwaysOnTop: true,
    webPreferences: { preload: path.join(__dirname, 'preload-reglages.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  reglages.loadFile(path.join(__dirname, 'reglages.html'));
  reglages.once('ready-to-show', () => { reglages.show(); app.focus?.({ steal: true }); });
  reglages.on('closed', () => { reglages = null; if (!conf.server) app.quit(); });
}

/* ---------- Le menu (clic droit sur Brio, ou l'icône près de l'horloge) ---------- */
function menu() {
  return Menu.buildFromTemplate([
    { label: 'Ouvrir FACTORAMA', click: () => ouvrirFactorama('') },
    { label: 'Mes notifications', click: () => ouvrirFactorama('#ouvrir=notifs') },
    { type: 'separator' },
    { label: 'Ramener Brio en bas à gauche', click: () => { conf.pos = null; save(); const p = coinBasGauche(screen.getDisplayNearestPoint(screen.getCursorScreenPoint())); brio?.setPosition(p.x, p.y); } },
    { label: brio?.isVisible() ? 'Cacher Brio' : 'Montrer Brio', click: () => { if (brio?.isVisible()) brio.hide(); else brio?.showInactive(); } },
    { label: 'Lancer Brio au démarrage de l’ordinateur', type: 'checkbox', checked: conf.demarrage, click: (i) => { conf.demarrage = i.checked; save(); demarrage(); } },
    { label: 'Adresse du serveur FACTORAMA…', click: ouvrirReglages },
    { type: 'separator' },
    { label: 'Quitter Brio', click: () => app.quit() },
  ]);
}
function demarrage() {
  if (!app.isPackaged) return;
  try { app.setLoginItemSettings({ openAtLogin: !!conf.demarrage, openAsHidden: true }); } catch { /* système qui ne le permet pas */ }
}

/* ---------- Ce que la page de Brio peut demander ---------- */
const deBrio = (e) => brio && e.sender === brio.webContents;
ipcMain.on('brio:interactif', (e, on) => { if (deBrio(e)) brio.setIgnoreMouseEvents(!on, { forward: true }); });
ipcMain.on('brio:deplacer', (e, dx, dy) => {
  if (!deBrio(e)) return;
  const [x, y] = brio.getPosition();
  brio.setPosition(Math.round(x + Number(dx || 0)), Math.round(y + Number(dy || 0)));
});
ipcMain.on('brio:fin-deplacement', (e) => {
  if (!deBrio(e)) return;
  const [x, y] = brio.getPosition(); const p = dansEcran({ x, y });
  brio.setPosition(p.x, p.y); conf.pos = p; save();
});
ipcMain.on('brio:ouvrir', (e, hash) => {
  if (!deBrio(e)) return;
  const h = String(hash || '');
  ouvrirFactorama(/^#(notif|ouvrir)=[\w:-]+$/.test(h) ? h : '');
});
ipcMain.on('brio:menu', (e) => { if (deBrio(e)) menu().popup({ window: brio }); });
ipcMain.on('brio:reglages', (e) => { if (deBrio(e)) ouvrirReglages(); });
ipcMain.on('brio:signal', (e) => {
  if (!deBrio(e)) return;
  if (process.platform === 'darwin') app.dock?.bounce?.('informational');
});

// Réglages : lire, essayer une adresse, enregistrer.
ipcMain.handle('reglages:lire', () => ({ server: conf.server || 'http://factorama:8080' }));
ipcMain.handle('reglages:essayer', async (_e, adresse) => {
  try {
    const u = new URL(/^https?:\/\//i.test(adresse) ? adresse : `http://${adresse}`);
    const r = await fetch(`${u.origin}/api/setup`, { signal: AbortSignal.timeout(5000) });
    const j = await r.json();
    return { ok: typeof j.needsSetup === 'boolean', origin: u.origin };
  } catch { return { ok: false }; }
});
ipcMain.handle('reglages:enregistrer', (_e, adresse) => {
  const u = new URL(/^https?:\/\//i.test(adresse) ? adresse : `http://${adresse}`);
  const change = conf.server !== u.origin;
  conf.server = u.origin; save();
  if (change) { brio?.destroy(); factorama?.destroy(); creerBrio(); }
  reglages?.close();
  return true;
});

/* ---------- Démarrage ---------- */
app.on('second-instance', () => { brio?.showInactive(); ouvrirFactorama(''); });
app.on('window-all-closed', (e) => e?.preventDefault?.()); // Brio reste, même sans fenêtre ouverte
app.on('activate', () => ouvrirFactorama('')); // clic sur l'icône du Dock (Mac)

app.whenReady().then(() => {
  if (process.platform === 'darwin') app.dock?.setIcon?.(path.join(__dirname, 'icone.png'));
  const img = nativeImage.createFromPath(path.join(__dirname, 'icone-menu.png'));
  if (process.platform === 'darwin') img.setTemplateImage(false);
  tray = new Tray(img.isEmpty() ? nativeImage.createFromPath(path.join(__dirname, 'icone.png')).resize({ width: 18, height: 18 }) : img);
  tray.setToolTip('Brio (FACTORAMA)');
  tray.on('click', () => ouvrirFactorama(''));
  tray.on('right-click', () => tray.popUpContextMenu(menu()));
  demarrage();
  screen.on('display-removed', () => { if (brio) { const [x, y] = brio.getPosition(); const p = dansEcran({ x, y }); brio.setPosition(p.x, p.y); } });
  screen.on('display-metrics-changed', () => { if (brio && !conf.pos) { const p = coinBasGauche(); brio.setPosition(p.x, p.y); } });
  if (conf.server) creerBrio(); else ouvrirReglages();
});
