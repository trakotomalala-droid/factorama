/*
 * Le studio de contenu de la Direction : créer, programmer, épingler et suivre tout ce qui passe à la Une
 * (actus, communiqués, événements avec réponses, sondages, bravos, actu créa).
 * À gauche le formulaire, à droite l'aperçu exact de la carte, mis à jour à chaque frappe.
 */
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { POST_KIND } from '../lib/constants.js';
import { fmtDateTime } from '../lib/utils.js';
import { Avatar, Btn, DropZone, Empty, Field, Icon } from '../components/ui.jsx';
import { PostCard } from './Une.jsx';

const TYPES = [
  ['news', 'Actu de l’agence', 'Une bonne nouvelle, un nouveau client, une victoire', 'spark'],
  ['communique', 'Communiqué', 'Une annonce officielle, avec accusé de lecture', 'megaphone'],
  ['event', 'Événement', 'Afterwork, réunion, fête : chacun répond s’il vient', 'calendar'],
  ['poll', 'Sondage', 'Une question, des réponses, résultats en direct', 'poll'],
  ['bravo', 'Bravo !', 'Féliciter une ou plusieurs personnes devant toute l’équipe', 'medal'],
  ['pub', 'Actu créa', 'La pub du jour, une campagne qui inspire', 'video'],
];
const COLORS = ['', '#E9473F', '#FF7A1A', '#F5B700', '#22C55E', '#14B8A6', '#3B82F6', '#8B5CF6', '#EC4899', '#1C1A1D'];
const PLACEHOLDER = {
  news: 'Ex. On a gagné le budget Tsena 2027 !',
  communique: 'Ex. Nouveaux horaires à partir du 6 janvier',
  event: 'Ex. Afterwork de fin d’année',
  poll: 'Ex. Quel thème pour la fête de fin d’année ?',
  bravo: 'Ex. Bravo pour la campagne Noël Mamy !',
  pub: 'Ex. La pub IKEA qui nous a fait rire',
};
const pad = (n) => String(n).padStart(2, '0');
/** ISO → valeur d'un champ datetime-local (heure locale). */
const toLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fromLocal = (v) => (v ? new Date(v).toISOString() : null);

function blank(kind) {
  return {
    kind, title: '', body: '', url: '', event_date: '', pinned: kind === 'communique', status: 'published', publish_at: '', expires_at: '',
    notify: kind === 'communique' || kind === 'event' || kind === 'poll',
    data: { time: '', place: '', color: '', cta: '', people: [], emoji: '👏', rsvp: true, ack: true, level: 'important', options: ['', ''], multi: false, anonymous: false, closes: '' },
    when: 'now',
  };
}
function fromPost(p) {
  const b = blank(p.kind);
  return {
    ...b, id: p.id, kind: p.kind, title: p.title, body: p.body || '', url: p.url || '', event_date: p.event_date || '', pinned: !!p.pinned,
    status: p.status || 'published', publish_at: toLocal(p.publish_at), expires_at: p.expires_at ? p.expires_at.slice(0, 10) : '',
    notify: false, data: { ...b.data, ...p.data, options: p.data?.options?.length ? p.data.options : b.data.options, closes: toLocal(p.data?.closes) },
    when: p.status === 'draft' ? 'draft' : p.publish_at && new Date(p.publish_at) > new Date() ? 'later' : 'now', image_path: p.image_path, was: p,
  };
}

function Composer({ init, onDone }) {
  const { me, data, run, celebrate } = useApp();
  const [f, setF] = useState(init);
  const [img, setImg] = useState(null);
  const [imgUrl, setImgUrl] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!img) { setImgUrl(null); return undefined; } const u = URL.createObjectURL(img); setImgUrl(u); return () => URL.revokeObjectURL(u); }, [img]);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setD = (k, v) => setF((x) => ({ ...x, data: { ...x.data, [k]: v } }));
  const k = f.kind;
  const opts = f.data.options;
  const pollOk = k !== 'poll' || opts.filter((o) => o.trim()).length >= 2;
  const ok = f.title.trim() && pollOk && (k !== 'bravo' || f.data.people.length) && (f.when !== 'later' || f.publish_at);

  const payload = (status) => {
    const d = { ...f.data };
    if (k === 'poll') { d.options = opts.map((o) => o.trim()).filter(Boolean); d.closes = fromLocal(d.closes); } else { delete d.options; delete d.multi; delete d.anonymous; delete d.closes; }
    if (k !== 'event') { delete d.time; delete d.place; delete d.rsvp; }
    if (k !== 'communique') { delete d.ack; delete d.level; }
    if (k !== 'bravo') { delete d.people; delete d.emoji; }
    d.notify = f.notify;
    return {
      kind: k, title: f.title, body: f.body, url: f.url, event_date: k === 'event' ? f.event_date || null : null, pinned: f.pinned, data: d,
      status, publish_at: f.when === 'later' ? fromLocal(f.publish_at) : null,
      expires_at: f.expires_at ? new Date(`${f.expires_at}T23:59:00`).toISOString() : null, notify: f.notify,
    };
  };
  const save = async (status) => {
    setBusy(true);
    const b = payload(status);
    const r = await run(async () => {
      const id = f.id ? (await api.updatePost(f.id, b), f.id) : (await api.createPost(b)).id;
      if (img) await api.uploadPostImage(id, img);
      return id;
    }, status === 'draft' ? 'Brouillon enregistré' : f.when === 'later' ? `Programmé pour le ${fmtDateTime(b.publish_at)}` : f.id ? 'Modifications publiées' : 'Publié à la Une');
    setBusy(false);
    if (r) { if (status !== 'draft' && f.when !== 'later' && !f.id) celebrate('C’est à la Une ! Toute l’agence va le voir.', 'succes', true); onDone(); }
  };

  // L'aperçu : exactement la carte que verra l'équipe.
  const preview = useMemo(() => {
    const b = payload('published');
    return {
      id: 'preview', ...b, title: b.title || PLACEHOLDER[k].replace(/^Ex\. /, ''), created_by: me.id, created_at: new Date().toISOString(),
      image_path: null, reactions: [], auto: false, live: true,
      poll: k === 'poll' ? { counts: b.data.options.map((_, i) => [5, 3, 2, 1, 1, 0, 0, 0][i] || 0), voters: 12, mine: [], closed: false, who: null } : undefined,
      rsvp: k === 'event' ? [] : undefined, reads: k === 'communique' ? { count: 0, mine: false, who: [] } : undefined,
    };
  }, [f]); // eslint-disable-line react-hooks/exhaustive-deps
  const team = data.users.filter((u) => u.active);
  const type = TYPES.find((t) => t[0] === k);

  return (
    <div className="studio-compose">
      <div className="card card-pad stack studio-form">
        <div className="spread">
          <h2 className="row" style={{ gap: 8 }}><span className={`studio-ic k-${k}`}><Icon name={type[3]} size={16} /></span>{f.id ? 'Modifier' : 'Nouveau'} : {type[1]}</h2>
          <Btn small kind="ghost" onClick={onDone}><Icon name="x" size={13} /> Fermer</Btn>
        </div>
        {!f.id && (
          <div className="chips" role="group" aria-label="Type de contenu">
            {TYPES.map(([t, l, , ic]) => <button key={t} type="button" className="chip" aria-pressed={k === t} onClick={() => setF((x) => ({ ...blank(t), title: x.title, body: x.body, url: x.url }))}><Icon name={ic} size={13} /> {l}</button>)}
          </div>
        )}

        <Field label={k === 'poll' ? 'La question' : 'Titre'} required htmlFor="st-t"><input id="st-t" className="input" autoFocus value={f.title} maxLength={140} onChange={(e) => set('title', e.target.value)} placeholder={PLACEHOLDER[k]} /></Field>

        {k === 'bravo' && (
          <Field label="Qui féliciter ?" required>
            <div className="chips people-pick">{team.map((u) => { const on = f.data.people.includes(u.id); return <button key={u.id} type="button" className="chip" aria-pressed={on} onClick={() => setD('people', on ? f.data.people.filter((x) => x !== u.id) : [...f.data.people, u.id])}><Avatar person={u} small /> {u.full_name}</button>; })}</div>
            <div className="chips" style={{ marginTop: 8 }}>{['👏', '🏆', '🔥', '🚀', '🦄', '💪', '🎉'].map((e) => <button key={e} type="button" className="chip" aria-pressed={f.data.emoji === e} onClick={() => setD('emoji', e)}>{e}</button>)}</div>
          </Field>
        )}

        {k === 'poll' && (
          <Field label="Les réponses" hint="De 2 à 8 réponses. Les résultats s’affichent en direct.">
            <div className="stack" style={{ gap: 6 }}>
              {opts.map((o, i) => (
                <div key={i} className="row poll-edit" style={{ gap: 6 }}>
                  <span className="poll-n">{i + 1}</span>
                  <input className="input" value={o} maxLength={80} aria-label={`Réponse ${i + 1}`} placeholder={['Ex. Soirée années 80', 'Ex. Casino royal', 'Ex. Tropical'][i] || 'Autre réponse'} onChange={(e) => setD('options', opts.map((x, j) => (j === i ? e.target.value : x)))} />
                  {opts.length > 2 && <button type="button" className="icon-btn sm" aria-label={`Retirer la réponse ${i + 1}`} onClick={() => setD('options', opts.filter((_, j) => j !== i))}><Icon name="x" size={13} /></button>}
                </div>
              ))}
              {opts.length < 8 && <Btn small kind="ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setD('options', [...opts, ''])}><Icon name="plus" size={13} /> Ajouter une réponse</Btn>}
            </div>
            <label className="toggle"><input type="checkbox" checked={f.data.multi} onChange={(e) => setD('multi', e.target.checked)} /> Plusieurs réponses possibles</label>
            <label className="toggle"><input type="checkbox" checked={f.data.anonymous} onChange={(e) => setD('anonymous', e.target.checked)} /> Vote anonyme (personne ne voit qui a voté quoi)</label>
            <Field label="Fin du sondage (facultatif)" htmlFor="st-cl"><input id="st-cl" type="datetime-local" className="input" value={f.data.closes} onChange={(e) => setD('closes', e.target.value)} /></Field>
          </Field>
        )}

        {k === 'event' && (
          <div className="fields">
            <Field label="Date" htmlFor="st-d"><input id="st-d" type="date" className="input" value={f.event_date} onChange={(e) => set('event_date', e.target.value)} /></Field>
            <Field label="Heure" htmlFor="st-h"><input id="st-h" type="time" className="input" value={f.data.time} onChange={(e) => setD('time', e.target.value)} /></Field>
            <Field label="Lieu" full htmlFor="st-l"><input id="st-l" className="input" value={f.data.place} maxLength={120} onChange={(e) => setD('place', e.target.value)} placeholder="Ex. La terrasse, salle de réunion, restaurant…" /></Field>
          </div>
        )}

        {k === 'communique' && (
          <Field label="Niveau">
            <div className="tabs" role="group" aria-label="Niveau">
              {[['info', 'Pour info'], ['important', 'Important'], ['urgent', 'Urgent']].map(([v, l]) => <button key={v} type="button" aria-pressed={f.data.level === v} onClick={() => setD('level', v)}>{l}</button>)}
            </div>
            <label className="toggle"><input type="checkbox" checked={f.data.ack} onChange={(e) => setD('ack', e.target.checked)} /> Demander un « J’ai lu » (vous voyez qui l’a lu)</label>
          </Field>
        )}

        <Field label={k === 'poll' ? 'Un mot d’explication (facultatif)' : 'Texte'} htmlFor="st-b"><textarea id="st-b" className="input" rows={k === 'communique' ? 7 : 4} value={f.body} maxLength={4000} onChange={(e) => set('body', e.target.value)} placeholder="Quelques mots pour l’équipe" /></Field>

        <details className="studio-more" open={!!(f.url || img || f.data.color)}>
          <summary>Image, lien et couleur</summary>
          <div className="stack" style={{ gap: 10, marginTop: 10 }}>
            <DropZone label={img ? `Image : ${img.name}` : f.image_path ? 'Remplacer l’image' : 'Ajouter une image (affiche, photo, capture…)'} accept="image/*" onFiles={(fs) => setImg(fs[0] || null)} />
            <div className="fields">
              <Field label="Lien (facultatif)" htmlFor="st-u"><input id="st-u" className="input" value={f.url} onChange={(e) => set('url', e.target.value)} placeholder="https://…" /></Field>
              <Field label="Texte du bouton" htmlFor="st-c"><input id="st-c" className="input" value={f.data.cta} maxLength={40} onChange={(e) => setD('cta', e.target.value)} placeholder="Ex. Voir la vidéo" /></Field>
            </div>
            <Field label="Couleur de la carte">
              <div className="acc-pick">{COLORS.map((c) => <button key={c || 'none'} type="button" title={c || 'Sans couleur'} aria-label={c || 'Sans couleur'} aria-pressed={f.data.color === c} className={c ? '' : 'none'} style={{ '--c': c || '#d9d2d6' }} onClick={() => setD('color', c)} />)}</div>
            </Field>
          </div>
        </details>

        <div className="studio-publish">
          <b className="small">Diffusion</b>
          <label className="toggle"><input type="checkbox" checked={f.pinned} onChange={(e) => set('pinned', e.target.checked)} /> <Icon name="pin" size={13} /> Épingler en haut de la Une</label>
          <label className="toggle"><input type="checkbox" checked={f.notify} onChange={(e) => set('notify', e.target.checked)} /> <Icon name="bell" size={13} /> Prévenir toute l’équipe (notification)</label>
          <div className="tabs" role="group" aria-label="Quand publier">
            <button type="button" aria-pressed={f.when === 'now'} onClick={() => set('when', 'now')}>Tout de suite</button>
            <button type="button" aria-pressed={f.when === 'later'} onClick={() => set('when', 'later')}>Programmer</button>
            <button type="button" aria-pressed={f.when === 'draft'} onClick={() => set('when', 'draft')}>Brouillon</button>
          </div>
          {f.when === 'later' && <Field label="Publier le" htmlFor="st-p"><input id="st-p" type="datetime-local" className="input" value={f.publish_at} onChange={(e) => set('publish_at', e.target.value)} /></Field>}
          <Field label="Retirer de la Une le (facultatif)" htmlFor="st-x" hint="Le contenu disparaît tout seul après cette date."><input id="st-x" type="date" className="input" value={f.expires_at} onChange={(e) => set('expires_at', e.target.value)} /></Field>
        </div>

        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <Btn kind="dark" disabled={!ok || busy} onClick={() => save(f.when === 'draft' ? 'draft' : 'published')}>
            {busy ? 'Envoi…' : f.when === 'draft' ? 'Enregistrer le brouillon' : f.when === 'later' ? 'Programmer' : f.id ? 'Publier les modifications' : 'Publier à la Une'}
          </Btn>
          {f.when !== 'draft' && !f.id && <Btn kind="ghost" disabled={!f.title.trim() || busy} onClick={() => save('draft')}>Garder en brouillon</Btn>}
          <Btn kind="ghost" onClick={onDone}>Annuler</Btn>
        </div>
        {!pollOk && <p className="small warn-text">Il faut au moins 2 réponses.</p>}
      </div>

      <div className="studio-preview">
        <p className="eyebrow">Aperçu en direct</p>
        <div className="studio-preview-card">
          <PostCard p={{ ...preview, image_src: imgUrl || (f.image_path ? api.imageUrl(f.image_path) : null) }} preview />
        </div>
        <p className="small faint">C’est la carte que verra toute l’équipe sur la Une{f.pinned ? ', épinglée tout en haut' : ''}.</p>
      </div>
    </div>
  );
}

const TABS = [['live', 'En ligne'], ['later', 'Programmés'], ['draft', 'Brouillons'], ['ended', 'Terminés']];
function stateOf(p) {
  if (p.status === 'draft') return 'draft';
  if (p.publish_at && new Date(p.publish_at) > new Date()) return 'later';
  if (p.expires_at && new Date(p.expires_at) < new Date()) return 'ended';
  return 'live';
}
function stats(p, team) {
  const r = p.reactions.length;
  if (p.kind === 'poll') return `${p.poll?.voters || 0} vote${(p.poll?.voters || 0) > 1 ? 's' : ''}${p.poll?.closed ? ' · terminé' : ''}`;
  if (p.kind === 'event') return `${(p.rsvp || []).filter((x) => x.a === 'oui').length} viennent · ${(p.rsvp || []).filter((x) => x.a === 'peut-etre').length} peut-être`;
  if (p.kind === 'communique' && p.reads) return `Lu par ${p.reads.count} sur ${team}`;
  return `${r} réaction${r > 1 ? 's' : ''}`;
}

export default function Studio({ seed }) {
  const { data, run, go } = useApp();
  const [edit, setEdit] = useState(null);
  const [tab, setTab] = useState('live');
  const posts = (data.posts || []).filter((p) => !p.auto && p.kind !== 'santa');
  useEffect(() => {
    if (seed?.edit) { const p = posts.find((x) => x.id === seed.edit); if (p) setEdit(fromPost(p)); }
    if (seed?.create) setEdit(blank(seed.create));
  }, [seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const team = data.users.filter((u) => u.active).length;
  const list = posts.filter((p) => stateOf(p) === tab);
  const count = (t) => posts.filter((p) => stateOf(p) === t).length;

  return (
    <div className="page studio">
      <div className="page-head">
        <div><p className="eyebrow">Direction</p><h1>Studio de contenu</h1><p className="sub">Tout ce qui passe à la Une : actus, communiqués, événements, sondages, bravos. Épinglez, programmez, suivez qui a lu et qui a voté.</p></div>
        <Btn kind="ghost" onClick={() => go('home')}><Icon name="eye" size={15} /> Voir la Une</Btn>
      </div>

      {edit
        ? <Composer key={edit.id || edit.kind} init={edit} onDone={() => setEdit(null)} />
        : (
          <div className="studio-types">
            {TYPES.map(([k, l, hint, ic], i) => (
              <button key={k} type="button" className={`studio-type k-${k}`} style={{ '--i': i }} onClick={() => setEdit(blank(k))}>
                <span className={`studio-ic k-${k}`}><Icon name={ic} size={20} /></span>
                <b>{l}</b><span className="small muted">{hint}</span>
                <span className="studio-go" aria-hidden="true"><Icon name="plus" size={14} /></span>
              </button>
            ))}
          </div>
        )}

      <div className="card card-pad stack" style={{ gap: 12 }}>
        <div className="spread" style={{ flexWrap: 'wrap', gap: 10 }}>
          <h2>Mes contenus</h2>
          <div className="tabs" role="group" aria-label="Filtrer">{TABS.map(([t, l]) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{l}{count(t) ? ` · ${count(t)}` : ''}</button>)}</div>
        </div>
        {!list.length && <Empty small mood="attente"><p className="small muted">{tab === 'draft' ? 'Aucun brouillon.' : tab === 'later' ? 'Rien de programmé.' : tab === 'ended' ? 'Rien de terminé.' : 'Rien en ligne pour l’instant. Choisissez un type de contenu ci-dessus.'}</p></Empty>}
        {list.map((p) => {
          const k = POST_KIND[p.kind] || POST_KIND.news;
          return (
            <div key={p.id} className="studio-row" style={p.data?.color ? { '--pc': p.data.color } : undefined}>
              <span className={`studio-ic k-${p.kind}`}><Icon name={k.icon} size={15} /></span>
              <span className="studio-row-main">
                <b>{p.title}</b>
                <span className="small muted">
                  {k.label}{p.pinned ? ' · épinglé' : ''} · {tab === 'later' ? `sortie le ${fmtDateTime(p.publish_at)}` : fmtDateTime(p.created_at)}
                  {p.expires_at && tab !== 'ended' ? ` · jusqu’au ${fmtDateTime(p.expires_at)}` : ''}
                </span>
              </span>
              <span className="pill t-neutral studio-stat">{stats(p, team)}</span>
              <span className="row" style={{ gap: 2 }}>
                {tab === 'draft' && <Btn small kind="dark" onClick={() => run(() => api.updatePost(p.id, { status: 'published', notify: !!p.data?.notify }), 'Publié à la Une')}>Publier</Btn>}
                <button type="button" className="icon-btn sm" title={p.pinned ? 'Désépingler' : 'Épingler'} aria-label={p.pinned ? 'Désépingler' : 'Épingler'} aria-pressed={p.pinned} onClick={() => run(() => api.updatePost(p.id, { pinned: !p.pinned }), p.pinned ? 'Désépinglé' : 'Épinglé en haut de la Une')}><Icon name="pin" size={13} /></button>
                <button type="button" className="icon-btn sm" title="Modifier" aria-label="Modifier" onClick={() => { setEdit(fromPost(p)); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Icon name="edit" size={13} /></button>
                <button type="button" className="icon-btn sm" title="Dupliquer" aria-label="Dupliquer" onClick={() => { const c = fromPost(p); delete c.id; delete c.image_path; c.title = `${c.title} (copie)`; c.when = 'draft'; setEdit(c); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Icon name="duplicate" size={13} /></button>
                <button type="button" className="icon-btn sm" title="Supprimer" aria-label="Supprimer" onClick={() => run(() => api.deletePost(p.id), 'Contenu supprimé')}><Icon name="trash" size={13} /></button>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
