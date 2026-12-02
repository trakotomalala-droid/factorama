import { useEffect, useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { CHANNELS, PRESENCE } from '../lib/constants.js';
import { unreadCounts } from '../lib/chat.js';
import { dmChannel, leaveToday } from '../lib/utils.js';
import { Composer, MessageList } from '../components/Messages.jsx';
import { Avatar, Icon } from '../components/ui.jsx';

export default function Chat({ seed }) {
  const { me, data, people, reload } = useApp();
  const [channel, setChannel] = useState(seed?.channel || 'general');
  // Ouvert depuis Brio ou une notification alors qu'on est déjà dans le chat : on change de canal.
  useEffect(() => { if (seed?.channel) setChannel(seed.channel); }, [seed]);
  const counts = unreadCounts(data, me);
  const messages = data.messages.filter((m) => m.channel === channel);
  const others = data.users.filter((u) => u.active && u.id !== me.id);
  const lastOf = (ch) => data.messages.filter((m) => m.channel === ch).at(-1)?.created_at || '';
  const dms = [...others].sort((a, b) => lastOf(dmChannel(me.id, b.id)).localeCompare(lastOf(dmChannel(me.id, a.id))) || a.full_name.localeCompare(b.full_name));
  const dmWith = channel.startsWith('dm:') ? people(channel.split(':').slice(1).find((x) => x !== me.id)) : null;
  const info = CHANNELS.find((c) => c.id === channel);

  // Lu : dès que j'ouvre le canal, et quand un message arrive pendant que je le regarde.
  useEffect(() => {
    if (counts[channel]) api.markChannelRead(channel).then(reload).catch(() => {});
  }, [channel, counts[channel]]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="page chat-page">
      <div className="page-head">
        <div><p className="eyebrow">Messages</p><h1>Le chat de l’équipe</h1><p className="sub">Emoji, GIF, @mentions. Tout reste sur le serveur du bureau.</p></div>
      </div>
      <div className="chat">
        <aside className="card chat-side">
          <p className="eyebrow">Canaux</p>
          {CHANNELS.map((c) => (
            <button key={c.id} type="button" className="ch" aria-current={channel === c.id ? 'true' : undefined} onClick={() => setChannel(c.id)}>
              <Icon name="hash" size={15} /> <span>{c.name}</span>{counts[c.id] ? <span className="count num hot">{counts[c.id]}</span> : null}
            </button>
          ))}
          <p className="eyebrow" style={{ marginTop: 12 }}>Messages privés</p>
          {dms.map((u) => {
            const ch = dmChannel(me.id, u.id);
            const leave = leaveToday(data.leaves, u.id);
            return (
              <button key={u.id} type="button" className="ch" aria-current={channel === ch ? 'true' : undefined} onClick={() => setChannel(ch)}>
                <Avatar person={u} small presence={leave ? 'conge' : u.presence} /> <span>{u.full_name}</span>{counts[ch] ? <span className="count num hot">{counts[ch]}</span> : null}
              </button>
            );
          })}
        </aside>
        <section className="card chat-main">
          <div className="chat-head">
            {dmWith ? <><Avatar person={dmWith} presence={dmWith.presence} /><div><b>{dmWith.full_name}</b><span className="small muted"> · {PRESENCE[dmWith.presence]?.label}{dmWith.presence_note ? ` · ${dmWith.presence_note}` : ''}</span></div></>
              : <><span className="hash"><Icon name="hash" size={18} /></span><div><b>{info?.name}</b><span className="small muted"> · {info?.hint}</span></div></>}
          </div>
          <div className="chat-scroll"><MessageList messages={messages} /></div>
          <Composer key={channel} channel={channel} placeholder={dmWith ? `Message à ${dmWith.full_name.split(' ')[0]}…` : `Message dans #${info?.name}…`} />
        </section>
      </div>
    </div>
  );
}
