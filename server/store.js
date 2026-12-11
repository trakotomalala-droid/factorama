// Accès aux données et règles métier de FACTORAMA (côté serveur).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { all, one, run, tx, getSetting } from './db.js';
import { config } from './config.js';
import { folderName, briefAsText, fmtOral } from '../src/lib/utils.js';

export const uid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
export const localDay = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};

const BRIEF_FIELDS = ['types', 'details', 'deliverables', 'objectif', 'objectifs', 'cible', 'cibles', 'message', 'ton', 'eviter',
  'refs', 'charte_url', 'mentions', 'cta', 'langues', 'canaux', 'tags', 'contexte', 'concurrents', 'checklist', 'template_name',
  'speed', 'strategie', 'sections', 'pieces', 'campagne', 'color', 'loop', 'card_tasks', 'proposed'];
export const BRIEF_KINDS = ['speed', 'tactique', 'strategique', 'campagne', 'sur_mesure'];
export const ORAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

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
    tasks: all(`SELECT t.*, (SELECT ROUND(COALESCE(SUM(CASE WHEN e.ended_at IS NULL AND e.started_at IS NOT NULL THEN (julianday('now') - julianday(e.started_at)) * 1440 ELSE e.minutes END), 0))
      FROM time_entries e WHERE e.task_id = t.id) AS minutes, (SELECT COUNT(*) FROM task_events v WHERE v.task_id = t.id) AS events
      FROM tasks t WHERE t.brief_id = ? ORDER BY t.position, t.created_at`, row.id),
    timeline: all('SELECT id, user_id, action, detail, created_at FROM activity WHERE brief_id = ? ORDER BY id', row.id),
    // Temps passé par tout le monde sur ce projet (le temps compte jusqu'à la fin du projet, pas sur une journée de 8 h).
    time_summary: all(`SELECT user_id, activity, ROUND(SUM(CASE WHEN ended_at IS NULL AND started_at IS NOT NULL THEN (julianday('now') - julianday(started_at)) * 1440 ELSE minutes END)) AS minutes
      FROM time_entries WHERE brief_id = ? GROUP BY user_id, activity`, row.id),
  };
}
export function defaultsBrief() {
  return { types: [], details: {}, deliverables: [], objectif: '', objectifs: [], cible: '', cibles: [], message: '', ton: [], eviter: '', refs: '',
    charte_url: '', mentions: '', cta: '', langues: ['Français'], canaux: [], tags: [], contexte: '', concurrents: '', checklist: [],
    speed: {}, strategie: {}, sections: [], pieces: [], campagne: {}, color: '', loop: [], card_tasks: [], proposed: [] };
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
  if (!p.startsWith(path.resolve(config.projectsDir) + path.sep)) throw httpError(400, 'Chemin refusé');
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

/* ---------- Boucle d'un projet et dossiers de livraison (v2.0) ---------- */
/** Toutes les personnes concernées par un projet : commercial, boucle choisie, créas. */
export function loopOf(b) {
  return [...new Set([b.created_by, ...(Array.isArray(b.loop) ? b.loop : []), ...(b.assignees || [])].filter(Boolean))];
}
export const traficIds = () => all("SELECT id FROM users WHERE role = 'trafic' AND active = 1").map((r) => r.id);
export function taskEvent(task, userId, kind, body = '') {
  run('INSERT INTO task_events (id, task_id, brief_id, user_id, kind, body) VALUES (?, ?, ?, ?, ?, ?)', uid(), task.id, task.brief_id, userId, kind, String(body || '').slice(0, 2000));
}
/** Dossier de livraison d'une tâche : celui choisi par le commercial, sinon JPEG du dossier projet (créé au besoin). */
export function deliveryDir(task, briefRow, userId) {
  if (task.delivery_dir) { try { const p = absPath(task.delivery_dir); fs.mkdirSync(p, { recursive: true }); return task.delivery_dir; } catch { /* chemin refusé : dossier par défaut */ } }
  const b = getBrief(briefRow.id);
  const name = b.folder_name || (b.status === 'brouillon' ? null : createProjectFolder(b, userId));
  const rel = name ? path.join(name, 'JPEG') : path.join('_briefs-en-attente', `B-${b.id}`, 'JPEG');
  fs.mkdirSync(absPath(rel), { recursive: true });
  return rel;
}
/** Contenu d'un dossier du serveur (sous-dossiers d'abord), sans les fichiers cachés. */
export function listDir(rel) {
  const dir = rel ? absPath(rel) : path.resolve(config.projectsDir);
  if (!fs.existsSync(dir)) return { dirs: [], files: [] };
  const items = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => !d.name.startsWith('.') && !d.name.startsWith('~$') && d.name !== 'Thumbs.db');
  const dirs = items.filter((d) => d.isDirectory()).map((d) => ({ name: d.name })).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const files = items.filter((d) => d.isFile()).map((d) => { const st = fs.statSync(path.join(dir, d.name)); return { name: d.name, size: st.size, mtime: st.mtime.toISOString() }; })
    .sort((a, b) => b.mtime.localeCompare(a.mtime));
  return { dirs, files };
}
export function cleanRel(rel) {
  const r = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');
  if (!r) return '';
  absPath(r); // refuse tout ce qui sort du dossier des projets
  return path.normalize(r);
}
/** Arrête les chronos qui tournent sur une tâche. */
export function stopTimersOnTask(taskId) {
  for (const r of all('SELECT * FROM time_entries WHERE task_id = ? AND ended_at IS NULL AND started_at IS NOT NULL', taskId)) {
    const end = new Date();
    run('UPDATE time_entries SET ended_at = ?, minutes = ? WHERE id = ?', end.toISOString(), Math.max(1, Math.round((end - new Date(r.started_at)) / 60000)), r.id);
  }
}
/** Le statut du projet suit ses tâches : tout livré → en relecture ; tout validé → livré. */
function syncStatus(id) {
  const b = one('SELECT * FROM briefs WHERE id = ?', id);
  if (!b || ['brouillon', 'termine'].includes(b.status)) return b?.status;
  const t = one('SELECT COUNT(*) AS n, SUM(done_at IS NOT NULL) AS done, SUM(validated_at IS NOT NULL) AS ok FROM tasks WHERE brief_id = ?', id);
  if (!t.n) return b.status;
  let s = b.status;
  if (t.ok === t.n) s = 'livre';
  else if (t.done === t.n) s = 'relecture';
  else if (b.status !== 'envoye' || t.done > 0) s = 'en_cours';
  if (s !== b.status) {
    run(`UPDATE briefs SET status = ?, ${s === 'livre' ? 'validated_at' : s === 'relecture' ? 'delivered_at' : 'updated_at'} = ?, updated_at = ? WHERE id = ?`, s, nowIso(), nowIso(), id);
    if (s === 'en_cours' && !b.started_at) run('UPDATE briefs SET started_at = ? WHERE id = ?', nowIso(), id);
  }
  return s;
}

/* ---------- Tâches d'un projet ---------- */
const nextPos = (briefId) => (one('SELECT MAX(position) AS m FROM tasks WHERE brief_id = ?', briefId)?.m ?? -1) + 1;
const DT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
export function addTask(briefId, t, userId) {
  const id = uid();
  let dir = '';
  try { dir = cleanRel(t.delivery_dir); } catch { dir = ''; }
  const kind = t.kind === 'tournage' ? 'tournage' : 'tache';
  run('INSERT INTO tasks (id, brief_id, title, detail, origin, media, assignee_id, deadline, position, created_by, delivery_dir, kind, shoot_start, shoot_end) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id, briefId, String(t.title).trim().slice(0, 200), String(t.detail || '').slice(0, 2000), t.origin || 'brief', t.media || '',
    t.assignee_id || null, t.deadline || null, nextPos(briefId), userId, dir, kind,
    kind === 'tournage' && DT_RE.test(t.shoot_start || '') ? t.shoot_start : null, kind === 'tournage' && DT_RE.test(t.shoot_end || '') ? t.shoot_end : null);
  taskEvent({ id, brief_id: briefId }, userId, 'cree', t.origin && t.origin !== 'brief' ? `Ajoutée (${t.origin})` : 'Tâche créée');
  return id;
}
/** À l'envoi : les pièces d'une campagne, ou les livrables, deviennent les tâches du projet. */
function createInitialTasks(b, userId) {
  if (one('SELECT 1 FROM tasks WHERE brief_id = ?', b.id)) return;
  const card = (b.card_tasks || []).filter((t) => String(t.title || '').trim());
  if (card.length) {
    for (const t of card) addTask(b.id, { ...t, origin: 'brief', deadline: t.deadline || b.deadline, assignee_id: b.assignees.includes(t.assignee_id) ? t.assignee_id : null }, userId);
    return;
  }
  if (b.kind === 'campagne' && b.pieces?.length) {
    for (const p of b.pieces) if (p.title?.trim()) addTask(b.id, { ...p, origin: 'brief' }, userId);
  } else if (b.deliverables?.length) {
    for (const x of b.deliverables) addTask(b.id, { title: `${x.qty || 1} × ${x.format}`, detail: [x.dims, x.note].filter(Boolean).join(' · '), media: x.type, deadline: b.deadline, origin: 'brief' }, userId);
  } else {
    addTask(b.id, { title: (Array.isArray(b.speed?.nature) ? b.speed.nature.map((n) => (n === 'Autre' && b.speed.autre ? b.speed.autre : n)).join(', ') : b.speed?.nature) || b.project_name, detail: b.speed?.description || '', deadline: b.deadline, origin: 'brief' }, userId);
  }
}
/** Arrête les chronos qui tournent sur un projet (projet terminé). */
function stopTimersOnBrief(briefId) {
  for (const r of all('SELECT * FROM time_entries WHERE brief_id = ? AND ended_at IS NULL AND started_at IS NOT NULL', briefId)) {
    const end = new Date();
    run('UPDATE time_entries SET ended_at = ?, minutes = ? WHERE id = ?', end.toISOString(), Math.max(1, Math.round((end - new Date(r.started_at)) / 60000)), r.id);
  }
}

/* ---------- Gestes métier ---------- */
export function briefAction(user, id, action, payload = {}) {
  const b = getBrief(id);
  if (!b) throw httpError(404, 'Brief introuvable');
  const me = user.id; const isAdmin = user.role === 'admin';
  const isOwner = b.created_by === me; const isAssignee = b.assignees.includes(me);
  const isTrafic = user.role === 'trafic';
  const need = (ok) => { if (!ok && !isAdmin) throw httpError(403, 'Action non autorisée pour votre compte'); };
  const who = user.full_name;
  const ch = `brief:${id}`;

  return tx(() => {
    switch (action) {
      case 'send': {
        need(isOwner);
        if (b.status !== 'brouillon') throw httpError(400, 'Ce brief a déjà été envoyé');
        if (!b.assignees.length && !(b.pieces || []).some((p) => p.assignee_id)) throw httpError(400, 'Choisissez au moins un créa');
        if (!b.oral_at || !b.oral_place) throw httpError(400, 'Planifiez le brief oral (date, heure et lieu) avant d’envoyer');
        // Campagne : les créas choisis pour chaque pièce font aussi partie du projet.
        for (const p of b.pieces || []) if (p.assignee_id && !b.assignees.includes(p.assignee_id) && one("SELECT 1 FROM users WHERE id = ? AND active = 1", p.assignee_id)) run('INSERT OR IGNORE INTO brief_assignees (brief_id, user_id) VALUES (?, ?)', id, p.assignee_id);
        const team = all('SELECT user_id FROM brief_assignees WHERE brief_id = ?', id).map((r) => r.user_id);
        run("UPDATE briefs SET status = 'envoye', sent_at = ?, oral_reminded = 0, updated_at = ? WHERE id = ?", nowIso(), nowIso(), id);
        createInitialTasks({ ...b, assignees: team }, me);
        // Avec une responsable trafic, le commercial propose seulement : c'est elle qui confirme qui fait le travail.
        const trafic = traficIds().filter((u) => u !== me);
        const loopIds = loopOf({ ...b, assignees: [] }).filter((u) => u !== me);
        if (trafic.length) {
          const data = { ...safeJson(one('SELECT data FROM briefs WHERE id = ?', id).data, {}), proposed: team };
          run('UPDATE briefs SET data = ?, dispatch_at = NULL WHERE id = ?', JSON.stringify(data), id);
          run('DELETE FROM brief_assignees WHERE brief_id = ?', id);
          postMessage(ch, null, `Brief envoyé par ${who}. Créa proposé : ${team.map(userName).join(', ')}. La responsable trafic confirme l’attribution. Brief oral : ${fmtOral(b)}`, 'system');
          notify(trafic, id, 'dispatch', `${b.priority === 'urgente' ? 'URGENT · ' : ''}Nouveau brief à attribuer : « ${b.project_name} » (proposé : ${team.map(userName).join(', ')})`);
          notify(loopIds.filter((u) => !trafic.includes(u)), id, 'loop', `Vous êtes dans la boucle de « ${b.project_name} »`);
        } else {
          run('UPDATE briefs SET dispatch_at = ? WHERE id = ?', nowIso(), id);
          postMessage(ch, null, `Brief envoyé par ${who} à ${team.map(userName).join(', ')}. Brief oral : ${fmtOral(b)}`, 'system');
          notify(team, id, 'new_brief', `${who} vous a envoyé « ${b.project_name} ». Brief oral ${fmtOral(b)}`);
          notify(loopIds.filter((u) => !team.includes(u)), id, 'loop', `Vous êtes dans la boucle de « ${b.project_name} »`);
        }
        logActivity(me, id, 'brief_envoye', b.project_name);
        logActivity(me, id, 'brief_oral_planifie', fmtOral(b));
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
        addTask(id, { title: `Retouche V${b.version + 1}`, detail: text, origin: 'retour' }, me);
        notify(b.assignees, id, 'retouche', `${who} demande une retouche sur « ${b.project_name} »`);
        logActivity(me, id, 'retouche', text.slice(0, 120));
        break;
      }
      case 'oral_plan': {
        need(isOwner);
        if (!ORAL_RE.test(payload.oral_at || '') || !String(payload.oral_place || '').trim()) throw httpError(400, 'Date, heure et lieu du brief oral requis');
        run('UPDATE briefs SET oral_at = ?, oral_place = ?, oral_done_at = NULL, oral_reminded = 0, updated_at = ? WHERE id = ?', payload.oral_at, String(payload.oral_place).trim().slice(0, 80), nowIso(), id);
        const nb = { ...b, oral_at: payload.oral_at, oral_place: payload.oral_place };
        postMessage(ch, null, `${who} a replanifié le brief oral : ${fmtOral(nb)}`, 'system');
        notify(b.assignees.filter((u) => u !== me), id, 'oral', `Brief oral de « ${b.project_name} » replanifié : ${fmtOral(nb)}`);
        logActivity(me, id, 'brief_oral_planifie', fmtOral(nb));
        break;
      }
      case 'oral_done': {
        need(isOwner || isAssignee);
        run('UPDATE briefs SET oral_done_at = ?, updated_at = ? WHERE id = ?', nowIso(), nowIso(), id);
        postMessage(ch, null, `Brief oral fait (noté par ${who})`, 'system');
        logActivity(me, id, 'brief_oral_fait', '');
        break;
      }
      case 'task_add': {
        need(isOwner);
        const title = String(payload.title || '').trim();
        if (!title) throw httpError(400, 'Décrivez la demande');
        const origin = ['ajout', 'client', 'retour', 'brief'].includes(payload.origin) ? payload.origin : 'ajout';
        const assignee = payload.assignee_id && b.assignees.includes(payload.assignee_id) ? payload.assignee_id : null;
        if (payload.deadline && !/^\d{4}-\d{2}-\d{2}$/.test(payload.deadline)) throw httpError(400, 'Date invalide');
        addTask(id, { title, detail: payload.detail, origin, media: payload.media, assignee_id: assignee, deadline: payload.deadline || null, delivery_dir: payload.delivery_dir, kind: payload.kind, shoot_start: payload.shoot_start, shoot_end: payload.shoot_end }, me);
        if (['relecture', 'livre'].includes(b.status)) run("UPDATE briefs SET status = 'en_cours', updated_at = ? WHERE id = ?", nowIso(), id);
        else run('UPDATE briefs SET updated_at = ? WHERE id = ?', nowIso(), id);
        const label = { client: 'Demande du client', retour: 'Retour client', ajout: 'Ajout', brief: 'Tâche' }[origin];
        postMessage(ch, me, `${label} : ${title}${payload.detail ? ` (${String(payload.detail).slice(0, 300)})` : ''}`);
        notify([...(assignee ? [assignee] : b.assignees), b.created_by].filter((u) => u !== me), id, 'task_new', `${label} sur « ${b.project_name} » : ${title}`);
        logActivity(me, id, origin === 'client' || origin === 'retour' ? 'demande_client' : 'ajout_tache', title.slice(0, 140));
        break;
      }
      case 'task_done':
      case 'task_undo': {
        need(isOwner || isAssignee);
        const t = one('SELECT * FROM tasks WHERE id = ? AND brief_id = ?', payload.task_id, id);
        if (!t) throw httpError(404, 'Tâche introuvable');
        if (action === 'task_done') {
          run('UPDATE tasks SET done_at = ?, done_by = ? WHERE id = ?', nowIso(), me, t.id);
          logActivity(me, id, 'tache_terminee', t.title);
          const left = one('SELECT COUNT(*) AS n FROM tasks WHERE brief_id = ? AND done_at IS NULL', id).n;
          if (b.created_by !== me) notify([b.created_by], id, 'task_done', left ? `${who} a terminé « ${t.title} » (${b.project_name})` : `Toutes les tâches de « ${b.project_name} » sont terminées. Vous pouvez clôturer le projet.`);
        } else {
          run('UPDATE tasks SET done_at = NULL, done_by = NULL WHERE id = ?', t.id);
          logActivity(me, id, 'tache_rouverte', t.title);
        }
        run('UPDATE briefs SET updated_at = ? WHERE id = ?', nowIso(), id);
        break;
      }
      case 'task_delete': {
        need(isOwner);
        const t = one('SELECT * FROM tasks WHERE id = ? AND brief_id = ?', payload.task_id, id);
        if (!t) throw httpError(404, 'Tâche introuvable');
        stopTimersOnTask(t.id);
        run('DELETE FROM tasks WHERE id = ?', t.id);
        run('DELETE FROM task_events WHERE task_id = ?', t.id);
        postMessage(ch, null, `${who} a retiré la tâche « ${t.title} »`, 'system');
        logActivity(me, id, 'tache_supprimee', t.title);
        syncStatus(id);
        break;
      }
      /* --- Cartes projet : le cycle d'une tâche --- */
      case 'task_update': {
        need(isOwner);
        const t = one('SELECT * FROM tasks WHERE id = ? AND brief_id = ?', payload.task_id, id);
        if (!t) throw httpError(404, 'Tâche introuvable');
        const f = payload.fields || {};
        let dir = t.delivery_dir;
        if (f.delivery_dir !== undefined) dir = cleanRel(f.delivery_dir);
        const kind = f.kind === undefined ? t.kind : (f.kind === 'tournage' ? 'tournage' : 'tache');
        run('UPDATE tasks SET title = ?, detail = ?, delivery_dir = ?, deadline = ?, assignee_id = ?, kind = ?, shoot_start = ?, shoot_end = ? WHERE id = ?',
          String(f.title ?? t.title).trim().slice(0, 200) || t.title, String(f.detail ?? t.detail ?? '').slice(0, 2000), dir,
          f.deadline === undefined ? t.deadline : (f.deadline || null), f.assignee_id === undefined ? t.assignee_id : (b.assignees.includes(f.assignee_id) ? f.assignee_id : null),
          kind, f.shoot_start === undefined ? t.shoot_start : (DT_RE.test(f.shoot_start || '') ? f.shoot_start : null), f.shoot_end === undefined ? t.shoot_end : (DT_RE.test(f.shoot_end || '') ? f.shoot_end : null), t.id);
        taskEvent(t, me, 'modifiee', f.delivery_dir !== undefined && f.delivery_dir !== t.delivery_dir ? `Dossier de livraison : ${dir || 'par défaut'}` : 'Brief de la tâche mis à jour');
        break;
      }
      case 'task_deliver': {
        need(isAssignee);
        const t = one('SELECT * FROM tasks WHERE id = ? AND brief_id = ?', payload.task_id, id);
        if (!t) throw httpError(404, 'Tâche introuvable');
        if (t.done_at) throw httpError(400, 'Cette tâche est déjà livrée');
        const dir = deliveryDir(t, b, me);
        const files = listDir(dir).files;
        if (!files.length && t.kind !== 'tournage') throw httpError(400, 'Déposez d’abord votre fichier final dans le dossier de livraison');
        stopTimersOnTask(t.id);
        const comment = String(payload.comment || '').trim().slice(0, 2000);
        run('UPDATE tasks SET done_at = ?, done_by = ?, comment = ?, validated_at = NULL WHERE id = ?', nowIso(), me, comment, t.id);
        taskEvent(t, me, 'livree', `${t.rev ? `Modif n°${t.rev} livrée` : 'Livrée'}${files.length ? ` · ${files.length} fichier${files.length > 1 ? 's' : ''} dans ${dir}` : ''}${comment ? ` · « ${comment} »` : ''}`);
        postMessage(ch, null, `${who} a livré « ${t.title} »${t.rev ? ` (modif n°${t.rev})` : ''}${comment ? ` : ${comment}` : ''}`, 'system');
        notify([b.created_by], id, 'task_delivered', `${who} a livré « ${t.title} » (${b.project_name}). À valider !`);
        logActivity(me, id, 'tache_livree', t.title);
        syncStatus(id);
        break;
      }
      case 'task_validate': {
        need(isOwner);
        const t = one('SELECT * FROM tasks WHERE id = ? AND brief_id = ?', payload.task_id, id);
        if (!t?.done_at) throw httpError(400, 'Cette tâche n’est pas encore livrée');
        run('UPDATE tasks SET validated_at = ? WHERE id = ?', nowIso(), t.id);
        taskEvent(t, me, 'validee', 'Validée');
        notify([t.done_by].filter((u) => u && u !== me), id, 'validated', `${who} a validé « ${t.title} ». Bravo !`);
        logActivity(me, id, 'tache_validee', t.title);
        if (syncStatus(id) === 'livre') {
          postMessage(ch, null, `Toutes les tâches de « ${b.project_name} » sont validées par ${who}. Bravo l’équipe !`, 'system');
          notify(b.assignees.filter((u) => u !== t.done_by), id, 'validated', `« ${b.project_name} » est entièrement validé. Bravo !`);
        }
        break;
      }
      case 'task_modif': {
        // Retour du client sur une tâche finie : la même tâche revient « à faire », marquée Modif n°X (ce n'est pas une nouvelle tâche).
        need(isOwner);
        const t = one('SELECT * FROM tasks WHERE id = ? AND brief_id = ?', payload.task_id, id);
        if (!t) throw httpError(404, 'Tâche introuvable');
        const text = String(payload.text || '').trim();
        if (!text) throw httpError(400, 'Décrivez la modification demandée');
        const rev = (t.rev || 0) + 1;
        run('UPDATE tasks SET done_at = NULL, validated_at = NULL, rev = ?, modif_note = ? WHERE id = ?', rev, text.slice(0, 2000), t.id);
        taskEvent(t, me, 'modif', `Modif n°${rev} : ${text}`);
        postMessage(ch, me, `Modif n°${rev} sur « ${t.title} » : ${text}`);
        if (['relecture', 'livre'].includes(b.status)) run("UPDATE briefs SET status = 'en_cours', updated_at = ? WHERE id = ?", nowIso(), id);
        // Une modification va directement au créa qui a fait la tâche, sans repasser par le trafic.
        notify([t.done_by || t.assignee_id, ...(t.done_by || t.assignee_id ? [] : b.assignees)].filter((u) => u && u !== me), id, 'modif', `Modif n°${rev} sur « ${t.title} » (${b.project_name}) : ${text.slice(0, 120)}`);
        logActivity(me, id, 'demande_client', `${t.title} · modif n°${rev}`);
        break;
      }
      case 'finish': {
        need(isOwner);
        if (b.status === 'brouillon') throw httpError(400, 'Un brouillon ne peut pas être terminé');
        stopTimersOnBrief(id);
        run("UPDATE briefs SET status = 'termine', finished_at = ?, finished_by = ?, updated_at = ? WHERE id = ?", nowIso(), me, nowIso(), id);
        postMessage(ch, null, `Projet terminé par ${who}. Le rapport de fin de projet est disponible.`, 'system');
        notify(b.assignees, id, 'finished', `« ${b.project_name} » est terminé. Merci et bravo !`);
        logActivity(me, id, 'projet_termine', b.project_name);
        break;
      }
      case 'reopen': {
        need(isOwner);
        if (b.status !== 'termine') throw httpError(400, 'Ce projet n’est pas terminé');
        run("UPDATE briefs SET status = 'en_cours', finished_at = NULL, finished_by = NULL, updated_at = ? WHERE id = ?", nowIso(), id);
        postMessage(ch, null, `Projet rouvert par ${who}`, 'system');
        notify(b.assignees, id, 'task', `${who} a rouvert « ${b.project_name} »`);
        logActivity(me, id, 'projet_rouvert', '');
        break;
      }
      case 'dispatch': {
        if (!isTrafic && !isAdmin) throw httpError(403, 'Réservé à la responsable trafic et à la direction');
        const ids = (payload.assignees || []).filter((u) => one("SELECT 1 FROM users WHERE id = ? AND role IN ('crea','admin') AND active = 1", u));
        if (!ids.length) throw httpError(400, 'Choisissez au moins un créa');
        run('DELETE FROM brief_assignees WHERE brief_id = ?', id);
        for (const u of ids) run('INSERT INTO brief_assignees (brief_id, user_id) VALUES (?, ?)', id, u);
        for (const [taskId, u] of Object.entries(payload.tasks || {})) run('UPDATE tasks SET assignee_id = ? WHERE id = ? AND brief_id = ?', ids.includes(u) ? u : null, taskId, id);
        const first = !b.dispatch_at;
        run('UPDATE briefs SET dispatch_at = ?, updated_at = ? WHERE id = ?', nowIso(), nowIso(), id);
        postMessage(ch, null, `${who} a confié le projet à ${ids.map(userName).join(', ')}`, 'system');
        notify(ids.filter((u) => first || !b.assignees.includes(u)), id, 'new_brief', `${who} vous confie « ${b.project_name} ». Brief oral ${fmtOral(b)}`);
        notify([b.created_by], id, 'dispatch_ok', `« ${b.project_name} » est confié à ${ids.map(userName).join(', ')}`);
        logActivity(me, id, 'attribue', ids.map(userName).join(', '));
        break;
      }
      case 'reassign': {
        need(isOwner || isTrafic);
        const ids = (payload.assignees || []).filter((u) => one("SELECT 1 FROM users WHERE id = ? AND role IN ('crea','admin') AND active = 1 AND takes_briefs = 1", u));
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
        if (!isAdmin) throw httpError(403, 'Réservé à la direction');
        const s = payload.status;
        if (!['brouillon', 'envoye', 'en_cours', 'relecture', 'livre', 'termine'].includes(s)) throw httpError(400, 'Statut inconnu');
        if (s === 'termine') stopTimersOnBrief(id);
        run('UPDATE briefs SET status = ?, finished_at = ?, updated_at = ? WHERE id = ?', s, s === 'termine' ? (b.finished_at || nowIso()) : null, nowIso(), id);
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
