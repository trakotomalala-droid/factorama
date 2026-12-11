// Cartes projet (v2.0) : l'état d'une carte, sa couleur, la tâche en cours et la mémoire du chrono.
import { WORK_HOURS, cardColor } from './constants.js';
import { isDone } from './utils.js';

/** Moment de la deadline : la fin de la journée de travail du jour prévu. */
export function deadlineAt(b, hours = WORK_HOURS) {
  if (!b?.deadline) return null;
  return new Date(`${b.deadline.slice(0, 10)}T${hours.end || '17:30'}:00`).getTime();
}

/** Heures restantes avant la deadline (négatif = en retard). */
export function hoursLeft(b, hours, now = Date.now()) {
  const d = deadlineAt(b, hours);
  return d === null ? null : (d - now) / 3600e3;
}

/**
 * L'état d'une carte, du plus important au plus calme :
 * done (grisée) · dispatch (à attribuer) · urgent (urgent pas commencé) · late · crit (< 24 h) · soon (< 48 h) · normal.
 */
export function cardState(b, hours, now = Date.now()) {
  if (isDone(b)) return 'done';
  if (b.status === 'envoye' && !b.dispatch_at) return 'dispatch';
  const h = hoursLeft(b, hours, now);
  if (b.priority === 'urgente' && b.status === 'envoye') return 'urgent';
  if (h !== null && h < 0) return 'late';
  if (h !== null && h < 24) return 'crit';
  if (h !== null && h < 48) return 'soon';
  return 'normal';
}

/** Compte à rebours lisible : « 5 h restantes », « J-2 », « En retard de 3 h ». */
export function countdown(b, hours, now = Date.now()) {
  const h = hoursLeft(b, hours, now);
  if (h === null) return 'Sans deadline';
  if (h < 0) { const l = -h; return l < 24 ? `En retard de ${Math.max(1, Math.round(l))} h` : `En retard de ${Math.round(l / 24)} j`; }
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min restantes`;
  if (h < 24) return `${Math.round(h)} h restantes`;
  const d = Math.ceil(h / 24);
  return d === 1 ? 'Demain' : `J-${d}`;
}

/** Les deux couleurs de la carte (choisies par le commercial, sinon celle de la catégorie). */
export const cardVars = (b) => { const c = cardColor(b); return { '--c1': c[2], '--c2': c[3] }; };

/** Tâches qui concernent quelqu'un : un créa voit les siennes et celles de tout le monde sans attribution. */
export function tasksFor(b, me) {
  const all = b.tasks || [];
  if (me.role !== 'crea') return all;
  const mine = all.filter((t) => !t.assignee_id || t.assignee_id === me.id);
  return mine.length ? mine : all;
}
export const taskState = (t) => (t.validated_at ? 'valide' : t.done_at ? 'attente' : 'todo');

/** Le chrono qui tourne pour moi (au plus un). */
export const runningEntry = (data, me) => data.time.find((t) => t.user_id === me.id && t.started_at && !t.ended_at);

/** La tâche « en ce moment » d'une carte : celle du chrono, sinon une modif, sinon la première à faire. */
export function currentTask(b, me, data) {
  const run = runningEntry(data, me);
  const list = tasksFor(b, me);
  const live = run?.brief_id === b.id && list.find((t) => t.id === run.task_id);
  if (live) return live;
  const todo = list.filter((t) => !t.done_at);
  return todo.find((t) => t.rev > 0) || todo.find((t) => (getIntents(me.id) || []).includes(t.id)) || todo[0] || null;
}

/** Secondes passées par moi sur une tâche (le chrono en cours compte à la seconde). */
export function mySeconds(data, me, taskId, now = Date.now()) {
  return data.time.filter((t) => t.user_id === me.id && t.task_id === taskId)
    .reduce((s, t) => s + (t.started_at && !t.ended_at ? Math.max(0, (now - Date.parse(t.started_at)) / 1000) : (t.minutes || 0) * 60), 0);
}
export function fmtClock(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60); const s = sec % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}

/*
 * Mémoire du chrono : une tâche « en lecture » reprend toute seule quand on rouvre sa carte.
 * Elle se met en pause quand on ferme la carte ou qu'on en ouvre une autre (règle de Toky).
 */
const KEY = (u) => `fz_play_${u}`;
export function getIntents(userId) { try { return JSON.parse(localStorage.getItem(KEY(userId)) || '[]'); } catch { return []; } }
export function setIntent(userId, taskId, on) {
  const s = new Set(getIntents(userId));
  if (on) s.add(taskId); else s.delete(taskId);
  try { localStorage.setItem(KEY(userId), JSON.stringify([...s].slice(-30))); } catch { /* navigateur privé */ }
}

/** Ordre d'affichage des cartes : sert aux flèches « carte précédente / suivante ». */
export const cardOrder = { ids: [] };

/** Range les cartes d'une liste dans les sections d'un tableau. */
export function sections(list, me, hours, now = Date.now()) {
  const by = (s) => list.filter((b) => cardState(b, hours, now) === s);
  const active = list.filter((b) => !['done', 'dispatch', 'urgent'].includes(cardState(b, hours, now)));
  const soonFirst = (a, b) => (deadlineAt(a, hours) ?? 9e15) - (deadlineAt(b, hours) ?? 9e15);
  return {
    urgent: by('urgent').sort(soonFirst),
    dispatch: by('dispatch').sort(soonFirst),
    todo: active.filter((b) => b.status === 'envoye').sort(soonFirst),
    doing: active.filter((b) => b.status === 'en_cours').sort(soonFirst),
    review: active.filter((b) => b.status === 'relecture').sort(soonFirst),
    done: by('done').sort((a, b) => (b.finished_at || b.validated_at || b.updated_at || '').localeCompare(a.finished_at || a.validated_at || a.updated_at || '')),
  };
}
