// Base de données locale FACTORAMA (SQLite intégré à Node.js, aucun service externe).
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

fs.mkdirSync(config.dataDir, { recursive: true });
export const db = new DatabaseSync(path.join(config.dataDir, 'factorama.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('commercial','crea','admin')),
  job_title TEXT DEFAULT '',
  password_hash TEXT NOT NULL,
  avatar_color TEXT DEFAULT '',
  avatar_path TEXT,
  prefs TEXT NOT NULL DEFAULT '{}',
  presence TEXT NOT NULL DEFAULT 'travail',
  presence_note TEXT DEFAULT '',
  presence_at TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  contact TEXT DEFAULT '', email TEXT DEFAULT '', phone TEXT DEFAULT '',
  sector TEXT DEFAULT '', charte_url TEXT DEFAULT '', notes TEXT DEFAULT '',
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS briefs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_name TEXT NOT NULL,
  client_id TEXT REFERENCES clients(id),
  data TEXT NOT NULL DEFAULT '{}',
  deadline TEXT,
  priority TEXT NOT NULL DEFAULT 'normale',
  status TEXT NOT NULL DEFAULT 'brouillon',
  version INTEGER NOT NULL DEFAULT 1,
  folder_name TEXT,
  oral_requested_at TEXT, oral_requested_by TEXT, oral_ack_at TEXT,
  started_at TEXT, delivered_at TEXT, validated_at TEXT, sent_at TEXT,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS brief_assignees (
  brief_id INTEGER NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (brief_id, user_id)
);
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  brief_id INTEGER NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
  folder TEXT NOT NULL CHECK (folder IN ('jpeg','montage','source')),
  tag TEXT, name TEXT NOT NULL, path TEXT, url TEXT, size INTEGER DEFAULT 0,
  version INTEGER DEFAULT 1,
  uploaded_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  author_id TEXT REFERENCES users(id),
  kind TEXT NOT NULL DEFAULT 'msg',
  body TEXT NOT NULL DEFAULT '',
  gif TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS messages_channel ON messages(channel, created_at);
CREATE TABLE IF NOT EXISTS reactions (
  message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  PRIMARY KEY (message_id, user_id, emoji)
);
CREATE TABLE IF NOT EXISTS channel_reads (
  user_id TEXT NOT NULL, channel TEXT NOT NULL, last_read_at TEXT NOT NULL,
  PRIMARY KEY (user_id, channel)
);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  brief_id INTEGER,
  kind TEXT NOT NULL, body TEXT NOT NULL, link TEXT,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS notif_user ON notifications(user_id, created_at);
CREATE TABLE IF NOT EXISTS time_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  brief_id INTEGER REFERENCES briefs(id) ON DELETE SET NULL,
  activity TEXT NOT NULL DEFAULT '',
  note TEXT DEFAULT '',
  day TEXT NOT NULL,
  started_at TEXT, ended_at TEXT,
  minutes INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'manuel',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS time_user_day ON time_entries(user_id, day);
CREATE TABLE IF NOT EXISTS leaves (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_date TEXT NOT NULL, end_date TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'conge', note TEXT DEFAULT '',
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL, description TEXT DEFAULT '',
  data TEXT NOT NULL,
  created_by TEXT REFERENCES users(id) ON DELETE CASCADE,
  shared INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS gifs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL, path TEXT NOT NULL, mime TEXT NOT NULL,
  uploaded_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT, brief_id INTEGER, action TEXT NOT NULL, detail TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  brief_id INTEGER NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  detail TEXT DEFAULT '',
  origin TEXT NOT NULL DEFAULT 'brief',
  media TEXT DEFAULT '',
  assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  deadline TEXT,
  done_at TEXT, done_by TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS tasks_brief ON tasks(brief_id, position);
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'news',
  title TEXT NOT NULL,
  body TEXT DEFAULT '',
  url TEXT DEFAULT '',
  image_path TEXT,
  pinned INTEGER NOT NULL DEFAULT 0,
  event_date TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS post_reactions (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  PRIMARY KEY (post_id, user_id, emoji)
);
CREATE TABLE IF NOT EXISTS santa (
  year TEXT NOT NULL,
  giver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (year, giver_id)
);
CREATE TABLE IF NOT EXISTS badges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  label TEXT NOT NULL,
  month TEXT NOT NULL,
  given_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
`);

// Évolutions de la base : on ajoute les colonnes manquantes sans toucher aux données existantes.
function addColumn(table, col, def) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}
addColumn('briefs', 'kind', "TEXT NOT NULL DEFAULT 'tactique'");
addColumn('briefs', 'dossier_ref', "TEXT DEFAULT ''");
addColumn('briefs', 'oral_at', 'TEXT');
addColumn('briefs', 'oral_place', "TEXT DEFAULT ''");
addColumn('briefs', 'oral_done_at', 'TEXT');
addColumn('briefs', 'oral_reminded', 'INTEGER NOT NULL DEFAULT 0');
addColumn('briefs', 'finished_at', 'TEXT');
addColumn('briefs', 'finished_by', 'TEXT');
addColumn('users', 'birth_date', "TEXT DEFAULT ''"); // « MM-JJ » : jour et mois seulement
addColumn('users', 'takes_briefs', 'INTEGER NOT NULL DEFAULT 1'); // un compte Direction peut ne pas recevoir de briefs
addColumn('users', 'avatar_at', 'TEXT');
addColumn('clients', 'logo_path', 'TEXT');
addColumn('clients', 'contacts', "TEXT NOT NULL DEFAULT '[]'");
addColumn('clients', 'address', "TEXT DEFAULT ''");
addColumn('clients', 'website', "TEXT DEFAULT ''");
addColumn('posts', 'source', "TEXT DEFAULT ''"); // nom du site pour l'actu créa automatique (ex. Creapills)
addColumn('posts', 'guid', 'TEXT'); // identifiant de l'article dans le flux : jamais importé deux fois
addColumn('posts', 'hidden', 'INTEGER NOT NULL DEFAULT 0'); // article du flux retiré à la main
db.exec('CREATE INDEX IF NOT EXISTS posts_guid ON posts(guid)');
// v2.3 : le studio de contenu de la Direction (communiqués, sondages, événements avec réponses, brouillons, programmation)
addColumn('posts', 'data', "TEXT NOT NULL DEFAULT '{}'"); // options du contenu : choix du sondage, lieu et heure, couleur, personnes à féliciter…
addColumn('posts', 'status', "TEXT NOT NULL DEFAULT 'published'"); // published | draft
addColumn('posts', 'publish_at', 'TEXT'); // publication programmée
addColumn('posts', 'expires_at', 'TEXT'); // disparaît de la Une après cette date
addColumn('posts', 'updated_at', 'TEXT');
addColumn('posts', 'announced', 'INTEGER NOT NULL DEFAULT 0'); // l'équipe a été prévenue
db.exec(`CREATE TABLE IF NOT EXISTS post_votes (post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, choice INTEGER NOT NULL, PRIMARY KEY (post_id, user_id, choice));
CREATE TABLE IF NOT EXISTS post_rsvps (post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, answer TEXT NOT NULL, PRIMARY KEY (post_id, user_id));
CREATE TABLE IF NOT EXISTS post_reads (post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), PRIMARY KEY (post_id, user_id));`);

/* ---------- v2.0 : cartes projet, tâches suivies, responsable trafic, journées ---------- */
// Le rôle « trafic » n'existait pas : SQLite ne sait pas modifier une contrainte, on reconstruit la table des comptes
// (les autres tables gardent leurs liens, le nom « users » ne change pas).
const usersSql = () => db.prepare("SELECT sql FROM sqlite_master WHERE name = 'users'").get()?.sql || '';
if (!/'trafic'/.test(usersSql())) {
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN');
  try {
    const old = usersSql();
    db.exec(old.replace('CREATE TABLE users', 'CREATE TABLE users_v2').replace("role IN ('commercial','crea','admin')", "role IN ('commercial','crea','admin','trafic')"));
    db.exec('INSERT INTO users_v2 SELECT * FROM users');
    db.exec('DROP TABLE users');
    db.exec('ALTER TABLE users_v2 RENAME TO users');
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; } finally { db.exec('PRAGMA foreign_keys = ON'); }
}
addColumn('users', 'duty', "TEXT NOT NULL DEFAULT ''"); // fonction dans la boucle d'un projet : directeur, dc, da
addColumn('briefs', 'dispatch_at', 'TEXT'); // quand la responsable trafic a confirmé qui fait le travail
// Les briefs envoyés avant la v2.0 étaient déjà attribués : on ne les remet pas « à attribuer ».
if (!db.prepare("SELECT 1 FROM settings WHERE key = 'v20_dispatch'").get()) {
  db.exec("UPDATE briefs SET dispatch_at = COALESCE(sent_at, created_at) WHERE status != 'brouillon' AND dispatch_at IS NULL");
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('v20_dispatch', '1')").run();
}
addColumn('tasks', 'rev', 'INTEGER NOT NULL DEFAULT 0'); // nombre de modifications demandées sur la tâche
addColumn('tasks', 'modif_note', "TEXT DEFAULT ''"); // la dernière modification demandée
addColumn('tasks', 'delivery_dir', "TEXT DEFAULT ''"); // dossier de livraison sur le serveur (relatif aux dossiers projet)
addColumn('tasks', 'comment', "TEXT DEFAULT ''"); // commentaire du créa à la livraison
addColumn('tasks', 'validated_at', 'TEXT');
addColumn('tasks', 'kind', "TEXT NOT NULL DEFAULT 'tache'"); // tache | tournage
addColumn('tasks', 'shoot_start', 'TEXT');
addColumn('tasks', 'shoot_end', 'TEXT');
addColumn('tasks', 'shoot_state', "TEXT DEFAULT ''"); // '' | en_cours | fini : le tournage compté automatiquement
addColumn('time_entries', 'task_id', 'TEXT');
db.exec(`
CREATE TABLE IF NOT EXISTS task_events (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  brief_id INTEGER NOT NULL,
  user_id TEXT,
  kind TEXT NOT NULL,
  body TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS task_events_task ON task_events(task_id, created_at);
CREATE TABLE IF NOT EXISTS workdays (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  first_at TEXT NOT NULL,
  last_at TEXT NOT NULL,
  ended_at TEXT,
  alerts TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (user_id, day)
);
`);

// Les briefs démarrent à 1001
if (!db.prepare("SELECT 1 FROM sqlite_sequence WHERE name='briefs'").get()) {
  db.prepare("INSERT INTO sqlite_sequence (name, seq) VALUES ('briefs', 1000)").run();
}

export const one = (sql, ...a) => db.prepare(sql).get(...a);
export const all = (sql, ...a) => db.prepare(sql).all(...a);
export const run = (sql, ...a) => db.prepare(sql).run(...a);
export function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
export const getSetting = (k, d = null) => one('SELECT value FROM settings WHERE key = ?', k)?.value ?? d;
export const setSetting = (k, v) => run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', k, String(v));
