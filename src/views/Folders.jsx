import { useState } from 'react';
import { useApp } from '../App.jsx';
import { FOLDERS } from '../lib/constants.js';
import { searchText } from '../lib/utils.js';
import { Empty, Icon, StatusPill } from '../components/ui.jsx';

export default function Folders() {
  const { me, data, open, clientName } = useApp();
  const [q, setQ] = useState('');
  const qs = searchText(q);
  const list = data.briefs.filter((b) => b.assignees.includes(me.id) && b.folder_name && (!qs || searchText(`${b.folder_name} ${b.project_name} ${clientName(b.client_id)}`).includes(qs)));

  return (
    <div className="page">
      <div className="page-head">
        <div><p className="eyebrow">Rangement</p><h1>Mes dossiers projet</h1><p className="sub">Sur le serveur du bureau, toujours la même structure : JPEG, MONTAGE, SOURCE.</p></div>
        <span className="input-icon" style={{ width: 260 }}><span className="ic"><Icon name="search" size={14} /></span><input className="input" placeholder="Rechercher un dossier" aria-label="Rechercher un dossier" value={q} onChange={(e) => setQ(e.target.value)} /></span>
      </div>
      <div className="card">
        <div className="list">
          {list.map((b) => (
            <button key={b.id} type="button" className="list-row" style={{ gridTemplateColumns: 'minmax(0,2.4fr) repeat(3, minmax(0,.8fr)) minmax(0,1fr)' }} onClick={() => open(b.id)}>
              <span style={{ minWidth: 0 }}><b className="mono" style={{ fontWeight: 600, overflowWrap: 'anywhere' }}><Icon name="folder" size={14} /> {b.folder_name}/</b><span className="sub">{b.project_name} · B-{b.number}</span></span>
              {FOLDERS.map((f) => {
                const n = b.files.filter((x) => x.folder === f.key).length;
                return <span key={f.key} className="small"><b style={{ fontWeight: 500, display: 'inline' }}>{f.name}</b> <span className="faint num">{n}</span></span>;
              })}
              <StatusPill status={b.status} role="crea" />
            </button>
          ))}
          {!list.length && <Empty mood="attente"><p>{q ? 'Aucun dossier trouvé.' : 'Aucun dossier pour l’instant. Démarrez un brief pour créer le premier.'}</p></Empty>}
        </div>
      </div>
    </div>
  );
}
