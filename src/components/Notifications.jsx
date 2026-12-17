import { useEffect } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { fmtDateTime } from '../lib/utils.js';
import { Icon } from './ui.jsx';
import { play } from './Pong.jsx';

export const ICON = { oral: 'mic', oral_ack: 'mic', new_brief: 'plus', delivered: 'folder', validated: 'check', retouche: 'edit', message: 'chat', dm: 'chat', mention: 'chat', started: 'board', updated: 'edit', report: 'clock', leave: 'calendar', admin: 'settings', santa: 'gift', birthday: 'cake', badge: 'medal', task: 'check', task_done: 'check', finished: 'finish', pong: 'play', dispatch: 'compass', dispatch_ok: 'check', loop: 'team', task_new: 'plus', task_delivered: 'folder', modif: 'edit', overtime: 'clock', tournage: 'video', post: 'megaphone' };

/** Un clic sur une notification : on la marque lue et on va directement au bon écran. */
export function openNotif(n, { data, go, open, reload }) {
  if (!n.read) api.markNotifsRead([n.id]).then(reload).catch(() => {});
  if (n.link === 'time') go('time', { tab: 'rapport' });
  else if (n.link === 'team') go('team');
  else if (n.link === 'home') go('home');
  else if (n.link?.startsWith('pong:')) play({ mode: 'join', id: n.link.slice(5) });
  else if (n.link === 'chat') go('chat', { channel: 'general' });
  else if (n.link && (n.link.startsWith('dm:') || ['general', 'crea', 'commerciaux'].includes(n.link))) go('chat', { channel: n.link });
  else if (n.brief_id && data.briefs.some((b) => b.id === n.brief_id)) open(n.brief_id);
}

export default function Notifications({ onClose }) {
  const { data, open, go, reload } = useApp();
  const list = data.notifications;

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const markAll = async () => { await api.markAllNotifsRead(); reload(); };
  const click = (n) => { openNotif(n, { data, go, open, reload }); onClose(); };

  return (
    <>
      <div className="scrim" role="presentation" style={{ background: 'transparent', backdropFilter: 'none' }} onClick={onClose} />
      <div className="card notif-panel" role="dialog" aria-label="Notifications">
        <div className="spread" style={{ padding: '6px 10px 10px' }}>
          <h2>Notifications</h2>
          {list.some((n) => !n.read) && <button type="button" className="btn ghost sm" onClick={markAll}>Tout marquer lu</button>}
        </div>
        {list.length === 0 && <p className="empty">Rien de neuf pour l’instant.</p>}
        {list.map((n) => (
          <button key={n.id} type="button" className={`notif ${n.read ? '' : 'unread'} ${n.kind === 'oral' && !n.read ? 'urgent' : ''}`} onClick={() => click(n)}>
            <span className="ico"><Icon name={ICON[n.kind] || 'bell'} size={16} /></span>
            <span><p style={{ fontWeight: n.read ? 400 : 500 }}>{n.body}</p><time>{fmtDateTime(n.created_at)}</time></span>
          </button>
        ))}
      </div>
    </>
  );
}
