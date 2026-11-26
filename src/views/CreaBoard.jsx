import { useState } from 'react';
import { useApp } from '../App.jsx';
import { TYPES } from '../lib/constants.js';
import { greeting } from '../lib/utils.js';
import { Avatar, Btn, Due, Icon, TypeTags } from '../components/ui.jsx';

const COLS = [
  ['envoye', 'À démarrer'],
  ['en_cours', 'En cours'],
  ['relecture', 'En relecture'],
  ['livre', 'Livrés'],
];

export function OralButton({ brief, small }) {
  const { actions, run, celebrate } = useApp();
  const waiting = brief.oral_requested_at && !brief.oral_ack_at;
  if (brief.status === 'livre') return null;
  return (
    <Btn kind="oral" small={small} disabled={waiting}
      title="Prévient la commerciale qu'il vous faut un brief de vive voix"
      onClick={(e) => { e.stopPropagation(); run(() => actions.requestOral(brief), 'Demande de brief oral envoyée').then((ok) => ok && celebrate('C’est envoyé ! La commerciale est prévenue, elle revient vers vous très vite.', 'wow')); }}>
      <Icon name="mic" size={14} /> {waiting ? 'Brief oral demandé' : 'Brief oral'}
    </Btn>
  );
}

export default function CreaBoard() {
  const { me, data, people, clientName, open } = useApp();
  const [type, setType] = useState('');
  let mine = data.briefs.filter((b) => b.assignees.includes(me.id) && b.status !== 'brouillon');
  if (type) mine = mine.filter((b) => b.types.includes(type));
  const todo = mine.filter((b) => b.status === 'envoye').length;
  const soon = mine.filter((b) => ['envoye', 'en_cours'].includes(b.status) && b.deadline && (Date.parse(b.deadline) - Date.now()) / 864e5 < 2).length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">Mon tableau</p>
          <h1>{greeting(me.full_name)}</h1>
          <p className="sub">{todo ? `${todo} brief${todo > 1 ? 's' : ''} à démarrer` : 'Aucun nouveau brief'}{soon ? `, dont ${soon} à rendre très vite` : ''}. Seuls les briefs qui vous sont adressés apparaissent ici.</p>
        </div>
        <select className="input" style={{ width: 'auto' }} aria-label="Filtrer par type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Tous les types</option>
          {Object.entries(TYPES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
        </select>
      </div>
      <div className="board-wrap">
        <div className="board">
          {COLS.map(([status, label]) => {
            const items = mine.filter((b) => b.status === status).sort((a, b) => (a.deadline || '9').localeCompare(b.deadline || '9'));
            return (
              <section key={status} className="col" aria-label={label}>
                <div className="col-head"><h3>{label}</h3><span className="count num">{items.length}</span></div>
                {items.map((b) => {
                  const com = people(b.created_by);
                  return (
                    <div key={b.id} className={`kcard ${b.priority === 'urgente' && status !== 'livre' ? 'urgent' : ''}`}>
                      <button type="button" className="open-zone" onClick={() => open(b.id)}>
                        <span className="client">{clientName(b.client_id)} · B-{b.number}</span>
                        <span className="title">{b.project_name}</span>
                        <TypeTags types={b.types} />
                      </button>
                      {status !== 'livre' && status !== 'relecture' && <OralButton brief={b} small />}
                      <div className="foot">
                        <Due date={b.deadline} done={status === 'livre'} />
                        <span className="row" title={`Brief de ${com?.full_name || ''}`}><Avatar person={com} small /></span>
                      </div>
                    </div>
                  );
                })}
                {!items.length && <p className="small faint" style={{ padding: '4px 8px' }}>{status === 'envoye' ? 'Rien de nouveau. Profitez-en pour un café.' : 'Rien ici.'}</p>}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
