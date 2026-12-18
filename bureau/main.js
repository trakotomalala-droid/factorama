// Brio sur le bureau : la petite application qui garde Brio en bas à gauche de l'écran, par-dessus
// Illustrator, InDesign ou Photoshop. Elle affiche la page /?compagnon du serveur FACTORAMA du bureau
// dans une fenêtre transparente, et ouvre FACTORAMA dans sa propre fenêtre quand on clique sur une notification.
// Rien ne sort du bureau : l'application ne parle qu'au serveur FACTORAMA dont on lui donne l'adresse.
const { app, BrowserWindow, ipcMain, Menu, Tray, screen, shell, nativeImage, powerMonitor } = require('electron');
// Une erreur imprévue ne doit jamais afficher de fenêtre d'alerte devant le travail des créas.
process.on('uncaughtException', (err) => { try { console.error('[Brio]', err); } catch { /* rien */ } });

// Déplacer la fenêtre de Brio sans jamais planter : Electron refuse -0, NaN et les nombres à virgule.
function placer(x, y) {
  const n = (v) => { v = Math.round(Number(v)); return Number.isFinite(v) ? v | 0 : 0; };
  try { if (brio && !brio.isDestroyed()) brio.setPosition(n(x), n(y)); } catch { /* position refusée : on ignore */ }
}
const path = require('node:path');
const fs = require('node:fs');

const W = 380; const H = 560; // la fenêtre de Brio (Brio en bas à gauche, ses bulles au-dessus)
const MARGIN = 8;

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

/* ---------- Réglages (adresse du serveur, position de Brio) ---------- */
const CONF = () => path.join(app.getPath('userData'), 'brio.json');
let conf = { server: '', pos: null, layout: { h: 'gauche', v: 'bas' }, demarrage: true };
try { conf = { ...conf, ...JSON.parse(fs.readFileSync(CONF(), 'utf8')) }; } catch { /* premier lancement */ }
const save = () => { try { fs.writeFileSync(CONF(), JSON.stringify(conf, null, 2)); } catch { /* disque plein ? tant pis */ } };
const origin = () => { try { return new URL(conf.server).origin; } catch { return null; } };

let brio = null; let factorama = null; let reglages = null; let tray = null;

/* ---------- La fenêtre de Brio ---------- */
// Dans sa fenêtre, Brio occupe une case de 200 × 230 px : en bas à gauche, ou dans un autre coin selon sa place à l'écran.
const BOX = { w: 200, h: 230 };
const centreBrio = (l) => ({ x: l.h === 'droite' ? W - BOX.w / 2 : BOX.w / 2, y: l.v === 'haut' ? BOX.h / 2 : H - BOX.h / 2 });
function coinBasGauche(display = screen.getPrimaryDisplay()) {
  const a = display.workArea;
  return { x: a.x + MARGIN - 40, y: a.y + a.height - H + 10 };
}
/** Garde Brio (pas la fenêtre) dans l'écran. */
function dansEcran(p, l = conf.layout) {
  const c = centreBrio(l);
  const d = screen.getDisplayNearestPoint({ x: Math.round(p.x + c.x), y: Math.round(p.y + c.y) });
  const a = d.workArea;
  return {
    x: Math.round(Math.min(Math.max(p.x, a.x - c.x + 60), a.x + a.width - c.x - 60)),
    y: Math.round(Math.min(Math.max(p.y, a.y - c.y + 80), a.y + a.height - c.y + 95)),
  };
}
/** Après un déplacement : de quel côté de l'écran est Brio ? Ses bulles partent du côté où il y a de la place. */
function replacer() {
  if (!brio) return;
  const [x, y] = brio.getPosition(); const c = centreBrio(conf.layout);
  const pt = { x: x + c.x, y: y + c.y };
  const a = screen.getDisplayNearestPoint({ x: Math.round(pt.x), y: Math.round(pt.y) }).workArea;
  const l = { h: pt.x > a.x + a.width / 2 ? 'droite' : 'gauche', v: pt.y < a.y + 360 ? 'haut' : 'bas' };
  const c2 = centreBrio(l);
  const p = dansEcran({ x: pt.x - c2.x, y: pt.y - c2.y }, l);
  conf.layout = l; conf.pos = p; save();
  placer(p.x, p.y);
  brio.webContents.send('brio:layout', l);
}

function creerBrio() {
  const p = conf.pos ? dansEcran(conf.pos) : coinBasGauche();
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
  brio.webContents.on('did-finish-load', () => brio?.webContents.send('brio:layout', conf.layout));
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
    webPreferences: { preload: path.join(__dirname, 'preload-factorama.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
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
    { label: 'Messages', click: () => ouvrirFactorama('#ouvrir=chat') },
    { type: 'separator' },
    { label: 'Un coup d’échecs avec Brio', click: () => brio?.webContents.send('brio:action', 'echecs') },
    { label: 'Pong contre Brio', click: () => ouvrirFactorama('#ouvrir=pong') },
    { label: 'Un petit numéro, Brio !', click: () => brio?.webContents.send('brio:action', 'numero') },
    { label: 'Fais un tour de l’écran', click: () => brio?.webContents.send('brio:action', 'vol') },
    { label: 'Montre-moi ta tenue', click: () => brio?.webContents.send('brio:action', 'geste') },
    { label: 'Va te promener', click: () => brio?.webContents.send('brio:action', 'promenade') },
    { label: 'Nos souvenirs', click: () => brio?.webContents.send('brio:action', 'souvenirs') },
    { type: 'separator' },
    // v2.5 : sa voix (séparée des sons des notifications), son niveau d'animation, « ne pas déranger ».
    { label: 'Voix de Brio', type: 'checkbox', checked: etat.voice !== false, click: () => brio?.webContents.send('brio:action', 'voix') },
    { label: 'Ne pas déranger quand je travaille', type: 'checkbox', checked: etat.dnd !== false, click: () => brio?.webContents.send('brio:action', 'dnd') },
    { label: 'Niveau d’animation', submenu: [['discret', 'Discret : seulement les notifications'], ['normal', 'Normal : un geste toutes les 10 min'], ['anime', 'Animé : un geste toutes les 3 min']].map(([k, l]) => ({ label: l, type: 'radio', checked: (etat.level || 'normal') === k, click: () => brio?.webContents.send('brio:action', `niveau:${k}`) })) },
    { type: 'separator' },
    { label: 'Ramener Brio en bas à gauche', click: () => { conf.pos = null; conf.layout = { h: 'gauche', v: 'bas' }; save(); const p = coinBasGauche(screen.getDisplayNearestPoint(screen.getCursorScreenPoint())); placer(p.x, p.y); brio?.webContents.send('brio:layout', conf.layout); } },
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
  placer(Math.round(x + Number(dx || 0)), Math.round(y + Number(dy || 0)));
});
ipcMain.on('brio:fin-deplacement', (e) => { if (deBrio(e)) replacer(); });
// Le vol : la fenêtre fait un tour de l'écran (courbe douce) et revient à sa place.
let enVol = false;
ipcMain.handle('brio:voler', async (e, ms) => {
  if (!deBrio(e) || enVol) return false;
  enVol = true;
  const [x0, y0] = brio.getPosition(); const a = screen.getDisplayNearestPoint({ x: x0 + 100, y: y0 + H - 100 }).workArea;
  const dir = conf.layout.h === 'droite' ? -1 : 1; const up = conf.layout.v === 'haut' ? 1 : -1;
  const pts = [[x0, y0], [x0 + dir * a.width * 0.25, y0 + up * a.height * 0.35], [x0 + dir * a.width * 0.5, y0 + up * a.height * 0.15], [x0 + dir * a.width * 0.3, y0 + up * a.height * 0.05], [x0, y0]];
  const dur = Math.min(6000, Math.max(1500, Number(ms) || 3600)); const t0 = Date.now();
  // Catmull-Rom : une trajectoire ronde qui passe par chaque point.
  const cr = (p0, p1, p2, p3, t) => 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  await new Promise((res) => {
    const iv = setInterval(() => {
      if (!brio) { clearInterval(iv); res(); return; }
      let k = Math.min(1, (Date.now() - t0) / dur); k = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const seg = Math.min(pts.length - 2, Math.floor(k * (pts.length - 1))); const t = k * (pts.length - 1) - seg;
      const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
      const nx = cr(P(seg - 1)[0], P(seg)[0], P(seg + 1)[0], P(seg + 2)[0], t); const ny = cr(P(seg - 1)[1], P(seg)[1], P(seg + 1)[1], P(seg + 2)[1], t);
      placer(Math.round(nx), Math.round(ny));
      if (k >= 1) { clearInterval(iv); placer(x0, y0); res(); }
    }, 16);
  });
  enVol = false;
  return true;
});
// Personne devant l'ordinateur ? (pour que Brio somnole)
setInterval(() => { try { brio?.webContents.send('brio:inactif', powerMonitor.getSystemIdleTime()); } catch { /* rien */ } }, 5000);
// Une recherche tapée dans la fenêtre FACTORAMA : Brio lévite.
ipcMain.on('factorama:recherche', (e, on) => { if (factorama && e.sender === factorama.webContents) brio?.webContents.send('brio:recherche', !!on); });
ipcMain.on('brio:ouvrir', (e, hash) => {
  if (!deBrio(e)) return;
  const h = String(hash || '');
  ouvrirFactorama(/^#(notif|ouvrir)=[\w:-]+$/.test(h) ? h : '');
});
// Les réglages de Brio, envoyés par la page (pour cocher le menu).
let etat = {};
ipcMain.on('brio:etat', (e, v) => { if (deBrio(e) && v && typeof v === 'object') etat = { voice: v.voice !== false, dnd: v.dnd !== false, level: ['discret', 'normal', 'anime'].includes(v.level) ? v.level : 'normal' }; });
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
  screen.on('display-removed', () => { if (brio) { const [x, y] = brio.getPosition(); const p = dansEcran({ x, y }); placer(p.x, p.y); } });
  screen.on('display-metrics-changed', () => { if (brio && !conf.pos) { const p = coinBasGauche(); placer(p.x, p.y); } });
  if (conf.server) creerBrio(); else ouvrirReglages();
});
