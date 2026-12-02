import { useState } from 'react';
import { useApp } from '../App.jsx';
import { TYPES } from '../lib/constants.js';
import { dossierLabel, fmtMinutes, isDone } from '../lib/utils.js';
import { Agenda, OralTag } from '../components/Planning.jsx';
import { ProjectTimer } from '../components/Sidebar.jsx';
import { Avatar, Due, Icon, TypeTags } from '../components/ui.jsx';

// Chaque colonne a sa couleur et son picto, comme sur Trello ou Linear : on repère l'étape d'un coup d'œil.
const COLS = [
  ['envoye', 'À démarrer', 'blue', 'flag'],
  ['en_cours', 'En cours', 'coral', 'play'],
  ['relecture', 'En relecture', 'amber', 'search'],
  ['livre', 'Livrés et terminés', 'green', 'check'],
];

export default function CreaBoard() {
  const { me, data, people, clientName, open } = useApp();
  const [type, setType] = useState('');
  let mine = data.briefs.filter((b) => b.assignees.includes(me.id) && b.status !== 'brouillon');
  if (type) mine = mine.filter((b) => b.types.includes(type));
  const todo = mine.filter((b) => b.status === 'envoye').length;
  const soon = mine.filter((b) => ['envoye', 'en_cours'].includes(b.status) && b.deadline && (Date.parse(b.deadline) - Date.now()) / 864e5 < 2).length;
  const running = data.time.find((t) => t.user_id === me.id && t.started_at && !t.ended_at);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Mon tableau</h1>
          <p className="sub">{todo ? `${todo} brief${todo > 1 ? 's' : ''} à démarrer` : 'Aucun nouveau brief'}{soon ? `, dont ${soon} à rendre très vite` : ''}. Seuls les briefs qui vous sont adressés apparaissent ici.</p>
        </div>
        <select className="input" style={{ width: 'auto' }} aria-label="Filtrer par type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Tous les types</option>
          {Object.entries(TYPES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
        </select>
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
              <section key={status} className={`col c-${color}`} aria-label={label}>
                <div className="col-head"><h3><span className="col-ic"><Icon name={icon} size={13} /></span>{label}</h3><span className="count num">{mine.filter(inCol).length}</span></div>
                {items.map((b) => {
                  const com = people(b.created_by);
                  const live = running?.brief_id === b.id;
                  const spent = (b.time_summary || []).filter((t) => t.user_id === me.id).reduce((x, t) => x + (t.minutes || 0), 0);
                  const tasks = (b.tasks || []).filter((t) => !t.assignee_id || t.assignee_id === me.id);
                  const tDone = tasks.filter((t) => t.done_at).length;
                  return (
                    <div key={b.id} className={`kcard ${b.priority === 'urgente' && status !== 'livre' ? 'urgent' : ''} ${live ? 'live' : ''}`}>
                      <button type="button" className="open-zone" onClick={() => open(b.id)}>
                        <span className="client">{clientName(b.client_id)} · {dossierLabel(b)}{b.version > 1 ? ` · V${b.version}` : ''}{live && <span className="live-tag"> · <span className="rec inline" style={{ margin: '0 4px 0 0' }} />chrono</span>}</span>
                        <span className="title">{b.project_name}</span>
                        <TypeTags types={b.types} kind={b.kind} />
                        {tasks.length > 0 && <span className="small faint"><Icon name="check" size={11} /> {tDone}/{tasks.length} tâche{tasks.length > 1 ? 's' : ''}{spent ? ` · ${fmtMinutes(spent)} passées` : ''}</span>}
                        {!tasks.length && spent > 0 && <span className="small faint"><Icon name="clock" size={11} /> {fmtMinutes(spent)} passées</span>}
                      </button>
                      {status !== 'livre' && <div className="row kc-actions" style={{ gap: 6, flexWrap: 'wrap' }}><OralTag b={b} />{['envoye', 'en_cours'].includes(status) && <ProjectTimer brief={b} small />}</div>}
                      <div className="foot">
                        <Due date={b.deadline} done={isDone(b)} />
                        <span className="row" title={`Brief de ${com?.full_name || ''}`}><Avatar person={com} small /></span>
                      </div>
                    </div>
                  );
                })}
                {hidden > 0 && <p className="small faint" style={{ padding: '4px 8px' }}>+ {hidden} plus ancien{hidden > 1 ? 's' : ''} dans « Mes dossiers projet »</p>}
                {!items.length && <p className="small faint" style={{ padding: '4px 8px' }}>{status === 'envoye' ? 'Rien de nouveau. Profitez-en pour un café.' : 'Rien ici.'}</p>}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
