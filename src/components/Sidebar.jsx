import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { ROLE_LABEL } from '../lib/constants.js';
import { Avatar, Icon } from './ui.jsx';

export function Brand() {
  return (
    <div className="brand">
      <div className="brand-mark"><img src="./facto-logo.png" alt="Facto" /></div>
      <div className="brand-name">FACTORAMA<small>Briefs · Facto</small></div>
    </div>
  );
}

export default function Sidebar({ view }) {
  const { me, data, go, signOut, toggleNotifs } = useApp();
  const isCrea = me.role === 'crea';
  const mine = data.briefs.filter((b) => (isCrea ? b.assignees.includes(me.id) : b.created_by === me.id));
  const unread = data.notifications.filter((n) => !n.read).length;

  const items = isCrea
    ? [
      ['board', 'Mon tableau', 'board', mine.filter((b) => b.status === 'envoye').length],
      ['folders', 'Mes dossiers projet', 'folder', mine.filter((b) => b.folder_name).length],
    ]
    : [
      ['dash', 'Mes briefs', 'home', mine.filter((b) => b.status === 'relecture').length],
      ['new', 'Nouveau brief', 'plus'],
      ['clients', 'Clients', 'users', data.clients.length],
    ];

  return (
    <aside className="side">
      <div className="spread" style={{ flexWrap: 'nowrap' }}>
        <Brand />
        <button type="button" className="icon-btn" onClick={toggleNotifs} aria-label={`Notifications (${unread} non lues)`}>
          <Icon name="bell" size={17} />
          {unread > 0 && <span className="dot num">{unread}</span>}
        </button>
      </div>
      <nav className="nav" aria-label="Navigation">
        {items.map(([v, label, icon, count]) => (
          <button key={v} type="button" onClick={() => go(v)} aria-current={view === v ? 'page' : undefined}>
            <Icon name={icon} /> <span>{label}</span>
            {count ? <span className="count num">{count}</span> : null}
          </button>
        ))}
      </nav>
      <div className="side-foot">
        {api.mode === 'demo' && (
          <div className="demo-flag">
            Mode démo : les données restent dans ce navigateur.{' '}
            <button type="button" className="btn ghost sm" style={{ padding: 0, color: 'inherit', textDecoration: 'underline' }} onClick={() => { api.reset(); signOut(); }}>Réinitialiser</button>
          </div>
        )}
        <div className="me">
          <Avatar person={me} />
          <div style={{ minWidth: 0 }}><b>{me.full_name}</b><span>{ROLE_LABEL[me.role]}</span></div>
          <button type="button" className="icon-btn" style={{ marginLeft: 'auto', width: 32, height: 32 }} onClick={signOut} aria-label="Se déconnecter" title={api.mode === 'demo' ? 'Changer de personne' : 'Se déconnecter'}>
            <Icon name="logout" size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}
