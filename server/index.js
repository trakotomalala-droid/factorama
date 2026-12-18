// Serveur local FACTORAMA : sert l'application et son API sur le réseau du bureau.
// Aucune donnée ne sort du serveur : base SQLite et fichiers sont stockés sur place.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { config, ROOT } from './config.js';
import { db, all, one, run, tx, getSetting, setSetting } from './db.js';
import {
  uid, nowIso, localDay, publicUser, hashPassword, checkPassword, getBrief, serializeBrief, pickBriefData,
  briefAction, storeFile, absPath, notify, postMessage, logActivity, httpError, userName, safeJson, reportHour, safeName, BRIEF_KINDS, ORAL_RE,
  loopOf, deliveryDir, listDir, cleanRel, taskEvent, stopTimersOnTask,
} from './store.js';
import { BIRTH_RE, POST_KINDS, STUDIO_KINDS, IMG_DIR, saveImage, dropImage, listPosts, santaFor, santaDraw, santaCancel, listBadges, birthdayTick, monthKey } from './social.js';
import { feedTick, feedStatus, DEFAULT_FEED } from './feed.js';

const DIST = path.join(ROOT, 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4',
};
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'",
};

/* ---------- Temps réel (Server-Sent Events) ---------- */
const streams = new Set();
let pending = null;
function broadcast() {
  clearTimeout(pending);
  pending = setTimeout(() => { for (const s of streams) s.write(`data: ${Date.now()}\n\n`); }, 120);
}

/** Événement en direct pour certaines personnes seulement (ex. une partie de Pong), sans recharger toute l'application. */
function sendTo(userIds, event, data) {
  const ids = new Set(userIds);
  for (const s of streams) if (ids.has(s.userId)) s.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}
const onlineIds = () => [...new Set([...streams].map((s) => s.userId).filter(Boolean))];

/* ---------- Outils HTTP ---------- */
function send(res, status, body, headers = {}) {
  const isJson = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': isJson ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(isJson ? JSON.stringify(body) : body);
}
function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(httpError(413, 'Fichier trop volumineux')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req) {
  const buf = await readBody(req);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); } catch { throw httpError(400, 'Requête illisible'); }
}
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
}
function currentUser(req) {
  const token = cookies(req).fz_session;
  if (!token) return null;
  const s = one('SELECT * FROM sessions WHERE token = ?', token);
  if (!s || s.expires_at < nowIso()) return null;
  const u = one('SELECT * FROM users WHERE id = ? AND active = 1', s.user_id);
  return u || null;
}
const sessionCookie = (token, days) => `fz_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${Math.round(days * 86400)}`;

/* Limitation des essais de connexion (anti force brute) */
const attempts = new Map();
function tooManyAttempts(key) {
  const now = Date.now();
  const list = (attempts.get(key) || []).filter((t) => now - t < 10 * 60 * 1000);
  attempts.set(key, list);
  return list.length >= 8;
}

/* ---------- Données envoyées à l'application ---------- */
/** Adresses à donner à l'équipe pour ouvrir FACTORAMA depuis les autres postes. */
export function officeUrls() {
  const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  const bare = os.hostname().replace(/\.local$/i, '');
  // Sur Mac, le nom du poste se joint avec « .local » ; sous Windows, le nom seul suffit.
  const host = process.platform === 'darwin' ? `${bare}.local` : bare;
  return { name: `http://${host.toLowerCase()}:${config.port}`, ips: ips.map((ip) => `http://${ip}:${config.port}`) };
}

function bootstrap(user) {
  const isAdmin = user.role === 'admin';
  const since = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
  const briefs = all('SELECT * FROM briefs ORDER BY created_at DESC').map(serializeBrief);
  const reads = Object.fromEntries(all('SELECT channel, last_read_at FROM channel_reads WHERE user_id = ?', user.id).map((r) => [r.channel, r.last_read_at]));
  // Les messages privés (dm:a:b) ne sont envoyés qu'aux deux personnes concernées.
  const messages = all(`SELECT m.*, (SELECT json_group_array(json_object('u', user_id, 'e', emoji)) FROM reactions r WHERE r.message_id = m.id) AS reactions
    FROM messages m WHERE m.created_at >= ? AND (m.channel NOT LIKE 'dm:%' OR m.channel LIKE ? OR m.channel LIKE ?) ORDER BY m.created_at`,
  new Date(Date.now() - 120 * 864e5).toISOString(), `dm:${user.id}:%`, `dm:%:${user.id}`)
    .map((m) => ({ ...m, reactions: safeJson(m.reactions, []) }));
  return {
    me: publicUser(user),
    users: all('SELECT * FROM users ORDER BY full_name').map(publicUser),
    // Le carnet clients (contacts, notes) est réservé aux commerciaux et à la direction : les créas ne voient que l'essentiel.
    clients: all('SELECT * FROM clients ORDER BY name COLLATE NOCASE').map((c) => (user.role === 'crea'
      ? { id: c.id, name: c.name, sector: c.sector, charte_url: c.charte_url, logo_path: c.logo_path }
      : { ...c, contacts: safeJson(c.contacts, []) })),
    briefs,
    messages,
    reads,
    notifications: all('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 80', user.id).map((n) => ({ ...n, read: !!n.read })),
    time: isAdmin || user.role === 'trafic'
      ? all('SELECT * FROM time_entries WHERE day >= ? ORDER BY day DESC, started_at DESC', since)
      : all('SELECT * FROM time_entries WHERE user_id = ? AND day >= ? ORDER BY day DESC, started_at DESC', user.id, since),
    leaves: all('SELECT * FROM leaves WHERE end_date >= ? ORDER BY start_date', since),
    templates: all('SELECT * FROM templates WHERE shared = 1 OR created_by = ? ORDER BY name', user.id).map((t) => ({ ...t, data: safeJson(t.data, {}), shared: !!t.shared })),
    gifs: all('SELECT id, name, mime, uploaded_by, created_at FROM gifs ORDER BY created_at DESC'),
    activity: isAdmin ? all('SELECT * FROM activity WHERE created_at >= ? ORDER BY id DESC LIMIT 5000', since) : [],
    settings: { report_hour: reportHour(), agency: getSetting('agency', 'Facto'), hours: workHours(), projects_share: projectsShare(), ...(isAdmin ? { urls: officeUrls(), feed: feedStatus() } : {}) },
    // La journée (chrono de présence) : la mienne, et toute l'équipe pour la direction et le trafic.
    workdays: isAdmin || user.role === 'trafic'
      ? all('SELECT * FROM workdays WHERE day >= ?', new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10))
      : all('SELECT * FROM workdays WHERE user_id = ? AND day >= ?', user.id, new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10)),
    online: onlineIds(),
    posts: listPosts(user),
    santa: santaFor(user),
    badges: listBadges(),
    server_time: nowIso(),
  };
}

/* ---------- Horaires de l'agence et journées ---------- */
const DEFAULT_HOURS = { start: '08:30', lunch: '12:30', back: '13:30', end: '17:30' };
export const workHours = () => ({ ...DEFAULT_HOURS, ...safeJson(getSetting('work_hours', '{}'), {}) });
/** Chemin des dossiers projet tel que l'équipe le voit (ex. \\FACTORAMA\Projets), pour « Copier le chemin ». */
const projectsShare = () => getSetting('projects_share', '') || config.projectsShare || config.projectsDir;
/** Marque la présence du jour : premier signe de vie = début de journée. */
function touchDay(userId) {
  const day = localDay(); const now = nowIso();
  run('INSERT INTO workdays (user_id, day, first_at, last_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, day) DO UPDATE SET last_at = excluded.last_at', userId, day, now, now);
}

/* ---------- Routes ---------- */
const routes = [];
const route = (method, pattern, handler, opts = {}) => {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, handler, ...opts });
};

route('GET', '/api/setup', () => ({ needsSetup: !one('SELECT 1 FROM users LIMIT 1') }), { public: true });
route('POST', '/api/setup', async (req, res) => {
  if (one('SELECT 1 FROM users LIMIT 1')) throw httpError(403, 'FACTORAMA est déjà configuré');
  const b = await readJson(req);
  if (!b.full_name?.trim() || !b.email?.trim() || String(b.password || '').length < 8) throw httpError(400, 'Nom, e-mail et mot de passe (8 caractères minimum) sont requis');
  const id = uid();
  run('INSERT INTO users (id, email, full_name, role, job_title, password_hash) VALUES (?, ?, ?, ?, ?, ?)', id, b.email.trim(), b.full_name.trim(), 'admin', b.job_title || 'Directeur de création', hashPassword(b.password));
  if (b.agency) setSetting('agency', b.agency);
  return login(res, id);
}, { public: true });

function login(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  run('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', token, userId, nowIso(), new Date(Date.now() + config.sessionDays * 864e5).toISOString());
  res.setHeader('Set-Cookie', sessionCookie(token, config.sessionDays));
  return { ok: true };
}
route('POST', '/api/login', async (req, res) => {
  const ip = req.socket.remoteAddress || '';
  if (tooManyAttempts(ip)) throw httpError(429, 'Trop d’essais. Réessayez dans 10 minutes.');
  const b = await readJson(req);
  const u = one('SELECT * FROM users WHERE email = ? AND active = 1', String(b.email || '').trim());
  if (!u || !checkPassword(String(b.password || ''), u.password_hash)) {
    attempts.get(ip)?.push(Date.now()) ?? attempts.set(ip, [Date.now()]);
    throw httpError(401, 'E-mail ou mot de passe incorrect');
  }
  attempts.delete(ip);
  return login(res, u.id);
}, { public: true });
route('POST', '/api/logout', (req, res) => {
  const t = cookies(req).fz_session; if (t) run('DELETE FROM sessions WHERE token = ?', t);
  res.setHeader('Set-Cookie', sessionCookie('', 0));
  return { ok: true };
}, { public: true });

route('GET', '/api/bootstrap', (req, res, { user }) => bootstrap(user));
/** Brio sur le bureau (application compagnon) : les notifications et les messages non lus, comptés comme dans FACTORAMA. */
route('GET', '/api/compagnon', (req, res, { user }) => {
  const prefs = safeJson(user.prefs, {});
  const notifications = all(`SELECT n.id, n.brief_id, n.kind, n.body, n.link, n.created_at, b.priority, b.project_name
    FROM notifications n LEFT JOIN briefs b ON b.id = n.brief_id WHERE n.user_id = ? AND n.read = 0 ORDER BY n.created_at DESC LIMIT 80`, user.id)
    .map((n) => ({ ...n, urgent: n.priority === 'urgente' && ['new_brief', 'dispatch', 'loop', 'task_new'].includes(n.kind) }));
  // Les messages non lus, par canal (mêmes règles que l'application : pas les miens, pas les messages système, pas les fils de brief).
  const reads = Object.fromEntries(all('SELECT channel, last_read_at FROM channel_reads WHERE user_id = ?', user.id).map((r) => [r.channel, r.last_read_at]));
  const since = new Date(Date.now() - 120 * 864e5).toISOString();
  const chats = {};
  for (const m of all(`SELECT id, channel, author_id, body, gif, created_at FROM messages WHERE created_at >= ? AND author_id != ? AND kind != 'system'
    AND channel NOT LIKE 'brief:%' AND (channel NOT LIKE 'dm:%' OR channel LIKE ? OR channel LIKE ?) ORDER BY created_at`, since, user.id, `dm:${user.id}:%`, `dm:%:${user.id}`)) {
    if (m.created_at <= (reads[m.channel] || user.created_at || '')) continue;
    const c = chats[m.channel] || (chats[m.channel] = { channel: m.channel, count: 0 });
    c.count += 1; c.last = { id: m.id, author: userName(m.author_id), body: m.gif ? 'un GIF' : String(m.body || '').slice(0, 140), created_at: m.created_at };
  }
  const chatList = Object.values(chats).map((c) => ({
    ...c, label: c.channel.startsWith('dm:') ? userName(c.channel.split(':').slice(1).find((x) => x !== user.id)) || 'Message privé' : `#${{ general: 'général', crea: 'studio-créa', commerciaux: 'commerciaux' }[c.channel] || c.channel}`,
  }));
  return {
    me: {
      id: user.id, full_name: user.full_name, role: user.role, birth_date: user.birth_date || '', sounds: prefs.sounds !== false, brio3d: prefs.brio3d !== false, gags: prefs.brio_gags !== false,
      // v2.5 : la voix de Brio (séparée des sons de travail), son niveau d'animation, « ne pas déranger », son petit nom, son caractère, son accessoire.
      voice: prefs.brio_voice !== false, level: prefs.brio_level || 'normal', dnd: prefs.brio_dnd !== false, nick: prefs.brio_name || '', char: prefs.brio_char || 'joueur', acc: prefs.brio_acc || '', skin: prefs.brio_skin || 'classique', mem: prefs.brio_mem || {},
    },
    notifications, chats: chatList,
    total: notifications.length + chatList.reduce((a, c) => a + c.count, 0),
    hours: workHours(),
  };
});

/** v2.5 : « Un Brio à toi ». Le nombre de briefs livrés (accessoires à gagner) et le carnet de souvenirs, calculés depuis la base. */
route('GET', '/api/brio', (req, res, { user }) => {
  const prefs = safeJson(user.prefs, {}); const mem = prefs.brio_mem || {};
  const mine = `SELECT DISTINCT b.id, b.project_name, b.created_at, b.delivered_at FROM briefs b LEFT JOIN brief_assignees a ON a.brief_id = b.id
    WHERE b.status != 'brouillon' AND (a.user_id = ? OR b.created_by = ?)`;
  const briefs = all(`${mine} ORDER BY b.created_at`, user.id, user.id);
  const delivered = briefs.filter((b) => b.delivered_at).sort((a, b) => (a.delivered_at < b.delivered_at ? -1 : 1));
  const souvenirs = [];
  const add = (at, icon, title, text) => { if (at) souvenirs.push({ at, icon, title, text }); };
  add(user.created_at, 'spark', 'Notre rencontre', 'Le jour où ton compte FACTORAMA a été créé. Depuis, je ne te lâche plus.');
  if (briefs[0]) add(briefs[0].created_at, 'file', 'Ton premier brief', `« ${briefs[0].project_name} »`);
  if (delivered[0]) add(delivered[0].delivered_at, 'check', 'Ton premier brief livré', `« ${delivered[0].project_name} »`);
  for (const n of [10, 25, 50, 100, 150, 200, 300, 500]) if (delivered[n - 1]) add(delivered[n - 1].delivered_at, 'star', `${n}e brief livré`, `« ${delivered[n - 1].project_name} »${n % 25 === 0 ? ' : un nouvel accessoire pour moi !' : ''}`);
  if (user.birth_date) { const y = new Date().getFullYear(); const d = `${y}-${user.birth_date.slice(-5)}`; if (d <= new Date().toISOString().slice(0, 10)) add(`${d}T08:00:00.000Z`, 'gift', 'Ton anniversaire', 'Je t’ai mis mon chapeau de fête !'); }
  if (mem.chessFirst) add(mem.chessFirst, 'star', 'Ta première victoire aux échecs', `${mem.chess || 1} mat${(mem.chess || 1) > 1 ? 's' : ''} en un coup trouvé${(mem.chess || 1) > 1 ? 's' : ''} depuis.`);
  if (mem.pongFirst) add(mem.pongFirst, 'play', 'Ta première victoire au Pong', `${mem.pong || 1} partie${(mem.pong || 1) > 1 ? 's' : ''} gagnée${(mem.pong || 1) > 1 ? 's' : ''} contre moi depuis.`);
  souvenirs.sort((a, b) => (a.at < b.at ? 1 : -1));
  return { delivered: delivered.length, briefs: briefs.length, souvenirs };
});

/* --- Profil et espace personnel --- */
route('PATCH', '/api/me', async (req, res, { user }) => {
  const b = await readJson(req);
  const prefs = b.prefs ? JSON.stringify({ ...safeJson(user.prefs, {}), ...b.prefs }) : user.prefs;
  if (b.birth_date !== undefined && b.birth_date !== '' && !BIRTH_RE.test(b.birth_date)) throw httpError(400, 'Date d’anniversaire invalide');
  run('UPDATE users SET full_name = ?, job_title = ?, avatar_color = ?, prefs = ?, birth_date = ? WHERE id = ?',
    (b.full_name ?? user.full_name).trim() || user.full_name, b.job_title ?? user.job_title, b.avatar_color ?? user.avatar_color, prefs, b.birth_date ?? user.birth_date ?? '', user.id);
  return { ok: true };
});
route('POST', '/api/me/presence', async (req, res, { user }) => {
  const b = await readJson(req);
  if (!['travail', 'pause', 'reunion', 'absent', 'conge', 'teletravail', 'tournage', 'autre'].includes(b.presence)) throw httpError(400, 'Statut inconnu');
  run('UPDATE users SET presence = ?, presence_note = ?, presence_at = ? WHERE id = ?', b.presence, String(b.note || '').slice(0, 80), nowIso(), user.id);
  return { ok: true };
});
route('POST', '/api/me/password', async (req, res, { user }) => {
  const b = await readJson(req);
  if (!checkPassword(String(b.current || ''), user.password_hash)) throw httpError(400, 'Mot de passe actuel incorrect');
  if (String(b.next || '').length < 8) throw httpError(400, 'Le nouveau mot de passe doit faire au moins 8 caractères');
  run('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?', hashPassword(b.next), user.id);
  return { ok: true };
});
route('POST', '/api/me/avatar', async (req, res, { user }) => {
  const buf = await readBody(req, 3 * 1024 * 1024);
  const type = req.headers['content-type'] || '';
  if (!/^image\/(png|jpeg|webp|gif)$/.test(type)) throw httpError(400, 'Image PNG, JPEG, WebP ou GIF attendue');
  const dir = path.join(config.dataDir, 'avatars'); fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${user.id}.${type.split('/')[1]}`);
  for (const f of fs.readdirSync(dir)) if (f.startsWith(user.id)) fs.rmSync(path.join(dir, f));
  fs.writeFileSync(file, buf);
  run('UPDATE users SET avatar_path = ?, avatar_at = ? WHERE id = ?', path.basename(file) + '?v=' + Date.now(), nowIso(), user.id);
  return { ok: true };
});
route('GET', '/api/avatars/:file', (req, res, { params }) => {
  const f = path.join(config.dataDir, 'avatars', path.basename(params.file));
  if (!fs.existsSync(f)) throw httpError(404, 'Introuvable');
  res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'private, max-age=86400' });
  fs.createReadStream(f).pipe(res);
  return null;
});

/* --- Comptes (directeur de création) --- */
const adminOnly = (user) => { if (user.role !== 'admin') throw httpError(403, 'Réservé à la direction'); };
const cleanDuty = (v) => (v === undefined ? undefined : ['', 'directeur', 'dc', 'da'].includes(v) ? v : '');
const cleanBirth = (v) => { if (v === undefined) return undefined; if (v && !BIRTH_RE.test(v)) throw httpError(400, 'Date d’anniversaire invalide (jour et mois)'); return v || ''; };
route('POST', '/api/users', async (req, res, { user }) => {
  adminOnly(user);
  const b = await readJson(req);
  if (!b.full_name?.trim() || !b.email?.trim()) throw httpError(400, 'Nom et e-mail requis');
  if (!['commercial', 'crea', 'admin', 'trafic'].includes(b.role)) throw httpError(400, 'Rôle inconnu');
  if (String(b.password || '').length < 8) throw httpError(400, 'Mot de passe provisoire : 8 caractères minimum');
  if (one('SELECT 1 FROM users WHERE email = ?', b.email.trim())) throw httpError(400, 'Cette adresse e-mail est déjà utilisée');
  const id = uid();
  run('INSERT INTO users (id, email, full_name, role, job_title, password_hash, must_change_password, birth_date, takes_briefs, duty) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)',
    id, b.email.trim(), b.full_name.trim(), b.role, b.job_title || '', hashPassword(b.password), cleanBirth(b.birth_date) || '', b.takes_briefs === false ? 0 : 1, cleanDuty(b.duty) ?? '');
  logActivity(user.id, null, 'compte_cree', b.full_name);
  return { id };
});
route('PATCH', '/api/users/:id', async (req, res, { user, params }) => {
  adminOnly(user);
  const b = await readJson(req);
  const u = one('SELECT * FROM users WHERE id = ?', params.id); if (!u) throw httpError(404, 'Compte introuvable');
  if (u.id === user.id && (b.role && b.role !== 'admin' || b.active === false)) throw httpError(400, 'Vous ne pouvez pas retirer vos propres droits administrateur');
  if (b.role && !['commercial', 'crea', 'admin', 'trafic'].includes(b.role)) throw httpError(400, 'Rôle inconnu');
  const birth = cleanBirth(b.birth_date);
  run('UPDATE users SET full_name = ?, role = ?, job_title = ?, active = ?, birth_date = ?, takes_briefs = ?, duty = ? WHERE id = ?',
    b.full_name ?? u.full_name, b.role ?? u.role, b.job_title ?? u.job_title, b.active === undefined ? u.active : (b.active ? 1 : 0),
    birth ?? u.birth_date ?? '', b.takes_briefs === undefined ? u.takes_briefs : (b.takes_briefs ? 1 : 0), cleanDuty(b.duty) ?? u.duty ?? '', u.id);
  if (b.active === false) run('DELETE FROM sessions WHERE user_id = ?', u.id);
  logActivity(user.id, null, 'compte_modifie', u.full_name);
  return { ok: true };
});
route('POST', '/api/users/:id/password', async (req, res, { user, params }) => {
  adminOnly(user);
  const b = await readJson(req);
  if (String(b.password || '').length < 8) throw httpError(400, '8 caractères minimum');
  run('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?', hashPassword(b.password), params.id);
  run('DELETE FROM sessions WHERE user_id = ?', params.id);
  return { ok: true };
});
route('PATCH', '/api/settings', async (req, res, { user }) => {
  adminOnly(user);
  const b = await readJson(req);
  if (b.report_hour !== undefined) { const h = Number(b.report_hour); if (!(h >= 8 && h <= 22)) throw httpError(400, 'Heure entre 8 et 22'); setSetting('report_hour', h); }
  if (b.agency !== undefined) setSetting('agency', String(b.agency).slice(0, 60));
  if (b.feed_on !== undefined) setSetting('feed_on', b.feed_on ? '1' : '0');
  if (b.hours !== undefined) {
    const h = b.hours || {};
    const ok = ['start', 'lunch', 'back', 'end'].every((k) => /^\d{2}:\d{2}$/.test(h[k] || '')) && h.start < h.lunch && h.lunch <= h.back && h.back < h.end;
    if (!ok) throw httpError(400, 'Horaires invalides (arrivée < pause < reprise < départ)');
    setSetting('work_hours', JSON.stringify({ start: h.start, lunch: h.lunch, back: h.back, end: h.end }));
  }
  if (b.projects_share !== undefined) setSetting('projects_share', String(b.projects_share || '').trim().slice(0, 300));
  if (b.feed_url !== undefined) {
    const u = String(b.feed_url || '').trim() || DEFAULT_FEED;
    if (!/^https?:\/\/[^\s]+$/i.test(u)) throw httpError(400, 'L’adresse du flux doit commencer par http:// ou https://');
    if (u !== getSetting('feed_url', DEFAULT_FEED)) { setSetting('feed_url', u.slice(0, 500)); setSetting('feed_checked_at', ''); setSetting('feed_error', ''); }
  }
  return { ok: true };
});
route('POST', '/api/feed/refresh', async (req, res, { user }) => {
  adminOnly(user);
  const r = await feedTick({ force: true });
  return { ...r, status: feedStatus() };
});

/* --- Clients --- */
const clientEditor = (user) => { if (user.role === 'crea') throw httpError(403, 'Le carnet clients est réservé aux commerciaux et à la direction'); };
const cleanContacts = (list) => JSON.stringify((Array.isArray(list) ? list : []).slice(0, 20).map((c) => ({
  name: String(c?.name || '').slice(0, 80), role: String(c?.role || '').slice(0, 80), phone: String(c?.phone || '').slice(0, 40), email: String(c?.email || '').slice(0, 120),
})).filter((c) => c.name || c.phone || c.email));
route('POST', '/api/clients', async (req, res, { user }) => {
  clientEditor(user);
  const b = await readJson(req);
  if (!b.name?.trim()) throw httpError(400, 'Nom du client requis');
  const id = uid();
  run('INSERT INTO clients (id, name, contact, email, phone, sector, charte_url, notes, created_by, contacts, address, website) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id, b.name.trim(), b.contact || '', b.email || '', b.phone || '', b.sector || '', b.charte_url || '', b.notes || '', user.id, cleanContacts(b.contacts), b.address || '', b.website || '');
  logActivity(user.id, null, 'client_cree', b.name);
  return one('SELECT * FROM clients WHERE id = ?', id);
});
route('PATCH', '/api/clients/:id', async (req, res, { user, params }) => {
  clientEditor(user);
  const b = await readJson(req);
  const c = one('SELECT * FROM clients WHERE id = ?', params.id); if (!c) throw httpError(404, 'Client introuvable');
  const v = { ...c, ...b };
  if (!String(v.name || '').trim()) throw httpError(400, 'Nom du client requis');
  run('UPDATE clients SET name = ?, contact = ?, email = ?, phone = ?, sector = ?, charte_url = ?, notes = ?, contacts = ?, address = ?, website = ? WHERE id = ?',
    String(v.name).trim(), v.contact || '', v.email || '', v.phone || '', v.sector || '', v.charte_url || '', v.notes || '', b.contacts === undefined ? c.contacts : cleanContacts(b.contacts), v.address || '', v.website || '', c.id);
  return { ok: true };
});

route('POST', '/api/clients/:id/logo', async (req, res, { user, params }) => {
  clientEditor(user);
  const c = one('SELECT * FROM clients WHERE id = ?', params.id); if (!c) throw httpError(404, 'Client introuvable');
  const name = saveImage(await readBody(req, 3 * 1024 * 1024), req.headers['content-type'], 'logo');
  dropImage(c.logo_path);
  run('UPDATE clients SET logo_path = ? WHERE id = ?', name, c.id);
  return { ok: true };
});
route('DELETE', '/api/clients/:id/logo', (req, res, { user, params }) => {
  clientEditor(user);
  const c = one('SELECT * FROM clients WHERE id = ?', params.id); if (!c) throw httpError(404, 'Client introuvable');
  dropImage(c.logo_path); run('UPDATE clients SET logo_path = NULL WHERE id = ?', c.id);
  return { ok: true };
});
route('GET', '/api/images/:file', (req, res, { params }) => {
  const f = path.join(IMG_DIR(), path.basename(params.file));
  if (!fs.existsSync(f)) throw httpError(404, 'Image introuvable');
  res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'private, max-age=604800, immutable' });
  fs.createReadStream(f).pipe(res);
  return null;
});

/* --- À la une, Secret Santa, badges --- */
/** Vérifie et nettoie un contenu (création ou modification). */
function cleanPost(b, user, cur = {}) {
  const isAdmin = user.role === 'admin';
  const kind = b.kind === undefined ? cur.kind : (POST_KINDS.includes(b.kind) && b.kind !== 'santa' ? b.kind : 'news');
  if (STUDIO_KINDS.includes(kind) && !isAdmin) throw httpError(403, 'Les communiqués et les sondages sont réservés à la Direction');
  const title = String(b.title ?? cur.title ?? '').trim();
  if (!title) throw httpError(400, 'Donnez un titre');
  const url = String(b.url ?? cur.url ?? '').trim();
  if (url && !/^https?:\/\//i.test(url)) throw httpError(400, 'Le lien doit commencer par http:// ou https://');
  const eventDate = b.event_date === undefined ? cur.event_date : (b.event_date || null);
  if (eventDate && !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) throw httpError(400, 'Date invalide');
  const iso = (v, label) => { if (!v) return null; const t = new Date(v); if (Number.isNaN(t.getTime())) throw httpError(400, `${label} invalide`); return t.toISOString(); };
  const raw = b.data === undefined ? safeJson(cur.data, {}) : (b.data && typeof b.data === 'object' ? b.data : {});
  const data = {};
  const str = (v, n) => String(v ?? '').trim().slice(0, n);
  if (raw.time && /^\d{2}:\d{2}$/.test(raw.time)) data.time = raw.time;
  if (raw.place) data.place = str(raw.place, 120);
  if (raw.color && /^#[0-9a-f]{6}$/i.test(raw.color)) data.color = raw.color;
  if (raw.emoji) data.emoji = str(raw.emoji, 8);
  if (raw.cta) data.cta = str(raw.cta, 40);
  if (Array.isArray(raw.people)) data.people = raw.people.filter((x) => typeof x === 'string').slice(0, 20);
  if (raw.rsvp) data.rsvp = true;
  if (raw.ack) data.ack = true;
  if (raw.level && ['info', 'important', 'urgent'].includes(raw.level)) data.level = raw.level;
  if (raw.notify && isAdmin) data.notify = true;
  if (kind === 'poll') {
    data.options = (Array.isArray(raw.options) ? raw.options : []).map((o) => str(o, 80)).filter(Boolean).slice(0, 8);
    if (data.options.length < 2) throw httpError(400, 'Un sondage a besoin d’au moins 2 réponses');
    data.multi = !!raw.multi; data.anonymous = !!raw.anonymous;
    data.closes = iso(raw.closes, 'Date de fin du sondage');
  }
  const status = (b.status ?? cur.status) === 'draft' && isAdmin ? 'draft' : 'published';
  return {
    kind, title: title.slice(0, 140), body: String(b.body ?? cur.body ?? '').slice(0, 4000), url: url.slice(0, 500), event_date: eventDate,
    pinned: (b.pinned === undefined ? !!cur.pinned : !!b.pinned) && isAdmin ? 1 : 0,
    data: JSON.stringify(data), status,
    publish_at: isAdmin ? iso(b.publish_at === undefined ? cur.publish_at : b.publish_at, 'Date de publication') : null,
    expires_at: isAdmin ? iso(b.expires_at === undefined ? cur.expires_at : b.expires_at, 'Date de fin') : null,
  };
}
/** Prévient l'équipe d'un nouveau contenu (au moment où il devient visible). */
function announcePost(p, user, kind) {
  const everyone = all('SELECT id FROM users WHERE active = 1').map((r) => r.id).filter((u) => u !== user.id);
  const label = { communique: '📣 Communiqué', poll: '📊 Sondage', event: '📅 Événement', bravo: '👏 Bravo', pub: '🎬 Actu créa', news: '✨ À la une' }[kind] || '✨ À la une';
  notify(everyone, null, 'post', `${label} : « ${p.title} » (${user.full_name})`, 'home');
}
route('POST', '/api/posts', async (req, res, { user }) => {
  const b = await readJson(req);
  const p = cleanPost(b, user);
  const id = uid();
  run('INSERT INTO posts (id, kind, title, body, url, pinned, event_date, created_by, data, status, publish_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id, p.kind, p.title, p.body, p.url, p.pinned, p.event_date, user.id, p.data, p.status, p.publish_at, p.expires_at);
  logActivity(user.id, null, 'post_publie', p.title);
  // Notifier tout le monde : seulement pour un contenu publié tout de suite (un contenu programmé est annoncé à son heure).
  if (b.notify && user.role === 'admin' && p.status === 'published' && !p.publish_at) { announcePost(p, user, p.kind); run('UPDATE posts SET announced = 1 WHERE id = ?', id); }
  return { id };
});
const postOwner = (user, id) => {
  const p = one('SELECT * FROM posts WHERE id = ?', id); if (!p) throw httpError(404, 'Publication introuvable');
  if (p.created_by !== user.id && user.role !== 'admin') throw httpError(403, 'Seule la personne qui a publié (ou la direction) peut faire cela');
  return p;
};
route('POST', '/api/posts/:id/image', async (req, res, { user, params }) => {
  const p = postOwner(user, params.id);
  const name = saveImage(await readBody(req, 5 * 1024 * 1024), req.headers['content-type'], 'une');
  dropImage(p.image_path);
  run('UPDATE posts SET image_path = ? WHERE id = ?', name, p.id);
  return { ok: true };
});
route('PATCH', '/api/posts/:id', async (req, res, { user, params }) => {
  const p = postOwner(user, params.id);
  const b = await readJson(req);
  if (b.pinned !== undefined && user.role !== 'admin') throw httpError(403, 'Seule la direction peut épingler');
  if (p.guid) { run('UPDATE posts SET pinned = ? WHERE id = ?', b.pinned === undefined ? p.pinned : (b.pinned ? 1 : 0), p.id); return { ok: true }; }
  const n = cleanPost(b, user, p);
  run('UPDATE posts SET kind = ?, title = ?, body = ?, url = ?, pinned = ?, event_date = ?, data = ?, status = ?, publish_at = ?, expires_at = ?, updated_at = ? WHERE id = ?',
    n.kind, n.title, n.body, n.url, n.pinned, n.event_date, n.data, n.status, n.publish_at, n.expires_at, nowIso(), p.id);
  // Un brouillon qui part en publication : on prévient l'équipe si demandé.
  if (b.notify && user.role === 'admin' && !p.announced && n.status === 'published' && !n.publish_at) { announcePost(n, user, n.kind); run('UPDATE posts SET announced = 1 WHERE id = ?', p.id); }
  return { ok: true };
});
route('POST', '/api/posts/:id/vote', async (req, res, { user, params }) => {
  const p = one('SELECT * FROM posts WHERE id = ? AND kind = ?', params.id, 'poll'); if (!p) throw httpError(404, 'Sondage introuvable');
  const d = safeJson(p.data, {});
  if (d.closes && d.closes < nowIso()) throw httpError(400, 'Ce sondage est terminé');
  const b = await readJson(req);
  let choices = (Array.isArray(b.choices) ? b.choices : []).map(Number).filter((i) => Number.isInteger(i) && i >= 0 && i < (d.options || []).length);
  if (!d.multi) choices = choices.slice(0, 1);
  tx(() => {
    run('DELETE FROM post_votes WHERE post_id = ? AND user_id = ?', p.id, user.id);
    for (const c of new Set(choices)) run('INSERT INTO post_votes (post_id, user_id, choice) VALUES (?, ?, ?)', p.id, user.id, c);
  });
  return { ok: true };
});
route('POST', '/api/posts/:id/rsvp', async (req, res, { user, params }) => {
  const p = one('SELECT * FROM posts WHERE id = ?', params.id); if (!p) throw httpError(404, 'Événement introuvable');
  const { answer } = await readJson(req);
  if (!answer) run('DELETE FROM post_rsvps WHERE post_id = ? AND user_id = ?', p.id, user.id);
  else if (['oui', 'peut-etre', 'non'].includes(answer)) run('INSERT INTO post_rsvps (post_id, user_id, answer) VALUES (?, ?, ?) ON CONFLICT(post_id, user_id) DO UPDATE SET answer = excluded.answer', p.id, user.id, answer);
  else throw httpError(400, 'Réponse inconnue');
  return { ok: true };
});
route('POST', '/api/posts/:id/read', (req, res, { user, params }) => {
  if (!one('SELECT 1 FROM posts WHERE id = ?', params.id)) throw httpError(404, 'Communiqué introuvable');
  run('INSERT OR IGNORE INTO post_reads (post_id, user_id) VALUES (?, ?)', params.id, user.id);
  return { ok: true };
});
route('DELETE', '/api/posts/:id', (req, res, { user, params }) => {
  const p = postOwner(user, params.id);
  dropImage(p.image_path);
  // Un article de l'actu créa est seulement masqué : sinon il reviendrait à la prochaine lecture du flux.
  if (p.guid) run('UPDATE posts SET hidden = 1, image_path = NULL, pinned = 0 WHERE id = ?', p.id);
  else run('DELETE FROM posts WHERE id = ?', p.id);
  if (p.kind === 'santa') santaCancel();
  return { ok: true };
});
route('POST', '/api/posts/:id/react', async (req, res, { user, params }) => {
  const b = await readJson(req);
  const emoji = String(b.emoji || '').slice(0, 16);
  if (!emoji || !one('SELECT 1 FROM posts WHERE id = ?', params.id)) throw httpError(400, 'Réaction impossible');
  if (one('SELECT 1 FROM post_reactions WHERE post_id = ? AND user_id = ? AND emoji = ?', params.id, user.id, emoji)) run('DELETE FROM post_reactions WHERE post_id = ? AND user_id = ? AND emoji = ?', params.id, user.id, emoji);
  else run('INSERT INTO post_reactions (post_id, user_id, emoji) VALUES (?, ?, ?)', params.id, user.id, emoji);
  return { ok: true };
});
route('POST', '/api/santa', async (req, res, { user }) => {
  adminOnly(user);
  const r = santaDraw(user, await readJson(req));
  logActivity(user.id, null, 'santa_tirage', `${r.count} participants`);
  return r;
});
route('DELETE', '/api/santa', (req, res, { user }) => { adminOnly(user); santaCancel(); return { ok: true }; });
route('POST', '/api/badges', async (req, res, { user }) => {
  adminOnly(user);
  const b = await readJson(req);
  const label = String(b.label || '').trim(); const emoji = String(b.emoji || '').trim().slice(0, 16);
  if (!label || !emoji || !one('SELECT 1 FROM users WHERE id = ? AND active = 1', b.user_id)) throw httpError(400, 'Choisissez la personne, l’emoji et le nom du badge');
  run('INSERT INTO badges (id, user_id, emoji, label, month, given_by) VALUES (?, ?, ?, ?, ?, ?)', uid(), b.user_id, emoji, label.slice(0, 60), monthKey(), user.id);
  notify([b.user_id], null, 'badge', `${emoji} Nouveau badge du mois : « ${label.slice(0, 60)} », décerné par ${user.full_name}. Il brille sous votre photo !`, 'home');
  return { ok: true };
});
route('DELETE', '/api/badges/:id', (req, res, { user, params }) => { adminOnly(user); run('DELETE FROM badges WHERE id = ?', params.id); return { ok: true }; });

/* --- Briefs --- */
function setAssignees(id, ids) {
  run('DELETE FROM brief_assignees WHERE brief_id = ?', id);
  for (const u of [...new Set(ids || [])]) if (one('SELECT 1 FROM users WHERE id = ?', u)) run('INSERT INTO brief_assignees (brief_id, user_id) VALUES (?, ?)', id, u);
}
const cleanKind = (k, d = 'tactique') => (BRIEF_KINDS.includes(k) ? k : d);
const cleanOral = (v) => (v && ORAL_RE.test(v) ? v : null);
route('POST', '/api/briefs', async (req, res, { user }) => {
  const b = await readJson(req);
  if (!b.project_name?.trim()) throw httpError(400, 'Nom du projet requis');
  const id = tx(() => {
    const r = run('INSERT INTO briefs (project_name, client_id, data, deadline, priority, status, created_by, kind, dossier_ref, oral_at, oral_place) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      b.project_name.trim(), b.client_id || null, JSON.stringify(pickBriefData(b)), b.deadline || null, b.priority === 'urgente' ? 'urgente' : 'normale', 'brouillon', user.id,
      cleanKind(b.kind), String(b.dossier_ref || '').trim().slice(0, 40), cleanOral(b.oral_at), String(b.oral_place || '').trim().slice(0, 80));
    const newId = Number(r.lastInsertRowid);
    setAssignees(newId, b.assignees);
    logActivity(user.id, newId, 'brief_cree', b.project_name);
    return newId;
  });
  return getBrief(id);
});
route('PATCH', '/api/briefs/:id', async (req, res, { user, params }) => {
  const cur = one('SELECT * FROM briefs WHERE id = ?', params.id); if (!cur) throw httpError(404, 'Brief introuvable');
  if (cur.created_by !== user.id && user.role !== 'admin') throw httpError(403, 'Seul l’auteur du brief ou la direction peut le modifier');
  const b = await readJson(req);
  const data = { ...safeJson(cur.data, {}), ...pickBriefData(b) };
  const oralAt = b.oral_at === undefined ? cur.oral_at : cleanOral(b.oral_at);
  const oralPlace = b.oral_place === undefined ? cur.oral_place : String(b.oral_place || '').trim().slice(0, 80);
  const oralChanged = oralAt !== cur.oral_at || oralPlace !== cur.oral_place;
  tx(() => {
    run('UPDATE briefs SET project_name = ?, client_id = ?, data = ?, deadline = ?, priority = ?, kind = ?, dossier_ref = ?, oral_at = ?, oral_place = ?, updated_at = ? WHERE id = ?',
      (b.project_name ?? cur.project_name).trim(), b.client_id ?? cur.client_id, JSON.stringify(data), b.deadline === undefined ? cur.deadline : (b.deadline || null),
      b.priority ? (b.priority === 'urgente' ? 'urgente' : 'normale') : cur.priority, cleanKind(b.kind, cur.kind), b.dossier_ref === undefined ? cur.dossier_ref : String(b.dossier_ref || '').trim().slice(0, 40),
      oralAt, oralPlace, nowIso(), cur.id);
    if (oralChanged) run('UPDATE briefs SET oral_reminded = 0, oral_done_at = NULL WHERE id = ?', cur.id);
    if (Array.isArray(b.assignees)) setAssignees(cur.id, b.assignees);
    if (cur.status !== 'brouillon') { postMessage(`brief:${cur.id}`, null, `${user.full_name} a mis à jour le brief`, 'system'); }
  });
  if (cur.status !== 'brouillon') notify(all('SELECT user_id FROM brief_assignees WHERE brief_id = ?', cur.id).map((r) => r.user_id).filter((u) => u !== user.id), cur.id, 'updated', `${user.full_name} a mis à jour « ${cur.project_name} »`);
  return getBrief(cur.id);
});
route('DELETE', '/api/briefs/:id', (req, res, { user, params }) => {
  const cur = one('SELECT * FROM briefs WHERE id = ?', params.id); if (!cur) throw httpError(404, 'Brief introuvable');
  if (!(user.role === 'admin' || (cur.created_by === user.id && cur.status === 'brouillon'))) throw httpError(403, 'Suppression non autorisée');
  // Les fichiers du dossier projet restent sur le disque, par sécurité.
  tx(() => { run('DELETE FROM briefs WHERE id = ?', cur.id); run('DELETE FROM messages WHERE channel = ?', `brief:${cur.id}`); run('DELETE FROM notifications WHERE brief_id = ?', cur.id); });
  logActivity(user.id, null, 'brief_supprime', cur.project_name);
  return { ok: true };
});
route('POST', '/api/briefs/:id/action', async (req, res, { user, params }) => {
  const b = await readJson(req);
  return briefAction(user, Number(params.id), b.action, b);
});

/* --- Fichiers --- */
route('POST', '/api/briefs/:id/files', async (req, res, { user, params, query }) => {
  const b = one('SELECT * FROM briefs WHERE id = ?', params.id); if (!b) throw httpError(404, 'Brief introuvable');
  const folder = query.get('folder');
  if (!['jpeg', 'montage', 'source'].includes(folder)) throw httpError(400, 'Dossier inconnu');
  const tag = ['pj', 'charte'].includes(query.get('tag')) ? query.get('tag') : null;
  const buf = await readBody(req, config.maxUploadMb * 1024 * 1024);
  const id = storeFile(b, folder, query.get('name'), buf, user.id, tag);
  return { id };
});
route('POST', '/api/briefs/:id/links', async (req, res, { user, params }) => {
  const b = await readJson(req);
  if (!['jpeg', 'montage', 'source'].includes(b.folder) || !b.url?.trim()) throw httpError(400, 'Lien incomplet');
  run('INSERT INTO files (id, brief_id, folder, tag, name, url, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?)', uid(), params.id, b.folder, b.tag || null, (b.name || b.url).trim(), b.url.trim(), user.id);
  return { ok: true };
});
route('DELETE', '/api/files/:id', (req, res, { user, params }) => {
  const f = one('SELECT * FROM files WHERE id = ?', params.id); if (!f) throw httpError(404, 'Fichier introuvable');
  if (f.uploaded_by !== user.id && user.role !== 'admin') throw httpError(403, 'Seule la personne qui a déposé le fichier peut le retirer');
  if (f.path) {
    // On ne détruit rien : le fichier part dans la corbeille FACTORAMA du serveur.
    const from = absPath(f.path);
    if (fs.existsSync(from)) {
      const bin = path.join(config.dataDir, 'corbeille', new Date().toISOString().slice(0, 10)); fs.mkdirSync(bin, { recursive: true });
      fs.renameSync(from, path.join(bin, `${Date.now()}-${path.basename(from)}`));
    }
  }
  run('DELETE FROM files WHERE id = ?', f.id);
  return { ok: true };
});
route('GET', '/api/files/:id', (req, res, { params, query }) => {
  const f = one('SELECT * FROM files WHERE id = ?', params.id); if (!f?.path) throw httpError(404, 'Fichier introuvable');
  const p = absPath(f.path);
  if (!fs.existsSync(p)) throw httpError(404, 'Le fichier n’est plus sur le serveur');
  const inline = query.get('inline') === '1';
  res.writeHead(200, {
    ...SECURITY_HEADERS, 'Content-Type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream', 'Content-Length': fs.statSync(p).size,
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`, 'Cache-Control': 'private, no-store',
  });
  fs.createReadStream(p).pipe(res);
  return null;
});

/* --- Messages (chat) --- */
route('POST', '/api/messages', async (req, res, { user }) => {
  const b = await readJson(req);
  const channel = String(b.channel || '');
  if (!/^(general|crea|commerciaux|brief:\d+|dm:[\w-]+:[\w-]+)$/.test(channel)) throw httpError(400, 'Canal inconnu');
  const body = String(b.body || '').slice(0, 4000);
  if (!body.trim() && !b.gif) throw httpError(400, 'Message vide');
  if (channel.startsWith('dm:')) {
    const pair = channel.split(':').slice(1);
    if (!pair.includes(user.id) || pair[0] > pair[1] || pair[0] === pair[1] || !one('SELECT 1 FROM users WHERE id = ?', pair.find((u) => u !== user.id))) throw httpError(403, 'Conversation privée inaccessible');
  }
  const id = postMessage(channel, user.id, body, 'msg', b.gif ? String(b.gif).slice(0, 80) : null);
  run('INSERT INTO channel_reads (user_id, channel, last_read_at) VALUES (?, ?, ?) ON CONFLICT(user_id, channel) DO UPDATE SET last_read_at = excluded.last_read_at', user.id, channel, nowIso());
  // Notifications : fil d'un brief → les personnes du brief ; mentions @Prénom → la personne.
  const preview = body.trim() ? body.slice(0, 90) : 'a envoyé un GIF';
  if (channel.startsWith('brief:')) {
    const bid = Number(channel.slice(6)); const br = one('SELECT * FROM briefs WHERE id = ?', bid);
    if (br) notify(loopOf(serializeBrief(br)).filter((u) => u !== user.id), bid, 'message', `${user.full_name} : ${preview}`);
  } else if (channel.startsWith('dm:')) {
    notify(channel.split(':').slice(1).filter((u) => u !== user.id), null, 'dm', `${user.full_name} : ${preview}`, channel);
  }
  const mentioned = all('SELECT id, full_name FROM users WHERE active = 1').filter((u) => u.id !== user.id && body.toLowerCase().includes('@' + u.full_name.split(' ')[0].toLowerCase()));
  if (mentioned.length && !channel.startsWith('dm:')) notify(mentioned.map((u) => u.id), channel.startsWith('brief:') ? Number(channel.slice(6)) : null, 'mention', `${user.full_name} vous a mentionné : ${preview}`, channel);
  return { id };
});
route('POST', '/api/messages/:id/react', async (req, res, { user, params }) => {
  const b = await readJson(req);
  const emoji = String(b.emoji || '').slice(0, 16); if (!emoji) throw httpError(400, 'Emoji manquant');
  const msg = one('SELECT channel FROM messages WHERE id = ?', params.id);
  if (!msg || (msg.channel.startsWith('dm:') && !msg.channel.split(':').includes(user.id))) throw httpError(404, 'Message introuvable');
  if (one('SELECT 1 FROM reactions WHERE message_id = ? AND user_id = ? AND emoji = ?', params.id, user.id, emoji)) run('DELETE FROM reactions WHERE message_id = ? AND user_id = ? AND emoji = ?', params.id, user.id, emoji);
  else run('INSERT INTO reactions (message_id, user_id, emoji) VALUES (?, ?, ?)', params.id, user.id, emoji);
  return { ok: true };
});
route('POST', '/api/channels/read', async (req, res, { user }) => {
  const b = await readJson(req);
  // Lu jusqu'au dernier message du canal (même si une horloge de poste est en avance).
  const lastMsg = one('SELECT MAX(created_at) AS t FROM messages WHERE channel = ?', String(b.channel))?.t || '';
  run('INSERT INTO channel_reads (user_id, channel, last_read_at) VALUES (?, ?, ?) ON CONFLICT(user_id, channel) DO UPDATE SET last_read_at = excluded.last_read_at', user.id, String(b.channel), lastMsg > nowIso() ? lastMsg : nowIso());
  sendTo([user.id], 'lu', {}); // Brio sur le bureau met son compteur à jour
  return { ok: true, silent: true };
});

/* --- GIF (bibliothèque locale) --- */
route('POST', '/api/gifs', async (req, res, { user, query }) => {
  const type = req.headers['content-type'] || '';
  if (!/^image\/(gif|webp|png)$/.test(type)) throw httpError(400, 'GIF, WebP ou PNG animé attendu');
  const buf = await readBody(req, 12 * 1024 * 1024);
  const dir = path.join(config.dataDir, 'gifs'); fs.mkdirSync(dir, { recursive: true });
  const id = uid(); const file = `${id}.${type.split('/')[1]}`;
  fs.writeFileSync(path.join(dir, file), buf);
  run('INSERT INTO gifs (id, name, path, mime, uploaded_by) VALUES (?, ?, ?, ?, ?)', id, safeName(query.get('name') || 'GIF').slice(0, 60), file, type, user.id);
  return { id };
});
route('GET', '/api/gifs/:id', (req, res, { params }) => {
  const g = one('SELECT * FROM gifs WHERE id = ?', params.id); if (!g) throw httpError(404, 'GIF introuvable');
  res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': g.mime, 'Cache-Control': 'private, max-age=604800' });
  fs.createReadStream(path.join(config.dataDir, 'gifs', g.path)).pipe(res);
  return null;
});
route('DELETE', '/api/gifs/:id', (req, res, { user, params }) => {
  const g = one('SELECT * FROM gifs WHERE id = ?', params.id); if (!g) throw httpError(404, 'GIF introuvable');
  if (g.uploaded_by !== user.id && user.role !== 'admin') throw httpError(403, 'Non autorisé');
  run('DELETE FROM gifs WHERE id = ?', g.id); fs.rmSync(path.join(config.dataDir, 'gifs', g.path), { force: true });
  return { ok: true };
});

/* --- Notifications --- */
route('POST', '/api/notifications/read', async (req, res, { user }) => {
  const b = await readJson(req);
  if (b.all) run('UPDATE notifications SET read = 1 WHERE user_id = ?', user.id);
  else for (const id of b.ids || []) run('UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?', id, user.id);
  return { ok: true };
});

/* --- Temps passé --- */
function stopRunning(userId) {
  const r = one('SELECT * FROM time_entries WHERE user_id = ? AND ended_at IS NULL AND started_at IS NOT NULL', userId);
  if (!r) return null;
  const end = new Date();
  const minutes = Math.max(1, Math.round((end - new Date(r.started_at)) / 60000));
  run('UPDATE time_entries SET ended_at = ?, minutes = ? WHERE id = ?', end.toISOString(), minutes, r.id);
  return r.id;
}
route('POST', '/api/time/start', async (req, res, { user }) => {
  const b = await readJson(req);
  if (b.brief_id && !one('SELECT 1 FROM briefs WHERE id = ?', b.brief_id)) throw httpError(400, 'Brief introuvable');
  const task = b.task_id ? one('SELECT * FROM tasks WHERE id = ?', b.task_id) : null;
  if (b.task_id && (!task || task.brief_id !== Number(b.brief_id))) throw httpError(400, 'Tâche introuvable');
  // Déjà en route sur cette tâche : rien à faire (la carte rouverte relance le chrono sans doublon).
  const cur = one('SELECT * FROM time_entries WHERE user_id = ? AND ended_at IS NULL AND started_at IS NOT NULL', user.id);
  if (cur && task && cur.task_id === task.id) return { id: cur.id, silent: true };
  stopRunning(user.id);
  const id = uid();
  run("INSERT INTO time_entries (id, user_id, brief_id, activity, note, day, started_at, source, task_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    id, user.id, b.brief_id || null, b.activity || (task?.kind === 'tournage' ? 'Tournage' : 'Création graphique'), b.note || (task ? task.title : ''), localDay(), nowIso(), task?.kind === 'tournage' ? 'tournage' : 'chrono', task?.id || null);
  if (task && !one('SELECT 1 FROM task_events WHERE task_id = ? AND kind = ?', task.id, 'demarree')) taskEvent(task, user.id, 'demarree', `Démarrée par ${user.full_name}`);
  // Premier chrono sur un projet envoyé : le projet démarre (dossier créé sur le serveur).
  const br = b.brief_id && one('SELECT * FROM briefs WHERE id = ?', b.brief_id);
  if (br?.status === 'envoye' && one('SELECT 1 FROM brief_assignees WHERE brief_id = ? AND user_id = ?', br.id, user.id)) {
    try { briefAction(user, br.id, 'start'); } catch (e) { console.error('Démarrage auto :', e.message); }
  }
  touchDay(user.id);
  return { id };
});
route('POST', '/api/time/stop', async (req, res, { user }) => {
  const b = await readJson(req);
  // « Pause auto » envoyée par une carte qu'on ferme : on n'arrête que le chrono de cette tâche (jamais un tournage).
  const cur = one('SELECT * FROM time_entries WHERE user_id = ? AND ended_at IS NULL AND started_at IS NOT NULL', user.id);
  if (b.task_id && (!cur || cur.task_id !== b.task_id || cur.source === 'tournage')) return { id: null, silent: true };
  return { id: stopRunning(user.id) };
});

/* --- La journée : chrono de présence, fin de journée --- */
route('POST', '/api/day/end', (req, res, { user }) => {
  stopRunning(user.id);
  touchDay(user.id);
  run('UPDATE workdays SET ended_at = ? WHERE user_id = ? AND day = ?', nowIso(), user.id, localDay());
  return { ok: true };
});
route('POST', '/api/day/resume', (req, res, { user }) => {
  run('UPDATE workdays SET ended_at = NULL WHERE user_id = ? AND day = ?', user.id, localDay());
  return { ok: true };
});

/* --- Dossiers du serveur : choisir un dossier de livraison, déposer le fichier final --- */
const fsReader = (user) => { if (!user) throw httpError(401, 'Session expirée'); };
route('GET', '/api/fs', (req, res, { user, query }) => {
  fsReader(user);
  const rel = cleanRel(query.get('path'));
  return { path: rel, ...listDir(rel), share: projectsShare() };
});
route('POST', '/api/fs/mkdir', async (req, res, { user }) => {
  if (user.role === 'crea') throw httpError(403, 'Les dossiers de livraison sont créés par les commerciaux');
  const b = await readJson(req);
  const parent = cleanRel(b.path);
  const name = safeName(b.name).trim();
  if (!name || name === '_') throw httpError(400, 'Donnez un nom au dossier');
  const rel = path.join(parent, name);
  fs.mkdirSync(absPath(rel), { recursive: true });
  return { path: rel, silent: true };
});
route('GET', '/api/fs/file', (req, res, { query }) => {
  const rel = cleanRel(query.get('path'));
  const p = absPath(rel);
  if (!rel || !fs.existsSync(p) || !fs.statSync(p).isFile()) throw httpError(404, 'Fichier introuvable');
  const inline = query.get('inline') === '1';
  res.writeHead(200, {
    ...SECURITY_HEADERS, 'Content-Type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream', 'Content-Length': fs.statSync(p).size,
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(path.basename(p))}`, 'Cache-Control': 'private, no-store',
  });
  fs.createReadStream(p).pipe(res);
  return null;
});
const taskOf = (id) => {
  const t = one('SELECT * FROM tasks WHERE id = ?', id); if (!t) throw httpError(404, 'Tâche introuvable');
  const b = getBrief(t.brief_id); return { t, b };
};
route('GET', '/api/tasks/:id/files', (req, res, { user, params }) => {
  const { t, b } = taskOf(params.id);
  const dir = deliveryDir(t, b, user.id);
  return { path: dir, share: projectsShare(), ...listDir(dir) };
});
route('POST', '/api/tasks/:id/files', async (req, res, { user, params, query }) => {
  const { t, b } = taskOf(params.id);
  if (!b.assignees.includes(user.id) && b.created_by !== user.id && user.role !== 'admin') throw httpError(403, 'Seuls les créas du projet déposent ici');
  const dir = absPath(deliveryDir(t, b, user.id));
  const buf = await readBody(req, config.maxUploadMb * 1024 * 1024);
  const name = safeName(query.get('name'));
  let target = path.join(dir, name);
  const ext = path.extname(name); const stem = name.slice(0, name.length - ext.length);
  for (let i = 2; fs.existsSync(target); i++) target = path.join(dir, `${stem} (${i})${ext}`);
  fs.writeFileSync(target, buf);
  taskEvent(t, user.id, 'fichier', `Fichier déposé : ${path.basename(target)}`);
  return { name: path.basename(target) };
});
route('GET', '/api/tasks/:id/events', (req, res, { params }) => {
  const { t } = taskOf(params.id);
  return { events: all('SELECT * FROM task_events WHERE task_id = ? ORDER BY created_at', t.id) };
});
route('POST', '/api/time', async (req, res, { user }) => {
  const b = await readJson(req);
  const minutes = Math.round(Number(b.minutes));
  if (!(minutes > 0 && minutes <= 24 * 60)) throw httpError(400, 'Durée invalide');
  if (b.brief_id && !one('SELECT 1 FROM briefs WHERE id = ?', b.brief_id)) throw httpError(400, 'Brief introuvable');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.day || '')) throw httpError(400, 'Date invalide');
  const owner = user.role === 'admin' && b.user_id ? b.user_id : user.id;
  run("INSERT INTO time_entries (id, user_id, brief_id, activity, note, day, minutes, source) VALUES (?, ?, ?, ?, ?, ?, ?, 'manuel')",
    uid(), owner, b.brief_id || null, b.activity || 'Autre', b.note || '', b.day, minutes);
  return { ok: true };
});
route('PATCH', '/api/time/:id', async (req, res, { user, params }) => {
  const t = one('SELECT * FROM time_entries WHERE id = ?', params.id); if (!t) throw httpError(404, 'Entrée introuvable');
  if (t.user_id !== user.id && user.role !== 'admin') throw httpError(403, 'Non autorisé');
  const b = await readJson(req);
  const minutes = b.minutes !== undefined ? Math.round(Number(b.minutes)) : t.minutes;
  if (t.ended_at || !t.started_at) { if (!(minutes > 0 && minutes <= 1440)) throw httpError(400, 'Durée invalide'); }
  run('UPDATE time_entries SET brief_id = ?, activity = ?, note = ?, minutes = ?, day = ? WHERE id = ?',
    b.brief_id === undefined ? t.brief_id : (b.brief_id || null), b.activity ?? t.activity, b.note ?? t.note, minutes, b.day ?? t.day, t.id);
  return { ok: true };
});
route('DELETE', '/api/time/:id', (req, res, { user, params }) => {
  const t = one('SELECT * FROM time_entries WHERE id = ?', params.id); if (!t) throw httpError(404, 'Entrée introuvable');
  if (t.user_id !== user.id && user.role !== 'admin') throw httpError(403, 'Non autorisé');
  run('DELETE FROM time_entries WHERE id = ?', t.id);
  return { ok: true };
});

/* --- Congés --- */
route('POST', '/api/leaves', async (req, res, { user }) => {
  const b = await readJson(req);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.start_date || '') || !/^\d{4}-\d{2}-\d{2}$/.test(b.end_date || '') || b.end_date < b.start_date) throw httpError(400, 'Dates invalides');
  const owner = user.role === 'admin' && b.user_id ? b.user_id : user.id;
  const kind = ['conge', 'rtt', 'maladie', 'formation', 'deplacement', 'autre'].includes(b.kind) ? b.kind : 'conge';
  run('INSERT INTO leaves (id, user_id, start_date, end_date, kind, note, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)', uid(), owner, b.start_date, b.end_date, kind, String(b.note || '').slice(0, 120), user.id);
  const admins = all("SELECT id FROM users WHERE role = 'admin' AND active = 1").map((r) => r.id).filter((u) => u !== user.id);
  notify(admins, null, 'leave', `${userName(owner)} sera absent(e) du ${b.start_date.split('-').reverse().join('/')} au ${b.end_date.split('-').reverse().join('/')}`, 'team');
  return { ok: true };
});
route('DELETE', '/api/leaves/:id', (req, res, { user, params }) => {
  const l = one('SELECT * FROM leaves WHERE id = ?', params.id); if (!l) throw httpError(404, 'Absence introuvable');
  if (l.user_id !== user.id && user.role !== 'admin') throw httpError(403, 'Non autorisé');
  run('DELETE FROM leaves WHERE id = ?', l.id);
  return { ok: true };
});

/* --- Modèles de brief --- */
route('POST', '/api/templates', async (req, res, { user }) => {
  const b = await readJson(req);
  if (!b.name?.trim()) throw httpError(400, 'Nom du modèle requis');
  run('INSERT INTO templates (id, name, description, data, created_by, shared) VALUES (?, ?, ?, ?, ?, ?)', uid(), b.name.trim(), b.description || '', JSON.stringify(b.data || {}), user.id, b.shared === false ? 0 : 1);
  return { ok: true };
});
route('DELETE', '/api/templates/:id', (req, res, { user, params }) => {
  const t = one('SELECT * FROM templates WHERE id = ?', params.id); if (!t) throw httpError(404, 'Modèle introuvable');
  if (t.created_by !== user.id && user.role !== 'admin') throw httpError(403, 'Non autorisé');
  run('DELETE FROM templates WHERE id = ?', t.id);
  return { ok: true };
});

/* --- Flux temps réel --- */
route('GET', '/api/events', (req, res, { user }) => {
  res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
  res.write('retry: 3000\n\n');
  res.userId = user.id;
  streams.add(res);
  touchDay(user.id);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(ping); streams.delete(res); });
  return null;
});

/* ---------- Pong entre collègues (en mémoire : rien n'est enregistré) ---------- */
const games = new Map();
const gameOf = (id, user) => {
  const g = games.get(id);
  if (!g || (g.a !== user.id && g.b !== user.id)) throw httpError(404, 'Cette partie n’existe plus');
  return g;
};
const otherOf = (g, user) => (g.a === user.id ? g.b : g.a);
route('GET', '/api/pong/online', (req, res, { user }) => ({ ids: onlineIds().filter((id) => id !== user.id) }));
route('POST', '/api/pong/invite', async (req, res, { user }) => {
  const b = await readJson(req);
  const to = one('SELECT id FROM users WHERE id = ? AND active = 1', b.to);
  if (!to || to.id === user.id) throw httpError(400, 'Choisissez un collègue');
  for (const [k, g] of games) if (Date.now() - g.at > 3600e3) games.delete(k);
  const id = uid().slice(0, 12);
  games.set(id, { a: user.id, b: to.id, status: 'invite', at: Date.now() });
  sendTo([to.id], 'pong', { type: 'invite', id, from: user.id });
  notify([to.id], null, 'pong', `🏓 ${user.full_name} vous défie au Pong ! Cliquez pour jouer.`, `pong:${id}`);
  return { id };
});
route('POST', '/api/pong/:id/answer', async (req, res, { user, params }) => {
  const g = gameOf(params.id, user);
  const b = await readJson(req);
  if (g.b !== user.id) throw httpError(403, 'Invitation introuvable');
  if (g.status !== 'invite') throw httpError(400, g.status === 'playing' ? 'La partie a déjà commencé' : 'Cette partie est terminée');
  g.status = b.accept ? 'playing' : 'over';
  sendTo([g.a], 'pong', { type: b.accept ? 'accepted' : 'declined', id: params.id, from: user.id });
  if (!b.accept) games.delete(params.id);
  return { ok: true, host: g.a };
});
route('POST', '/api/pong/:id/state', async (req, res, { user, params }) => {
  const g = gameOf(params.id, user);
  const b = await readJson(req);
  sendTo([otherOf(g, user)], 'pong', { ...b, type: 'state', id: params.id, from: user.id });
  return { silent: true };
});
route('POST', '/api/pong/:id/leave', (req, res, { user, params }) => {
  const g = games.get(params.id);
  if (g && (g.a === user.id || g.b === user.id)) { sendTo([otherOf(g, user)], 'pong', { type: 'left', id: params.id, from: user.id }); games.delete(params.id); }
  return { silent: true };
});

/* ---------- Rapport quotidien (17 h par défaut) ---------- */
function dailyReportTick() {
  const now = new Date();
  const today = localDay(now);
  // Chrono oublié la veille : on l'arrête à 20 h le jour même (modifiable ensuite dans « Mon temps »).
  for (const t of all("SELECT * FROM time_entries WHERE ended_at IS NULL AND started_at IS NOT NULL AND day < ? AND source != 'tournage'", today)) {
    const start = new Date(t.started_at); const end = new Date(start); end.setHours(20, 0, 0, 0);
    if (end <= start) end.setTime(start.getTime() + 60000);
    run("UPDATE time_entries SET ended_at = ?, minutes = ?, note = TRIM(note || ' (chrono arrêté automatiquement)') WHERE id = ?", end.toISOString(), Math.max(1, Math.round((end - start) / 60000)), t.id);
  }
  if (now.getHours() < reportHour() || getSetting('last_daily_report') === today) return;
  setSetting('last_daily_report', today);
  const weekend = [0, 6].includes(now.getDay());
  const users = all('SELECT id FROM users WHERE active = 1');
  for (const u of users) {
    const has = one('SELECT 1 FROM time_entries WHERE user_id = ? AND day = ?', u.id, today);
    if (weekend && !has) continue;
    const mins = one('SELECT COALESCE(SUM(CASE WHEN ended_at IS NULL AND started_at IS NOT NULL THEN (julianday(?) - julianday(started_at)) * 1440 ELSE minutes END), 0) AS m FROM time_entries WHERE user_id = ? AND day = ?', now.toISOString(), u.id, today).m;
    const h = Math.floor(mins / 60), m = Math.round(mins % 60);
    notify([u.id], null, 'report', mins > 0
      ? `Votre rapport du jour est prêt (${h} h ${String(m).padStart(2, '0')}). Un clic pour le copier dans Furious.`
      : 'Votre rapport du jour est prêt, mais aucun temps n’a été saisi aujourd’hui. Pensez à le compléter.', 'time');
  }
  broadcast();
}

/* ---------- Rappel des briefs oraux (15 minutes avant) ---------- */
function oralTick() {
  let changed = false;
  for (const b of all("SELECT * FROM briefs WHERE oral_at IS NOT NULL AND oral_done_at IS NULL AND oral_reminded = 0 AND status NOT IN ('brouillon', 'termine')")) {
    const diff = new Date(b.oral_at).getTime() - Date.now();
    if (!(diff <= 15 * 60000 && diff > -2 * 3600000)) continue;
    const team = all('SELECT user_id FROM brief_assignees WHERE brief_id = ?', b.id).map((r) => r.user_id);
    const when = diff > 60000 ? `dans ${Math.round(diff / 60000)} min` : 'maintenant';
    notify([...team, b.created_by], b.id, 'oral', `Brief oral ${when} : « ${b.project_name} »${b.oral_place ? `, ${b.oral_place}` : ''}`);
    run('UPDATE briefs SET oral_reminded = 1 WHERE id = ?', b.id);
    changed = true;
  }
  if (changed) broadcast();
}

/* ---------- Journées : présence, dépassements d'horaires, tournages ---------- */
const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const addMin = (t, n) => { const [h, m] = t.split(':').map(Number); const x = h * 60 + m + n; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
function dayTick() {
  const now = new Date(); const day = localDay(now); const t = hm(now);
  const H = workHours();
  const weekend = [0, 6].includes(now.getDay());
  const busy = new Set([...onlineIds(), ...all('SELECT user_id FROM time_entries WHERE ended_at IS NULL AND started_at IS NOT NULL').map((r) => r.user_id)]);
  const bosses = all("SELECT id FROM users WHERE role = 'admin' AND active = 1").map((r) => r.id);
  let changed = false;
  for (const uidv of busy) {
    const w = one('SELECT * FROM workdays WHERE user_id = ? AND day = ?', uidv, day);
    if (!w || w.ended_at) { if (onlineIds().includes(uidv) && !w) touchDay(uidv); continue; }
    run('UPDATE workdays SET last_at = ? WHERE user_id = ? AND day = ?', nowIso(), uidv, day);
    const alerts = new Set(String(w.alerts || '').split(',').filter(Boolean));
    const name = userName(uidv);
    const since = new Date(w.first_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    // La direction est prévenue quand quelqu'un dépasse les horaires (15 min de marge) ou travaille le week-end.
    let msg = null; let key = null;
    if (weekend) { key = 'weekend'; msg = `${name} travaille ce week-end (depuis ${since}).`; }
    else if (t >= addMin(H.end, 15)) { key = 'tard'; msg = `${name} travaille encore après ${H.end.replace(':', ' h ')} (présent(e) depuis ${since}).`; }
    else if (t < addMin(H.start, -30)) { key = 'tot'; msg = `${name} a commencé très tôt, à ${since}.`; }
    if (key && !alerts.has(key)) {
      alerts.add(key);
      run('UPDATE workdays SET alerts = ? WHERE user_id = ? AND day = ?', [...alerts].join(','), uidv, day);
      notify(bosses.filter((b) => b !== uidv), null, 'overtime', msg, 'time');
      changed = true;
    }
  }
  // Tournages planifiés : le temps est compté même si personne n'a l'application sur le terrain.
  const stamp = `${day}T${t}`;
  for (const tk of all("SELECT t.*, b.project_name FROM tasks t JOIN briefs b ON b.id = t.brief_id WHERE t.kind = 'tournage' AND t.shoot_start IS NOT NULL AND t.done_at IS NULL AND COALESCE(t.shoot_state, '') != 'fini' AND b.status NOT IN ('brouillon', 'termine')")) {
    const crew = tk.assignee_id ? [tk.assignee_id] : all('SELECT user_id FROM brief_assignees WHERE brief_id = ?', tk.brief_id).map((r) => r.user_id);
    if (!tk.shoot_state && tk.shoot_start <= stamp && (!tk.shoot_end || stamp < tk.shoot_end)) {
      for (const u of crew) {
        if (one("SELECT 1 FROM time_entries WHERE user_id = ? AND task_id = ? AND ended_at IS NULL", u, tk.id)) continue;
        stopRunning(u);
        run("INSERT INTO time_entries (id, user_id, brief_id, activity, note, day, started_at, source, task_id) VALUES (?, ?, ?, 'Tournage', ?, ?, ?, 'tournage', ?)", uid(), u, tk.brief_id, tk.title, day, new Date(`${tk.shoot_start}:00`).toISOString(), tk.id);
        run("UPDATE users SET presence = 'tournage', presence_note = ?, presence_at = ? WHERE id = ?", tk.project_name.slice(0, 80), nowIso(), u);
        touchDay(u);
      }
      run("UPDATE tasks SET shoot_state = 'en_cours' WHERE id = ?", tk.id);
      taskEvent(tk, null, 'tournage', 'Tournage commencé : le temps est compté automatiquement');
      notify(crew, tk.brief_id, 'tournage', `🎬 Tournage « ${tk.title} » : votre temps est compté automatiquement. Bon tournage !`);
      changed = true;
    } else if (tk.shoot_state === 'en_cours' && tk.shoot_end && stamp >= tk.shoot_end) {
      const end = new Date(`${tk.shoot_end}:00`);
      for (const r of all("SELECT * FROM time_entries WHERE task_id = ? AND source = 'tournage' AND ended_at IS NULL", tk.id)) {
        run('UPDATE time_entries SET ended_at = ?, minutes = ? WHERE id = ?', end.toISOString(), Math.max(1, Math.round((end - new Date(r.started_at)) / 60000)), r.id);
        run("UPDATE users SET presence = 'travail', presence_note = '' WHERE id = ? AND presence = 'tournage'", r.user_id);
      }
      run("UPDATE tasks SET shoot_state = 'fini' WHERE id = ?", tk.id);
      taskEvent(tk, null, 'tournage', 'Fin du tournage prévue : temps arrêté (corrigeable dans « Mon temps »)');
      notify(crew, tk.brief_id, 'tournage', `Fin du tournage « ${tk.title} » : temps enregistré jusqu’à ${tk.shoot_end.slice(11).replace(':', ' h ')}. Rentré plus tard ? Corrigez dans « Mon temps ».`, 'time');
      changed = true;
    }
  }
  if (changed) broadcast();
}

/* ---------- Sauvegarde automatique de la base (1 par jour, 30 jours gardés) ---------- */
function backupTick() {
  const dir = path.join(config.dataDir, 'sauvegardes');
  const file = path.join(dir, `factorama-${localDay()}.db`);
  if (fs.existsSync(file)) return;
  try {
    fs.mkdirSync(dir, { recursive: true });
    db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
    const old = fs.readdirSync(dir).filter((f) => /^factorama-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().slice(0, -30);
    for (const f of old) fs.rmSync(path.join(dir, f), { force: true });
  } catch (e) { console.error('Sauvegarde impossible :', e.message); }
}

/* ---------- Serveur ---------- */
function serveStatic(req, res, pathname) {
  let file = path.join(DIST, path.normalize(pathname).replace(/^([/\\])+/, ''));
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  if (!fs.existsSync(file)) return send(res, 500, 'Application non construite : lancez « npm run build ».');
  const ext = path.extname(file);
  res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache' });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, decodeURIComponent(url.pathname));
  // Les requêtes qui modifient doivent venir de l'application elle-même (protection CSRF).
  if (req.method !== 'GET' && req.headers['x-factorama'] !== '1') return send(res, 403, { error: 'Requête refusée' });
  const r = routes.find((x) => x.method === req.method && x.re.test(url.pathname));
  if (!r) return send(res, 404, { error: 'Route inconnue' });
  const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(url.pathname.match(r.re)[i + 1])]));
  try {
    const user = currentUser(req);
    if (!r.public && !user) return send(res, 401, { error: 'Session expirée, reconnectez-vous' });
    const out = await r.handler(req, res, { user, params, query: url.searchParams });
    if (out !== null) send(res, 200, out);
    if (req.method !== 'GET' && !out?.silent) broadcast();
  } catch (e) {
    if (!e.status) console.error(e);
    if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Erreur interne du serveur' });
  }
});
server.requestTimeout = 0; // gros fichiers : pas de coupure
const PID_FILE = path.join(config.dataDir, 'factorama.pid');
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`\n  FACTORAMA (ou un autre logiciel) utilise déjà le port ${config.port}.`);
    console.error(`  S'il tourne déjà, ouvrez simplement http://localhost:${config.port} dans le navigateur.\n`);
  } else console.error('\n  Le serveur n\'a pas pu démarrer :', e.message, '\n');
  process.exit(1);
});
server.listen(config.port, config.host, () => {
  fs.mkdirSync(config.projectsDir, { recursive: true });
  try { fs.writeFileSync(PID_FILE, String(process.pid)); } catch { /* sans importance */ }
  const urls = officeUrls();
  console.log(`\n  FACTORAMA est lancé (${new Date().toLocaleString('fr-FR')}).`);
  console.log(`  Sur ce poste :        http://localhost:${config.port}`);
  console.log(`  Sur le réseau Facto : ${urls.name}`);
  for (const ip of urls.ips) console.log(`                        ${ip}`);
  console.log(`  Données :             ${config.dataDir}`);
  console.log(`  Dossiers projet :     ${config.projectsDir}\n`);
});
// Un serveur de bureau ne doit pas s'éteindre pour une erreur imprévue : on la note et on continue.
process.on('uncaughtException', (e) => console.error(new Date().toISOString(), 'Erreur imprévue :', e));
process.on('unhandledRejection', (e) => console.error(new Date().toISOString(), 'Erreur imprévue :', e));
const bye = () => { try { if (fs.readFileSync(PID_FILE, 'utf8') === String(process.pid)) fs.rmSync(PID_FILE); } catch { /* déjà parti */ } process.exit(0); };
process.on('SIGINT', bye);
process.on('SIGTERM', bye);
/** Les contenus programmés : annoncés à l'équipe quand leur heure arrive. */
function postTick() {
  let n = 0;
  for (const p of all("SELECT * FROM posts WHERE status = 'published' AND announced = 0 AND publish_at IS NOT NULL AND publish_at <= ?", nowIso())) {
    run('UPDATE posts SET announced = 1 WHERE id = ?', p.id); n += 1;
    if (safeJson(p.data, {}).notify) { const u = one('SELECT * FROM users WHERE id = ?', p.created_by); if (u) announcePost(p, u, p.kind); }
  }
  return n;
}
setInterval(() => { dailyReportTick(); oralTick(); dayTick(); if (birthdayTick() | postTick()) broadcast(); }, 30000);
// L'actu créa : lecture du flux Creapills au démarrage puis toutes les heures (sans bloquer le serveur).
const feedRun = () => feedTick().then((r) => { if (r.added) broadcast(); }).catch((e) => console.error('Actu créa :', e?.message || e));
setTimeout(feedRun, 8000);
setInterval(feedRun, 5 * 60 * 1000);
dailyReportTick();
oralTick();
if (birthdayTick()) broadcast();
backupTick();
setInterval(backupTick, 3600 * 1000);
setInterval(() => run('DELETE FROM sessions WHERE expires_at < ?', nowIso()), 3600 * 1000);

export { server, broadcast };
