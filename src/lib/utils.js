import { BRIEF_KINDS, CAMPAIGN_MEDIA, STRATEGY_FIELDS, TASK_ORIGIN, TYPES, speedLabel, speedNatures } from './constants.js';

/** Date du jour (heure locale) au format AAAA-MM-JJ. */
export const localISO = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
export const todayISO = () => localISO();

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
  s.replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/æ/g, 'ae').replace(/Æ/g, 'AE').replace(/[’']/g, '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, ' ').trim();

/** Nom du dossier projet : 2026-11_CLIENT_NomDuProjet */
export function folderName(brief, clientName = '') {
  const month = (brief.created_at || new Date().toISOString()).slice(0, 7);
  const cl = (slug(clientName).split(/\s+/)[0] || 'CLIENT').toUpperCase();
  const pr = slug(brief.project_name).split(/\s+/).filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1)).join('') || 'Projet';
  return `${month}_${cl}_${pr}`;
}

export const briefRef = (b) => (b?.number ? `B-${b.number}` : 'Nouveau');
/** Référence affichée : le numéro de dossier de l'agence s'il existe, sinon B-1001. */
export const dossierLabel = (b) => (b?.dossier_ref ? `Dossier ${b.dossier_ref}` : briefRef(b));

/** Projet fini (validé ou clôturé). */
export const isDone = (b) => b?.status === 'livre' || b?.status === 'termine';
/** Projet en circulation (ni brouillon, ni fini). */
export const isActive = (b) => ['envoye', 'en_cours', 'relecture'].includes(b?.status);

/** Brief oral : « mar. 2 déc. à 10 h 00 · Terrasse » */
/** « MM-JJ » → « 14 février ». */
export const fmtBirth = (md) => (md && /^\d{2}-\d{2}$/.test(md) ? new Date(`2000-${md}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : '');
/** Les personnes qui peuvent recevoir un brief : créas, et la direction qui le souhaite. */
export const canTakeBriefs = (u) => u.active && (u.role === 'crea' || (u.role === 'admin' && u.takes_briefs !== 0 && u.takes_briefs !== false));
export function fmtOral(b) {
  if (!b?.oral_at) return 'à planifier';
  const [d, t] = b.oral_at.split('T');
  const day = new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day} à ${Number((t || '0').slice(0, 2))} h ${(t || '00:00').slice(3, 5)}${b.oral_place ? ` · ${b.oral_place}` : ''}`;
}
/** Minutes avant le brief oral (négatif s'il est passé). */
export const oralIn = (b, now = Date.now()) => (b?.oral_at ? Math.round((new Date(b.oral_at).getTime() - now) / 60000) : null);

export function greeting(name) {
  const h = new Date().getHours();
  const first = (name || '').split(' ')[0];
  if (h < 5) return `Encore debout, ${first} ?`;
  if (h < 12) return `Bonjour ${first}`;
  if (h < 18) return `Bon après-midi ${first}`;
  return `Bonsoir ${first}`;
}

/** Les rubriques d'un brief selon sa sorte (speed, tactique, stratégique, campagne, sur mesure). */
export function kindSections(d) {
  switch (d.kind) {
    case 'speed': return ['projet', 'speed', 'envoi'];
    case 'strategique': return ['projet', 'objectif', 'strategie', 'types', 'details', 'message', 'contexte', 'charte', 'mentions', 'envoi'];
    case 'campagne': return ['projet', 'objectif', 'message', 'strategie', 'campagne', 'contexte', 'charte', 'mentions', 'envoi'];
    case 'sur_mesure': return ['projet', ...(d.sections || []), 'envoi'];
    default: return ['projet', 'types', 'details', 'objectif', 'message', 'contexte', 'charte', 'mentions', 'envoi'];
  }
}

/** Liste des points à remplir avant l'envoi. [libellé, ok, rubrique] */
export function briefChecks(d, users = []) {
  const secs = kindSections(d);
  const has = (k) => secs.includes(k);
  const c = [['Nom du projet', !!d.project_name?.trim(), 'projet'], ['Client', !!d.client_id, 'projet']];
  if (has('speed')) c.push(['Nature de la demande', speedNatures(d.speed).length > 0, 'speed'], ['Ce qu’il faut faire', !!d.speed?.description?.trim(), 'speed']);
  if (has('types')) c.push(['Type de demande', (d.types || []).length > 0, 'types']);
  if (has('details')) {
    for (const t of d.types || []) {
      if (!TYPES[t]) continue;
      for (const f of TYPES[t].fields.filter((x) => x.required)) {
        const v = d.details?.[t]?.[f.key];
        c.push([`${TYPES[t].short} : ${f.label.toLowerCase()}`, Array.isArray(v) ? v.length > 0 : !!v, 'details']);
      }
    }
  }
  if (has('types')) c.push(['Au moins un livrable', (d.deliverables || []).length > 0, 'types']);
  if (has('objectif')) c.push(['Objectif', !!(d.objectif?.trim() || (d.objectifs || []).length), 'objectif'], ['Cible', !!(d.cible?.trim() || (d.cibles || []).length), 'objectif']);
  if (has('message')) c.push(['Message clé', !!d.message?.trim(), 'message']);
  if (has('strategie') && d.kind === 'strategique') {
    for (const f of STRATEGY_FIELDS.filter((x) => x.required)) c.push([f.label, !!d.strategie?.[f.key]?.trim(), 'strategie']);
  }
  if (has('campagne')) c.push(['Au moins une pièce de campagne', (d.pieces || []).some((p) => p.title?.trim()), 'campagne']);
  const team = [...(d.assignees || []), ...(d.pieces || []).map((p) => p.assignee_id).filter(Boolean)];
  c.push(
    ['Deadline', !!d.deadline, 'envoi'],
    ['Au moins un créa', team.length > 0, 'envoi'],
    ['Brief oral planifié', !!(d.oral_at && /T\d{2}:\d{2}$/.test(d.oral_at) && d.oral_place?.trim()), 'envoi'],
  );
  const das = users.filter((u) => u.duty === 'da' && u.active !== false).map((u) => u.id);
  if (das.length) c.push(['Un DA dans la boucle', (d.loop || []).some((x) => das.includes(x)), 'envoi']);
  return c;
}

const list = (a) => (Array.isArray(a) && a.length ? a.join(', ') : '');
export function briefAsText(b, clientName, people) {
  const nm = (id) => { const p = people(id); return typeof p === 'string' ? p : p?.full_name || '—'; };
  const lines = [
    `${(BRIEF_KINDS[b.kind]?.label || 'Brief').toUpperCase()} ${briefRef(b)}${b.dossier_ref ? ` · dossier ${b.dossier_ref}` : ''} — ${b.project_name}`,
    `Client : ${clientName}`,
    `Brief oral : ${fmtOral(b)}`,
    `Deadline : ${b.deadline ? fmtDate(b.deadline, { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}${b.priority === 'urgente' ? ' (URGENT)' : ''}`,
    `Commercial(e) : ${nm(b.created_by)}`,
    `Créa : ${(b.assignees || []).map(nm).join(', ') || '—'}`,
    '',
    `OBJECTIF\n${[list(b.objectifs), b.objectif].filter(Boolean).join(' — ') || '—'}`,
    `MESSAGE CLÉ\n${b.message || '—'}`,
    `CIBLE\n${[list(b.cibles), b.cible].filter(Boolean).join(' — ') || '—'}`,
    `TON\n${list(b.ton) || '—'}`,
    `CANAUX\n${list(b.canaux) || '—'}`,
    `LANGUES\n${list(b.langues) || '—'}`,
    `APPEL À L'ACTION\n${b.cta || '—'}`,
    '',
  ];
  if (b.kind === 'speed' || b.speed?.description) {
    lines.splice(6, 0, `DEMANDE (${speedLabel(b.speed) || 'speed brief'})\n${b.speed?.description || '—'}${b.speed?.format ? `\nFormat : ${b.speed.format}` : ''}`, '');
  }
  const strat = STRATEGY_FIELDS.filter((f) => b.strategie?.[f.key]);
  if (strat.length) { lines.push('STRATÉGIE'); for (const f of strat) lines.push(`- ${f.label} : ${b.strategie[f.key]}`); lines.push(''); }
  const pieces = (b.tasks?.length ? b.tasks : b.pieces || []).filter((p) => p.title);
  if (pieces.length) {
    lines.push(b.kind === 'campagne' ? 'PIÈCES DE LA CAMPAGNE' : 'TÂCHES');
    for (const p of pieces) {
      const media = CAMPAIGN_MEDIA.find((m) => m.key === p.media)?.label;
      lines.push(`- ${media ? `[${media}] ` : ''}${p.title}${p.detail ? ` : ${p.detail}` : ''}${p.assignee_id ? ` (${nm(p.assignee_id)})` : ''}${p.deadline ? `, pour le ${fmtDate(p.deadline, { day: 'numeric', month: 'long' })}` : ''}${p.origin && p.origin !== 'brief' ? ` · ${TASK_ORIGIN[p.origin]?.label}` : ''}${p.done_at ? ' ✓' : ''}`);
    }
    lines.push('');
  }
  if ((b.deliverables || []).length) {
    lines.push('LIVRABLES');
    for (const x of b.deliverables) lines.push(`- ${x.qty || 1} × ${x.format}${x.dims ? ` (${x.dims})` : ''}${x.note ? ` : ${x.note}` : ''}`);
    lines.push('');
  }
  for (const t of b.types || []) {
    if (!TYPES[t]) continue;
    lines.push(TYPES[t].label.toUpperCase());
    for (const f of TYPES[t].fields) {
      const v = b.details?.[t]?.[f.key];
      if (v && (!Array.isArray(v) || v.length)) lines.push(`- ${f.label} : ${Array.isArray(v) ? v.join(', ') : v}`);
    }
    lines.push('');
  }
  lines.push(
    `CONTEXTE\n${b.contexte || '—'}`, `CONCURRENTS\n${b.concurrents || '—'}`, `MENTIONS OBLIGATOIRES\n${b.mentions || '—'}`,
    `À ÉVITER\n${b.eviter || '—'}`, `RÉFÉRENCES\n${b.refs || '—'}`, `CHARTE GRAPHIQUE\n${b.charte_url || 'voir fichiers joints'}`,
    `À VÉRIFIER AVANT LIVRAISON\n${list(b.checklist) || '—'}`,
  );
  return lines.join('\n');
}

/* ---------- Temps ---------- */
/** Minutes d'une entrée de temps (un chrono en cours compte jusqu'à maintenant). */
export const entryMinutes = (t, now = Date.now()) => (t.started_at && !t.ended_at ? Math.max(0, Math.round((now - Date.parse(t.started_at)) / 60000)) : t.minutes || 0);
export function fmtMinutes(m) {
  m = Math.round(m || 0);
  const h = Math.floor(m / 60); const r = m % 60;
  return h ? `${h} h ${String(r).padStart(2, '0')}` : `${r} min`;
}
export const hoursDecimal = (m) => (Math.round(((m || 0) / 60) * 100) / 100).toFixed(2).replace('.', ',');

/* ---------- Divers ---------- */
export const dmChannel = (a, b) => `dm:${[a, b].sort().join(':')}`;
export const leaveToday = (leaves, userId, day = todayISO()) => leaves.find((l) => l.user_id === userId && l.start_date <= day && l.end_date >= day);
export const monthKey = (iso) => (iso || '').slice(0, 7);
export const csvCell = (v) => { const s = String(v ?? ''); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCSV = (rows) => rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
export const toTSV = (rows) => rows.map((r) => r.map((v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
export const firstName = (p) => (p?.full_name || '').split(' ')[0];
export const searchText = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
