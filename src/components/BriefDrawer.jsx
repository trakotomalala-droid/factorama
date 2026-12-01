import { Fragment, useEffect, useRef, useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { copyText, download } from '../lib/browser.js';
import { STATUS, STATUS_ORDER, TYPES } from '../lib/constants.js';
import { briefAsText, entryMinutes, fmtMinutes } from '../lib/utils.js';
import FolderTree, { FileLink, isImage } from './FolderTree.jsx';
import { Composer, MessageList } from './Messages.jsx';
import { Avatar, Btn, Due, Icon, Modal, StatusPill, TypeTags } from './ui.jsx';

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

/** Réassigner (auteur ou DC) */
function Reassign({ brief, onClose }) {
  const { data, run } = useApp();
  const [sel, setSel] = useState(brief.assignees);
  const creas = data.users.filter((u) => u.active && (u.role === 'crea' || u.role === 'admin'));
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

export default function BriefDrawer({ id, onClose }) {
  const { me, data, people, clientName, run, celebrate, go, toast } = useApp();
  const b = data.briefs.find((x) => x.id === id);
  const [retouche, setRetouche] = useState('');
  const [modal, setModal] = useState(null);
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
  const oralPending = b.oral_requested_at && !b.oral_ack_at;
  const jpeg = b.files.filter((f) => f.folder === 'jpeg');
  const messages = data.messages.filter((m) => m.channel === `brief:${b.id}`);
  const minutes = data.time.filter((t) => t.brief_id === b.id).reduce((s, t) => s + entryMinutes(t), 0);
  const act = (action, ok, payload) => run(() => api.briefAction(b.id, action, payload), ok);

  const duplicate = async () => {
    const keys = ['types', 'details', 'deliverables', 'objectif', 'objectifs', 'cible', 'cibles', 'message', 'ton', 'eviter', 'refs', 'charte_url', 'mentions', 'cta', 'langues', 'canaux', 'tags', 'contexte', 'concurrents', 'checklist'];
    const copy = Object.fromEntries(keys.map((k) => [k, b[k]]));
    const nb = await run(() => api.createBrief({ ...copy, project_name: `${b.project_name} (copie)`, client_id: b.client_id, priority: b.priority, assignees: b.assignees }), 'Brief dupliqué en brouillon');
    if (nb?.id) go('new', { briefId: nb.id });
  };

  let work = null;
  let actionsBar = null;

  if (creaView || (isAdmin && isAssignee)) {
    if (b.status === 'envoye') {
      work = (
        <div className="section"><h3>Prêt à démarrer ?</h3>
          <p className="small muted">« Démarrer le projet » passe le brief en cours, prévient {people(b.created_by)?.full_name || 'la commerciale'} et crée sur le serveur le dossier <span className="mono">JPEG / MONTAGE / SOURCE</span>. Les fichiers du client et le brief y sont déjà rangés.</p>
        </div>
      );
      actionsBar = <>
        <Btn kind="dark" arrow onClick={() => act('start', 'Dossier projet créé sur le serveur').then((ok) => ok && celebrate('C’est parti ! Ton dossier JPEG / MONTAGE / SOURCE est prêt sur le serveur.', 'succes'))}>Démarrer le projet</Btn>
        <OralButton brief={b} />
      </>;
    } else if (b.status !== 'brouillon') {
      const editable = b.status === 'en_cours' ? ['jpeg', 'montage', 'source'] : b.status === 'relecture' ? ['montage', 'source'] : [];
      work = (
        <div className="section"><h3>Dossier projet</h3>
          <FolderTree brief={b} editable={editable} />
          {b.status === 'en_cours' && <p className="small muted">Glissez vos fichiers sur un dossier, ou ajoutez un lien pour les très gros fichiers. Seul JPEG part en validation.</p>}
        </div>
      );
      if (b.status === 'en_cours') actionsBar = <>
        <Btn kind="dark" arrow disabled={!jpeg.length} onClick={() => act('deliver', 'Livraison envoyée').then((ok) => ok && celebrate('Livré ! Plus qu’à attendre le feu vert.', 'succes', true))}>
          Livrer la V{b.version}{jpeg.length ? ` (${jpeg.length} fichier${jpeg.length > 1 ? 's' : ''})` : ''}
        </Btn>
        <OralButton brief={b} />
        {!jpeg.length && <span className="small muted">Déposez au moins un rendu dans JPEG pour livrer.</span>}
      </>;
      if (b.status === 'relecture') actionsBar = <span className="small muted">V{b.version} livrée. En attente de validation par {people(b.created_by)?.full_name}.</span>;
      if (b.status === 'livre') actionsBar = <span className="small muted">Projet validé. Beau travail !</span>;
    }
  } else {
    if (b.status === 'brouillon' && (isOwner || isAdmin)) actionsBar = <Btn kind="dark" arrow onClick={() => go('new', { briefId: b.id })}>Reprendre le brouillon</Btn>;
    if (b.status === 'relecture') {
      const thumbs = jpeg.filter((f) => f.has_file && isImage(f.name));
      work = (
        <div className="section"><h3>Livraison V{b.version}</h3>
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
    } else if (b.folder_name) {
      work = <div className="section"><h3>Dossier projet</h3><FolderTree brief={b} editable={b.status === 'livre' ? [] : ['source']} />
        {b.status !== 'livre' && <p className="small muted">Vous pouvez déposer de nouveaux éléments du client dans SOURCE.</p>}</div>;
    }
    if (oralPending && (isOwner || isAdmin)) actionsBar = <>
      <Btn kind="pink" onClick={() => act('oral_ack', 'Le créa est prévenu que vous arrivez')}><Icon name="mic" size={15} /> J’arrive pour le brief oral</Btn>
      {actionsBar}
    </>;
  }

  const txt = () => briefAsText(b, clientName(b.client_id), people);

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={`Brief ${b.project_name}`}>
        <div className="d-head">
          <div className="spread"><span className="eyebrow">B-{b.number} · {clientName(b.client_id)}{b.template_name ? ` · modèle ${b.template_name}` : ''}</span>
            <span className="row" style={{ gap: 6 }}>
              <button type="button" className="icon-btn" title="Copier le brief en texte" aria-label="Copier le brief en texte" onClick={async () => { await copyText(txt()); toast('Brief copié'); }}><Icon name="copy" size={15} /></button>
              <button type="button" className="icon-btn" title="Télécharger le brief (.txt)" aria-label="Télécharger le brief" onClick={() => download(`Brief_B-${b.number}.txt`, txt(), 'text/plain;charset=utf-8')}><Icon name="download" size={15} /></button>
              {(isOwner || isAdmin || me.role === 'commercial') && <button type="button" className="icon-btn" title="Dupliquer en nouveau brief" aria-label="Dupliquer" onClick={duplicate}><Icon name="duplicate" size={15} /></button>}
              <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="Fermer"><Icon name="x" size={16} /></button>
            </span>
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 400 }}>{b.project_name}</h2>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <StatusPill status={b.status} role={creaView ? 'crea' : 'com'} />
            {oralPending && <span className="pill t-crit">Brief oral demandé</span>}
            {b.priority === 'urgente' && <span className="pill t-warn">Urgent</span>}
            {b.version > 1 && <span className="tag">V{b.version}</span>}
            <TypeTags types={b.types} />
            {minutes > 0 && <span className="tag" title="Temps passé sur ce brief"><Icon name="clock" size={12} /> {fmtMinutes(minutes)}</span>}
            <span style={{ marginLeft: 'auto' }}><Due date={b.deadline} done={b.status === 'livre'} /></span>
          </div>
        </div>

        <div className="d-body">
          {isAdmin && (
            <div className="admin-box">
              <span className="eyebrow">Contrôle DC</span>
              <select className="input sm" aria-label="Forcer le statut" value={b.status} onChange={(e) => act('set_status', 'Statut modifié', { status: e.target.value })}>
                {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS[s].com}</option>)}
              </select>
              <Btn small onClick={() => setModal('reassign')}><Icon name="users" size={14} /> Créas</Btn>
              <Btn small onClick={() => go('new', { briefId: b.id })}><Icon name="edit" size={14} /> Modifier</Btn>
              <Btn small kind="ghost" onClick={() => setModal('delete')}><Icon name="trash" size={14} /> Supprimer</Btn>
            </div>
          )}
          {!isAdmin && isOwner && b.status !== 'brouillon' && (
            <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
              <Btn small onClick={() => go('new', { briefId: b.id })}><Icon name="edit" size={14} /> Modifier le brief</Btn>
              {b.status !== 'livre' && <Btn small onClick={() => setModal('reassign')}><Icon name="users" size={14} /> Changer de créa</Btn>}
            </div>
          )}

          <div className="essential">
            <div><div className="k">Objectif</div><div className="v"><Chips list={b.objectifs} /> {b.objectif || (!b.objectifs?.length && <span className="faint">À compléter</span>)}</div></div>
            <div><div className="k">Message clé</div><div className="v">{b.message || <span className="faint">À compléter</span>}</div></div>
            <div className="duo">
              <div><div className="k">Cible</div><div className="v"><Chips list={b.cibles} /> {b.cible}{!b.cible && !b.cibles?.length && '—'}</div></div>
              <div><div className="k">Ton</div><div className="v">{b.ton?.join(', ') || '—'}</div></div>
            </div>
            <div className="duo">
              <div><div className="k">Canaux</div><div className="v">{b.canaux?.join(', ') || '—'}</div></div>
              <div><div className="k">Langues · Appel à l’action</div><div className="v">{b.langues?.join(', ') || '—'}{b.cta ? ` · « ${b.cta} »` : ''}</div></div>
            </div>
          </div>

          {work}

          <div className="section"><h3>Livrables</h3><Deliverables list={b.deliverables} /></div>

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
              <dt>À éviter</dt><dd className="pre">{b.eviter || '—'}</dd>
              <dt>Références</dt><dd className="pre">{b.refs || '—'}</dd>
              <dt>Charte graphique</dt><dd><Charte brief={b} /></dd>
              <dt>Fichiers du client</dt><dd>{b.files.filter((f) => f.tag === 'pj').map((f) => <span key={f.id} className="file-item"><FileLink file={f} /></span>)}{!b.files.some((f) => f.tag === 'pj') && '—'}</dd>
              {b.checklist?.length > 0 && <><dt>À vérifier</dt><dd><Chips list={b.checklist} /></dd></>}
              {b.tags?.length > 0 && <><dt>Mots-clés</dt><dd><Chips list={b.tags} /></dd></>}
              <dt>Commercial(e)</dt><dd className="row"><Avatar person={people(b.created_by)} small /> {people(b.created_by)?.full_name}</dd>
              <dt>Créa</dt><dd className="row" style={{ flexWrap: 'wrap' }}>{b.assignees.map((a) => <span key={a} className="row" style={{ gap: 6 }}><Avatar person={people(a)} small presence={people(a)?.presence} /> {people(a)?.full_name}</span>)}{!b.assignees.length && '—'}</dd>
            </dl>
          </div>

          <div className="section"><h3>Fil du brief</h3>
            <MessageList messages={messages} compact />
            {b.status !== 'brouillon' && <Composer channel={`brief:${b.id}`} placeholder={creaView ? 'Une question pour la commerciale…' : 'Écrire au créa…'} />}
          </div>
        </div>
        {actionsBar && <div className="d-actions">{actionsBar}</div>}
      </aside>
      {modal === 'reassign' && <Reassign brief={b} onClose={() => setModal(null)} />}
      {modal === 'delete' && (
        <Modal title="Supprimer ce brief ?" onClose={() => setModal(null)}>
          <p className="muted">Le brief B-{b.number} « {b.project_name} », son fil et ses notifications seront supprimés de FACTORAMA. Les fichiers déjà rangés dans le dossier projet restent sur le serveur.</p>
          <div className="row"><Btn kind="dark" onClick={() => run(() => api.deleteBrief(b.id), 'Brief supprimé').then((ok) => { if (ok) { setModal(null); onClose(); } })}>Supprimer définitivement</Btn><Btn kind="ghost" onClick={() => setModal(null)}>Annuler</Btn></div>
        </Modal>
      )}
    </>
  );
}

export function OralButton({ brief, small }) {
  const { run, celebrate, people } = useApp();
  const waiting = brief.oral_requested_at && !brief.oral_ack_at;
  if (brief.status === 'livre' || brief.status === 'brouillon') return null;
  return (
    <Btn kind="oral" small={small} disabled={waiting}
      title="Prévient la commerciale qu'il vous faut un brief de vive voix"
      onClick={(e) => { e.stopPropagation(); run(() => api.briefAction(brief.id, 'oral'), 'Demande de brief oral envoyée').then((ok) => ok && celebrate(`C’est envoyé ! ${people(brief.created_by)?.full_name?.split(' ')[0] || 'La commerciale'} est prévenu(e), réponse très vite.`, 'brief-oral')); }}>
      <Icon name="mic" size={14} /> {waiting ? 'Brief oral demandé' : 'Brief oral'}
    </Btn>
  );
}
