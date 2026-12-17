import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { copyText } from '../lib/browser.js';
import { BRIEF_KINDS, CARD_COLORS, DUTIES, KIND_COLOR, ROLE_LABEL } from '../lib/constants.js';
import {
  cardOrder, cardState, cardVars, countdown, currentTask, deadlineAt, fmtClock, getIntents, mySeconds, runningEntry, setIntent, taskState, tasksFor,
} from '../lib/cards.js';
import { dossierLabel, fmtDate, fmtDateTime, fmtMinutes, fmtOral, isDone, localISO } from '../lib/utils.js';
import { isImage, kb } from './FolderTree.jsx';
import { Composer, MessageList } from './Messages.jsx';
import { CreaPick } from './Planning.jsx';
import { useNow } from './Sidebar.jsx';
import { ClientLogo } from './Social.jsx';
import { BrioStill } from './Brio3D.jsx';
import { Avatar, Btn, Field, Icon, Modal } from './ui.jsx';

/* =========================================================================
 * Choisir un dossier sur le serveur (dossier de livraison d'une tâche).
 * ========================================================================= */
export function FolderPicker({ value, onPick, onClose, canCreate = true }) {
  const { toast } = useApp();
  const [path, setPath] = useState(value || '');
  const [ls, setLs] = useState(null);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const load = useCallback((p) => {
    setErr('');
    api.listDir(p).then((r) => { setLs(r); setPath(r.path); }).catch((e) => { setErr(e.message); if (p) load(''); });
  }, []);
  useEffect(() => { load(value || ''); }, [load, value]);
  const parts = path ? path.split(/[\\/]/) : [];
  const mk = async () => {
    if (!name.trim()) return;
    try { const r = await api.makeDir(path, name.trim()); setName(''); load(r.path); toast('Dossier créé sur le serveur'); } catch (e) { setErr(e.message); }
  };
  return (
    <Modal title="Choisir le dossier de livraison" onClose={onClose} wide>
      <p className="small muted">Le créa déposera son fichier final ici. Il le verra directement dans sa carte avec le bouton « Ouvrir le dossier de livraison ».</p>
      <nav className="fp-crumbs" aria-label="Chemin">
        <button type="button" onClick={() => load('')}><Icon name="folder" size={13} /> Dossiers projet</button>
        {parts.map((p, i) => <button key={i} type="button" onClick={() => load(parts.slice(0, i + 1).join('/'))}>› {p}</button>)}
      </nav>
      <div className="fp-list">
        {path && <button type="button" className="fp-item up" onClick={() => load(parts.slice(0, -1).join('/'))}><Icon name="back" size={14} /> Dossier parent</button>}
        {ls?.dirs.map((d) => <button key={d.name} type="button" className="fp-item" onDoubleClick={() => onPick(path ? `${path}/${d.name}` : d.name)} onClick={() => load(path ? `${path}/${d.name}` : d.name)}><Icon name="folder" size={15} /> {d.name}</button>)}
        {ls && !ls.dirs.length && <p className="small faint" style={{ padding: 10 }}>Aucun sous-dossier{ls.files.length ? ` (${ls.files.length} fichier${ls.files.length > 1 ? 's' : ''})` : ''}.</p>}
      </div>
      {canCreate && (
        <div className="row fp-new">
          <input className="input sm" placeholder="Nouveau dossier ici (ex. Affiches)" aria-label="Nom du nouveau dossier" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && mk()} />
          <Btn small onClick={mk} disabled={!name.trim()}><Icon name="plus" size={13} /> Créer</Btn>
        </div>
      )}
      {err && <p className="small warn-text">{err}</p>}
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <span className="small mono faint" style={{ wordBreak: 'break-all' }}>{path || 'Dossiers projet (racine)'}</span>
        <span className="row">
          {value && <Btn kind="ghost" small onClick={() => onPick('')}>Dossier par défaut (JPEG du projet)</Btn>}
          <Btn kind="dark" disabled={!path} onClick={() => onPick(path)}><Icon name="check" size={14} /> Choisir ce dossier</Btn>
        </span>
      </div>
    </Modal>
  );
}

/* =========================================================================
 * Le dossier de livraison : on y colle son fichier final, sans quitter la carte.
 * ========================================================================= */
function DeliveryBox({ b, task, canDrop, onClose, onDeliver }) {
  const { run, toast } = useApp();
  const [ls, setLs] = useState(null);
  const [busy, setBusy] = useState(0);
  const [over, setOver] = useState(false);
  const load = useCallback(() => api.taskFiles(task.id).then(setLs).catch((e) => toast(e.message)), [task.id, toast]);
  useEffect(() => { load(); }, [load]);
  const send = useCallback(async (files) => {
    if (!canDrop || !files.length) return;
    setBusy(files.length);
    for (const f of files) {
      // eslint-disable-next-line no-await-in-loop
      await run(() => api.uploadTaskFile(task.id, f));
      setBusy((n) => n - 1);
    }
    toast(`${files.length} fichier${files.length > 1 ? 's' : ''} déposé${files.length > 1 ? 's' : ''} sur le serveur`);
    load();
  }, [canDrop, task.id, run, toast, load]);
  // Ctrl + V : on colle directement un fichier (ou une capture) dans le dossier.
  useEffect(() => {
    const paste = (e) => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); send(fs.map((f, i) => (f.name === 'image.png' ? new File([f], `Capture-${Date.now()}-${i}.png`, { type: f.type }) : f))); } };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, [send]);
  const full = ls ? `${ls.share}${ls.share.includes('\\') ? '\\' : '/'}${ls.path.replace(/\//g, ls.share.includes('\\') ? '\\' : '/')}` : '';
  return (
    <Modal title="Dossier de livraison" onClose={onClose} wide>
      <div className="dbox-path">
        <Icon name="folder" size={18} />
        <span className="mono" style={{ wordBreak: 'break-all' }}>{full || '…'}</span>
        <Btn small kind="ghost" onClick={async () => { await copyText(full); toast('Chemin copié : collez-le dans le Finder ou l’Explorateur'); }}><Icon name="copy" size={13} /> Copier le chemin</Btn>
      </div>
      {canDrop && (
        <label className={`dbox-drop ${over ? 'over' : ''} ${busy ? 'busy' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); send([...e.dataTransfer.files]); }}>
          <span className="dbox-ic"><Icon name="upload" size={26} /></span>
          <b>{busy ? `Envoi en cours… (${busy})` : 'Glissez votre fichier final ici'}</b>
          <span className="small">ou collez-le avec Ctrl + V (⌘ + V sur Mac), ou cliquez pour le choisir</span>
          <input type="file" multiple onChange={(e) => { send([...e.target.files]); e.target.value = ''; }} />
        </label>
      )}
      <div className="dbox-files">
        {ls?.files.map((f) => (
          <a key={f.name} className="dbox-file" href={api.fsFileUrl(`${ls.path}/${f.name}`, isImage(f.name))} target="_blank" rel="noreferrer">
            {isImage(f.name) ? <img src={api.fsFileUrl(`${ls.path}/${f.name}`, true)} alt="" loading="lazy" /> : <span className="dbox-ext">{(f.name.split('.').pop() || '').slice(0, 4).toUpperCase()}</span>}
            <span><b>{f.name}</b><small>{kb(f.size)} · {fmtDateTime(f.mtime)}</small></span>
          </a>
        ))}
        {ls && !ls.files.length && <p className="small faint">Le dossier est vide pour l’instant.</p>}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <Btn kind="ghost" onClick={onClose}>Fermer</Btn>
        {onDeliver && <Btn kind="dark" disabled={!ls?.files.length && task.kind !== 'tournage'} onClick={onDeliver}><Icon name="send" size={14} /> C’est déposé, je livre</Btn>}
      </div>
    </Modal>
  );
}

/** « Tu as terminé ? Un commentaire ? » avant de livrer une tâche. */
function DeliverConfirm({ task, onClose, onDone }) {
  const [comment, setComment] = useState(task.comment || '');
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Tu as terminé cette tâche ?" onClose={onClose}>
      <p><b>{task.title}</b>{task.rev > 0 && <span className="pill t-crit" style={{ marginLeft: 8 }}>Modif n°{task.rev}</span>}</p>
      <p className="small muted">Le chrono s’arrête, la tâche passe dans « Faites » avec l’épingle « en attente de validation » et le commercial est prévenu.</p>
      <Field label="Un commentaire sur ce livrable ? (facultatif)" htmlFor="dc-c" full>
        <textarea id="dc-c" className="input" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Ex. deux versions dans le dossier, je préfère la V2" />
      </Field>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <Btn kind="ghost" onClick={onClose}>Pas encore</Btn>
        <Btn kind="dark" disabled={busy} onClick={async () => { setBusy(true); const ok = await onDone(comment); setBusy(false); if (ok) onClose(); }}><Icon name="check" size={14} /> Oui, c’est livré</Btn>
      </div>
    </Modal>
  );
}

const EVENT = { cree: ['plus', 'Créée'], demarree: ['play', 'Démarrée'], livree: ['send', 'Livrée'], validee: ['check', 'Validée'], modif: ['edit', 'Modification demandée'], modifiee: ['settings', 'Mise à jour'], fichier: ['upload', 'Fichier déposé'], tournage: ['video', 'Tournage'] };
/** L'historique d'une tâche : chaque livraison, modif, validation. */
function History({ task, onClose }) {
  const { people } = useApp();
  const [ev, setEv] = useState(null);
  useEffect(() => { api.taskEvents(task.id).then((r) => setEv(r.events)).catch(() => setEv([])); }, [task.id]);
  return (
    <Modal title={`Historique · ${task.title}`} onClose={onClose}>
      <ol className="hist">
        {(ev || []).map((e) => (
          <li key={e.id} className={`h-${e.kind}`}>
            <span className="h-ic"><Icon name={(EVENT[e.kind] || ['spark'])[0]} size={13} /></span>
            <span><b>{e.body || (EVENT[e.kind] || ['', e.kind])[1]}</b><small>{fmtDateTime(e.created_at)}{e.user_id ? ` · ${people(e.user_id)?.full_name || ''}` : ' · automatique'}</small></span>
          </li>
        ))}
        {ev && !ev.length && <li className="small faint">Rien pour l’instant.</li>}
      </ol>
    </Modal>
  );
}

/** Le petit brief d'une tâche (en plus du grand brief du projet). */
function TaskBrief({ task, b, onClose }) {
  const { people } = useApp();
  return (
    <Modal title={`Brief de la tâche · ${task.title}`} onClose={onClose}>
      {task.rev > 0 && <div className="tb-modif"><b>Modif n°{task.rev}</b><p>{task.modif_note}</p></div>}
      <p style={{ whiteSpace: 'pre-wrap' }}>{task.detail || <span className="faint">Pas de précision pour cette tâche : voyez le brief général du projet.</span>}</p>
      <dl className="recap">
        <dt>Pour</dt><dd>{task.deadline ? fmtDate(task.deadline, { weekday: 'long', day: 'numeric', month: 'long' }) : b.deadline ? `${fmtDate(b.deadline, { weekday: 'long', day: 'numeric', month: 'long' })} (deadline du projet)` : '—'}</dd>
        <dt>Créa</dt><dd>{task.assignee_id ? people(task.assignee_id)?.full_name : 'Toute l’équipe du projet'}</dd>
        {task.kind === 'tournage' && <><dt>Tournage</dt><dd>{task.shoot_start ? `${fmtDateTime(task.shoot_start)} → ${task.shoot_end ? task.shoot_end.slice(11) : '?'}` : 'Horaires à préciser'}</dd></>}
        <dt>Livraison</dt><dd className="mono small">{task.delivery_dir || 'JPEG du dossier projet'}</dd>
      </dl>
    </Modal>
  );
}

/** Ajouter ou modifier une tâche (commercial et direction). */
export function TaskForm({ b, task, onClose, onSave, inline }) {
  const [f, setF] = useState(() => ({ title: task?.title || '', detail: task?.detail || '', delivery_dir: task?.delivery_dir || '', deadline: task?.deadline || '', kind: task?.kind || 'tache', shoot_start: task?.shoot_start || '', shoot_end: task?.shoot_end || '', assignee_id: task?.assignee_id || '' }));
  const [pick, setPick] = useState(false);
  const { people } = useApp();
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const body = (
    <div className="stack" style={{ gap: 12 }}>
      <div className="fields">
        <Field label="Tâche / livrable" required htmlFor="tf-t" full><input id="tf-t" className="input" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Ex. Affiche 4x3, spot radio 30 s, post carré…" /></Field>
        <Field label="Petit brief de la tâche" htmlFor="tf-d" full><textarea id="tf-d" className="input" rows={3} value={f.detail} onChange={(e) => set('detail', e.target.value)} placeholder="Format, dimensions, mentions, ce qui change par rapport au brief général…" /></Field>
        <Field label="Dossier de livraison sur le serveur" full>
          <span className="row" style={{ flexWrap: 'wrap' }}>
            <span className="mono small fp-val">{f.delivery_dir || 'Par défaut : JPEG du dossier projet'}</span>
            <Btn small onClick={() => setPick(true)}><Icon name="folder" size={13} /> Choisir…</Btn>
          </span>
        </Field>
        <Field label="Pour le" htmlFor="tf-dl"><input id="tf-dl" type="date" className="input" value={f.deadline || ''} onChange={(e) => set('deadline', e.target.value)} /></Field>
        {b?.assignees?.length > 1 && (
          <Field label="Créa" htmlFor="tf-a"><select id="tf-a" className="input" value={f.assignee_id} onChange={(e) => set('assignee_id', e.target.value)}><option value="">Toute l’équipe</option>{b.assignees.map((u) => <option key={u} value={u}>{people(u)?.full_name}</option>)}</select></Field>
        )}
        <Field label="C’est un tournage ?" full>
          <label className="toggle"><input type="checkbox" checked={f.kind === 'tournage'} onChange={(e) => set('kind', e.target.checked ? 'tournage' : 'tache')} /> Oui : le créa sera sur le terrain, son temps sera compté automatiquement</label>
          {f.kind === 'tournage' && (
            <span className="row" style={{ flexWrap: 'wrap', marginTop: 6 }}>
              <input type="datetime-local" className="input sm" style={{ width: 'auto' }} aria-label="Début du tournage" value={f.shoot_start} onChange={(e) => set('shoot_start', e.target.value)} />
              <span className="faint">→</span>
              <input type="datetime-local" className="input sm" style={{ width: 'auto' }} aria-label="Fin prévue du tournage" value={f.shoot_end} onChange={(e) => set('shoot_end', e.target.value)} />
            </span>
          )}
        </Field>
      </div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        {onClose && <Btn kind="ghost" onClick={onClose}>Annuler</Btn>}
        <Btn kind="dark" disabled={!f.title.trim()} onClick={() => onSave(f)}><Icon name="check" size={14} /> {task ? 'Enregistrer' : 'Ajouter la tâche'}</Btn>
      </div>
      {pick && <FolderPicker value={f.delivery_dir} onClose={() => setPick(false)} onPick={(p) => { set('delivery_dir', p); setPick(false); }} />}
    </div>
  );
  if (inline) return body;
  return <Modal title={task ? 'Modifier la tâche' : 'Nouvelle tâche'} onClose={onClose} wide>{body}</Modal>;
}

/** Demander une modif sur une tâche terminée : elle revient dans « À faire », marquée Modif. */
function ModifForm({ task, onClose, onSave }) {
  const [text, setText] = useState('');
  return (
    <Modal title={`Demander une modif · ${task.title}`} onClose={onClose}>
      <p className="small muted">La tâche revient dans « À faire » chez le créa qui l’a faite, marquée « Modif n°{(task.rev || 0) + 1} ». Ce n’est pas une nouvelle tâche : tout l’historique est gardé.</p>
      <textarea className="input" rows={4} aria-label="La modification demandée" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ex. le client veut le logo plus grand et la date du 6 janvier bien visible" />
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <Btn kind="ghost" onClick={onClose}>Annuler</Btn>
        <Btn kind="dark" disabled={!text.trim()} onClick={() => onSave(text)}><Icon name="edit" size={14} /> Envoyer la modif</Btn>
      </div>
    </Modal>
  );
}

/** La responsable trafic confirme qui fait le travail (le commercial a seulement proposé). */
export function DispatchPanel({ b, onDone }) {
  const { data, people, run, celebrate } = useApp();
  const creas = data.users.filter((u) => u.active && (u.role === 'crea' || (u.role === 'admin' && u.takes_briefs)));
  const proposed = b.assignees.length ? b.assignees : (b.proposed || []);
  const [sel, setSel] = useState(proposed);
  const [per, setPer] = useState(() => Object.fromEntries((b.tasks || []).map((t) => [t.id, t.assignee_id || ''])));
  return (
    <div className="dispatch stack" style={{ gap: 12 }}>
      <p className="small">Proposé par {people(b.created_by)?.full_name?.split(' ')[0] || 'le commercial'} : <b>{proposed.map((u) => people(u)?.full_name).join(', ') || 'personne'}</b>. Deadline : {b.deadline ? fmtDate(b.deadline, { weekday: 'long', day: 'numeric', month: 'long' }) : '—'}.</p>
      <div className="person-grid wide">
        {creas.map((p) => <CreaPick key={p.id} person={p} on={sel.includes(p.id)} deadline={b.deadline} onToggle={() => setSel((s) => (s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id]))} />)}
      </div>
      {sel.length > 1 && (b.tasks || []).length > 0 && (
        <div className="fieldset">
          <div className="fieldset-title"><Icon name="list" /> Qui fait quoi ? (facultatif)</div>
          {(b.tasks || []).map((t) => (
            <label key={t.id} className="row dispatch-task">
              <span style={{ flex: 1 }}>{t.title}</span>
              <select className="input sm" style={{ width: 200 }} value={per[t.id]} onChange={(e) => setPer({ ...per, [t.id]: e.target.value })}>
                <option value="">Toute l’équipe</option>
                {sel.map((u) => <option key={u} value={u}>{people(u)?.full_name}</option>)}
              </select>
            </label>
          ))}
        </div>
      )}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <Btn kind="dark" disabled={!sel.length} onClick={() => run(() => api.briefAction(b.id, 'dispatch', { assignees: sel, tasks: per }), 'Projet attribué, les créas sont prévenus').then((ok) => { if (ok) { celebrate(`C’est attribué ! ${sel.map((u) => people(u)?.full_name.split(' ')[0]).join(' et ')} ${sel.length > 1 ? 'sont prévenus' : 'est prévenu(e)'}.`, 'succes'); onDone?.(); } })}>
          <Icon name="check" size={14} /> {b.dispatch_at ? 'Mettre à jour l’attribution' : 'Confirmer l’attribution'}
        </Btn>
      </div>
    </div>
  );
}

/* =========================================================================
 * La carte ouverte : 1) le projet  2) la tâche en cours et son grand chrono
 * 3) à faire / faites  4) le chat du projet.
 * ========================================================================= */
export default function CardView({ id, onClose }) {
  const { me, data, people, run, celebrate, toast, open, openFiche, go, reload, prefs } = useApp();
  const b = data.briefs.find((x) => x.id === id);
  const now = useNow(1000);
  const [sel, setSel] = useState(null);
  const [modal, setModal] = useState(null); // { kind, task }
  const [menu, setMenu] = useState(false);
  const [landed, setLanded] = useState(null);
  const [adding, setAdding] = useState(false);
  const [wide, setWide] = useState(false);
  const closeRef = useRef();

  const isAdmin = me.role === 'admin';
  const isOwner = b && (b.created_by === me.id || isAdmin);
  const isCrea = b && b.assignees.includes(me.id);
  const isTrafic = me.role === 'trafic' || isAdmin;
  const run1 = runningEntry(data, me);
  const liveRef = useRef(null);
  liveRef.current = run1 && run1.brief_id === id ? run1.task_id : null;

  // Le chrono suit la carte : il reprend à l'ouverture (si la tâche était lancée) et se met en pause à la fermeture.
  useEffect(() => {
    if (!b || !b.assignees.includes(me.id)) return undefined;
    const intents = getIntents(me.id);
    const resume = (b.tasks || []).find((t) => !t.done_at && intents.includes(t.id));
    const running = runningEntry(data, me);
    if (resume && !(running?.task_id === resume.id) && running?.source !== 'tournage') {
      api.startTimer({ brief_id: b.id, task_id: resume.id }).then(() => { reload(); toast(`Chrono repris sur « ${resume.title} »`); }).catch(() => {});
    }
    const bye = () => { if (liveRef.current) api.stopTimerBeacon(liveRef.current); };
    window.addEventListener('pagehide', bye);
    return () => {
      window.removeEventListener('pagehide', bye);
      if (liveRef.current) api.stopTimer({ task_id: liveRef.current }).then(reload).catch(() => {});
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lu : le fil du projet et ses notifications.
  useEffect(() => {
    if (!b) return;
    api.markChannelRead(`brief:${b.id}`).catch(() => {});
    const ids = data.notifications.filter((n) => !n.read && n.brief_id === b.id).map((n) => n.id);
    if (ids.length) api.markNotifsRead(ids).then(reload).catch(() => {});
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clavier : Échap ferme, flèches pour passer d'une carte à l'autre.
  const order = cardOrder.ids.includes(id) ? cardOrder.ids : [id];
  const pos = order.indexOf(id);
  const step = useCallback((d) => { const n = order[(pos + d + order.length) % order.length]; if (n && n !== id) open(n); }, [order, pos, id, open]);
  useEffect(() => {
    closeRef.current?.focus();
    const k = (e) => {
      if (document.querySelector('.modal')) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
      if (e.key === 'Escape') onClose();
      else if (!typing && e.key === 'ArrowRight') step(1);
      else if (!typing && e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, step]);

  const chat = useMemo(() => (b ? data.messages.filter((m) => m.channel === `brief:${b.id}`) : []), [data.messages, b]);
  if (!b) return null;

  const hours = data.settings.hours;
  const state = cardState(b, hours, now);
  const client = data.clients.find((c) => c.id === b.client_id);
  const tasks = isCrea && !isOwner ? tasksFor(b, me) : (b.tasks || []);
  const todo = tasks.filter((t) => !t.done_at).sort((x, y) => (y.rev > 0) - (x.rev > 0));
  const doneT = tasks.filter((t) => t.done_at).sort((x, y) => (y.done_at || '').localeCompare(x.done_at || ''));
  const cur = (sel && tasks.find((t) => t.id === sel && !t.done_at)) || (isCrea ? currentTask(b, me, data) : todo[0]) || null;
  const live = !!(cur && run1?.task_id === cur.id);
  const tournageLive = run1?.source === 'tournage' && run1.brief_id === b.id;
  const k = BRIEF_KINDS[b.kind];
  const pct = tasks.length ? Math.round((tasks.filter((t) => t.validated_at).length * 100 + tasks.filter((t) => t.done_at && !t.validated_at).length * 70) / tasks.length) : 0;
  const total = (b.tasks || []).reduce((s, t) => s + (t.minutes || 0), 0);
  const loopIds = [...new Set([...(b.loop || []), b.created_by])].filter((u) => !b.assignees.includes(u));
  const act = (action, payload, ok) => run(() => api.briefAction(b.id, action, payload), ok);

  const play = async (t) => {
    if (isDone(b)) return;
    setIntent(me.id, t.id, true);
    const ok = await run(() => api.startTimer({ brief_id: b.id, task_id: t.id }));
    if (ok && b.status === 'envoye') celebrate('C’est parti ! Le projet démarre et son dossier est prêt sur le serveur.', 'succes');
  };
  const pause = (t) => { setIntent(me.id, t.id, false); return run(() => api.stopTimer(), 'Chrono en pause'); };
  const stop = (t) => { setIntent(me.id, t.id, false); setSel(null); return run(() => api.stopTimer(), `Temps enregistré sur « ${t.title} »`); };
  const deliver = async (t, comment) => {
    const ok = await run(() => api.briefAction(b.id, 'task_deliver', { task_id: t.id, comment }));
    if (!ok) return false;
    setIntent(me.id, t.id, false); setSel(null);
    setLanded(t.id); setTimeout(() => setLanded(null), 2600);
    celebrate(`« ${t.title} » est livrée ! ${people(b.created_by)?.full_name?.split(' ')[0] || 'Le commercial'} est prévenu(e).`, 'succes', true);
    return true;
  };
  const askDeliver = async (t) => {
    if (t.kind === 'tournage') { setModal({ kind: 'deliver', task: t }); return; }
    try { const r = await api.taskFiles(t.id); setModal({ kind: r.files.length ? 'deliver' : 'box', task: t, empty: !r.files.length }); }
    catch (e) { toast(e.message); }
  };

  const secs = cur ? mySeconds(data, me, cur.id, now) : 0;
  const color = (b.color || KIND_COLOR[b.kind]);
  const dl = deadlineAt(b, hours);
  const start = Date.parse(b.dispatch_at || b.sent_at || b.created_at);
  const tPct = dl ? Math.min(100, Math.max(0, ((now - start) / (dl - start)) * 100)) : 0;

  return (
    <>
      <div className="cv-scrim" role="presentation" onClick={onClose} />
      {order.length > 1 && <>
          <button type="button" className="cv-nav prev" onClick={() => step(-1)} aria-label="Carte précédente" title="Carte précédente (←)"><Icon name="back" size={18} /></button>
          <button type="button" className="cv-nav next" onClick={() => step(1)} aria-label="Carte suivante" title="Carte suivante (→)"><Icon name="arrow" size={18} /></button>
        </>}
      <div className={`cview s-${state} ${prefs.motion === false ? 'still' : ''}`} style={cardVars(b)} role="dialog" aria-modal="true" aria-label={`Carte « ${b.project_name} »`}>
        <button ref={closeRef} type="button" className="cv-close" onClick={onClose} aria-label="Fermer la carte (le chrono se met en pause)" title="Fermer (Échap) : le chrono se met en pause"><Icon name="x" size={18} /></button>
        <div className={`cv-card ${wide ? 'wide' : ''}`}>

        {/* 1) Le projet */}
        <header className="cv-z1">
          <span className="bc-shine" aria-hidden="true" />
          <div className="cv-z1-main">
            <p className="cv-eyebrow">{k?.label || 'Brief'} · {dossierLabel(b)}{b.version > 1 ? ` · V${b.version}` : ''}</p>
            <h1 className="cv-title">{b.project_name}</h1>
            <div className="cv-pills">
              <span className={`cv-pill due s-${state}`}><Icon name="clock" size={12} />{isDone(b) ? 'Terminé' : countdown(b, hours, now)}{b.deadline ? ` · ${fmtDate(b.deadline, { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}</span>
              {b.priority === 'urgente' && <span className="cv-pill hot"><Icon name="bolt" size={12} />Urgent</span>}
              <span className={`cv-pill ${b.oral_done_at ? 'ok' : ''}`} title="Brief oral"><Icon name={b.oral_done_at ? 'check' : 'mic'} size={12} />{b.oral_done_at ? 'Brief oral fait' : `Brief oral ${fmtOral(b)}`}</span>
              <button type="button" className="cv-pill btn-pill" onClick={() => openFiche(b.id)}><Icon name="file" size={12} />Voir le brief général</button>
            </div>
            <div className="cv-pills">
              <span className="cv-loop" title="La boucle du projet">
                {loopIds.map((u) => { const p = people(u); return p ? <span key={u} className="cv-loop-p" title={`${p.full_name} · ${u === b.created_by ? 'Commercial(e)' : DUTIES[p.duty]?.split(' ')[0] || ROLE_LABEL[p.role]}`}><Avatar person={p} small /></span> : null; })}
              </span>
              <span className="cv-pill"><Icon name="palette" size={12} />{b.assignees.map((u) => people(u)?.full_name?.split(' ')[0]).join(', ') || (b.proposed?.length ? `Proposé : ${b.proposed.map((u) => people(u)?.full_name?.split(' ')[0]).join(', ')}` : 'Pas encore attribué')}</span>
              {total > 0 && <span className="cv-pill"><Icon name="history" size={12} />{fmtMinutes(total)} passées</span>}
            </div>
          </div>
          <div className="cv-client">
            <ClientLogo client={client || { name: '?' }} size={92} />
            <b>{client?.name || 'Sans client'}</b>
            {client?.contact && <small>{client.contact}</small>}
            <small>Commercial(e) : {people(b.created_by)?.full_name || '—'}</small>
          </div>
          <div className="cv-time">
            <div className="cv-timeline" aria-label="Du brief à la deadline">
              <span className="cv-tl-track"><i style={{ width: `${tPct}%` }} /></span>
              {doneT.map((t) => dl && <span key={t.id} className={`cv-tl-dot ${t.validated_at ? 'ok' : ''}`} style={{ left: `${Math.min(100, Math.max(0, ((Date.parse(t.done_at) - start) / (dl - start)) * 100))}%` }} title={`${t.title} · livrée ${fmtDateTime(t.done_at)}`} />)}
              {dl && now < dl && <span className="cv-tl-now" style={{ left: `${tPct}%`, transform: `translateX(-${Math.min(100, Math.max(0, tPct))}%)` }}>aujourd’hui</span>}
              <span className="cv-tl-a">{fmtDate((b.dispatch_at || b.sent_at || b.created_at || '').slice(0, 10) || localISO(), { day: 'numeric', month: 'short' })}</span>
              <span className="cv-tl-b">{b.deadline ? fmtDate(b.deadline, { day: 'numeric', month: 'short' }) : '—'}</span>
            </div>
            <div className="cv-progress"><span className="bc-bar"><i style={{ width: `${pct}%` }} /></span><b className="num">{pct} %</b></div>
          </div>
          <div className="cv-menu">
            <button type="button" className="cv-menu-btn" aria-label="Plus d’options" aria-expanded={menu} onClick={() => setMenu((m) => !m)}><Icon name="settings" size={16} /></button>
            {menu && (
              <div className="cv-menu-pop card" role="menu">
                {isOwner && (
                  <div className="cv-colors" role="group" aria-label="Couleur de la carte">
                    {CARD_COLORS.map(([key, label, c1, c2]) => <button key={key} type="button" title={label} aria-label={label} aria-pressed={color === key} style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }} onClick={() => { setMenu(false); run(() => api.updateBrief(b.id, { color: key }), `Carte en ${label.toLowerCase()}`); }} />)}
                  </div>
                )}
                <button type="button" role="menuitem" onClick={() => { setMenu(false); openFiche(b.id); }}><Icon name="folder" size={14} /> Fiche complète (fichiers, timeline, rapport PDF)</button>
                {isOwner && <button type="button" role="menuitem" onClick={() => { setMenu(false); onClose(); go('new', { briefId: b.id }); }}><Icon name="edit" size={14} /> Modifier le brief général</button>}
                {isTrafic && !isDone(b) && <button type="button" role="menuitem" onClick={() => { setMenu(false); setModal({ kind: 'dispatch' }); }}><Icon name="team" size={14} /> Attribuer / réattribuer</button>}
                {isOwner && b.status === 'livre' && <button type="button" role="menuitem" onClick={() => { setMenu(false); act('finish', {}, 'Projet terminé : la carte passe en gris').then((ok) => ok && celebrate('Projet bouclé ! La carte rejoint les terminés.', 'succes', true)); }}><Icon name="finish" size={14} /> Terminer le projet</button>}
                {isOwner && b.status === 'termine' && <button type="button" role="menuitem" onClick={() => { setMenu(false); act('reopen', {}, 'Projet rouvert'); }}><Icon name="back" size={14} /> Rouvrir le projet</button>}
              </div>
            )}
          </div>
        </header>

        {/* 2) La tâche en cours (repliée en bandeau fin quand toutes les tâches sont dépliées) */}
        <div className={`cv-fold ${wide && cur ? 'shut' : ''}`}><div className="cv-fold-in">
        <section className={`cv-z2 ${live ? 'live' : ''}`} aria-label="Tâche en cours">
          {state === 'dispatch' && isTrafic ? (
            <div className="cv-z2-main" style={{ width: '100%' }}>
              <p className="cv-z2-eyebrow">À attribuer</p>
              <DispatchPanel b={b} />
            </div>
          ) : cur ? (
            <>
              <div className="cv-z2-main">
                <p className="cv-z2-eyebrow">{live ? 'En ce moment' : isCrea ? 'Tâche sélectionnée' : 'Prochaine tâche'}{cur.kind === 'tournage' ? ' · tournage' : ''}</p>
                <h2 className="cv-z2-title">{cur.title}{cur.rev > 0 && <span className="cv-modif">Modif n°{cur.rev}</span>}</h2>
                {cur.rev > 0 && cur.modif_note && <p className="cv-modif-note"><Icon name="edit" size={13} /> {cur.modif_note}</p>}
                {cur.kind === 'tournage' && <p className="cv-shoot"><Icon name="video" size={13} /> {cur.shoot_start ? `Tournage ${fmtDateTime(cur.shoot_start)} → ${cur.shoot_end ? cur.shoot_end.slice(11) : '?'} : le temps est compté automatiquement, même sans l’application.` : 'Tournage : lancez le chrono en partant, il continue même si vous fermez la carte.'}</p>}
                <div className="cv-field">
                  <span className="cv-field-l"><Icon name="folder" size={13} /> Dossier de livraison</span>
                  <button type="button" className="cv-path mono" onClick={() => setModal({ kind: 'box', task: cur })} title="Ouvrir le dossier de livraison">{cur.delivery_dir || 'JPEG du dossier projet'}</button>
                </div>
                {cur.comment && <div className="cv-field"><span className="cv-field-l"><Icon name="chat" size={13} /> Commentaire du créa</span><span>{cur.comment}</span></div>}
                <div className="cv-actions">
                  <button type="button" className="cv-chip" onClick={() => setModal({ kind: 'brief', task: cur })}><Icon name="file" size={13} /> Brief de la tâche</button>
                  <button type="button" className="cv-chip" onClick={() => setModal({ kind: 'history', task: cur })}><Icon name="history" size={13} /> Historique{cur.events > 1 ? ` (${cur.events})` : ''}</button>
                  <button type="button" className="cv-chip strong" onClick={() => setModal({ kind: 'box', task: cur })}><Icon name="folder" size={13} /> Ouvrir le dossier de livraison</button>
                  {isOwner && <button type="button" className="cv-chip" onClick={() => setModal({ kind: 'edit', task: cur })}><Icon name="edit" size={13} /> Modifier</button>}
                </div>
              </div>
              <div className="cv-clock">
                {isCrea ? (
                  <>
                    <span className={`cv-digits num ${live ? 'on' : ''}`} aria-live="off">{fmtClock(secs)}</span>
                    <span className="cv-clock-btns">
                      {live
                        ? <button type="button" className="cv-round" onClick={() => pause(cur)} aria-label="Pause" title="Pause"><Icon name="pause" size={20} /></button>
                        : <button type="button" className="cv-round play" onClick={() => play(cur)} aria-label="Lancer le chrono" title={tournageLive ? 'Un tournage est en cours' : 'Lancer le chrono'} disabled={isDone(b)}><Icon name="play" size={20} /></button>}
                      <button type="button" className="cv-round" onClick={() => stop(cur)} aria-label="Stop" title="Stop : enregistre le temps et libère la tâche" disabled={!live}><Icon name="stop" size={18} /></button>
                    </span>
                    <button type="button" className="cv-deliver" onClick={() => askDeliver(cur)}><Icon name="send" size={15} /> Livré</button>
                    <small className="cv-clock-hint">{live ? 'Se met en pause si vous fermez la carte' : 'Mon temps sur cette tâche'}</small>
                  </>
                ) : (
                  <>
                    <span className="cv-digits num small">{fmtMinutes(cur.minutes || 0)}</span>
                    <small className="cv-clock-hint">passées sur cette tâche{cur.assignee_id ? ` par ${people(cur.assignee_id)?.full_name?.split(' ')[0]}` : ''}</small>
                    {(b.assignees || []).some((u) => data.time.some((t) => t.user_id === u && !t.ended_at && t.task_id === cur.id)) && <span className="cv-pill on"><i className="rec inline" /> chrono en route</span>}
                  </>
                )}
              </div>
            </>
          ) : isOwner && doneT.some((t) => !t.validated_at) ? (
            <div className="cv-z2-main cv-review">
              <p className="cv-eyebrow">À valider</p>
              <h2 className="cv-z2-title">{doneT.filter((t) => !t.validated_at).length} livraison{doneT.filter((t) => !t.validated_at).length > 1 ? 's' : ''} vous attend{doneT.filter((t) => !t.validated_at).length > 1 ? 'ent' : ''}</h2>
              <ul className="cv-review-list">
                {doneT.filter((t) => !t.validated_at).map((t) => (
                  <li key={t.id}>
                    <span className="cv-rv-t"><b>{t.title}</b><small>{people(t.done_by)?.full_name?.split(' ')[0] || 'Le créa'}{t.comment ? ` : « ${t.comment} »` : ''}</small></span>
                    <span className="cv-rv-a">
                      <Btn small onClick={() => setModal({ kind: 'box', task: t, readonly: true })}><Icon name="folder" size={13} /> Voir</Btn>
                      <Btn small onClick={() => setModal({ kind: 'modif', task: t })}><Icon name="edit" size={13} /> Demander une modif</Btn>
                      <Btn small kind="ok" onClick={() => act('task_validate', { task_id: t.id }, `« ${t.title} » validée`).then((ok) => ok && celebrate('Validé ! Le créa reçoit la bonne nouvelle.', 'succes'))}><Icon name="check" size={13} /> Valider</Btn>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="cv-z2-main cv-alldone">
              <BrioStill mood="succes" width="84" height="76" />
              <div><h2 className="cv-z2-title">{tasks.length ? 'Tout est livré !' : 'Pas encore de tâche'}</h2>
                <p className="small">{tasks.length ? (isDone(b) ? 'Projet bouclé. La carte reste consultable.' : 'Le commercial valide ou demande une modif.') : isOwner ? 'Ajoutez la première tâche ci-dessous.' : 'Le commercial va ajouter les tâches.'}</p></div>
            </div>
          )}
        </section>
        </div></div>
        {cur && (
          <div className={`cv-fold ${wide ? '' : 'shut'}`}><div className="cv-fold-in">
            <div className={`cv-mini ${live ? 'live' : ''}`}>
              <button type="button" className="cv-mini-t" onClick={() => setWide(false)} title="Revenir à la tâche en grand">
                {live ? <i className="lc-rec" /> : <Icon name="chevron-up" size={14} />}
                <span><small>{live ? 'En ce moment' : 'Tâche en cours'}</small><b>{cur.title}</b></span>
              </button>
              {isCrea ? (
                <span className="cv-mini-clock">
                  <span className={`num ${live ? 'on' : ''}`}>{fmtClock(secs)}</span>
                  {live
                    ? <button type="button" className="cv-round sm" onClick={() => pause(cur)} aria-label="Pause" title="Pause"><Icon name="pause" size={15} /></button>
                    : <button type="button" className="cv-round sm play" onClick={() => play(cur)} aria-label="Lancer le chrono" title="Lancer le chrono" disabled={isDone(b)}><Icon name="play" size={15} /></button>}
                </span>
              ) : <span className="cv-mini-clock"><span className="num">{fmtMinutes(cur.minutes || 0)}</span></span>}
            </div>
          </div></div>
        )}

        {/* 3) À faire / faites : un aperçu, et tout en grand au clic */}
        <div className={`cv-fold ${wide ? 'shut' : ''}`}><div className="cv-fold-in">
          <button type="button" className="cv-peek" onClick={() => setWide(true)} aria-expanded={wide}>
            <span className="cv-peek-col">
              <span className="cv-peek-h">À faire <b className="num">{todo.length}</b></span>
              <span className="cv-stack">
                {todo.slice(0, 3).map((t, i) => <span key={t.id} className={`cv-stack-i ${t.rev > 0 ? 'modif' : ''}`} style={{ '--i': i }}>{t.rev > 0 && <i className="cv-dot" />}{t.title}</span>)}
                {!todo.length && <span className="cv-stack-i empty">Rien à faire</span>}
              </span>
            </span>
            <span className="cv-peek-col done">
              <span className="cv-peek-h">Faites <b className="num">{doneT.length}</b></span>
              <span className="cv-stack">
                {doneT.slice(0, 3).map((t, i) => <span key={t.id} className={`cv-stack-i ${landed === t.id ? 'landed' : ''}`} style={{ '--i': i }}><Icon name="check" size={11} />{t.title}{!t.validated_at && <em>à valider</em>}</span>)}
                {!doneT.length && <span className="cv-stack-i empty">Pas encore</span>}
              </span>
            </span>
            <span className="cv-peek-go"><Icon name="chevron-down" size={18} /><small>Toutes les tâches</small></span>
          </button>
        </div></div>

        <div className={`cv-fold ${wide ? '' : 'shut'}`}><div className="cv-fold-in">
        <div className="cv-z3-head">
          <h3><Icon name="list" size={15} /> Toutes les tâches</h3>
          <button type="button" className="cv-chip" onClick={() => setWide(false)}><Icon name="chevron-up" size={13} /> Réduire</button>
        </div>
        <section className="cv-z3" aria-label="Tâches">
          <div className="cv-col todo">
            <h3>À faire <span className="num">{todo.length}</span></h3>
            {todo.map((t, i) => (
              <div key={t.id} style={{ '--i': i }} className={`cv-task ${cur?.id === t.id ? 'sel' : ''} ${run1?.task_id === t.id ? 'live' : ''}`}>
                <button type="button" className="cv-task-main" onClick={() => { setSel(t.id); setWide(false); }} title="Afficher cette tâche en grand">
                  {t.rev > 0 && <span className="cv-dot" title={`Modif n°${t.rev}`} />}
                  <b>{t.title}</b>
                  <small>{t.rev > 0 ? `Modif n°${t.rev} · ` : ''}{t.kind === 'tournage' ? 'Tournage · ' : ''}{t.deadline ? `pour le ${fmtDate(t.deadline, { day: 'numeric', month: 'short' })}` : 'deadline du projet'}{t.assignee_id ? ` · ${people(t.assignee_id)?.full_name?.split(' ')[0]}` : ''}</small>
                </button>
                <span className="cv-task-tools">
                  <button type="button" className="icon-btn" aria-label="Brief de la tâche" title="Brief de la tâche" onClick={() => setModal({ kind: 'brief', task: t })}><Icon name="file" size={13} /></button>
                  {isOwner && <button type="button" className="icon-btn" aria-label="Modifier" title="Modifier" onClick={() => setModal({ kind: 'edit', task: t })}><Icon name="edit" size={13} /></button>}
                  {isOwner && <button type="button" className="icon-btn" aria-label="Retirer la tâche" title="Retirer la tâche" onClick={() => setModal({ kind: 'delete', task: t })}><Icon name="trash" size={13} /></button>}
                </span>
              </div>
            ))}
            {!todo.length && <p className="small cv-empty">Rien à faire. Belle journée !</p>}
            {isOwner && !isDone(b) && (adding
              ? <div className="cv-add-form"><TaskForm b={b} inline onClose={() => setAdding(false)} onSave={(f) => act('task_add', { ...f, origin: 'ajout' }, 'Tâche ajoutée, le créa est prévenu').then((ok) => ok && setAdding(false))} /></div>
              : <button type="button" className="cv-add" onClick={() => setAdding(true)}><Icon name="plus" size={14} /> Ajouter une tâche</button>)}
          </div>
          <span className="cv-sep" aria-hidden="true" />
          <div className="cv-col done">
            <h3>Faites <span className="num">{doneT.length}</span></h3>
            {doneT.map((t, i) => (
              <div key={t.id} style={{ '--i': i + todo.length }} className={`cv-task done ${landed === t.id ? 'landed' : ''}`}>
                <div className="cv-task-main">
                  <b><Icon name="check" size={12} /> {t.title}</b>
                  <small><span className="num">{fmtMinutes(t.minutes || 0)}</span> · {fmtDate(t.done_at.slice(0, 10), { day: 'numeric', month: 'short' })}{t.rev > 0 ? ` · ${t.rev} modif${t.rev > 1 ? 's' : ''}` : ''}</small>
                  {t.validated_at ? <span className="cv-pin ok"><Icon name="check" size={11} /> Validée</span> : <span className="cv-pin"><Icon name="pin" size={11} /> En attente de validation</span>}
                </div>
                <span className="cv-task-tools">
                  <button type="button" className="icon-btn" aria-label="Voir les fichiers livrés" title="Voir les fichiers livrés" onClick={() => setModal({ kind: 'box', task: t, readonly: true })}><Icon name="folder" size={13} /></button>
                  <button type="button" className="icon-btn" aria-label="Historique" title="Historique" onClick={() => setModal({ kind: 'history', task: t })}><Icon name="history" size={13} /></button>
                  {isOwner && !t.validated_at && <button type="button" className="icon-btn ok" aria-label="Valider" title="Valider" onClick={() => act('task_validate', { task_id: t.id }, `« ${t.title} » validée`).then((ok) => ok && celebrate('Validé ! Le créa reçoit la bonne nouvelle.', 'succes'))}><Icon name="check" size={13} /></button>}
                  {isOwner && <button type="button" className="icon-btn" aria-label="Demander une modif" title="Demander une modif (retour client)" onClick={() => setModal({ kind: 'modif', task: t })}><Icon name="edit" size={13} /></button>}
                </span>
              </div>
            ))}
            {!doneT.length && <p className="small cv-empty">Les tâches livrées arrivent ici, avec le temps passé.</p>}
          </div>
        </section>
        </div></div>

        {/* 4) Le chat du projet */}
        <section className="cv-z4" aria-label="Discussion du projet">
          <h3><Icon name="chat" size={15} /> Le chat du projet <small className="faint">· toute la boucle le voit</small></h3>
          <div className="cv-chat"><MessageList messages={chat} compact /></div>
          <Composer channel={`brief:${b.id}`} placeholder="Un avis, une question sur le projet… (@Prénom pour mentionner)" />
        </section>
        </div>
      </div>

      {modal?.kind === 'box' && <DeliveryBox b={b} task={modal.task} canDrop={!modal.readonly && (isCrea || isOwner) && !modal.task.done_at} onClose={() => setModal(null)} onDeliver={isCrea && !modal.task.done_at ? () => setModal({ kind: 'deliver', task: modal.task }) : null} />}
      {modal?.kind === 'deliver' && <DeliverConfirm task={modal.task} onClose={() => setModal(null)} onDone={(c) => deliver(modal.task, c)} />}
      {modal?.kind === 'history' && <History task={modal.task} onClose={() => setModal(null)} />}
      {modal?.kind === 'brief' && <TaskBrief task={modal.task} b={b} onClose={() => setModal(null)} />}
      {modal?.kind === 'edit' && <TaskForm b={b} task={modal.task} onClose={() => setModal(null)} onSave={(f) => act('task_update', { task_id: modal.task.id, fields: f }, 'Tâche mise à jour').then((ok) => ok && setModal(null))} />}
      {modal?.kind === 'modif' && <ModifForm task={modal.task} onClose={() => setModal(null)} onSave={(text) => act('task_modif', { task_id: modal.task.id, text }, 'Modif envoyée au créa').then((ok) => ok && setModal(null))} />}
      {modal?.kind === 'dispatch' && <Modal title={`Attribuer « ${b.project_name} »`} onClose={() => setModal(null)} wide><DispatchPanel b={b} onDone={() => setModal(null)} /></Modal>}
      {modal?.kind === 'delete' && (
        <Modal title="Retirer cette tâche ?" onClose={() => setModal(null)}>
          <p>« {modal.task.title} » sera retirée de la carte. Le temps déjà passé reste dans les rapports.</p>
          <div className="row" style={{ justifyContent: 'flex-end' }}><Btn kind="ghost" onClick={() => setModal(null)}>Annuler</Btn><Btn kind="dark" onClick={() => act('task_delete', { task_id: modal.task.id }, 'Tâche retirée').then(() => setModal(null))}><Icon name="trash" size={14} /> Retirer</Btn></div>
        </Modal>
      )}
    </>
  );
}
