import { useState } from 'react';
import { useApp } from '../App.jsx';
import { download } from '../lib/browser.js';
import { STATUS, STATUS_ORDER, TYPES } from '../lib/constants.js';
import { daysUntil, searchText, toCSV } from '../lib/utils.js';
import { BriefRows } from './ComDashboard.jsx';
import { Btn, Empty, Icon } from '../components/ui.jsx';

export default function AllBriefs({ seed }) {
  const { data, clientName, people, go } = useApp();
  const [f, setF] = useState({ q: '', status: seed?.status || '', com: '', crea: '', client: '', type: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const qs = searchText(f.q);
  const list = data.briefs.filter((b) => {
    if (f.status === 'actifs' && !['envoye', 'en_cours', 'relecture'].includes(b.status)) return false;
    if (f.status === 'retard' && !(['envoye', 'en_cours', 'relecture'].includes(b.status) && b.deadline && daysUntil(b.deadline) < 0)) return false;
    if (f.status && !['actifs', 'retard'].includes(f.status) && b.status !== f.status) return false;
    if (f.com && b.created_by !== f.com) return false;
    if (f.crea && !b.assignees.includes(f.crea)) return false;
    if (f.client && b.client_id !== f.client) return false;
    if (f.type && !b.types.includes(f.type)) return false;
    return !qs || searchText(`${b.project_name} ${clientName(b.client_id)} B-${b.number} ${(b.tags || []).join(' ')}`).includes(qs);
  }).sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || (a.deadline || '9').localeCompare(b.deadline || '9'));

  const exportCsv = () => download('FACTORAMA_briefs.csv', toCSV([
    ['Référence', 'Projet', 'Client', 'Types', 'Statut', 'Commercial(e)', 'Créas', 'Créé le', 'Deadline', 'Validé le', 'Version', 'Priorité'],
    ...list.map((b) => [`B-${b.number}`, b.project_name, clientName(b.client_id), b.types.map((t) => TYPES[t]?.short).join(', '), STATUS[b.status]?.com, people(b.created_by)?.full_name,
      b.assignees.map((a) => people(a)?.full_name).join(', '), b.created_at.slice(0, 10), b.deadline || '', b.validated_at?.slice(0, 10) || '', b.version, b.priority]),
  ]));

  return (
    <div className="page">
      <div className="page-head">
        <div><p className="eyebrow">Contrôle</p><h1>Tous les briefs</h1><p className="sub">Ouvrez un brief pour le modifier, changer son statut, ses créas ou le supprimer.</p></div>
        <span className="row"><Btn onClick={exportCsv}><Icon name="download" size={15} /> CSV</Btn><Btn kind="dark" arrow onClick={() => go('new')}>Nouveau brief</Btn></span>
      </div>
      <div className="card card-pad filters">
        <span className="input-icon"><span className="ic"><Icon name="search" size={14} /></span><input className="input sm" placeholder="Rechercher" aria-label="Rechercher" value={f.q} onChange={set('q')} /></span>
        <select className="input sm" aria-label="Statut" value={f.status} onChange={set('status')}><option value="">Tous les statuts</option><option value="actifs">Actifs</option><option value="retard">En retard</option>{STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS[s].com}</option>)}</select>
        <select className="input sm" aria-label="Commercial" value={f.com} onChange={set('com')}><option value="">Tous les commerciaux</option>{data.users.filter((u) => u.role !== 'crea').map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select>
        <select className="input sm" aria-label="Créa" value={f.crea} onChange={set('crea')}><option value="">Tous les créas</option>{data.users.filter((u) => u.role !== 'commercial').map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select>
        <select className="input sm" aria-label="Client" value={f.client} onChange={set('client')}><option value="">Tous les clients</option>{data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select className="input sm" aria-label="Type" value={f.type} onChange={set('type')}><option value="">Tous les types</option>{Object.entries(TYPES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</select>
        {Object.values(f).some(Boolean) && <Btn small kind="ghost" onClick={() => setF({ q: '', status: '', com: '', crea: '', client: '', type: '' })}>Effacer</Btn>}
      </div>
      <div className="card">
        <div className="list">
          <div className="list-row list-head"><span>Projet · {list.length} brief{list.length > 1 ? 's' : ''}</span><span>Demande</span><span>Deadline</span><span>Statut</span><span>Créa</span></div>
          <BriefRows list={list} showAuthor />
          {!list.length && <Empty mood="attente"><p>Aucun brief ne correspond à ces filtres.</p></Empty>}
        </div>
      </div>
    </div>
  );
}
