// Vie de l'agence : « À la une », Secret Santa, anniversaires et badges du mois.
import fs from 'node:fs';
import path from 'node:path';
import { all, one, run, getSetting, setSetting } from './db.js';
import { config } from './config.js';
import { uid, localDay, notify, httpError, userName, safeJson } from './store.js';

export const BIRTH_RE = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const POST_KINDS = ['news', 'pub', 'event', 'santa', 'communique', 'poll', 'bravo'];
/** Les contenus réservés à la Direction (studio de contenu). */
export const STUDIO_KINDS = ['communique', 'poll'];
export const monthKey = (d = new Date()) => localDay(d).slice(0, 7);

/* ---------- Images (logos clients, visuels « À la une ») ---------- */
export const IMG_DIR = () => path.join(config.dataDir, 'images');
export function saveImage(buf, type, prefix) {
  const m = /^image\/(png|jpeg|webp|gif)$/.exec(type || '');
  if (!m) throw httpError(400, 'Image PNG, JPEG, WebP ou GIF attendue');
  if (!buf.length) throw httpError(400, 'Image vide');
  fs.mkdirSync(IMG_DIR(), { recursive: true });
  const name = `${prefix}-${uid().slice(0, 12)}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  fs.writeFileSync(path.join(IMG_DIR(), name), buf);
  return name;
}
export function dropImage(name) {
  if (!name) return;
  const f = path.join(IMG_DIR(), path.basename(name));
  fs.rmSync(f, { force: true });
}

/* ---------- À la une ---------- */
export function listPosts(user) {
  const now = new Date().toISOString();
  const isAdmin = user?.role === 'admin';
  const since = new Date(Date.now() - 45 * 864e5).toISOString();
  const live = "status = 'published' AND (publish_at IS NULL OR publish_at <= ?) AND (expires_at IS NULL OR expires_at >= ?)";
  const own = all(`SELECT * FROM posts WHERE guid IS NULL AND ${live} AND (pinned = 1 OR created_at >= ? OR (event_date IS NOT NULL AND event_date >= ?) OR (kind = 'poll')) ORDER BY pinned DESC, created_at DESC LIMIT 60`, now, now, since, localDay());
  // La Direction voit aussi ses brouillons, ses contenus programmés et ceux qui ont expiré récemment (pour le studio).
  const studio = isAdmin ? all(`SELECT * FROM posts WHERE guid IS NULL AND NOT (${live}) AND created_at >= ? ORDER BY created_at DESC LIMIT 60`, now, now, new Date(Date.now() - 120 * 864e5).toISOString()) : [];
  // L'actu créa automatique : seulement les derniers articles, pour ne pas noyer les nouvelles de l'agence.
  const feed = all('SELECT * FROM posts WHERE guid IS NOT NULL AND hidden = 0 ORDER BY created_at DESC LIMIT 8');
  const posts = [...own, ...feed, ...studio].sort((x, y) => (y.pinned - x.pinned) || (y.created_at > x.created_at ? 1 : y.created_at < x.created_at ? -1 : 0));
  const ids = posts.map((p) => p.id); const q = ids.map(() => '?').join(',');
  const pick = (sql) => (ids.length ? all(sql.replace('$IN', q), ...ids) : []);
  const reactions = pick('SELECT post_id, user_id, emoji FROM post_reactions WHERE post_id IN ($IN)');
  const votes = pick('SELECT post_id, user_id, choice FROM post_votes WHERE post_id IN ($IN)');
  const rsvps = pick('SELECT post_id, user_id, answer FROM post_rsvps WHERE post_id IN ($IN)');
  const reads = pick('SELECT post_id, user_id, at FROM post_reads WHERE post_id IN ($IN)');
  return posts.map(({ hidden, data, ...p }) => {
    const d = safeJson(data, {});
    const mine = p.created_by === user?.id;
    const out = { ...p, data: d, pinned: !!p.pinned, auto: !!p.guid, reactions: reactions.filter((r) => r.post_id === p.id).map((r) => ({ u: r.user_id, e: r.emoji })) };
    if (p.kind === 'poll') {
      const v = votes.filter((r) => r.post_id === p.id);
      const closed = !!(d.closes && d.closes < now);
      out.poll = {
        counts: (d.options || []).map((_, i) => v.filter((r) => r.choice === i).length),
        voters: new Set(v.map((r) => r.user_id)).size,
        mine: v.filter((r) => r.user_id === user?.id).map((r) => r.choice),
        closed,
        // Sondage anonyme : personne ne voit qui a voté quoi, pas même la Direction.
        who: d.anonymous ? null : (d.options || []).map((_, i) => v.filter((r) => r.choice === i).map((r) => r.user_id)),
      };
    }
    if (p.kind === 'event' || d.rsvp) out.rsvp = rsvps.filter((r) => r.post_id === p.id).map((r) => ({ u: r.user_id, a: r.answer }));
    if (p.kind === 'communique' || d.ack) {
      const rd = reads.filter((r) => r.post_id === p.id);
      out.reads = { count: rd.length, mine: rd.some((r) => r.user_id === user?.id), who: isAdmin || mine ? rd.map((r) => r.user_id) : null };
    }
    out.live = p.status === 'published' && (!p.publish_at || p.publish_at <= now) && (!p.expires_at || p.expires_at >= now);
    return out;
  });
}

/* ---------- Secret Santa ---------- */
export function santaFor(user) {
  const year = getSetting('santa_year');
  if (!year) return null;
  const rows = all('SELECT * FROM santa WHERE year = ?', year);
  if (!rows.length) return null;
  const mine = rows.find((r) => r.giver_id === user.id);
  return {
    year, budget: getSetting('santa_budget', ''), date: getSetting('santa_date', ''), count: rows.length,
    participant: !!mine, receiver: mine?.receiver_id || null,
  };
}
/** Tirage au sort : chacun offre à une seule personne, jamais à soi-même (un seul grand cercle). */
export function santaDraw(admin, { participants, budget, date }) {
  const ids = [...new Set(participants || [])].filter((id) => one('SELECT 1 FROM users WHERE id = ? AND active = 1', id));
  if (ids.length < 3) throw httpError(400, 'Il faut au moins 3 participants');
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw httpError(400, 'Date invalide');
  // Algorithme de Sattolo : une permutation en un seul cycle, donc personne ne se tire lui-même.
  const order = [...ids];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * i); [order[i], order[j]] = [order[j], order[i]]; }
  const year = String(new Date().getFullYear());
  run('DELETE FROM santa WHERE year = ?', year);
  order.forEach((giver, i) => run('INSERT INTO santa (year, giver_id, receiver_id) VALUES (?, ?, ?)', year, giver, order[(i + 1) % order.length]));
  setSetting('santa_year', year); setSetting('santa_budget', String(budget || '').slice(0, 40)); setSetting('santa_date', date || '');
  run("DELETE FROM posts WHERE kind = 'santa'");
  run("INSERT INTO posts (id, kind, title, body, pinned, event_date, created_by) VALUES (?, 'santa', ?, ?, 1, ?, ?)", uid(), `Secret Santa ${year}`,
    `${ids.length} participants${budget ? ` · budget ${budget}` : ''}. Chacun a reçu le nom de la personne à gâter. Chut !`, date || null, admin.id);
  for (const r of all('SELECT * FROM santa WHERE year = ?', year)) notify([r.giver_id], null, 'santa', `🎁 Secret Santa : vous offrez un cadeau à ${userName(r.receiver_id)}. Chut, c’est secret !`, 'home');
  return { count: ids.length };
}
export function santaCancel() {
  const year = getSetting('santa_year');
  if (year) run('DELETE FROM santa WHERE year = ?', year);
  setSetting('santa_year', '');
  run("DELETE FROM posts WHERE kind = 'santa'");
}

/* ---------- Badges du mois ---------- */
const AUTO_BADGES = [
  ['fusee', '🚀', 'Fusée du mois', 'le plus de tâches terminées',
    (a, b) => all('SELECT done_by AS u, COUNT(*) AS n FROM tasks WHERE done_by IS NOT NULL AND done_at >= ? AND done_at < ? GROUP BY done_by ORDER BY n DESC LIMIT 1', a, b)],
  ['premier', '🎯', 'Du premier coup', 'le plus de projets validés dès la V1',
    (a, b) => all('SELECT ba.user_id AS u, COUNT(*) AS n FROM briefs br JOIN brief_assignees ba ON ba.brief_id = br.id WHERE br.version = 1 AND br.validated_at >= ? AND br.validated_at < ? GROUP BY ba.user_id ORDER BY n DESC LIMIT 1', a, b)],
  ['briefs', '📝', 'Machine à briefs', 'le plus de briefs envoyés',
    (a, b) => all('SELECT created_by AS u, COUNT(*) AS n FROM briefs WHERE sent_at >= ? AND sent_at < ? GROUP BY created_by ORDER BY n DESC LIMIT 1', a, b)],
  ['chrono', '⏱️', 'Chrono d’or', 'le plus de temps saisi',
    (a, b) => all('SELECT user_id AS u, SUM(minutes) AS n FROM time_entries WHERE day >= ? AND day < ? AND minutes > 0 GROUP BY user_id ORDER BY n DESC LIMIT 1', a.slice(0, 10), b.slice(0, 10))],
  ['pipelette', '💬', 'Pipelette', 'le plus de messages dans le chat',
    (a, b) => all("SELECT author_id AS u, COUNT(*) AS n FROM messages WHERE author_id IS NOT NULL AND kind = 'msg' AND created_at >= ? AND created_at < ? GROUP BY author_id ORDER BY n DESC LIMIT 1", a, b)],
];
/** Badges valables ce mois-ci : ceux décernés à la main ce mois, et ceux gagnés le mois dernier. */
export function listBadges() {
  const now = new Date();
  const month = monthKey(now);
  const start = new Date(now.getFullYear(), now.getMonth() - 1, 1); const end = new Date(now.getFullYear(), now.getMonth(), 1);
  const a = `${localDay(start)}T00:00:00`; const b = `${localDay(end)}T00:00:00`;
  const out = [];
  for (const [key, emoji, label, hint, q] of AUTO_BADGES) {
    const top = q(new Date(a).toISOString(), new Date(b).toISOString())[0];
    if (top?.u && top.n > 0 && one('SELECT 1 FROM users WHERE id = ? AND active = 1', top.u)) out.push({ id: `auto-${key}`, user_id: top.u, emoji, label, hint: `${hint} en ${start.toLocaleDateString('fr-FR', { month: 'long' })}`, auto: true });
  }
  for (const x of all('SELECT * FROM badges WHERE month = ? ORDER BY created_at', month)) out.push({ ...x, auto: false });
  return out;
}

/* ---------- Anniversaires ---------- */
export function birthdayTick() {
  const now = new Date();
  const today = localDay(now);
  if (now.getHours() < 8 || getSetting('last_birthday_day') === today) return false;
  setSetting('last_birthday_day', today);
  const md = today.slice(5);
  const people = all('SELECT id, full_name FROM users WHERE active = 1 AND birth_date = ?', md);
  if (!people.length) return false;
  const everyone = all('SELECT id FROM users WHERE active = 1').map((u) => u.id);
  for (const p of people) {
    notify(everyone.filter((u) => u !== p.id), null, 'birthday', `🎂 C’est l’anniversaire de ${p.full_name} aujourd’hui ! Un petit mot dans Messages ?`, 'chat');
    notify([p.id], null, 'birthday', '🎉 Joyeux anniversaire ! Toute l’équipe Facto pense à vous aujourd’hui.', 'home');
  }
  return true;
}
