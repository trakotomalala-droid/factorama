import { Fragment, useEffect, useRef, useState } from 'react';
import { useApp } from '../App.jsx';
import { TYPES } from '../lib/constants.js';
import { fmtDateTime } from '../lib/utils.js';
import FolderTree, { FileLink } from './FolderTree.jsx';
import { OralButton } from '../views/CreaBoard.jsx';
import { Avatar, Btn, Due, Icon, StatusPill, TypeTags } from './ui.jsx';

function Charte({ brief }) {
  const { toast } = useApp();
  const files = brief.files.filter((f) => f.tag === 'charte');
  const url = brief.charte_url;
  if (!url && !files.length) return <span className="faint">Non fournie</span>;
  return (
    <span className="stack" style={{ gap: 4 }}>
      {url && (/^https?:/i.test(url)
        ? <a href={url} target="_blank" rel="noreferrer">{url}</a>
        : <button type="button" className="mono" style={{ border: 0, background: 'none', padding: 0, textAlign: 'left', cursor: 'copy' }} onClick={() => { navigator.clipboard?.writeText(url).catch(() => {}); toast('Chemin de la charte copié'); }}>{url}</button>)}
      {files.map((f) => <span key={f.id} className="file-item"><FileLink file={f} /></span>)}
    </span>
  );
}

export default function BriefDrawer({ id, onClose }) {
  const { me, data, people, clientName, actions, run, celebrate, go } = useApp();
  const b = data.briefs.find((x) => x.id === id);
  const [reply, setReply] = useState('');
  const [retouche, setRetouche] = useState('');
  const closeRef = useRef();
  const threadEnd = useRef();

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const msgCount = useRef(b?.messages.length);
  useEffect(() => {
    if (b && b.messages.length > msgCount.current && b.messages.at(-1)?.author_id === me.id) threadEnd.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    msgCount.current = b?.messages.length;
  }, [b?.messages.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!b) return null;
  const isCrea = me.role === 'crea';
  const isOwner = b.created_by === me.id;
  const oralPending = b.oral_requested_at && !b.oral_ack_at;
  const jpeg = b.files.filter((f) => f.folder === 'jpeg');

  let work = null;
  let actionsBar = null;

  if (isCrea) {
    if (b.status === 'envoye') {
      work = (
        <div className="section"><h3>Prêt à démarrer ?</h3>
          <p className="small muted">« Démarrer le projet » passe le brief en cours, prévient {people(b.created_by)?.full_name || 'la commerciale'} et crée le dossier <span className="mono">JPEG / MONTAGE / SOURCE</span>. Les fichiers du client et le brief y sont déjà rangés.</p>
        </div>
      );
      actionsBar = <>
        <Btn kind="dark" arrow onClick={() => run(() => actions.startProject(b), 'Dossier projet créé').then((ok) => ok && celebrate('C’est parti ! Ton dossier JPEG / MONTAGE / SOURCE est prêt.', 'contente'))}>Démarrer le projet</Btn>
        <OralButton brief={b} />
      </>;
    } else {
      const editable = b.status === 'en_cours' ? ['jpeg', 'montage', 'source'] : b.status === 'relecture' ? ['montage', 'source'] : [];
      work = (
        <div className="section"><h3>Dossier projet</h3>
          <FolderTree brief={b} editable={editable} />
          {b.status === 'en_cours' && <p className="small muted">Glissez vos fichiers sur un dossier, ou ajoutez un lien pour les gros fichiers (serveur, WeTransfer…). Seul JPEG part en validation.</p>}
        </div>
      );
      if (b.status === 'en_cours') actionsBar = <>
        <Btn kind="dark" arrow disabled={!jpeg.length} onClick={() => run(() => actions.deliver(b), 'Livraison envoyée').then((ok) => ok && celebrate('Livré ! Plus qu’à attendre le feu vert.', 'contente', true))}>
          Livrer la V{b.version}{jpeg.length ? ` (${jpeg.length} fichier${jpeg.length > 1 ? 's' : ''})` : ''}
        </Btn>
        <OralButton brief={b} />
        {!jpeg.length && <span className="small muted">Déposez au moins un rendu dans JPEG pour livrer.</span>}
      </>;
      if (b.status === 'relecture') actionsBar = <span className="small muted">V{b.version} livrée. En attente de validation par {people(b.created_by)?.full_name}.</span>;
      if (b.status === 'livre') actionsBar = <span className="small muted">Projet validé. Beau travail !</span>;
    }
  } else {
    if (b.status === 'brouillon' && isOwner) actionsBar = <Btn kind="dark" arrow onClick={() => go('new', { briefId: b.id })}>Reprendre le brouillon</Btn>;
    if (b.status === 'relecture') {
      work = (
        <div className="section"><h3>Livraison V{b.version}</h3>
          <div className="tree">{jpeg.map((f) => <div key={f.id} className="folder"><span className="file-item"><Icon name={f.url ? 'link' : 'folder'} size={14} /><FileLink file={f} /></span></div>)}</div>
          <div className="field"><label htmlFor="ret">Une retouche à demander ?</label>
            <textarea id="ret" className="input" value={retouche} onChange={(e) => setRetouche(e.target.value)} placeholder="Ex. Agrandir le prix, remplacer la photo 2" /></div>
        </div>
      );
      if (isOwner) actionsBar = <>
        <Btn kind="dark" arrow onClick={() => run(() => actions.validate(b), 'Livraison validée').then((ok) => ok && celebrate('Validé ! L’équipe créa est prévenue. Bravo à tous.', 'contente', true))}>Valider</Btn>
        <Btn disabled={!retouche.trim()} onClick={() => run(() => actions.retouche(b, retouche.trim()), 'Retouche envoyée au créa').then((ok) => ok && setRetouche(''))}>Demander une retouche</Btn>
      </>;
    } else if (b.folder_name) {
      work = <div className="section"><h3>Dossier projet</h3><FolderTree brief={b} editable={b.status === 'livre' ? [] : ['source']} />
        {b.status !== 'livre' && <p className="small muted">Vous pouvez déposer de nouveaux éléments du client dans SOURCE.</p>}</div>;
    }
    if (oralPending && isOwner) actionsBar = <>
      <Btn kind="pink" onClick={() => run(() => actions.ackOral(b), 'Le créa est prévenu que vous arrivez')}><Icon name="mic" size={15} /> J’arrive pour le brief oral</Btn>
      {actionsBar}
    </>;
  }

  const send = () => { const t = reply.trim(); if (!t) return; setReply(''); run(() => actions.post(b, t)); };

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={`Brief ${b.project_name}`}>
        <div className="d-head">
          <div className="spread"><span className="eyebrow">B-{b.number} · {clientName(b.client_id)}</span>
            <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="Fermer"><Icon name="x" size={16} /></button></div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 400 }}>{b.project_name}</h2>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <StatusPill status={b.status} role={isCrea ? 'crea' : 'com'} />
            {oralPending && <span className="pill t-crit">Brief oral demandé</span>}
            {b.priority === 'urgente' && <span className="pill t-warn">Urgent</span>}
            {b.version > 1 && <span className="tag">V{b.version}</span>}
            <TypeTags types={b.types} />
            <span style={{ marginLeft: 'auto' }}><Due date={b.deadline} done={b.status === 'livre'} /></span>
          </div>
        </div>

        <div className="d-body">
          <div className="essential">
            <div><div className="k">Objectif</div><div className="v">{b.objectif || <span className="faint">À compléter</span>}</div></div>
            <div><div className="k">Message clé</div><div className="v">{b.message || <span className="faint">À compléter</span>}</div></div>
            <div className="duo">
              <div><div className="k">Cible</div><div className="v">{b.cible || '—'}</div></div>
              <div><div className="k">Ton</div><div className="v">{b.ton?.join(', ') || '—'}</div></div>
            </div>
          </div>

          {work}

          {b.types.map((t) => {
            const rows = TYPES[t].fields.map((f) => [f.label, b.details?.[t]?.[f.key]]).filter(([, v]) => v && (!Array.isArray(v) || v.length));
            return (
              <div key={t} className="section"><h3>{TYPES[t].label}</h3>
                <dl className="dl">{rows.length ? rows.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{Array.isArray(v) ? v.join(', ') : v}</dd></Fragment>) : <><dt>—</dt><dd className="faint">Non renseigné</dd></>}</dl>
              </div>
            );
          })}

          <div className="section"><h3>Contexte</h3>
            <dl className="dl">
              <dt>À éviter</dt><dd>{b.eviter || '—'}</dd>
              <dt>Références</dt><dd>{b.refs || '—'}</dd>
              <dt>Charte graphique</dt><dd><Charte brief={b} /></dd>
              <dt>Fichiers du client</dt><dd>{b.files.filter((f) => f.tag === 'pj').map((f) => <span key={f.id} className="file-item"><FileLink file={f} /></span>)}{!b.files.some((f) => f.tag === 'pj') && '—'}</dd>
              <dt>Commercial(e)</dt><dd className="row"><Avatar person={people(b.created_by)} small /> {people(b.created_by)?.full_name}</dd>
              <dt>Créa</dt><dd className="row" style={{ flexWrap: 'wrap' }}>{b.assignees.map((a) => <span key={a} className="row" style={{ gap: 6 }}><Avatar person={people(a)} small /> {people(a)?.full_name}</span>)}{!b.assignees.length && '—'}</dd>
            </dl>
          </div>

          <div className="section"><h3>Fil du brief</h3>
            <div className="thread">
              {b.messages.map((m) => m.kind === 'system'
                ? <div key={m.id} className="msg sys"><div className="bubble">{m.body} · {fmtDateTime(m.created_at)}</div></div>
                : (
                  <div key={m.id} className={`msg ${m.author_id === me.id ? 'mine' : ''}`}>
                    <Avatar person={people(m.author_id)} small />
                    <div className="bubble"><div className="meta">{people(m.author_id)?.full_name} · {fmtDateTime(m.created_at)}</div>{m.body}</div>
                  </div>
                ))}
              {!b.messages.length && <p className="small faint">Aucun message pour l’instant.</p>}
              <span ref={threadEnd} />
            </div>
            {b.status !== 'brouillon' && (
              <div className="reply">
                <textarea className="input" aria-label="Votre message" value={reply} onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); }}
                  placeholder={isCrea ? 'Une question pour la commerciale…' : 'Répondre au créa…'} />
                <Btn kind="dark" onClick={send} disabled={!reply.trim()}>Envoyer</Btn>
              </div>
            )}
          </div>
        </div>
        {actionsBar && <div className="d-actions">{actionsBar}</div>}
      </aside>
    </>
  );
}
