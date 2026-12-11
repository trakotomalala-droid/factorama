import { useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { TYPES } from '../lib/constants.js';
import { dossierLabel, fmtMinutes, isDone } from '../lib/utils.js';
import { Agenda, OralTag } from '../components/Planning.jsx';
import { ProjectTimer } from '../components/Sidebar.jsx';
import { ClientLogo } from '../components/Social.jsx';
import { Avatar, Due, Empty, FilterChips, Icon, TypeTags } from '../components/ui.jsx';

// Chaque colonne a sa couleur et son picto, comme sur Trello ou Linear : on repère l'étape d'un coup d'œil.
const COLS = [
  ['envoye', 'À démarrer', 'blue', 'flag'],
  ['en_cours', 'En cours', 'coral', 'play'],
  ['relecture', 'En relecture', 'amber', 'search'],
  ['livre', 'Livrés et terminés', 'green', 'check'],
];
const EMPTY_TEXT = {
  envoye: ['Rien de nouveau', 'Profitez-en pour un café.'],
  en_cours: ['Aucun projet en cours', 'Glissez ici une carte « À démarrer » pour la lancer.'],
  relecture: ['Rien en relecture', 'Glissez ici un projet en cours pour le livrer.'],
  livre: ['Pas encore de livraison', 'Vos projets validés arriveront ici. Bravo d’avance !'],
};

/** Ce que fait le glisser-déposer : on n'autorise que les vraies étapes du créa. */
function moveBrief(b, to, { run, celebrate, open }) {
  if (b.status === to) return;
  if (b.status === 'envoye' && to === 'en_cours') {
    run(() => api.briefAction(b.id, 'start'), 'Projet démarré, dossier créé sur le serveur')
      .then((ok) => ok && celebrate('C’est parti ! Ton dossier JPEG / MONTAGE / SOURCE est prêt sur le serveur.', 'succes'));
  } else if (b.status === 'en_cours' && to === 'relecture') {
    if (!(b.files || []).some((f) => f.folder === 'jpeg')) {
      celebrate('Pour livrer, déposez d’abord au moins un rendu dans JPEG. Je vous ouvre la fiche.', 'attente');
      open(b.id);
      return;
    }
    run(() => api.briefAction(b.id, 'deliver'), 'Livraison envoyée')
      .then((ok) => ok && celebrate('Livré ! Plus qu’à attendre le feu vert.', 'succes', true));
  } else if (to === 'livre') {
    celebrate('C’est la commerciale qui valide la livraison. Dès que c’est fait, la carte arrive ici toute seule.', 'attente');
  } else {
    celebrate('Ce changement se fait depuis la fiche du projet. Je vous l’ouvre.', 'attente');
    open(b.id);
  }
}

/** Carte projet : client, titre, avancement, échéance. Une seule couleur : celle de l'urgence. */
export function ProjectCard({ b, status, dragging, onDragStart, onDragEnd }) {
  const { me, data, people, open, run, celebrate } = useApp();
  const running = data.time.find((t) => t.user_id === me.id && t.started_at && !t.ended_at);
  const live = running?.brief_id === b.id;
  const client = data.clients.find((c) => c.id === b.client_id);
  const com = people(b.created_by);
  const spent = (b.time_summary || []).filter((t) => t.user_id === me.id).reduce((x, t) => x + (t.minutes || 0), 0);
  const tasks = (b.tasks || []).filter((t) => !t.assignee_id || t.assignee_id === me.id);
  const tDone = tasks.filter((t) => t.done_at).length;
  const urgent = b.priority === 'urgente' && status !== 'livre';
  const next = status === 'envoye' ? ['en_cours', 'Démarrer', 'play'] : status === 'en_cours' ? ['relecture', 'Livrer', 'send'] : null;
  return (
    <article
      className={`pcard ${live ? 'live' : ''} ${urgent ? 'urgent' : ''} ${dragging ? 'dragging' : ''}`}
      draggable={status !== 'livre'}
      onDragStart={(e) => { e.dataTransfer.setData('text/plain', String(b.id)); e.dataTransfer.effectAllowed = 'move'; onDragStart(b.id); }}
      onDragEnd={onDragEnd}
    >
      <button type="button" className="pc-open" onClick={() => open(b.id)} aria-label={`Ouvrir ${b.project_name}`}>
        <span className="pc-hd">
          <ClientLogo client={client || { name: '?' }} size={34} />
          <span className="pc-cl"><b>{client?.name || 'Sans client'}</b><span>{dossierLabel(b)}{b.version > 1 ? ` · V${b.version}` : ''}</span></span>
          {live ? <span className="pc-live"><i aria-hidden="true" />chrono</span> : urgent ? <span className="pc-urg"><Icon name="bolt" size={11} />Urgent</span> : null}
        </span>
        <span className="pc-title">{b.project_name}</span>
        <TypeTags types={b.types} kind={b.kind} />
        {tasks.length > 0 && (
          <span className="pc-progress">
            <span className="pc-bar" aria-hidden="true"><i style={{ width: `${Math.round((tDone / tasks.length) * 100)}%` }} /></span>
            <span className="pc-meta"><span>{tDone} sur {tasks.length} tâche{tasks.length > 1 ? 's' : ''}</span>{spent > 0 && <span className="num">{fmtMinutes(spent)}</span>}</span>
          </span>
        )}
        {!tasks.length && spent > 0 && <span className="pc-meta"><span><Icon name="clock" size={11} /> {fmtMinutes(spent)} passées</span></span>}
      </button>
      {status !== 'livre' && (
        <div className="pc-act">
          <OralTag b={b} />
          {['envoye', 'en_cours'].includes(status) && <ProjectTimer brief={b} small />}
          {next && <button type="button" className="pc-quick" onClick={() => moveBrief(b, next[0], { run, celebrate, open })} title={next[0] === 'en_cours' ? 'Démarrer le projet (ou glissez la carte)' : 'Livrer la version (ou glissez la carte)'}><Icon name={next[2]} size={12} /> {next[1]}</button>}
        </div>
      )}
      <div className="pc-ft">
        <Due date={b.deadline} done={isDone(b)} />
        <span className="avatars" title={`Brief de ${com?.full_name || ''}`}><Avatar person={com} small /></span>
      </div>
    </article>
  );
}

export default function CreaBoard() {
  const { me, data, run, celebrate, open } = useApp();
  const [type, setType] = useState('');
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  let mine = data.briefs.filter((b) => b.assignees.includes(me.id) && b.status !== 'brouillon');
  const typesUsed = Object.keys(TYPES).filter((k) => mine.some((b) => b.types.includes(k)));
  if (type) mine = mine.filter((b) => b.types.includes(type));
  const todo = mine.filter((b) => b.status === 'envoye').length;
  const soon = mine.filter((b) => ['envoye', 'en_cours'].includes(b.status) && b.deadline && (Date.parse(b.deadline) - Date.now()) / 864e5 < 2).length;

  const drop = (status) => (e) => {
    e.preventDefault();
    setOver(null);
    const id = Number(e.dataTransfer.getData('text/plain')) || drag;
    const b = data.briefs.find((x) => x.id === id);
    setDrag(null);
    if (b) moveBrief(b, status, { run, celebrate, open });
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Mon tableau</h1>
          <p className="sub">{todo ? `${todo} brief${todo > 1 ? 's' : ''} à démarrer` : 'Aucun nouveau brief'}{soon ? `, dont ${soon} à rendre très vite` : ''}. Glissez une carte vers la colonne suivante pour avancer.</p>
        </div>
        {typesUsed.length > 1 && <FilterChips label="Filtrer par type" value={type} onChange={setType} options={[['', 'Tout'], ...typesUsed.map((k) => [k, TYPES[k].short])]} />}
      </div>
      <div className="card card-pad stack" style={{ gap: 10 }}>
        <div className="spread"><h2>Mon planning</h2><span className="small faint">Briefs oraux, tâches et deadlines des 3 prochaines semaines</span></div>
        <Agenda userId={me.id} />
      </div>
      <div className="board-wrap">
        <div className="board">
          {COLS.map(([status, label, color, icon]) => {
            const inCol = (b) => (status === 'livre' ? isDone(b) : b.status === status);
            let items = mine.filter(inCol).sort((a, b) => (a.deadline || '9').localeCompare(b.deadline || '9'));
            const hidden = status === 'livre' ? Math.max(0, items.length - 8) : 0;
            if (hidden) items = [...items].sort((a, b) => (b.finished_at || b.validated_at || '').localeCompare(a.finished_at || a.validated_at || '')).slice(0, 8);
            return (
              <section
                key={status}
                className={`col c-${color} ${over === status ? 'drop-over' : ''}`}
                aria-label={label}
                onDragOver={(e) => { if (drag) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (over !== status) setOver(status); } }}
                onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); }}
                onDrop={drop(status)}
              >
                <div className="col-head"><h3><span className="col-ic"><Icon name={icon} size={13} /></span>{label}</h3><span className="count num">{mine.filter(inCol).length}</span></div>
                {items.map((b) => <ProjectCard key={b.id} b={b} status={status} dragging={drag === b.id} onDragStart={setDrag} onDragEnd={() => { setDrag(null); setOver(null); }} />)}
                {hidden > 0 && <p className="small faint" style={{ padding: '4px 8px' }}>+ {hidden} plus ancien{hidden > 1 ? 's' : ''} dans « Mes dossiers projet »</p>}
                {!items.length && (
                  <Empty mood={status === 'envoye' ? 'accueil' : 'neutre'} small>
                    <b>{EMPTY_TEXT[status][0]}</b>
                    <span>{EMPTY_TEXT[status][1]}</span>
                  </Empty>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
