import { useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { greeting, searchText } from '../lib/utils.js';
import { Avatars, Btn, Due, Empty, Icon, StatusPill, TypeTags } from '../components/ui.jsx';

const ORDER = { relecture: 0, brouillon: 1, envoye: 2, en_cours: 3, livre: 4 };

export function OralAlerts({ briefs }) {
  const { people, run, open, celebrate } = useApp();
  const pending = briefs.filter((b) => b.oral_requested_at && !b.oral_ack_at);
  if (!pending.length) return null;
  return pending.map((b) => (
    <div key={b.id} className="oral-alert" role="alert">
      <span className="ring" aria-hidden="true" />
      <img src="./brio/brio-brief-oral.svg" alt="" width="64" height="58" />
      <p>{people(b.oral_requested_by)?.full_name || 'Le créa'} demande un brief oral sur « {b.project_name} »
        <span>Passez le voir ou appelez-le dès que possible.</span></p>
      <Btn kind="ghost" small onClick={() => open(b.id)}>Voir le brief</Btn>
      <Btn kind="pink" small onClick={() => run(() => api.briefAction(b.id, 'oral_ack'), 'Le créa est prévenu que vous arrivez').then((ok) => ok && celebrate('Merci ! Un brief oral de 5 minutes évite souvent une V2.'))}>
        <Icon name="check" size={15} /> J’y vais
      </Btn>
    </div>
  ));
}

export function BriefRows({ list, showAuthor }) {
  const { people, clientName, open } = useApp();
  return list.map((b) => (
    <button key={b.id} type="button" className="list-row" onClick={() => open(b.id)}>
      <span style={{ minWidth: 0 }}><b>{b.project_name}</b><span className="sub">{clientName(b.client_id)} · B-{b.number}{showAuthor ? ` · ${people(b.created_by)?.full_name || ''}` : ''}</span></span>
      <TypeTags types={b.types} />
      <Due date={b.deadline} done={b.status === 'livre'} />
      <span className="row">{b.oral_requested_at && !b.oral_ack_at ? <span className="pill t-crit">Brief oral</span> : <StatusPill status={b.status} />}{b.priority === 'urgente' && b.status !== 'livre' && <span className="pill t-warn">Urgent</span>}</span>
      {b.assignees.length ? <Avatars people={b.assignees.map(people)} /> : <span className="faint">—</span>}
    </button>
  ));
}

export default function ComDashboard() {
  const { me, data, clientName, go } = useApp();
  const [filter, setFilter] = useState(null);
  const [q, setQ] = useState('');
  const mine = data.briefs.filter((b) => b.created_by === me.id);
  const qs = searchText(q);
  let list = filter ? mine.filter((b) => b.status === filter) : mine.filter((b) => b.status !== 'livre' || Date.now() - Date.parse(b.updated_at || b.created_at) < 30 * 864e5);
  if (qs) list = mine.filter((b) => searchText(`${b.project_name} ${clientName(b.client_id)} B-${b.number} ${(b.tags || []).join(' ')}`).includes(qs));
  list = [...list].sort((a, b) => ORDER[a.status] - ORDER[b.status] || (a.deadline || '9').localeCompare(b.deadline || '9'));
  const stats = [['brouillon', 'Brouillons'], ['envoye', 'Envoyés aux créas'], ['en_cours', 'En création'], ['relecture', 'À valider']];
  const toValidate = mine.filter((b) => b.status === 'relecture').length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">Espace commercial</p>
          <h1>{greeting(me.full_name)}</h1>
          <p className="sub">{toValidate ? `${toValidate} livraison${toValidate > 1 ? 's' : ''} à valider. ` : 'Rien à valider pour le moment. '}On prépare un nouveau brief ?</p>
        </div>
        <Btn kind="dark" arrow onClick={() => go('new')}>Nouveau brief</Btn>
      </div>

      <OralAlerts briefs={mine} />

      <div className="stats">
        {stats.map(([k, label]) => (
          <button key={k} type="button" className={`stat ${k === 'relecture' && toValidate ? 'hot' : ''}`} aria-pressed={filter === k} onClick={() => setFilter(filter === k ? null : k)}>
            <b className="num">{mine.filter((b) => b.status === k).length}</b><span>{label}</span>
          </button>
        ))}
      </div>

      <div className="card">
        <div className="spread" style={{ padding: '18px 22px 12px' }}>
          <h2>{filter ? 'Briefs filtrés' : 'Mes briefs'}</h2>
          <span className="row">
            <span className="input-icon" style={{ width: 240 }}><span className="ic"><Icon name="search" size={14} /></span><input className="input sm" placeholder="Rechercher (projet, client, B-…)" aria-label="Rechercher un brief" value={q} onChange={(e) => setQ(e.target.value)} /></span>
            {filter && <Btn kind="ghost" small onClick={() => setFilter(null)}>Tout afficher</Btn>}
          </span>
        </div>
        <div className="list">
          <div className="list-row list-head"><span>Projet</span><span>Demande</span><span>Deadline</span><span>Statut</span><span>Créa</span></div>
          <BriefRows list={list} />
          {!list.length && (
            <Empty mood={filter || q ? 'attente' : 'accueil'}>
              <p>{filter || q ? 'Aucun brief ne correspond.' : 'Aucun brief pour l’instant. Le premier est toujours le plus excitant.'}</p>
              {!filter && !q && <Btn kind="dark" arrow onClick={() => go('new')}>Créer mon premier brief</Btn>}
            </Empty>
          )}
        </div>
        {!filter && !q && <p className="small faint" style={{ padding: '0 22px 16px' }}>Les briefs validés depuis plus de 30 jours sont rangés. Cherchez-les avec la recherche.</p>}
      </div>
    </div>
  );
}
