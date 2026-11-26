import { TYPES } from './constants.js';

export const todayISO = () => new Date().toISOString().slice(0, 10);

export function daysUntil(dateISO) {
  if (!dateISO) return null;
  const a = Date.parse(dateISO.slice(0, 10));
  const b = Date.parse(todayISO());
  return Math.round((a - b) / 864e5);
}

export function fmtDate(dateISO, opts = { weekday: 'short', day: 'numeric', month: 'short' }) {
  if (!dateISO) return '';
  return new Date(dateISO.slice(0, 10)).toLocaleDateString('fr-FR', { ...opts, timeZone: 'UTC' });
}

export function fmtDateTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function dueInfo(dateISO) {
  const n = daysUntil(dateISO);
  if (n === null) return { label: 'Sans date', tone: 'ok' };
  const tone = n <= 2 ? 'crit' : n <= 5 ? 'warn' : 'ok';
  let label;
  if (n < 0) label = `En retard · ${fmtDate(dateISO)}`;
  else if (n === 0) label = "Aujourd'hui";
  else if (n === 1) label = 'Demain';
  else label = `Dans ${n} j · ${fmtDate(dateISO)}`;
  return { label, tone };
}

export const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).map((p) => p[0]).join('').slice(0, 2).toUpperCase() || '?';

const slug = (s = '') =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, ' ').trim();

/** Nom du dossier projet : 2026-11_CLIENT_NomDuProjet */
export function folderName(brief, clientName = '') {
  const month = (brief.created_at || new Date().toISOString()).slice(0, 7);
  const cl = (slug(clientName).split(/\s+/)[0] || 'CLIENT').toUpperCase();
  const pr = slug(brief.project_name).split(/\s+/).filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1)).join('') || 'Projet';
  return `${month}_${cl}_${pr}`;
}

export const briefRef = (b) => (b?.number ? `B-${b.number}` : 'Nouveau');

export function greeting(name) {
  const h = new Date().getHours();
  const first = (name || '').split(' ')[0];
  if (h < 5) return `Encore debout, ${first} ?`;
  if (h < 12) return `Bonjour ${first}`;
  if (h < 18) return `Bon après-midi ${first}`;
  return `Bonsoir ${first}`;
}

/** Liste des points à remplir avant l'envoi. [libellé, ok, étape] */
export function briefChecks(d) {
  const c = [
    ['Nom du projet', !!d.project_name?.trim(), 1],
    ['Client', !!d.client_id, 1],
    ['Type de demande', (d.types || []).length > 0, 2],
  ];
  for (const t of d.types || []) {
    for (const f of TYPES[t].fields.filter((x) => x.required)) {
      const v = d.details?.[t]?.[f.key];
      c.push([`${TYPES[t].short} : ${f.label.toLowerCase()}`, Array.isArray(v) ? v.length > 0 : !!v, 3]);
    }
  }
  c.push(
    ['Objectif', !!d.objectif?.trim(), 4],
    ['Cible', !!d.cible?.trim(), 4],
    ['Message clé', !!d.message?.trim(), 4],
    ['Deadline', !!d.deadline, 5],
    ['Au moins un créa', (d.assignees || []).length > 0, 5],
  );
  return c;
}

export function briefAsText(b, clientName, people) {
  const lines = [
    `BRIEF ${briefRef(b)} — ${b.project_name}`,
    `Client : ${clientName}`,
    `Deadline : ${b.deadline ? fmtDate(b.deadline, { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}${b.priority === 'urgente' ? ' (URGENT)' : ''}`,
    `Commercial(e) : ${people(b.created_by)}`,
    `Créa : ${(b.assignees || []).map(people).join(', ')}`,
    '',
    `OBJECTIF\n${b.objectif || '—'}`,
    `MESSAGE CLÉ\n${b.message || '—'}`,
    `CIBLE\n${b.cible || '—'}`,
    `TON\n${(b.ton || []).join(', ') || '—'}`,
    '',
  ];
  for (const t of b.types || []) {
    lines.push(TYPES[t].label.toUpperCase());
    for (const f of TYPES[t].fields) {
      const v = b.details?.[t]?.[f.key];
      if (v && (!Array.isArray(v) || v.length)) lines.push(`- ${f.label} : ${Array.isArray(v) ? v.join(', ') : v}`);
    }
    lines.push('');
  }
  lines.push(`À ÉVITER\n${b.eviter || '—'}`, `RÉFÉRENCES\n${b.refs || '—'}`, `CHARTE GRAPHIQUE\n${b.charte_url || 'voir fichiers joints'}`);
  return lines.join('\n');
}
