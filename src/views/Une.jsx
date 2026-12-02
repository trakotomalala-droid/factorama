import { useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { BADGE_IDEAS, POST_KIND } from '../lib/constants.js';
import { fmtBirth, fmtDate, fmtDateTime } from '../lib/utils.js';
import { Avatar, Btn, DropZone, Empty, Field, Icon, Modal } from '../components/ui.jsx';
import { BadgeRow, Nudges, mdToday } from '../components/Social.jsx';

const REACTIONS = ['🎉', '❤️', '😂', '👏', '🔥'];
const firstName = (n) => (n || '').split(' ')[0];

function PostForm({ onClose }) {
  const { me, run, celebrate } = useApp();
  const [f, setF] = useState({ kind: 'news', title: '', body: '', url: '', event_date: '', pinned: false });
  const [img, setImg] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const kinds = Object.entries(POST_KIND).filter(([k]) => k !== 'santa');
  const save = async () => {
    setBusy(true);
    const r = await run(async () => { const p = await api.createPost(f); if (img) await api.uploadPostImage(p.id, img); return p; }, 'Publié à la une');
    setBusy(false);
    if (r) { celebrate('C’est à la une ! Toute l’agence va le voir.', 'succes'); onClose(); }
  };
  return (
    <Modal title="Publier à la une" onClose={onClose} wide>
      <div className="chips">{kinds.map(([k, x]) => <button key={k} type="button" className="chip" aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k })}><Icon name={x.icon} size={13} /> {x.label}</button>)}</div>
      <div className="fields">
        <Field label="Titre" required full htmlFor="p-t"><input id="p-t" className="input" autoFocus value={f.title} onChange={set('title')} placeholder={f.kind === 'pub' ? 'Ex. La pub IKEA qui nous a fait rire' : f.kind === 'event' ? 'Ex. Afterwork vendredi 18 h' : 'Ex. On a gagné le budget Tsena 2027 !'} /></Field>
        <Field label="Texte" full htmlFor="p-b"><textarea id="p-b" className="input" value={f.body} onChange={set('body')} placeholder="Quelques mots pour l’équipe" /></Field>
        <Field label={f.kind === 'pub' ? 'Lien de la pub (Creapills, YouTube…)' : 'Lien (facultatif)'} htmlFor="p-u" hint="Collez l’adresse : elle s’ouvrira dans le navigateur."><input id="p-u" className="input" value={f.url} onChange={set('url')} placeholder="https://…" /></Field>
        {f.kind === 'event' && <Field label="Date de l’événement" htmlFor="p-d"><input id="p-d" type="date" className="input" value={f.event_date} onChange={set('event_date')} /></Field>}
      </div>
      <DropZone label={img ? `Image : ${img.name}` : 'Ajouter une image (capture de la pub, affiche…)'} accept="image/*" onFiles={(fs) => setImg(fs[0] || null)} />
      {me.role === 'admin' && <label className="toggle"><input type="checkbox" checked={f.pinned} onChange={(e) => setF({ ...f, pinned: e.target.checked })} /> Épingler en haut (reste visible jusqu’à ce qu’on le retire)</label>}
      <div className="row"><Btn kind="dark" disabled={!f.title.trim() || busy} onClick={save}>{busy ? 'Publication…' : 'Publier'}</Btn><Btn kind="ghost" onClick={onClose}>Annuler</Btn></div>
    </Modal>
  );
}

function PostCard({ p, hero }) {
  const { me, people, run } = useApp();
  const author = people(p.created_by);
  const mine = p.created_by === me.id || me.role === 'admin';
  const k = POST_KIND[p.kind] || POST_KIND.news;
  const domain = p.url ? p.url.replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0] : '';
  // La pub du jour s'affiche toujours en grand visuel : l'image jointe, ou une affiche aux couleurs de Facto.
  const visual = p.image_path
    ? <><img src={api.imageUrl(p.image_path)} alt="" />{p.kind === 'pub' && p.url && <span className="play" aria-hidden="true"><Icon name="play" size={26} /></span>}</>
    : p.kind === 'pub'
      ? <span className="pub-poster"><span className="play" aria-hidden="true"><Icon name="play" size={30} /></span><b>{p.title}</b>{(p.source || domain) && <span className="src">{p.source || domain}</span>}</span>
      : null;
  return (
    <article className={`card post k-${p.kind} ${p.pinned ? 'pinned' : ''} ${hero ? 'hero' : ''}`}>
      {hero && <span className="hero-tag"><Icon name="video" size={13} /> {p.auto ? 'L’actu créa du jour' : 'La pub du jour'}</span>}
      {visual && (p.url ? <a href={p.url} target="_blank" rel="noreferrer noopener" className="post-img" aria-label={`Regarder : ${p.title}`}>{visual}</a> : <div className="post-img">{visual}</div>)}
      <div className="post-body">
        <div className="spread">
          <span className="row" style={{ gap: 6 }}><span className={`pill post-kind k-${p.kind}`}><Icon name={k.icon} size={12} /> {k.label}</span>{p.pinned && <span className="pill t-neutral"><Icon name="pin" size={11} /> épinglé</span>}</span>
          {mine && (
            <span className="row" style={{ gap: 2 }}>
              {me.role === 'admin' && p.kind !== 'santa' && <button type="button" className="icon-btn sm" aria-label={p.pinned ? 'Désépingler' : 'Épingler'} title={p.pinned ? 'Désépingler' : 'Épingler'} onClick={() => run(() => api.updatePost(p.id, { pinned: !p.pinned }), p.pinned ? 'Désépinglé' : 'Épinglé')}><Icon name="pin" size={13} /></button>}
              {p.kind !== 'santa' && <button type="button" className="icon-btn sm" aria-label="Retirer la publication" title="Retirer" onClick={() => run(() => api.deletePost(p.id), 'Publication retirée')}><Icon name="trash" size={13} /></button>}
            </span>
          )}
        </div>
        {!(p.kind === 'pub' && !p.image_path) && <h3>{p.title}</h3>}
        {p.event_date && <p className="small"><Icon name="calendar" size={13} /> {fmtDate(p.event_date, { weekday: 'long', day: 'numeric', month: 'long' })}</p>}
        {p.body && <p className="small" style={{ whiteSpace: 'pre-wrap' }}>{p.body}</p>}
        {p.url && (p.auto
          ? <a className="btn dark more-btn" href={p.url} target="_blank" rel="noreferrer noopener">En savoir plus sur {p.source || domain} <Icon name="arrow" size={14} /></a>
          : p.kind === 'pub'
          ? <a className="btn dark" href={p.url} target="_blank" rel="noreferrer noopener"><Icon name="play" size={14} /> Regarder la pub{domain ? ` sur ${domain}` : ''}</a>
          : <a className="btn sm" href={p.url} target="_blank" rel="noreferrer noopener"><Icon name="link" size={13} /> Ouvrir {domain || 'le lien'}</a>)}
        <div className="spread">
          <span className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
            {REACTIONS.map((e) => {
              const who = p.reactions.filter((r) => r.e === e);
              const on = who.some((r) => r.u === me.id);
              return <button key={e} type="button" className={`react ${on ? 'on' : ''} ${who.length ? '' : 'empty'}`} aria-pressed={on} title={who.map((r) => firstName(people(r.u)?.full_name)).join(', ')} onClick={() => run(() => api.reactPost(p.id, e))}>{e}{who.length > 0 && <span>{who.length}</span>}</button>;
            })}
          </span>
          <span className="small faint row" style={{ gap: 6 }}>{author ? <><Avatar person={author} small />{firstName(author.full_name)}</> : p.auto ? <><Icon name="globe" size={13} />{p.source || domain}, automatiquement</> : null} · {fmtDateTime(p.created_at)}</span>
        </div>
      </div>
    </article>
  );
}

function Santa() {
  const { me, data, people, run, celebrate } = useApp();
  const s = data.santa;
  const [reveal, setReveal] = useState(false);
  const [form, setForm] = useState(null);
  const active = data.users.filter((u) => u.active);
  if (!s && me.role !== 'admin') return null;
  return (
    <div className="card card-pad stack santa-card" style={{ gap: 10 }}>
      <div className="spread"><h2 className="row" style={{ gap: 8 }}><Icon name="gift" /> Secret Santa</h2>{s && <span className="small muted">{s.year}</span>}</div>
      {s ? (
        <>
          <p className="small muted">{s.count} participants{s.budget ? ` · budget ${s.budget}` : ''}{s.date ? ` · échange le ${fmtDate(s.date, { weekday: 'long', day: 'numeric', month: 'long' })}` : ''}</p>
          {s.participant ? (
            reveal
              ? <div className="santa-reveal"><span className="small muted">Vous offrez un cadeau à</span><span className="row" style={{ gap: 8 }}><Avatar person={people(s.receiver)} /><b>{people(s.receiver)?.full_name}</b></span><span className="small faint">Chut ! Personne d’autre ne le sait.</span><Btn small kind="ghost" onClick={() => setReveal(false)}>Cacher</Btn></div>
              : <Btn kind="dark" onClick={() => { setReveal(true); celebrate('Chut… c’est notre secret !', 'succes'); }}><Icon name="gift" size={15} /> Révéler ma mission secrète</Btn>
          ) : <p className="small">Vous ne participez pas à ce tirage.</p>}
          {me.role === 'admin' && <Btn small kind="ghost" style={{ alignSelf: 'flex-start' }} onClick={() => run(() => api.santaCancel(), 'Tirage annulé')}>Annuler le tirage</Btn>}
        </>
      ) : (
        <>
          <p className="small muted">Lancez le tirage au sort : chacun reçoit en secret le nom de la personne à gâter. Personne ne se tire lui-même.</p>
          {!form && <Btn kind="dark" style={{ alignSelf: 'flex-start' }} onClick={() => setForm({ ids: active.map((u) => u.id), budget: '', date: '' })}>Organiser le Secret Santa</Btn>}
        </>
      )}
      {form && (
        <div className="stack" style={{ gap: 10 }}>
          <b className="small">Qui participe ? ({form.ids.length})</b>
          <div className="chips">{active.map((u) => <button key={u.id} type="button" className="chip" aria-pressed={form.ids.includes(u.id)} onClick={() => setForm({ ...form, ids: form.ids.includes(u.id) ? form.ids.filter((x) => x !== u.id) : [...form.ids, u.id] })}>{u.full_name}</button>)}</div>
          <div className="fields">
            <Field label="Budget" htmlFor="ss-b"><input id="ss-b" className="input" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} placeholder="Ex. 20 000 Ar" /></Field>
            <Field label="Jour de l’échange" htmlFor="ss-d"><input id="ss-d" type="date" className="input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          </div>
          <div className="row"><Btn kind="dark" disabled={form.ids.length < 3} onClick={() => run(() => api.santaDraw({ participants: form.ids, budget: form.budget, date: form.date }), 'Tirage fait ! Chacun a reçu sa mission.').then((ok) => { if (ok) { setForm(null); celebrate('Ho ho ho ! Le tirage est fait.', 'succes', true); } })}>Tirer au sort</Btn><Btn kind="ghost" onClick={() => setForm(null)}>Annuler</Btn></div>
          {form.ids.length < 3 && <p className="small warn-text">Il faut au moins 3 participants.</p>}
        </div>
      )}
    </div>
  );
}

function Badges() {
  const { me, data, people, run } = useApp();
  const [form, setForm] = useState(null);
  const list = data.badges || [];
  const byUser = [...new Set(list.map((b) => b.user_id))];
  const month = new Date().toLocaleDateString('fr-FR', { month: 'long' });
  return (
    <div className="card card-pad stack" style={{ gap: 10 }}>
      <div className="spread"><h2 className="row" style={{ gap: 8 }}><Icon name="medal" /> Badges de {month}</h2>{me.role === 'admin' && !form && <Btn small onClick={() => setForm({ user_id: '', emoji: '🦄', label: 'Licorne créative' })}><Icon name="plus" size={13} /> Décerner</Btn>}</div>
      <p className="small muted">Valables tout le mois, ils brillent sous la photo de profil. Certains se gagnent tout seuls avec le travail du mois dernier.</p>
      {!byUser.length && <p className="small faint">Aucun badge pour l’instant ce mois-ci.</p>}
      {byUser.map((u) => (
        <div key={u} className="badge-line">
          <Avatar person={people(u)} small /><b className="small">{firstName(people(u)?.full_name)}</b>
          <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{list.filter((b) => b.user_id === u).map((b) => (
            <span key={b.id} className="badge-chip" title={b.hint || (b.given_by ? `Décerné par ${people(b.given_by)?.full_name || 'la direction'}` : '')}>{b.emoji} {b.label}
              {me.role === 'admin' && !b.auto && <button type="button" className="x" aria-label={`Retirer le badge ${b.label}`} onClick={() => run(() => api.removeBadge(b.id), 'Badge retiré')}><Icon name="x" size={11} /></button>}
            </span>
          ))}</span>
        </div>
      ))}
      {form && (
        <div className="stack" style={{ gap: 10 }}>
          <Field label="Pour qui ?" htmlFor="bd-u"><select id="bd-u" className="input" value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })}><option value="">Choisir…</option>{data.users.filter((u) => u.active).map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select></Field>
          <div className="chips">{BADGE_IDEAS.map(([e, l]) => <button key={l} type="button" className="chip" aria-pressed={form.label === l} onClick={() => setForm({ ...form, emoji: e, label: l })}>{e} {l}</button>)}</div>
          <div className="fields">
            <Field label="Emoji" htmlFor="bd-e"><input id="bd-e" className="input" value={form.emoji} onChange={(e) => setForm({ ...form, emoji: e.target.value })} maxLength={8} /></Field>
            <Field label="Nom du badge" htmlFor="bd-l"><input id="bd-l" className="input" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="Ex. Reine du KV" /></Field>
          </div>
          <div className="row"><Btn kind="dark" disabled={!form.user_id || !form.emoji.trim() || !form.label.trim()} onClick={() => run(() => api.giveBadge(form), 'Badge décerné !').then((ok) => ok && setForm(null))}>Décerner</Btn><Btn kind="ghost" onClick={() => setForm(null)}>Annuler</Btn></div>
        </div>
      )}
    </div>
  );
}

function Birthdays() {
  const { me, data, go } = useApp();
  const md = mdToday();
  const ahead = (x) => { const [m, d] = x.split('-').map(Number); const now = new Date(); let t = new Date(now.getFullYear(), m - 1, d, 12); if (t < new Date(now.getFullYear(), now.getMonth(), now.getDate())) t = new Date(now.getFullYear() + 1, m - 1, d, 12); return Math.round((t - new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)) / 864e5); };
  const list = data.users.filter((u) => u.active && u.birth_date).map((u) => ({ u, n: ahead(u.birth_date) })).filter((x) => x.n <= 45).sort((a, b) => a.n - b.n);
  return (
    <div className="card card-pad stack" style={{ gap: 10 }}>
      <h2 className="row" style={{ gap: 8 }}><Icon name="cake" /> Anniversaires</h2>
      {!list.length && <p className="small faint">Pas d’anniversaire dans les 45 prochains jours.</p>}
      {list.map(({ u, n }) => (
        <div key={u.id} className={`bday-line ${u.birth_date === md ? 'today' : ''}`}>
          <Avatar person={u} small /><span style={{ minWidth: 0 }}><b className="small">{u.full_name}{u.id === me.id ? ' (moi)' : ''}</b><span className="small muted"> · {fmtBirth(u.birth_date)}</span></span>
          <span className="small">{n === 0 ? <b>Aujourd’hui 🎂</b> : n === 1 ? 'demain' : `dans ${n} j`}</span>
          {n === 0 && u.id !== me.id && <Btn small kind="ghost" onClick={() => go('chat', { channel: 'general' })}>Lui souhaiter</Btn>}
        </div>
      ))}
      {!me.birth_date && <p className="small muted">Votre date n’est pas encore enregistrée : ajoutez-la dans <button type="button" className="linkish" onClick={() => go('me')}>Mon espace</button>.</p>}
    </div>
  );
}

/** Les derniers articles de l'actu créa, en petit, avec le lien vers l'article. */
function ActuCrea({ list }) {
  if (!list.length) return null;
  return (
    <div className="card card-pad stack actu-list" style={{ gap: 10 }}>
      <h3><Icon name="video" size={16} /> L’actu créa</h3>
      {list.slice(0, 5).map((p) => (
        <a key={p.id} className="actu-item" href={p.url} target="_blank" rel="noreferrer noopener">
          <span className="pub-thumb">{p.image_path ? <img src={api.imageUrl(p.image_path)} alt="" /> : null}<Icon name="play" size={14} /></span>
          <span style={{ minWidth: 0 }}><b className="small">{p.title}</b><span className="small faint">{p.source} · {fmtDate(p.created_at.slice(0, 10), { day: 'numeric', month: 'short' })} · En savoir plus</span></span>
        </a>
      ))}
    </div>
  );
}

export default function Une() {
  const { me, data } = useApp();
  const [form, setForm] = useState(false);
  const [kind, setKind] = useState('');
  const all = (data.posts || []).filter((p) => p.kind !== 'santa' && (!kind || p.kind === kind));
  // La pub du jour la plus récente (moins de 2 jours) passe en tête, en grand.
  const hero = all.find((p) => p.kind === 'pub' && Date.now() - new Date(p.created_at).getTime() < 2 * 864e5);
  // Les autres articles de l'actu créa (lus sur Creapills) vont dans une liste compacte, sauf si on filtre sur l'actu créa.
  const others = kind === 'pub' ? [] : all.filter((p) => p.auto && p !== hero);
  const posts = (hero ? [hero, ...all.filter((p) => p !== hero)] : all).filter((p) => !others.includes(p));
  return (
    <div className="page">
      <div className="page-head">
        <div><p className="eyebrow">La vie de l’agence</p><h1>À la une</h1><p className="sub">Les actus de Facto, la pub du jour, les événements, les anniversaires et les badges du mois.</p></div>
        <Btn kind="dark" arrow onClick={() => setForm(true)}>Publier</Btn>
      </div>
      <Nudges />
      <div className="une-grid">
        <div className="stack" style={{ gap: 14, minWidth: 0 }}>
          <div className="chips" role="group" aria-label="Filtrer">
            <button type="button" className="chip" aria-pressed={!kind} onClick={() => setKind('')}>Tout</button>
            {Object.entries(POST_KIND).filter(([k]) => k !== 'santa').map(([k, x]) => <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => setKind(kind === k ? '' : k)}><Icon name={x.icon} size={13} /> {x.label}</button>)}
          </div>
          {posts.map((p) => <PostCard key={p.id} p={p} hero={p === hero} />)}
          {!posts.length && <Empty mood="attente"><p>Rien à la une pour l’instant.</p><p className="small muted">Une bonne nouvelle, une pub qui vous a marqué ? Partagez-la avec l’équipe.</p><Btn kind="dark" onClick={() => setForm(true)}>Publier la première</Btn></Empty>}
        </div>
        <div className="stack" style={{ gap: 14, minWidth: 0 }}>
          <div className="card card-pad me-badges"><span className="row" style={{ gap: 10 }}><Avatar person={me} big /><span><b>{me.full_name}</b>{(data.badges || []).some((b) => b.user_id === me.id) ? <BadgeRow userId={me.id} max={6} big /> : <span className="small muted">Pas encore de badge ce mois-ci. Ça peut changer vite !</span>}</span></span></div>
          <ActuCrea list={others} />
          <Birthdays />
          <Santa />
          <Badges />
        </div>
      </div>
      {form && <PostForm onClose={() => setForm(false)} />}
    </div>
  );
}
