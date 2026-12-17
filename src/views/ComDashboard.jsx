import { useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { dossierLabel, fmtOral, isDone, searchText } from '../lib/utils.js';
import { cardState, cardVars } from '../lib/cards.js';
import { CardBoard } from '../components/Cards.jsx';
import { BrioStill } from '../components/Brio3D.jsx';
import { Avatars, Btn, Due, Empty, FilterChips, Icon, NumberTicker, StatusPill, TypeTags } from '../components/ui.jsx';

const ORDER = { relecture: 0, brouillon: 1, envoye: 2, en_cours: 3, livre: 4, termine: 5 };

/** Les briefs oraux à venir (aujourd'hui et demain) : on ne les rate pas. */
export function UpcomingOrals({ briefs }) {
  const { people, open, run, celebrate } = useApp();
  const [all, setAll] = useState(false);
  const now = Date.now();
  const list = briefs.filter((b) => b.oral_at && !b.oral_done_at && !['brouillon', 'termine'].includes(b.status))
    .map((b) => ({ b, mins: Math.round((new Date(b.oral_at).getTime() - now) / 60000) }))
    .filter((x) => x.mins > -180 && x.mins < 36 * 60).sort((x, y) => x.mins - y.mins);
  if (!list.length) return null;
  // Les oraux imminents s'affichent toujours ; les autres sont limités pour ne pas noyer l'écran.
  const urgent = list.filter((x) => x.mins <= 30).length;
  const max = all ? list.length : Math.max(urgent, 2);
  const hidden = list.length - max;
  return [...list.slice(0, max).map(({ b, mins }) => (
    <div key={b.id} className={`oral-alert ${mins <= 30 ? '' : 'calm'}`} role="status">
      {mins <= 30 && <span className="ring" aria-hidden="true" />}
      <BrioStill mood="brief-oral" width="64" height="58" />
      <p>Brief oral {mins > 60 ? `le ${fmtOral(b)}` : mins > 0 ? `dans ${mins} min · ${b.oral_place}` : `maintenant · ${b.oral_place}`}
        <span>« {b.project_name} » avec {b.assignees.map((a) => people(a)?.full_name?.split(' ')[0]).join(', ') || 'le créa'}</span></p>
      <Btn kind="ghost" small onClick={() => open(b.id)}>Voir le brief</Btn>
      {mins <= 30 && <Btn kind="pink" small onClick={() => run(() => api.briefAction(b.id, 'oral_done'), 'Brief oral noté comme fait').then((ok) => ok && celebrate('Brief oral fait. Le meilleur anti-V2 du monde !'))}><Icon name="check" size={15} /> C’est fait</Btn>}
    </div>
  )), hidden > 0 && <button key="more" type="button" className="linkish small oral-more" onClick={() => setAll(true)}><Icon name="mic" size={13} /> {hidden} autre{hidden > 1 ? 's' : ''} brief{hidden > 1 ? 's' : ''} ora{hidden > 1 ? 'ux' : 'l'} d’ici demain : tout voir</button>];
}

/** Un seul statut par ligne : l'urgence et le brief oral deviennent de petites icônes, détaillées au survol. */
export function StatusFlags({ b }) {
  if (isDone(b)) return null;
  const urgent = b.priority === 'urgente';
  const oral = b.oral_at && b.status !== 'brouillon' && !b.oral_done_at;
  const mins = oral ? Math.round((new Date(b.oral_at).getTime() - Date.now()) / 60000) : 0;
  const soon = oral && mins <= 60 && mins > -120;
  return (
    <span className="flags">
      {urgent && <span className="flag t-warn" title="Urgent" aria-label="Urgent"><Icon name="bolt" size={12} /></span>}
      {oral && <span className={`flag ${soon ? 't-crit' : 't-accent'}`} title={`Brief oral : ${fmtOral(b)}`} aria-label={`Brief oral : ${fmtOral(b)}`}><Icon name="mic" size={12} /></span>}
      {b.oral_done_at && b.status !== 'brouillon' && <span className="flag t-good" title="Brief oral fait" aria-label="Brief oral fait"><Icon name="check" size={12} /></span>}
    </span>
  );
}

/** Une ligne par brief, toute la ligne aux couleurs de sa carte ; grisée une fois finie, l'urgence pas démarrée en grand et pétante. */
export function BriefRows({ list, showAuthor }) {
  const { people, clientName, open, data } = useApp();
  return list.map((b) => (
    <button key={b.id} type="button" className={`list-row crow s-${b.status === 'brouillon' ? 'draft' : cardState(b, data.settings.hours)}`} style={cardVars(b)} onClick={() => open(b.id)}>
      <span style={{ minWidth: 0 }}><b>{b.project_name}</b><span className="sub">{clientName(b.client_id)} · {dossierLabel(b)}{showAuthor ? ` · ${people(b.created_by)?.full_name || ''}` : ''}</span></span>
      <TypeTags types={b.types} kind={b.kind} />
      <Due date={b.deadline} done={isDone(b)} />
      <span className="row status-cell"><StatusPill status={b.status} /><StatusFlags b={b} /></span>
      {b.assignees.length ? <Avatars people={b.assignees.map(people)} /> : b.proposed?.length ? <span className="small faint" title="Proposé, en attente du trafic">{b.proposed.map((u) => people(u)?.full_name?.split(' ')[0]).join(', ')} ?</span> : <span className="faint">—</span>}
    </button>
  ));
}

export default function ComDashboard() {
  const { me, data, clientName, go } = useApp();
  const [filter, setFilter] = useState(null);
  const [q, setQ] = useState('');
  const [mode, setMode] = useState(() => localStorage.getItem('fz_com_mode') || 'cartes');
  const setM = (m) => { setMode(m); try { localStorage.setItem('fz_com_mode', m); } catch { /* sans importance */ } };
  const mine = data.briefs.filter((b) => b.created_by === me.id);
  const qs = searchText(q);
  let list = filter ? mine.filter((b) => b.status === filter) : mine.filter((b) => !isDone(b) || Date.now() - Date.parse(b.updated_at || b.created_at) < 30 * 864e5);
  if (qs) list = mine.filter((b) => searchText(`${b.project_name} ${clientName(b.client_id)} B-${b.number} ${b.dossier_ref || ''} ${(b.tags || []).join(' ')}`).includes(qs));
  list = [...list].sort((a, b) => ORDER[a.status] - ORDER[b.status] || (a.deadline || '9').localeCompare(b.deadline || '9'));
  const stats = [['brouillon', 'Brouillons', 'slate', 'edit'], ['envoye', 'Envoyés aux créas', 'blue', 'send'], ['en_cours', 'En création', 'coral', 'palette'], ['relecture', 'À valider', 'amber', 'check']];
  const toValidate = mine.filter((b) => b.status === 'relecture').length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Mes briefs</h1>
          <p className="sub">{toValidate ? `${toValidate} livraison${toValidate > 1 ? 's' : ''} à valider. ` : 'Rien à valider pour le moment. '}On prépare un nouveau brief ?</p>
        </div>
      </div>

      <UpcomingOrals briefs={mine} />

      <div className="stats">
        {stats.map(([k, label, color, icon]) => (
          <button key={k} type="button" className={`stat c-${color} ${k === 'relecture' && toValidate ? 'hot' : ''}`} aria-pressed={filter === k} onClick={() => setFilter(filter === k ? null : k)}>
            <span className="stat-ic"><Icon name={icon} size={16} /></span><b className="num"><NumberTicker value={mine.filter((b) => b.status === k).length} /></b><span>{label}</span>
          </button>
        ))}
      </div>

      <div className="spread">
        <h2>{filter ? 'Briefs filtrés' : 'Mes projets'}</h2>
        <span className="row">
          <span className="input-icon" style={{ width: 240 }}><span className="ic"><Icon name="search" size={14} /></span><input className="input sm" placeholder="Rechercher (projet, client, B-…)" aria-label="Rechercher un brief" value={q} onChange={(e) => setQ(e.target.value)} /></span>
          <FilterChips label="Affichage" value={mode} onChange={(v) => setM(v || 'cartes')} options={[['cartes', 'Cartes'], ['liste', 'Liste']]} />
        </span>
      </div>
      {mode === 'cartes' && (() => {
        const drafts = list.filter((b) => b.status === 'brouillon');
        return (
          <>
            {drafts.length > 0 && <div className="card"><div className="list"><div className="list-row list-head"><span>Brouillons</span><span>Demande</span><span>Deadline</span><span>Statut</span><span>Créa</span></div><BriefRows list={drafts} /></div></div>}
            <CardBoard list={list.filter((b) => b.status !== 'brouillon')} emptyText={filter || q ? 'Aucun brief ne correspond.' : 'Aucun projet en cours. On prépare un nouveau brief ?'} />
          </>
        );
      })()}
      {mode === 'liste' && <div className="card">
        <div className="spread" style={{ padding: '18px 22px 12px' }}>
          <h2>Liste</h2>
          {filter && <Btn kind="ghost" small onClick={() => setFilter(null)}>Tout afficher</Btn>}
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
        {!filter && !q && <p className="small faint" style={{ padding: '0 22px 16px' }}>Les projets terminés depuis plus de 30 jours sont rangés. Cherchez-les avec la recherche.</p>}
      </div>}
    </div>
  );
}
