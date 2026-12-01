// Rapport de fin de projet en PDF, fabriqué dans le navigateur (aucun service externe).
import { TIMELINE } from './activity.js';
import { BRIEF_KINDS, CAMPAIGN_MEDIA, STATUS, TASK_ORIGIN } from './constants.js';
import { dossierLabel, fmtMinutes, fmtOral } from './utils.js';

const CORAL = [233, 71, 63];
const INK = [28, 26, 29];
const MUTED = [111, 104, 112];
const LINE = [240, 230, 228];

const d = (iso, withTime) => (iso ? new Date(iso).toLocaleString('fr-FR', withTime
  ? { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }
  : { day: 'numeric', month: 'long', year: 'numeric' }) : '—');
const day = (iso) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');
// Les polices standard du PDF ne connaissent pas tous les caractères : on remplace les rares exotiques.
const clean = (s) => String(s ?? '').replace(/[  ]/g, ' ').replace(/[^\u0000-ÿ‘’“”…–—€Œœ]/g, '');

/** Toutes les données du rapport (aussi utiles à l'écran). */
export function projectReport(b, { clientName, people }) {
  const name = (id) => people(id)?.full_name || '—';
  const byUser = {}; const byActivity = {};
  for (const t of b.time_summary || []) {
    byUser[t.user_id] = (byUser[t.user_id] || 0) + (t.minutes || 0);
    byActivity[t.activity] = (byActivity[t.activity] || 0) + (t.minutes || 0);
  }
  const total = Object.values(byUser).reduce((s, m) => s + m, 0);
  const start = b.sent_at || b.created_at;
  const end = b.finished_at || b.validated_at || new Date().toISOString();
  const days = Math.max(1, Math.round((Date.parse(end) - Date.parse(start)) / 864e5));
  const tasks = b.tasks || [];
  return {
    title: b.project_name, ref: dossierLabel(b), client: clientName(b.client_id), kind: BRIEF_KINDS[b.kind]?.label || 'Brief',
    status: STATUS[b.status]?.com || b.status, commercial: name(b.created_by), creas: b.assignees.map(name).join(', ') || '—',
    dates: [
      ['Brief créé', d(b.created_at)], ['Envoyé aux créas', d(b.sent_at)], ['Brief oral', b.oral_at ? fmtOral(b) : '—'],
      ['Démarré', d(b.started_at)], ['Dernière livraison', d(b.delivered_at)], ['Validé', d(b.validated_at)],
      ['Terminé', d(b.finished_at)], ['Deadline prévue', day(b.deadline)],
    ],
    duration: `${days} jour${days > 1 ? 's' : ''}`,
    versions: b.version || 1,
    total, byUser: Object.entries(byUser).map(([u, m]) => [name(u), m]).sort((x, y) => y[1] - x[1]),
    byActivity: Object.entries(byActivity).sort((x, y) => y[1] - x[1]),
    tasks: tasks.map((t) => ({
      title: t.title, detail: t.detail, origin: TASK_ORIGIN[t.origin]?.label || 'Tâche', media: CAMPAIGN_MEDIA.find((m) => m.key === t.media)?.label || '',
      who: t.assignee_id ? name(t.assignee_id) : 'Équipe', deadline: t.deadline ? day(t.deadline) : '', done: !!t.done_at, doneAt: t.done_at ? d(t.done_at) : '', doneBy: t.done_by ? name(t.done_by) : '',
    })),
    requests: tasks.filter((t) => t.origin !== 'brief').map((t) => ({ when: d(t.created_at), who: name(t.created_by), origin: TASK_ORIGIN[t.origin]?.label, title: t.title, detail: t.detail })),
    timeline: (b.timeline || []).map((e) => ({ when: d(e.created_at, true), who: name(e.user_id), what: TIMELINE[e.action]?.[0] || e.action, detail: e.detail })),
    delivered: b.files.filter((f) => f.folder === 'jpeg').map((f) => `${f.name}${f.version ? ` (V${f.version})` : ''}`),
    deliverables: (b.deliverables || []).map((x) => `${x.qty || 1} × ${x.format}${x.dims ? ` (${x.dims})` : ''}`),
  };
}

/** Télécharge le rapport en PDF. */
export async function downloadProjectReport(b, ctx) {
  const { jsPDF } = await import('jspdf');
  const r = projectReport(b, ctx);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210; const M = 18; const CW = W - 2 * M;
  let y = M;
  const page = () => { doc.addPage(); y = M; };
  const need = (h) => { if (y + h > 297 - M) page(); };
  const text = (s, { size = 10, color = INK, bold = false, x = M, w = CW, gap = 1.6 } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...color);
    const lines = doc.splitTextToSize(clean(s), w);
    for (const l of lines) { need(size * 0.42 + gap); doc.text(l, x, y + size * 0.35); y += size * 0.42 + gap; }
  };
  const h2 = (s) => { y += 4; need(14); doc.setDrawColor(...CORAL); doc.setLineWidth(0.6); doc.line(M, y, M + 12, y); y += 3; text(s.toUpperCase(), { size: 10.5, bold: true, color: CORAL }); y += 1; };
  const kv = (rows) => {
    for (const [k, v] of rows) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
      const lines = doc.splitTextToSize(clean(v), CW - 52);
      need(lines.length * 5 + 1.5);
      doc.setTextColor(...MUTED); doc.text(clean(k), M, y + 3.4);
      doc.setTextColor(...INK); doc.text(lines, M + 52, y + 3.4);
      y += lines.length * 4.4 + 1.6;
    }
  };
  const bar = (label, m, max) => {
    need(7);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...INK); doc.text(clean(label), M, y + 3.4);
    doc.setFillColor(...LINE); doc.roundedRect(M + 60, y + 0.8, 80, 3.6, 1.8, 1.8, 'F');
    doc.setFillColor(...CORAL); doc.roundedRect(M + 60, y + 0.8, Math.max(2, (m / (max || 1)) * 80), 3.6, 1.8, 1.8, 'F');
    doc.setTextColor(...MUTED); doc.text(clean(fmtMinutes(m)), M + 146, y + 3.4);
    y += 6.4;
  };

  // En-tête
  doc.setFillColor(...CORAL); doc.rect(0, 0, W, 4, 'F');
  text('FACTORAMA · Facto', { size: 9, color: CORAL, bold: true });
  text('Rapport de fin de projet', { size: 9, color: MUTED });
  y += 2;
  text(r.title, { size: 22, bold: true, gap: 2.4 });
  text(`${r.ref} · ${r.client} · ${r.kind}`, { size: 11, color: MUTED });
  y += 3;

  // Chiffres clés
  need(22);
  const boxes = [['Temps passé', fmtMinutes(r.total)], ['Durée du projet', r.duration], ['Versions', `V${r.versions}`], ['Tâches', `${r.tasks.filter((t) => t.done).length} / ${r.tasks.length}`]];
  const bw = (CW - 9) / 4;
  boxes.forEach(([k, v], i) => {
    const x = M + i * (bw + 3);
    doc.setFillColor(253, 235, 233); doc.roundedRect(x, y, bw, 19, 3, 3, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(...INK); doc.text(clean(v), x + 4, y + 9);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...MUTED); doc.text(clean(k), x + 4, y + 15);
  });
  y += 24;

  h2('Le projet');
  kv([['Statut', r.status], ['Commercial(e)', r.commercial], ['Créas', r.creas], ...r.dates]);

  h2('Temps passé');
  if (!r.total) text('Aucun temps saisi sur ce projet.', { color: MUTED, size: 9.5 });
  else {
    text(`Total : ${fmtMinutes(r.total)}, compté jusqu’à la fin du projet.`, { size: 9.5, color: MUTED });
    y += 1;
    const max = Math.max(...r.byUser.map((x) => x[1]));
    for (const [n, m] of r.byUser) bar(n, m, max);
    if (r.byActivity.length > 1) { y += 2; const maxA = Math.max(...r.byActivity.map((x) => x[1])); for (const [a, m] of r.byActivity) bar(a, m, maxA); }
  }

  h2(`Tâches (${r.tasks.filter((t) => t.done).length} terminée${r.tasks.filter((t) => t.done).length > 1 ? 's' : ''} sur ${r.tasks.length})`);
  if (!r.tasks.length) text('Aucune tâche.', { color: MUTED, size: 9.5 });
  for (const t of r.tasks) {
    need(10);
    doc.setFillColor(...(t.done ? [42, 147, 106] : [228, 213, 210])); doc.circle(M + 1.6, y + 2.4, 1.4, 'F');
    text(`${t.media ? `${t.media} · ` : ''}${t.title}${t.origin !== 'Brief' ? `  [${t.origin}]` : ''}`, { size: 10, bold: true, x: M + 5, w: CW - 5, gap: 1 });
    text([t.detail, `${t.who}${t.deadline ? `, pour le ${t.deadline}` : ''}`, t.done ? `Terminée le ${t.doneAt}${t.doneBy ? ` par ${t.doneBy}` : ''}` : 'Non terminée'].filter(Boolean).join(' · '), { size: 8.8, color: MUTED, x: M + 5, w: CW - 5 });
    y += 1;
  }

  if (r.requests.length) {
    h2('Demandes et retours du client');
    for (const q of r.requests) { text(`${q.when} · ${q.origin} · ${q.who}`, { size: 8.8, color: MUTED, gap: 0.8 }); text(`${q.title}${q.detail ? ` : ${q.detail}` : ''}`, { size: 9.8 }); y += 1; }
  }

  if (r.deliverables.length || r.delivered.length) {
    h2('Livrables');
    if (r.deliverables.length) text(`Demandés : ${r.deliverables.join(', ')}`, { size: 9.5 });
    if (r.delivered.length) text(`Livrés dans JPEG : ${r.delivered.join(', ')}`, { size: 9.5 });
  }

  h2('Chronologie');
  for (const e of r.timeline) {
    need(6);
    text(`${e.when}  ·  ${e.what}${e.detail ? ` : ${e.detail}` : ''}  (${e.who})`, { size: 8.8, gap: 1.2 });
  }

  // Pied de page
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...MUTED);
    doc.text(clean(`${r.ref} · ${r.title} · édité le ${d(new Date().toISOString(), true)}`), M, 297 - 9);
    doc.text(`${i} / ${n}`, W - M, 297 - 9, { align: 'right' });
  }
  const file = `Rapport_${(b.dossier_ref || `B-${b.number}`).replace(/[^\w-]+/g, '-')}_${b.project_name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '')}.pdf`;
  doc.save(file);
  return file;
}
