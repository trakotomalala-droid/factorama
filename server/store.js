// Accès aux données et règles métier de FACTORAMA (côté serveur).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { all, one, run, tx, getSetting } from './db.js';
import { config } from './config.js';
import { folderName, briefAsText } from '../src/lib/utils.js';

export const uid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
export const localDay = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};

const BRIEF_FIELDS = ['types', 'details', 'deliverables', 'objectif', 'objectifs', 'cible', 'cibles', 'message', 'ton', 'eviter',
  'refs', 'charte_url', 'mentions', 'cta', 'langues', 'canaux', 'tags', 'contexte', 'concurrents', 'checklist', 'template_name'];

/* ---------- Utilisateurs ---------- */
export function publicUser(u) {
  if (!u) return null;
  const { password_hash, ...rest } = u; // eslint-disable-line no-unused-vars
  return { ...rest, prefs: safeJson(u.prefs, {}), active: !!u.active, must_change_password: !!u.must_change_password };
}
export const safeJson = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}
export function checkPassword(pw, stored) {
  const [, salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const h = crypto.scryptSync(pw, salt, 64);
  return crypto.timingSafeEqual(h, Buffer.from(hash, 'hex'));
}

/* ---------- Briefs ---------- */
export function serializeBrief(row) {
  const data = safeJson(row.data, {});
  const { data: _d, ...base } = row; // eslint-disable-line no-unused-vars
  return {
    ...defaultsBrief(), ...data, ...base,
    number: row.id,
    assignees: all('SELECT user_id FROM brief_assignees WHERE brief_id = ?', row.id).map((r) => r.user_id),
    files: all('SELECT id, folder, tag, name, url, size, version, uploaded_by, created_at, (path IS NOT NULL) AS has_file FROM files WHERE brief_id = ? ORDER BY created_at', row.id),
  };
}
export function defaultsBrief() {
  return { types: [], details: {}, deliverables: [], objectif: '', objectifs: [], cible: '', cibles: [], message: '', ton: [], eviter: '', refs: '',
    charte_url: '', mentions: '', cta: '', langues: ['Français'], canaux: [], tags: [], contexte: '', concurrents: '', checklist: [] };
}
export const getBrief = (id) => { const r = one('SELECT * FROM briefs WHERE id = ?', id); return r ? serializeBrief(r) : null; };

export function pickBriefData(body) {
  const data = {};
  for (const k of BRIEF_FIELDS) if (body[k] !== undefined) data[k] = body[k];
  return data;
}

export function logActivity(userId, briefId, action, detail = '') {
  run('INSERT INTO activity (user_id, brief_id, action, detail) VALUES (?, ?, ?, ?)', userId, briefId, action, detail);
}
export function notify(userIds, briefId, kind, body, link = null) {
  for (const u of new Set(userIds.filter(Boolean))) {
    run('INSERT INTO notifications (id, user_id, brief_id, kind, body, link) VALUES (?, ?, ?, ?, ?, ?)', uid(), u, briefId, kind, body, link);
  }
}
export function postMessage(channel, authorId, body, kind = 'msg', gif = null) {
  const id = uid();
  run('INSERT INTO messages (id, channel, author_id, kind, body, gif) VALUES (?, ?, ?, ?, ?, ?)', id, channel, authorId, kind, body, gif);
  return id;
}
export const userName = (id) => one('SELECT full_name FROM users WHERE id = ?', id)?.full_name || 'Quelqu’un';
export const clientName = (id) => one('SELECT name FROM clients WHERE id = ?', id)?.name || 'Client';

/* ---------- Fichiers sur le disque ---------- */
const FOLDER_DIR = { jpeg: 'JPEG', montage: 'MONTAGE', source: 'SOURCE' };
export const safeName = (n) => String(n || 'fichier').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '_').slice(0, 180) || 'fichier';

export function briefBaseDir(b) {
  return b.folder_name ? path.join(config.projectsDir, b.folder_name) : path.join(config.projectsDir, '_briefs-en-attente', `B-${b.id}`);
}
export function absPath(rel) {
  const p = path.resolve(config.projectsDir, rel);
  if (!p.startsWith(path.resolve(config.projectsDir) + path.sep)) throw new Error('Chemin refusé');
  return p;
}
function uniquePath(dir, name) {
  let candidate = path.join(dir, name);
  const ext = path.extname(name); const stem = name.slice(0, name.length - ext.length);
  let i = 2;
  while (fs.existsSync(candidate)) candidate = path.join(dir, `${stem} (${i++})${ext}`);
  return candidate;
}
export function ensureProjectDirs(dir) {
  for (const sub of Object.values(FOLDER_DIR)) fs.mkdirSync(path.join(dir, sub), { recursive: true });
}
/** Écrit un fichier reçu dans le bon sous-dossier et l'enregistre. */
export function storeFile(briefRow, folder, name, buffer, userId, tag = null) {
  const dir = path.join(briefBaseDir(briefRow), FOLDER_DIR[folder]);
  fs.mkdirSync(dir, { recursive: true });
  const target = uniquePath(dir, safeName(name));
  fs.writeFileSync(target, buffer);
  const rel = path.relative(config.projectsDir, target);
  const id = uid();
  run('INSERT INTO files (id, brief_id, folder, tag, name, path, size, version, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id, briefRow.id, folder, tag, path.basename(target), rel, buffer.length, briefRow.version || 1, userId);
  return id;
}

/** Création du dossier projet : AAAA-MM_CLIENT_Projet/{JPEG,MONTAGE,SOURCE} + déplacement des pièces jointes. */
export function createProjectFolder(b, userId) {
  let name = folderName({ project_name: b.project_name, created_at: b.created_at }, clientName(b.client_id));
  if (fs.existsSync(path.join(config.projectsDir, name))) name = `${name}_B${b.id}`;
  const dir = path.join(config.projectsDir, name);
  ensureProjectDirs(dir);
  for (const f of all('SELECT * FROM files WHERE brief_id = ? AND path IS NOT NULL', b.id)) {
    const from = absPath(f.path);
    if (!fs.existsSync(from)) continue;
    const to = uniquePath(path.join(dir, FOLDER_DIR[f.folder]), path.basename(from));
    fs.renameSync(from, to);
    run('UPDATE files SET path = ?, name = ? WHERE id = ?', path.relative(config.projectsDir, to), path.basename(to), f.id);
  }
  fs.rmSync(path.join(config.projectsDir, '_briefs-en-attente', `B-${b.id}`), { recursive: true, force: true });
  run('UPDATE briefs SET folder_name = ? WHERE id = ?', name, b.id);
  const fresh = getBrief(b.id);
  const txt = briefAsText(fresh, clientName(b.client_id), (id) => ({ full_name: userName(id) }));
  storeFile({ ...fresh, folder_name: name }, 'source', `Brief_B-${b.id}.txt`, Buffer.from(txt, 'utf8'), userId, 'brief');
  return name;
}

/* ---------- Gestes métier ---------- */
export function briefAction(user, id, action, payload = {}) {
  const b = getBrief(id);
  if (!b) throw httpError(404, 'Brief introuvable');
  const me = user.id; const isAdmin = user.role === 'admin';
  const isOwner = b.created_by === me; const isAssignee = b.assignees.includes(me);
  const need = (ok) => { if (!ok && !isAdmin) throw httpError(403, 'Action non autorisée pour votre compte'); };
  const who = user.full_name;
  const ch = `brief:${id}`;

  return tx(() => {
    switch (action) {
      case 'send': {
        need(isOwner);
        if (!b.assignees.length) throw httpError(400, 'Choisissez au moins un créa');
        run("UPDATE briefs SET status = 'envoye', sent_at = ?, updated_at = ? WHERE id = ?", nowIso(), nowIso(), id);
        postMessage(ch, null, `Brief envoyé par ${who} à ${b.assignees.map(userName).join(', ')}`, 'system');
        notify(b.assignees, id, 'new_brief', `${who} vous a envoyé « ${b.project_name} »`);
        logActivity(me, id, 'brief_envoye', b.project_name);
        break;
      }
      case 'start': {
        need(isAssignee);
        if (b.status !== 'envoye' && b.status !== 'en_cours') throw httpError(400, 'Ce brief ne peut pas être démarré');
        const name = b.folder_name || createProjectFolder(b, me);
        run("UPDATE briefs SET status = 'en_cours', started_at = COALESCE(started_at, ?), updated_at = ? WHERE id = ?", nowIso(), nowIso(), id);
        postMessage(ch, null, `Projet démarré par ${who}, dossier ${name} créé`, 'system');
        notify([b.created_by], id, 'started', `${who} a démarré « ${b.project_name} »`);
        logActivity(me, id, 'projet_demarre', name);
        break;
      }
      case 'deliver': {
        need(isAssignee);
        const n = one("SELECT COUNT(*) AS n FROM files WHERE brief_id = ? AND folder = 'jpeg'", id).n;
        if (!n) throw httpError(400, 'Déposez au moins un rendu dans JPEG avant de livrer');
        run("UPDATE briefs SET status = 'relecture', delivered_at = ?, updated_at = ? WHERE id = ?", nowIso(), nowIso(), id);
        postMessage(ch, null, `V${b.version} livrée par ${who} : ${n} fichier${n > 1 ? 's' : ''} dans JPEG`, 'system');
        notify([b.created_by], id, 'delivered', `${who} a livré la V${b.version} de « ${b.project_name} »`);
        logActivity(me, id, 'livraison', `V${b.version}`);
        break;
      }
      case 'validate': {
        need(isOwner);
        run("UPDATE briefs SET status = 'livre', validated_at = ?, updated_at = ? WHERE id = ?", nowIso(), nowIso(), id);
        postMessage(ch, null, `V${b.version} validée par ${who}`, 'system');
        notify(b.assignees, id, 'validated', `${who} a validé « ${b.project_name} ». Bravo !`);
        logActivity(me, id, 'valide', `V${b.version}`);
        break;
      }
      case 'retouche': {
        need(isOwner);
        const text = String(payload.text || '').trim();
        if (!text) throw httpError(400, 'Décrivez la retouche attendue');
        run("UPDATE briefs SET status = 'en_cours', version = version + 1, updated_at = ? WHERE id = ?", nowIso(), id);
        postMessage(ch, me, `Retouche demandée pour la V${b.version + 1} : ${text}`);
        notify(b.assignees, id, 'retouche', `${who} demande une retouche sur « ${b.project_name} »`);
        logActivity(me, id, 'retouche', text.slice(0, 120));
        break;
      }
      case 'oral': {
        need(isAssignee);
        run('UPDATE briefs SET oral_requested_at = ?, oral_requested_by = ?, oral_ack_at = NULL, updated_at = ? WHERE id = ?', nowIso(), me, nowIso(), id);
        postMessage(ch, null, `${who} demande un brief oral`, 'system');
        notify([b.created_by], id, 'oral', `${who} demande un brief oral sur « ${b.project_name} »`);
        logActivity(me, id, 'brief_oral_demande', '');
        break;
      }
      case 'oral_ack': {
        need(isOwner);
        run('UPDATE briefs SET oral_ack_at = ?, updated_at = ? WHERE id = ?', nowIso(), nowIso(), id);
        postMessage(ch, null, `${who} arrive pour le brief oral`, 'system');
        notify([b.oral_requested_by || b.assignees[0]], id, 'oral_ack', `${who} arrive pour le brief oral sur « ${b.project_name} »`);
        logActivity(me, id, 'brief_oral_pris', '');
        break;
      }
      case 'reassign': {
        need(isOwner);
        const ids = (payload.assignees || []).filter((u) => one("SELECT 1 FROM users WHERE id = ? AND role IN ('crea','admin') AND active = 1", u));
        if (!ids.length) throw httpError(400, 'Choisissez au moins un créa');
        run('DELETE FROM brief_assignees WHERE brief_id = ?', id);
        for (const u of ids) run('INSERT INTO brief_assignees (brief_id, user_id) VALUES (?, ?)', id, u);
        const added = ids.filter((u) => !b.assignees.includes(u));
        postMessage(ch, null, `${who} a confié le brief à ${ids.map(userName).join(', ')}`, 'system');
        if (b.status !== 'brouillon') notify(added, id, 'new_brief', `${who} vous a confié « ${b.project_name} »`);
        logActivity(me, id, 'reassigne', ids.map(userName).join(', '));
        break;
      }
      case 'set_status': {
        if (!isAdmin) throw httpError(403, 'Réservé au directeur de création');
        const s = payload.status;
        if (!['brouillon', 'envoye', 'en_cours', 'relecture', 'livre'].includes(s)) throw httpError(400, 'Statut inconnu');
        run('UPDATE briefs SET status = ?, updated_at = ? WHERE id = ?', s, nowIso(), id);
        postMessage(ch, null, `${who} a changé le statut du brief`, 'system');
        notify([b.created_by, ...b.assignees].filter((u) => u !== me), id, 'admin', `${who} a modifié le statut de « ${b.project_name} »`);
        logActivity(me, id, 'statut_force', s);
        break;
      }
      default: throw httpError(400, 'Action inconnue');
    }
    return getBrief(id);
  });
}

export function httpError(status, message) { const e = new Error(message); e.status = status; return e; }

export const reportHour = () => Number(getSetting('report_hour', '17'));
