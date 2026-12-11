import { Fragment, useEffect, useRef, useState } from 'react';
import { NAV, useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { TIMELINE } from '../lib/activity.js';
import { copyText, download } from '../lib/browser.js';
import { BRIEF_KINDS, CAMPAIGN_MEDIA, ORAL_PLACES, STATUS, STATUS_ORDER, STRATEGY_FIELDS, TASK_ORIGIN, TYPES, speedLabel } from '../lib/constants.js';
import { downloadProjectReport } from '../lib/report.js';
import { briefAsText, canTakeBriefs, dossierLabel, fmtDateTime, fmtMinutes, fmtOral, isDone, todayISO } from '../lib/utils.js';
import FolderTree, { FileLink, isImage } from './FolderTree.jsx';
import { Composer, MessageList } from './Messages.jsx';
import { ProjectTimer } from './Sidebar.jsx';
import { Avatar, Btn, Chips as ChipPicker, Due, Icon, Modal, StatusPill, TypeTags } from './ui.jsx';

function Charte({ brief }) {
  const { toast } = useApp();
  const files = brief.files.filter((f) => f.tag === 'charte');
  const url = brief.charte_url;
  if (!url && !files.length) return <span className="faint">Non fournie</span>;
  return (
    <span className="stack" style={{ gap: 4 }}>
      {url && (/^https?:/i.test(url)
        ? <a href={url} target="_blank" rel="noreferrer">{url}</a>
        : <button type="button" className="mono linkish" onClick={async () => { await copyText(url); toast('Chemin de la charte copié'); }}>{url}</button>)}
      {files.map((f) => <span key={f.id} className="file-item"><FileLink file={f} /></span>)}
    </span>
  );
}

export function Deliverables({ list }) {
  if (!list?.length) return <p className="small faint">Aucun livrable listé.</p>;
  return (
    <table className="table deliv">
      <thead><tr><th>Qté</th><th>Format</th><th>Dimensions</th><th>Précision</th></tr></thead>
      <tbody>{list.map((x, i) => <tr key={i}><td className="num">{x.qty || 1}</td><td>{x.format}<span className="faint small"> · {TYPES[x.type]?.short}</span></td><td className="mono">{x.dims || '—'}</td><td>{x.note || '—'}</td></tr>)}</tbody>
    </table>
  );
}

const Chips = ({ list }) => (list?.length ? <span className="tags">{list.map((x) => <span key={x} className="tag">{x}</span>)}</span> : null);

/** Réassigner (auteur ou direction) */
function Reassign({ brief, onClose }) {
  const { data, run } = useApp();
  const [sel, setSel] = useState(brief.assignees);
  const creas = data.users.filter(canTakeBriefs);
  return (
    <Modal title="Choisir les créas" onClose={onClose}>
      <div className="person-grid">
        {creas.map((p) => {
          const on = sel.includes(p.id);
          return <button key={p.id} type="button" className="person" aria-pressed={on} onClick={() => setSel(on ? sel.filter((x) => x !== p.id) : [...sel, p.id])}>
            <Avatar person={p} presence={p.presence} /><span><b style={{ fontWeight: 500 }}>{p.full_name}</b><small>{p.job_title}</small></span><span className="check">{on && <Icon name="check" size={12} />}</span></button>;
        })}
      </div>
      <div className="row"><Btn kind="dark" disabled={!sel.length} onClick={() => run(() => api.briefAction(brief.id, 'reassign', { assignees: sel }), 'Créas mis à jour').then((ok) => ok && onClose())}>Enregistrer</Btn><Btn kind="ghost" onClick={onClose}>Annuler</Btn></div>
    </Modal>
  );
}

/** Brief oral : quand, où, et « c'est fait ». */
function OralCard({ b, isOwner, isAssignee, isAdmin }) {
  const { run, celebrate } = useApp();
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ date: b.oral_at?.slice(0, 10) || todayISO(), time: b.oral_at?.slice(11, 16) || '10:00', place: b.oral_place || ORAL_PLACES[0] });
  if (b.status === 'brouillon') return null;
  const mins = b.oral_at ? Math.round((new Date(b.oral_at).getTime() - Date.now()) / 60000) : null;
  if (b.oral_done_at) return <p className="oral-chip"><Icon name="check" size={13} /> Brief oral fait <span className="faint">· {fmtOral(b)}</span></p>;
  return (
    <div className={`oral-card ${b.oral_done_at ? 'done' : mins !== null && mins <= 60 ? 'soon' : ''}`}>
      <span className="oc-ic"><Icon name="mic" size={18} /></span>
      <div style={{ minWidth: 0, flex: 1 }}>
        <b>{b.oral_done_at ? 'Brief oral fait' : 'Brief oral'}</b>
        <span className="small muted">{b.oral_at ? fmtOral(b) : 'Pas encore planifié'}{b.oral_done_at ? ` · noté le ${fmtDateTime(b.oral_done_at)}` : mins !== null && mins > 0 && mins < 24 * 60 ? ` · dans ${mins >= 60 ? `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, '0')}` : `${mins} min`}` : ''}</span>
        {edit && (
          <div className="row" style={{ flexWrap: 'wrap', marginTop: 8 }}>
            <input type="date" className="input sm" aria-label="Date du brief oral" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} style={{ width: 'auto' }} />
            <input type="time" className="input sm" aria-label="Heure du brief oral" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} style={{ width: 'auto' }} />
            <input className="input sm" list="oral-places" aria-label="Lieu du brief oral" value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} style={{ width: 170 }} />
            <datalist id="oral-places">{ORAL_PLACES.map((p) => <option key={p} value={p} />)}</datalist>
            <Btn small kind="dark" disabled={!f.date || !f.time || !f.place.trim()} onClick={() => run(() => api.briefAction(b.id, 'oral_plan', { oral_at: `${f.date}T${f.time}`, oral_place: f.place }), 'Brief oral replanifié, le créa est prévenu').then((ok) => ok && setEdit(false))}>OK</Btn>
          </div>
        )}
      </div>
      {!edit && !b.oral_done_at && !isDone(b) && (isOwner || isAssignee || isAdmin) && <Btn small onClick={() => run(() => api.briefAction(b.id, 'oral_done'), 'Brief oral noté comme fait').then((ok) => ok && celebrate('Brief oral fait. Le meilleur anti-V2 du monde !', 'succes'))}><Icon name="check" size={13} /> C’est fait</Btn>}
      {!edit && !isDone(b) && (isOwner || isAdmin) && <Btn small kind="ghost" onClick={() => setEdit(true)}>{b.oral_at ? 'Replanifier' : 'Planifier'}</Btn>}
    </div>
  );
}

/** Tâches du projet : chaque pièce, ajout ou demande client a son bouton « Terminé ». */
function Tasks({ b, canEdit, isOwner }) {
  const { people, run, celebrate } = useApp();
  const [form, setForm] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const tasks = b.tasks || [];
  const doneN = tasks.filter((t) => t.done_at).length;
  const act = (action, payload, ok) => run(() => api.briefAction(b.id, action, payload), ok);
  const finishedAll = (t) => tasks.filter((x) => !x.done_at && x.id !== t.id).length === 0;
  return (
    <div className="section">
      <div className="spread"><h3>Tâches du projet {tasks.length > 0 && <span className="faint small">· {doneN} sur {tasks.length} terminée{doneN > 1 ? 's' : ''}</span>}</h3>
        {canEdit && !form && b.status !== 'termine' && <Btn small onClick={() => setForm({ origin: 'client', title: '', detail: '', assignee_id: '', deadline: '' })}><Icon name="plus" size={13} /> Nouvelle demande</Btn>}</div>
      {tasks.length > 0 && <div className={`meter ${doneN === tasks.length ? 'full' : ''}`}><i style={{ width: `${(doneN / tasks.length) * 100}%` }} /></div>}
      {form && (
        <div className="inline-box task-form">
          <ChipPicker single options={['Demande du client', 'Retour client', 'Ajout']} value={{ client: 'Demande du client', retour: 'Retour client', ajout: 'Ajout' }[form.origin]}
            onChange={(v) => setForm({ ...form, origin: { 'Demande du client': 'client', 'Retour client': 'retour', Ajout: 'ajout' }[v] || 'client' })} />
          <input className="input" autoFocus aria-label="La demande" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ex. Ajouter une version story du KV" />
          <textarea className="input" rows={2} aria-label="Précisions" value={form.detail} onChange={(e) => setForm({ ...form, detail: e.target.value })} placeholder="Précisions (facultatif)" />
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <select className="input sm" style={{ width: 'auto' }} aria-label="Pour qui" value={form.assignee_id} onChange={(e) => setForm({ ...form, assignee_id: e.target.value })}>
              <option value="">Pour : toute l’équipe</option>
              {b.assignees.map((a) => <option key={a} value={a}>{people(a)?.full_name}</option>)}
            </select>
            <input type="date" className="input sm" style={{ width: 'auto' }} aria-label="Pour quand" value={form.deadline} min={todayISO()} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
            <Btn small kind="dark" disabled={!form.title.trim()} onClick={() => act('task_add', form, 'Ajouté au projet, le créa est prévenu').then((ok) => ok && setForm(null))}>Ajouter au projet</Btn>
            <Btn small kind="ghost" onClick={() => setForm(null)}>Annuler</Btn>
          </div>
        </div>
      )}
      {doneN > 0 && doneN === tasks.length && !showDone && <p className="all-done"><Icon name="check" size={14} /> Toutes les tâches sont faites.</p>}
      <div className="tasks">
        {tasks.filter((t) => showDone || !t.done_at).map((t) => {
          const media = CAMPAIGN_MEDIA.find((m) => m.key === t.media);
          return (
            <div key={t.id} className={`task ${t.done_at ? 'done' : ''}`}>
              <button type="button" className="task-check" disabled={!canEdit} aria-pressed={!!t.done_at} aria-label={t.done_at ? `Rouvrir « ${t.title} »` : `Terminer « ${t.title} »`}
                onClick={() => act(t.done_at ? 'task_undo' : 'task_done', { task_id: t.id }, t.done_at ? 'Tâche rouverte' : 'Tâche terminée').then((ok) => ok && !t.done_at && finishedAll(t) && celebrate('Toutes les tâches sont faites ! Le projet peut être clôturé.', 'succes', true))}>
                {t.done_at && <Icon name="check" size={13} />}
              </button>
              <div style={{ minWidth: 0, flex: 1 }}>
                <span className="task-title">{media && <Icon name={media.icon} size={13} />} {t.title}
                  {t.origin !== 'brief' && <span className={`pill t-${TASK_ORIGIN[t.origin]?.tone}`}>{TASK_ORIGIN[t.origin]?.label}</span>}</span>
                {t.detail && <span className="small muted task-detail">{t.detail}</span>}
                {(t.assignee_id || t.done_at) && <span className="small faint">{t.assignee_id ? people(t.assignee_id)?.full_name : ''}{t.assignee_id && t.done_at ? ' · ' : ''}{t.done_at ? `terminée le ${fmtDateTime(t.done_at)}${t.done_by ? ` par ${people(t.done_by)?.full_name?.split(' ')[0]}` : ''}` : ''}</span>}
              </div>
              {!t.done_at && t.deadline && t.deadline.slice(0, 10) !== (b.deadline || '').slice(0, 10) && <Due date={t.deadline} />}
              {canEdit && !t.done_at && <Btn small kind={t.done_at ? 'ghost' : ''} onClick={() => act('task_done', { task_id: t.id }, 'Tâche terminée').then((ok) => ok && finishedAll(t) && celebrate('Toutes les tâches sont faites ! Le projet peut être clôturé.', 'succes', true))}>Terminé</Btn>}
              {isOwner && t.origin !== 'brief' && !t.done_at && <button type="button" className="x" aria-label={`Retirer « ${t.title} »`} onClick={() => act('task_delete', { task_id: t.id }, 'Tâche retirée')}><Icon name="x" size={14} /></button>}
            </div>
          );
        })}
        {doneN > 0 && <button type="button" className="linkish small" onClick={() => setShowDone(!showDone)}>{showDone ? 'Masquer les tâches terminées' : `Voir les ${doneN} tâche${doneN > 1 ? 's' : ''} terminée${doneN > 1 ? 's' : ''}`}</button>}
        {!tasks.length && <p className="small faint">Les tâches apparaissent à l’envoi du brief (une par livrable ou par pièce de campagne). Ajoutez ici les demandes du client en cours de route.</p>}
      </div>
    </div>
  );
}

/** Temps passé par tout le monde sur ce projet, jusqu'à la fin du projet. */
function TimeBox({ b }) {
  const { people } = useApp();
  const by = {};
  for (const t of b.time_summary || []) by[t.user_id] = (by[t.user_id] || 0) + (t.minutes || 0);
  const rows = Object.entries(by).sort((x, y) => y[1] - x[1]);
  const total = rows.reduce((s, [, m]) => s + m, 0);
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div className="section">
      <div className="spread"><h3>Temps passé {total > 0 && <span className="faint small">· {fmtMinutes(total)} au total</span>}</h3><ProjectTimer brief={b} small /></div>
      {!rows.length && <p className="small faint">Aucun temps encore. Le chrono compte tout le temps passé jusqu’à la fin du projet, même sur plusieurs jours et entre deux urgences.</p>}
      {rows.map(([u, m]) => (
        <div key={u} className="tbar"><span className="row" style={{ gap: 6 }}><Avatar person={people(u)} small /> {people(u)?.full_name?.split(' ')[0]}</span>
          <span className="tb-track"><i style={{ width: `${(m / max) * 100}%` }} /></span><span className="num small">{fmtMinutes(m)}</span></div>
      ))}
    </div>
  );
}

function Timeline({ b }) {
  const { people } = useApp();
  const [all, setAll] = useState(false);
  const list = [...(b.timeline || [])].reverse();
  const shown = all ? list : list.slice(0, 4);
  return (
    <div className="section">
      <h3>Historique</h3>
      <ol className="timeline">
        {shown.map((e) => {
          const [label, icon] = TIMELINE[e.action] || [e.action, 'spark'];
          return (
            <li key={e.id} className={`tl-${e.action}`}>
              <span className="tl-ic"><Icon name={icon} size={12} /></span>
              <span><b>{label}</b>{e.detail && e.action !== 'brief_cree' && e.action !== 'brief_envoye' && e.action !== 'projet_termine' ? <span> · {e.detail}</span> : null}
                <span className="small faint"> · {people(e.user_id)?.full_name?.split(' ')[0] || '—'}, {fmtDateTime(e.created_at)}</span></span>
            </li>
          );
        })}
      </ol>
      {list.length > 4 && <button type="button" className="linkish small" onClick={() => setAll(!all)}>{all ? 'Voir moins' : `Voir tout l’historique (${list.length})`}</button>}
    </div>
  );
}

export default function BriefDrawer({ id, onClose }) {
  const { me, data, people, clientName, run, celebrate, go, toast, view } = useApp();
  const b = data.briefs.find((x) => x.id === id);
  const [retouche, setRetouche] = useState('');
  const [modal, setModal] = useState(null);
  const [tab, setTab] = useState(() => (b?.status === 'brouillon' ? 'brief' : 'suivi'));
  const closeRef = useRef();

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && !document.querySelector('.modal') && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!b) return null;
  const isAdmin = me.role === 'admin';
  const isOwner = b.created_by === me.id;
  const isAssignee = b.assignees.includes(me.id);
  const creaView = isAssignee && !isOwner;
  const jpeg = b.files.filter((f) => f.folder === 'jpeg');
  const messages = data.messages.filter((m) => m.channel === `brief:${b.id}`);
  const act = (action, ok, payload) => run(() => api.briefAction(b.id, action, payload), ok);
  const openTasks = (b.tasks || []).filter((t) => !t.done_at).length;
  const ctx = { clientName, people };

  const duplicate = async () => {
    const keys = ['types', 'details', 'deliverables', 'objectif', 'objectifs', 'cible', 'cibles', 'message', 'ton', 'eviter', 'refs', 'charte_url', 'mentions', 'cta', 'langues', 'canaux', 'tags', 'contexte', 'concurrents', 'checklist', 'speed', 'strategie', 'sections', 'campagne'];
    const copy = Object.fromEntries(keys.map((k) => [k, b[k]]));
    copy.pieces = (b.kind === 'campagne' ? (b.tasks?.length ? b.tasks.filter((t) => t.origin === 'brief') : b.pieces || []) : []).map((t) => ({ media: t.media, title: t.title, detail: t.detail || '', assignee_id: t.assignee_id || '', deadline: '' }));
    const nb = await run(() => api.createBrief({ ...copy, kind: b.kind, project_name: `${b.project_name} (copie)`, client_id: b.client_id, priority: b.priority, assignees: b.assignees }), 'Brief dupliqué en brouillon');
    if (nb?.id) go('new', { briefId: nb.id });
  };
  const report = async () => { try { const f = await downloadProjectReport(b, ctx); toast(`Rapport téléchargé : ${f}`); } catch (e) { toast(`Oups : ${e.message}`); } };

  /* ---------- Prochaine étape (selon le rôle et le statut) ---------- */
  let work = null;
  let actionsBar = null;
  if (creaView || (isAdmin && isAssignee)) {
    if (b.status === 'envoye') {
      work = (
        <div className="section next-step"><h3>Prêt à démarrer ?</h3>
          <p className="small muted">« Démarrer le projet » passe le brief en cours, prévient {people(b.created_by)?.full_name || 'la commerciale'} et crée sur le serveur le dossier <span className="mono">JPEG / MONTAGE / SOURCE</span>. Les fichiers du client et le brief y sont déjà rangés.</p>
        </div>
      );
      actionsBar = <Btn kind="dark" arrow onClick={() => act('start', 'Dossier projet créé sur le serveur').then((ok) => ok && celebrate('C’est parti ! Ton dossier JPEG / MONTAGE / SOURCE est prêt sur le serveur.', 'succes'))}>Démarrer le projet</Btn>;
    } else if (b.status === 'en_cours') {
      actionsBar = <>
        <Btn kind="dark" arrow disabled={!jpeg.length} onClick={() => act('deliver', 'Livraison envoyée').then((ok) => ok && celebrate('Livré ! Plus qu’à attendre le feu vert.', 'succes', true))}>
          Livrer la V{b.version}{jpeg.length ? ` (${jpeg.length} fichier${jpeg.length > 1 ? 's' : ''})` : ''}
        </Btn>
        <ProjectTimer brief={b} />
        {!jpeg.length && <button type="button" className="linkish small" onClick={() => setTab('files')}>Déposez au moins un rendu dans JPEG pour livrer</button>}
      </>;
    } else if (b.status === 'relecture') actionsBar = <span className="small muted">V{b.version} livrée. En attente de validation par {people(b.created_by)?.full_name}.</span>;
  } else if (b.status === 'brouillon' && (isOwner || isAdmin)) {
    actionsBar = <Btn kind="dark" arrow onClick={() => go('new', { briefId: b.id })}>Reprendre le brouillon</Btn>;
  } else if (b.status === 'relecture') {
    const thumbs = jpeg.filter((f) => f.has_file && isImage(f.name));
    work = (
      <div className="section next-step"><h3>Livraison V{b.version} à valider</h3>
        {thumbs.length > 0 && <div className="thumbs big">{thumbs.map((t) => <a key={t.id} href={api.fileUrl(t.id, true)} target="_blank" rel="noreferrer"><img src={api.fileUrl(t.id, true)} alt={t.name} /></a>)}</div>}
        <div className="tree">{jpeg.map((f) => <div key={f.id} className="folder"><span className="file-item"><Icon name={f.url ? 'link' : 'image'} size={14} /><FileLink file={f} /></span></div>)}</div>
        {(isOwner || isAdmin) && <div className="field"><label htmlFor="ret">Une retouche à demander ?</label>
          <textarea id="ret" className="input" value={retouche} onChange={(e) => setRetouche(e.target.value)} placeholder="Ex. Agrandir le prix, remplacer la photo 2" /></div>}
      </div>
    );
    if (isOwner || isAdmin) actionsBar = <>
      <Btn kind="dark" arrow onClick={() => act('validate', 'Livraison validée').then((ok) => ok && celebrate('Validé ! L’équipe créa est prévenue. Bravo à tous.', 'succes', true))}>Valider</Btn>
      <Btn disabled={!retouche.trim()} onClick={() => act('retouche', 'Retouche envoyée au créa', { text: retouche.trim() }).then((ok) => ok && setRetouche(''))}>Demander une retouche</Btn>
    </>;
  }
  if (!actionsBar && (isOwner || isAdmin) && !['brouillon', 'termine'].includes(b.status)) {
    actionsBar = <Btn kind={b.status === 'livre' || !openTasks ? 'dark' : ''} onClick={() => setModal('finish')}><Icon name="finish" size={15} /> Terminer le projet</Btn>;
  }
  if (b.status === 'termine') {
    actionsBar = <>
      <Btn kind="dark" onClick={report}><Icon name="download" size={15} /> Rapport PDF</Btn>
      {(isOwner || isAdmin) && <Btn kind="ghost" onClick={() => act('reopen', 'Projet rouvert')}>Rouvrir le projet</Btn>}
    </>;
  }

  const txt = () => briefAsText(b, clientName(b.client_id), people);
  const editableFolders = creaView || (isAdmin && isAssignee)
    ? (b.status === 'en_cours' ? ['jpeg', 'montage', 'source'] : b.status === 'relecture' ? ['montage', 'source'] : [])
    : (isDone(b) ? [] : ['source']);
  const strat = STRATEGY_FIELDS.filter((f) => b.strategie?.[f.key]);
  const TABS = [['suivi', 'Suivi', 'history'], ['brief', 'Brief', 'file'], ['files', 'Fichiers', 'folder'], ['chat', `Discussion${messages.length ? ` (${messages.filter((m) => m.kind !== 'system').length})` : ''}`, 'chat']];

  return (
    <>
      <div className="scrim" role="presentation" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={`Brief ${b.project_name}`}>
        <div className="d-head">
          <div className="spread"><nav className="crumbs" aria-label="Vous êtes ici">
            <button type="button" onClick={onClose}><Icon name="back" size={13} /> {(NAV[me.role].find((x) => x[0] === view) || [null, 'Retour'])[1]}</button>
            <span aria-hidden="true">›</span><span>{clientName(b.client_id)}</span>
            <span aria-hidden="true">›</span><span aria-current="page">{dossierLabel(b)} · {BRIEF_KINDS[b.kind]?.short || 'Brief'}{b.template_name ? ` · modèle ${b.template_name}` : ''}</span>
          </nav>
            <span className="row" style={{ gap: 6 }}>
              {b.status !== 'brouillon' && <button type="button" className="icon-btn" title="Rapport du projet (PDF)" aria-label="Rapport du projet en PDF" onClick={report}><Icon name="file" size={15} /></button>}
              <button type="button" className="icon-btn" title="Copier le brief en texte" aria-label="Copier le brief en texte" onClick={async () => { await copyText(txt()); toast('Brief copié'); }}><Icon name="copy" size={15} /></button>
              <button type="button" className="icon-btn" title="Télécharger le brief (.txt)" aria-label="Télécharger le brief" onClick={() => download(`Brief_B-${b.number}.txt`, txt(), 'text/plain;charset=utf-8')}><Icon name="download" size={15} /></button>
              {(isOwner || isAdmin || me.role === 'commercial') && <button type="button" className="icon-btn" title="Dupliquer en nouveau brief" aria-label="Dupliquer" onClick={duplicate}><Icon name="duplicate" size={15} /></button>}
              <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="Fermer"><Icon name="x" size={16} /></button>
            </span>
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 400 }}>{b.project_name}</h2>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <StatusPill status={b.status} role={creaView ? 'crea' : 'com'} />
            {b.priority === 'urgente' && !isDone(b) && <span className="pill t-warn">Urgent</span>}
            {b.version > 1 && <span className="tag">V{b.version}</span>}
            <TypeTags types={b.types} kind={b.kind} />
            <span style={{ marginLeft: 'auto' }}><Due date={b.deadline} done={isDone(b)} /></span>
          </div>
          <div className="d-tabs" role="tablist">
            {TABS.map(([k, l, ic]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}><Icon name={ic} size={14} /> {l}</button>)}
          </div>
        </div>

        <div className="d-body">
          {tab === 'suivi' && <>
            {isAdmin && (
              <div className="admin-box">
                <span className="eyebrow">Contrôle direction</span>
                <select className="input sm" aria-label="Forcer le statut" value={b.status} onChange={(e) => act('set_status', 'Statut modifié', { status: e.target.value })}>
                  {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS[s].com}</option>)}
                </select>
                <Btn small onClick={() => setModal('reassign')}><Icon name="users" size={14} /> Créas</Btn>
                <Btn small onClick={() => go('new', { briefId: b.id })}><Icon name="edit" size={14} /> Modifier</Btn>
                <Btn small kind="ghost" onClick={() => setModal('delete')}><Icon name="trash" size={14} /> Supprimer</Btn>
              </div>
            )}
            {!isAdmin && isOwner && b.status !== 'brouillon' && !isDone(b) && (
              <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                <Btn small onClick={() => go('new', { briefId: b.id })}><Icon name="edit" size={14} /> Modifier le brief</Btn>
                <Btn small onClick={() => setModal('reassign')}><Icon name="users" size={14} /> Changer de créa</Btn>
              </div>
            )}
            {b.status === 'brouillon' && <p className="small muted">Ce brief est encore un brouillon : il n’est visible que par vous et la direction.</p>}
            {b.status === 'termine' && (
              <div className="finish-card"><Icon name="finish" size={22} /><div><b>Projet terminé le {fmtDateTime(b.finished_at)}</b><span className="small muted">Le rapport de fin de projet (dates, temps passé, tâches, demandes du client) est prêt.</span></div>
                <Btn kind="dark" small onClick={report}><Icon name="download" size={14} /> Rapport PDF</Btn></div>
            )}
            <OralCard b={b} isOwner={isOwner} isAssignee={isAssignee} isAdmin={isAdmin} />
            {work}
            {b.status !== 'brouillon' && <Tasks b={b} canEdit={(isOwner || isAssignee || isAdmin) && b.status !== 'termine'} isOwner={isOwner || isAdmin} />}
            {b.status !== 'brouillon' && <TimeBox b={b} />}
            <Timeline b={b} />
          </>}

          {tab === 'brief' && <>
            {(b.kind === 'speed' || b.speed?.description) && (
              <div className="essential speed-box">
                <div><div className="k">{speedLabel(b.speed) || 'Demande'}</div><div className="v pre">{b.speed?.description || '—'}</div></div>
                {b.speed?.format && <div><div className="k">Format</div><div className="v">{b.speed.format}</div></div>}
                {b.refs && <div><div className="k">Fichier existant</div><div className="v pre">{b.refs}</div></div>}
              </div>
            )}
            {b.kind !== 'speed' && (
              <div className="essential">
                <div><div className="k">Objectif</div><div className="v"><Chips list={b.objectifs} /> {b.objectif || (!b.objectifs?.length && <span className="faint">—</span>)}</div></div>
                <div><div className="k">Message clé</div><div className="v">{b.message || <span className="faint">—</span>}</div></div>
                <div className="duo">
                  <div><div className="k">Cible</div><div className="v"><Chips list={b.cibles} /> {b.cible}{!b.cible && !b.cibles?.length && '—'}</div></div>
                  <div><div className="k">Ton</div><div className="v">{b.ton?.join(', ') || '—'}</div></div>
                </div>
                <div className="duo">
                  <div><div className="k">Canaux</div><div className="v">{b.canaux?.join(', ') || '—'}</div></div>
                  <div><div className="k">Langues · Appel à l’action</div><div className="v">{b.langues?.join(', ') || '—'}{b.cta ? ` · « ${b.cta} »` : ''}</div></div>
                </div>
              </div>
            )}
            {b.kind === 'campagne' && (b.campagne?.periode || b.campagne?.theme) && <div className="section"><h3>Campagne</h3><dl className="dl">{b.campagne.theme && <><dt>Thème</dt><dd>{b.campagne.theme}</dd></>}{b.campagne.periode && <><dt>Période</dt><dd>{b.campagne.periode}</dd></>}</dl></div>}
            {b.kind === 'campagne' && b.status === 'brouillon' && b.pieces?.length > 0 && <div className="section"><h3>Pièces prévues</h3><ul className="small">{b.pieces.map((p, i) => <li key={i}>{p.title}{p.assignee_id ? ` · ${people(p.assignee_id)?.full_name}` : ''}</li>)}</ul></div>}
            {strat.length > 0 && <div className="section"><h3>Stratégie</h3><dl className="dl">{strat.map((f) => <Fragment key={f.key}><dt>{f.label}</dt><dd className="pre">{b.strategie[f.key]}</dd></Fragment>)}</dl></div>}
            {(b.deliverables?.length > 0 || b.kind === 'tactique') && <div className="section"><h3>Livrables</h3><Deliverables list={b.deliverables} /></div>}
            {b.types.filter((t) => TYPES[t]).map((t) => {
              const rows = TYPES[t].fields.map((f) => [f.label, b.details?.[t]?.[f.key]]).filter(([, v]) => v && (!Array.isArray(v) || v.length));
              return (
                <div key={t} className="section"><h3>{TYPES[t].label}</h3>
                  <dl className="dl">{rows.length ? rows.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{Array.isArray(v) ? v.join(', ') : v}</dd></Fragment>) : <><dt>—</dt><dd className="faint">Non renseigné</dd></>}</dl>
                </div>
              );
            })}
            <div className="section"><h3>Contexte</h3>
              <dl className="dl">
                {b.contexte && <><dt>Contexte</dt><dd className="pre">{b.contexte}</dd></>}
                {b.concurrents && <><dt>Concurrents</dt><dd>{b.concurrents}</dd></>}
                {b.mentions && <><dt>Mentions obligatoires</dt><dd className="pre">{b.mentions}</dd></>}
                {b.eviter && <><dt>À éviter</dt><dd className="pre">{b.eviter}</dd></>}
                {b.refs && b.kind !== 'speed' && <><dt>Références</dt><dd className="pre">{b.refs}</dd></>}
                <dt>Charte graphique</dt><dd><Charte brief={b} /></dd>
                <dt>Fichiers du client</dt><dd>{b.files.filter((f) => f.tag === 'pj').map((f) => <span key={f.id} className="file-item"><FileLink file={f} /></span>)}{!b.files.some((f) => f.tag === 'pj') && '—'}</dd>
                {b.checklist?.length > 0 && <><dt>À vérifier</dt><dd><Chips list={b.checklist} /></dd></>}
                {b.tags?.length > 0 && <><dt>Mots-clés</dt><dd><Chips list={b.tags} /></dd></>}
                {b.dossier_ref && <><dt>N° de dossier</dt><dd className="mono">{b.dossier_ref}</dd></>}
                <dt>Commercial(e)</dt><dd className="row"><Avatar person={people(b.created_by)} small /> {people(b.created_by)?.full_name}</dd>
                <dt>Créa</dt><dd className="row" style={{ flexWrap: 'wrap' }}>{b.assignees.map((a) => <span key={a} className="row" style={{ gap: 6 }}><Avatar person={people(a)} small presence={people(a)?.presence} /> {people(a)?.full_name}</span>)}{!b.assignees.length && '—'}</dd>
              </dl>
            </div>
          </>}

          {tab === 'files' && (
            <div className="section"><h3>Dossier projet</h3>
              {b.folder_name || b.files.length ? <FolderTree brief={b} editable={editableFolders} /> : <p className="small muted">Le dossier JPEG / MONTAGE / SOURCE sera créé sur le serveur quand le créa démarrera le projet.</p>}
              {editableFolders.includes('jpeg') && <p className="small muted">Glissez vos fichiers sur un dossier, ou ajoutez un lien pour les très gros fichiers. Seul JPEG part en validation.</p>}
              {!creaView && editableFolders.includes('source') && (b.folder_name || b.files.length > 0) && <p className="small muted">Vous pouvez déposer de nouveaux éléments du client dans SOURCE.</p>}
            </div>
          )}

          {tab === 'chat' && (
            <div className="section"><h3>Discussion du projet</h3>
              <MessageList messages={messages} compact />
              {b.status !== 'brouillon' && <Composer channel={`brief:${b.id}`} placeholder={creaView ? 'Une question pour la commerciale…' : 'Écrire au créa…'} />}
            </div>
          )}
        </div>
        {actionsBar && <div className="d-actions">{actionsBar}</div>}
      </aside>
      {modal === 'reassign' && <Reassign brief={b} onClose={() => setModal(null)} />}
      {modal === 'finish' && (
        <Modal title="Terminer ce projet ?" onClose={() => setModal(null)}>
          <p className="muted">« {b.project_name} » passe en <b>Terminé</b>. Les chronos en cours sur ce projet s’arrêtent et le rapport de fin de projet (PDF) devient disponible.</p>
          {openTasks > 0 && <p className="warn-text small">{openTasks} tâche{openTasks > 1 ? 's ne sont' : ' n’est'} pas encore terminée{openTasks > 1 ? 's' : ''}. Elles apparaîtront « non terminées » dans le rapport.</p>}
          <div className="row"><Btn kind="dark" onClick={() => act('finish', 'Projet terminé').then((ok) => { if (ok) { setModal(null); setTab('suivi'); celebrate('Projet terminé ! Le rapport PDF est prêt à télécharger.', 'succes', true); } })}><Icon name="finish" size={15} /> Terminer le projet</Btn><Btn kind="ghost" onClick={() => setModal(null)}>Annuler</Btn></div>
        </Modal>
      )}
      {modal === 'delete' && (
        <Modal title="Supprimer ce brief ?" onClose={() => setModal(null)}>
          <p className="muted">Le brief {dossierLabel(b)} « {b.project_name} », son fil et ses notifications seront supprimés de FACTORAMA. Les fichiers déjà rangés dans le dossier projet restent sur le serveur.</p>
          <div className="row"><Btn kind="dark" onClick={() => run(() => api.deleteBrief(b.id), 'Brief supprimé').then((ok) => { if (ok) { setModal(null); onClose(); } })}>Supprimer définitivement</Btn><Btn kind="ghost" onClick={() => setModal(null)}>Annuler</Btn></div>
        </Modal>
      )}
    </>
  );
}
