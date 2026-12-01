import { useState } from 'react';
import { useApp } from '../App.jsx';
import { TYPES } from '../lib/constants.js';
import { greeting } from '../lib/utils.js';
import { OralButton } from '../components/BriefDrawer.jsx';
import { Avatar, Due, TypeTags } from '../components/ui.jsx';

const COLS = [
  ['envoye', 'À démarrer'],
  ['en_cours', 'En cours'],
  ['relecture', 'En relecture'],
  ['livre', 'Livrés'],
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
            let items = mine.filter((b) => b.status === status).sort((a, b) => (a.deadline || '9').localeCompare(b.deadline || '9'));
            const hidden = status === 'livre' ? Math.max(0, items.length - 8) : 0;
            if (hidden) items = [...items].sort((a, b) => (b.validated_at || '').localeCompare(a.validated_at || '')).slice(0, 8);
            return (
              <section key={status} className="col" aria-label={label}>
                <div className="col-head"><h3>{label}</h3><span className="count num">{mine.filter((b) => b.status === status).length}</span></div>
                {items.map((b) => {
                  const com = people(b.created_by);
                  const live = running?.brief_id === b.id;
                  return (
                    <div key={b.id} className={`kcard ${b.priority === 'urgente' && status !== 'livre' ? 'urgent' : ''} ${live ? 'live' : ''}`}>
                      <button type="button" className="open-zone" onClick={() => open(b.id)}>
                        <span className="client">{clientName(b.client_id)} · B-{b.number}{b.version > 1 ? ` · V${b.version}` : ''}{live && <span className="live-tag"> · <span className="rec inline" style={{ margin: '0 4px 0 0' }} />chrono</span>}</span>
                        <span className="title">{b.project_name}</span>
                        <TypeTags types={b.types} />
                        {b.deliverables?.length > 0 && <span className="small faint">{b.deliverables.reduce((s, x) => s + (Number(x.qty) || 1), 0)} livrable(s)</span>}
                      </button>
                      {status !== 'livre' && status !== 'relecture' && <OralButton brief={b} small />}
                      <div className="foot">
                        <Due date={b.deadline} done={status === 'livre'} />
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
