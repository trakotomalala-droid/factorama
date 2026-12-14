import { Fragment, useEffect, useRef, useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { ding } from '../lib/browser.js';
import { BRIO_LABEL, BRIO_MOODS, EMOJIS, REACTIONS } from '../lib/constants.js';
import { fmtDate, fmtDateTime } from '../lib/utils.js';
import { BrioStill } from './Brio3D.jsx';
import { Avatar, Icon } from './ui.jsx';

export const gifSrc = (g) => (g?.startsWith('brio:') ? `./brio/brio-${g.slice(5)}.svg` : g?.startsWith('gif:') ? `/api/gifs/${g.slice(4)}` : null);
const onlyEmoji = (s) => /^(\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️|\s){1,12}$/u.test(s) && /\p{Extended_Pictographic}/u.test(s);

function RichText({ text, people }) {
  const names = people.map((p) => p.full_name.split(' ')[0]).filter(Boolean);
  if (!names.length) return text;
  const re = new RegExp(`(@(?:${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}))`, 'gi');
  return text.split(re).map((part, i) => (i % 2 === 1 ? <b key={i} className="mention">{part}</b> : <Fragment key={i}>{part}</Fragment>));
}

export function EmojiPicker({ onPick, onClose }) {
  const ref = useRef();
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    const c = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    window.addEventListener('keydown', k); setTimeout(() => window.addEventListener('mousedown', c));
    return () => { window.removeEventListener('keydown', k); window.removeEventListener('mousedown', c); };
  }, [onClose]);
  return (
    <div className="picker emoji-picker card" ref={ref} role="dialog" aria-label="Emoji">
      {Object.entries(EMOJIS).map(([group, list]) => (
        <div key={group}><p className="eyebrow">{group}</p>
          <div className="emoji-grid">{list.map((e) => <button key={e} type="button" onClick={() => onPick(e)} aria-label={e}>{e}</button>)}</div>
        </div>
      ))}
    </div>
  );
}

export function GifPicker({ onPick, onClose }) {
  const { data, me, run, toast } = useApp();
  const [tab, setTab] = useState('brio');
  const ref = useRef();
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    const c = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    window.addEventListener('keydown', k); setTimeout(() => window.addEventListener('mousedown', c));
    return () => { window.removeEventListener('keydown', k); window.removeEventListener('mousedown', c); };
  }, [onClose]);
  const upload = (files) => {
    const f = files[0]; if (!f) return;
    if (!/^image\/(gif|webp|png)$/.test(f.type)) { toast('Choisissez un fichier GIF, WebP ou PNG animé.'); return; }
    if (f.size > 12 * 1048576) { toast('GIF trop lourd (12 Mo maximum).'); return; }
    run(() => api.uploadGif(f), 'GIF ajouté à la bibliothèque de l’équipe').then((ok) => ok && setTab('equipe'));
  };
  return (
    <div className="picker gif-picker card" ref={ref} role="dialog" aria-label="GIF et autocollants">
      <div className="tabs" role="group">
        <button type="button" aria-pressed={tab === 'brio'} onClick={() => setTab('brio')}>Autocollants Brio</button>
        <button type="button" aria-pressed={tab === 'equipe'} onClick={() => setTab('equipe')}>GIF de l’équipe ({data.gifs.length})</button>
      </div>
      {tab === 'brio' ? (
        <div className="gif-grid">
          {BRIO_MOODS.map((m) => (
            <button key={m} type="button" onClick={() => onPick(`brio:${m}`)} title={BRIO_LABEL[m]}><BrioStill mood={m} width="72" height="66" alt={BRIO_LABEL[m]} /><span>{BRIO_LABEL[m]}</span></button>
          ))}
        </div>
      ) : (
        <>
          <div className="gif-grid">
            {data.gifs.map((g) => (
              <span key={g.id} className="gif-cell">
                <button type="button" onClick={() => onPick(`gif:${g.id}`)} title={g.name}><img src={`/api/gifs/${g.id}`} alt={g.name} loading="lazy" /><span>{g.name}</span></button>
                {(g.uploaded_by === me.id || me.role === 'admin') && <button type="button" className="x" aria-label={`Supprimer ${g.name}`} onClick={() => run(() => api.deleteGif(g.id), 'GIF supprimé')}><Icon name="x" size={12} /></button>}
              </span>
            ))}
            {!data.gifs.length && <p className="small muted" style={{ gridColumn: '1/-1' }}>La bibliothèque est vide. Ajoutez vos GIF préférés : ils restent sur le serveur du bureau.</p>}
          </div>
          <label className="drop" style={{ padding: '8px 12px' }}><Icon name="upload" size={15} /> Ajouter un GIF à la bibliothèque
            <input type="file" accept="image/gif,image/webp,image/png" onChange={(e) => { upload([...e.target.files]); e.target.value = ''; }} />
          </label>
        </>
      )}
    </div>
  );
}

/** Zone de saisie : texte, emoji, GIF, mentions @Prénom. Entrée envoie, Maj+Entrée va à la ligne. */
export function Composer({ channel, placeholder = 'Écrire un message…', onSent }) {
  const { data, me, run, prefs } = useApp();
  const [text, setText] = useState('');
  const [picker, setPicker] = useState(null);
  const [busy, setBusy] = useState(false);
  const ta = useRef();
  const word = text.slice(0, ta.current?.selectionStart ?? text.length).split(/\s/).pop();
  const suggest = word.startsWith('@') ? data.users.filter((u) => u.active && u.id !== me.id && u.full_name.toLowerCase().startsWith(word.slice(1).toLowerCase())).slice(0, 5) : [];

  async function send(gif = null) {
    const body = text.trim();
    if ((!body && !gif) || busy) return;
    setBusy(true);
    const ok = await run(() => api.postMessage(channel, gif ? '' : body, gif));
    setBusy(false);
    if (ok) { if (prefs.sounds !== false) ding('send'); if (!gif) setText(''); setPicker(null); onSent?.(); ta.current?.focus(); }
  }
  const insert = (s) => { setText((t) => t + s); ta.current?.focus(); };
  const mention = (u) => {
    const first = u.full_name.split(' ')[0];
    const pos = ta.current?.selectionStart ?? text.length;
    const before = text.slice(0, pos).replace(/@\S*$/, `@${first} `);
    setText(before + text.slice(pos)); ta.current?.focus();
  };

  return (
    <div className="composer">
      {suggest.length > 0 && (
        <div className="suggest">{suggest.map((u) => <button key={u.id} type="button" onClick={() => mention(u)}><Avatar person={u} small /> {u.full_name}</button>)}</div>
      )}
      {picker === 'emoji' && <EmojiPicker onPick={(e) => insert(e)} onClose={() => setPicker(null)} />}
      {picker === 'gif' && <GifPicker onPick={(g) => send(g)} onClose={() => setPicker(null)} />}
      <textarea ref={ta} className="input" rows={1} aria-label="Votre message" value={text} placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            if (suggest.length && word.length > 1) mention(suggest[0]); else send();
          }
        }} />
      <button type="button" className="icon-btn" aria-label="Emoji" title="Emoji" onClick={() => setPicker(picker === 'emoji' ? null : 'emoji')}><Icon name="smile" size={18} /></button>
      <button type="button" className="icon-btn gif-btn" aria-label="GIF et autocollants" title="GIF et autocollants" onClick={() => setPicker(picker === 'gif' ? null : 'gif')}>GIF</button>
      <button type="button" className="icon-btn dark" aria-label="Envoyer" title="Envoyer (Entrée)" disabled={!text.trim() || busy} onClick={() => send()}><Icon name="send" size={16} /></button>
    </div>
  );
}

/** Liste des messages d'un canal, avec réactions emoji. */
export function MessageList({ messages, compact }) {
  const { me, people, data, run } = useApp();
  const [reacting, setReacting] = useState(null);
  const end = useRef();
  const count = useRef(0);
  useEffect(() => {
    const last = messages.at(-1);
    const first = count.current === 0;
    if (messages.length !== count.current) {
      if (!compact) { const box = end.current?.closest('.chat-scroll'); if (box) box.scrollTop = box.scrollHeight; }
      else if (!first && last?.author_id === me.id) end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    count.current = messages.length;
  }, [messages, me.id, compact]);

  let lastDay = '';
  return (
    <div className={`thread ${compact ? '' : 'chat-thread'}`}>
      {messages.map((m, i) => {
        const day = m.created_at.slice(0, 10);
        const sep = !compact && day !== lastDay ? <div className="day-sep" key={`d${day}`}><span>{fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}</span></div> : null;
        lastDay = day;
        if (m.kind === 'system') return <Fragment key={m.id}>{sep}<div className="msg sys"><div className="bubble">{m.body} · {fmtDateTime(m.created_at)}</div></div></Fragment>;
        const prev = messages[i - 1];
        const grouped = prev && prev.author_id === m.author_id && prev.kind !== 'system' && Date.parse(m.created_at) - Date.parse(prev.created_at) < 5 * 60000 && !sep;
        const author = people(m.author_id);
        const mine = m.author_id === me.id;
        const groups = Object.entries((m.reactions || []).reduce((a, r) => { (a[r.e] = a[r.e] || []).push(r.u); return a; }, {}));
        const big = !m.gif && onlyEmoji(m.body);
        return (
          <Fragment key={m.id}>
            {sep}
            <div className={`msg ${mine ? 'mine' : ''} ${grouped ? 'grouped' : ''}`}>
              {grouped ? <span className="avatar-space" /> : <Avatar person={author} small />}
              <div className="msg-col">
                {!grouped && <div className="meta">{author?.full_name || 'Ancien compte'} · {fmtDateTime(m.created_at)}</div>}
                <div className={`bubble ${m.gif ? 'has-gif' : ''} ${big ? 'big-emoji' : ''}`}>
                  {m.gif?.startsWith('brio:') ? <BrioStill className="gif" mood={m.gif.slice(5)} width="160" height="146" alt="Brio" /> : m.gif ? <img className="gif" src={gifSrc(m.gif)} alt="GIF" loading="lazy" /> : <RichText text={m.body} people={data.users} />}
                </div>
                {groups.length > 0 && (
                  <div className="reacts">
                    {groups.map(([e, us]) => (
                      <button key={e} type="button" className={us.includes(me.id) ? 'on' : ''} title={us.map((u) => people(u)?.full_name).join(', ')} onClick={() => run(() => api.react(m.id, e))}>{e} <span className="num">{us.length}</span></button>
                    ))}
                  </div>
                )}
              </div>
              <div className="msg-tools">
                <button type="button" className="icon-btn" aria-label="Réagir" title="Réagir" onClick={() => setReacting(reacting === m.id ? null : m.id)}><Icon name="smile" size={14} /></button>
                {reacting === m.id && (
                  <div className="quick-react card">{REACTIONS.map((e) => <button key={e} type="button" onClick={() => { setReacting(null); run(() => api.react(m.id, e)); }}>{e}</button>)}</div>
                )}
              </div>
            </div>
          </Fragment>
        );
      })}
      {!messages.length && <p className="small faint">Aucun message pour l’instant.</p>}
      <span ref={end} />
    </div>
  );
}
