import { useEffect } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { fmtDateTime } from '../lib/utils.js';
import { Icon } from './ui.jsx';

const ICON = { oral: 'mic', oral_ack: 'mic', new_brief: 'plus', delivered: 'folder', validated: 'check', retouche: 'chat', message: 'chat', started: 'board' };

export default function Notifications({ onClose }) {
  const { data, open, reload } = useApp();
  const list = data.notifications;

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const markAll = async () => { await api.markRead(list.filter((n) => !n.read).map((n) => n.id)); reload(); };
  const click = async (n) => { if (!n.read) await api.markRead([n.id]); reload(); if (n.brief_id) open(n.brief_id); };

  return (
    <>
      <div className="scrim" style={{ background: 'transparent', backdropFilter: 'none' }} onClick={onClose} />
      <div className="card notif-panel" role="dialog" aria-label="Notifications">
        <div className="spread" style={{ padding: '6px 10px 10px' }}>
          <h2>Notifications</h2>
          {list.some((n) => !n.read) && <button type="button" className="btn ghost sm" onClick={markAll}>Tout marquer lu</button>}
        </div>
        {list.length === 0 && <p className="empty">Rien de neuf pour l’instant.</p>}
        {list.map((n) => (
          <button key={n.id} type="button" className={`notif ${n.read ? '' : 'unread'}`} onClick={() => click(n)}>
            <span className="ico"><Icon name={ICON[n.kind] || 'bell'} size={16} /></span>
            <span><p style={{ fontWeight: n.read ? 400 : 500 }}>{n.body}</p><time>{fmtDateTime(n.created_at)}</time></span>
          </button>
        ))}
      </div>
    </>
  );
}
