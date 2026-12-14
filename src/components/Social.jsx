// La vie de l'agence : badges, logos clients, anniversaires, rappels de Brio, bandeau « À la une ».
import { useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { MONTHS, POST_KIND } from '../lib/constants.js';
import { todayISO } from '../lib/utils.js';
import { BrioStill } from './Brio3D.jsx';
import { Btn, Confetti, Icon } from './ui.jsx';

/* Petits souvenirs propres à ce navigateur (jamais indispensables). */
export const memo = {
  get: (k) => { try { return localStorage.getItem(`factorama:${k}`); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(`factorama:${k}`, v); } catch { /* navigation privée */ } },
};

/** Les badges du mois d'une personne, sous sa photo. */
export function BadgeRow({ userId, max = 4, big }) {
  const { data } = useApp();
  const list = (data.badges || []).filter((b) => b.user_id === userId);
  if (!list.length) return null;
  return (
    <span className={`badge-row ${big ? 'big' : ''}`}>
      {list.slice(0, max).map((b) => <span key={b.id} className="badge" title={`${b.label}${b.hint ? ` : ${b.hint}` : ''}`}>{b.emoji}</span>)}
      {list.length > max && <span className="badge more">+{list.length - max}</span>}
    </span>
  );
}

/** Logo du client (ou ses initiales). */
export function ClientLogo({ client, size = 40 }) {
  if (!client) return null;
  const ini = client.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <span className="client-logo" style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden="true">
      {client.logo_path ? <img src={api.imageUrl(client.logo_path)} alt="" /> : ini}
    </span>
  );
}

export const mdToday = () => todayISO().slice(5);
const firstName = (n) => (n || '').split(' ')[0];

/** Le jour de son anniversaire, Brio fait la fête dès la connexion (une fois par jour). */
export function BirthdayParty() {
  const { me } = useApp();
  const key = `anniv:${me.id}:${todayISO()}`;
  const [show, setShow] = useState(() => me.birth_date === mdToday() && !memo.get(key));
  if (!show) return null;
  const close = () => { memo.set(key, '1'); setShow(false); };
  return (
    <div className="party" role="dialog" aria-label="Joyeux anniversaire" onClick={close} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <Confetti />
      <div className="party-card" onClick={(e) => e.stopPropagation()}>
        <div className="party-balloons" aria-hidden="true"><span>🎈</span><span>🎂</span><span>🎉</span><span>🎈</span></div>
        <BrioStill mood="succes" alt="Brio fait la fête" width="220" height="200" outfit="fete" className="party-brio" />
        <h1>Joyeux anniversaire, {firstName(me.full_name)} !</h1>
        <p className="muted">Toute l’équipe Facto pense à vous aujourd’hui. Brio a même mis son plus beau losange.</p>
        <Btn kind="dark" onClick={close}>Merci Brio ! 🎂</Btn>
      </div>
    </div>
  );
}

/** Ce que Brio demande gentiment : la date d'anniversaire, puis une photo bien folle. */
export function Nudges() {
  const { me, run, go } = useApp();
  const [, force] = useState(0);
  const [d, setD] = useState(''); const [m, setM] = useState('');
  const later = (k, days) => { memo.set(k, String(Date.now() + days * 864e5)); force((x) => x + 1); };
  const snoozed = (k) => Number(memo.get(k) || 0) > Date.now();
  if (!me.birth_date && !snoozed('nudge-anniv')) {
    return (
      <div className="nudge" role="note">
        <BrioStill mood="accueil" width="64" height="58" />
        <div className="nudge-body">
          <b>C’est quand, votre anniversaire ?</b>
          <span className="small muted">Brio veut vous le souhaiter en grand. Le jour et le mois suffisent.</span>
          <span className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            <select className="input sm" aria-label="Jour" value={d} onChange={(e) => setD(e.target.value)} style={{ width: 80 }}><option value="">Jour</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={String(i + 1).padStart(2, '0')}>{i + 1}</option>)}</select>
            <select className="input sm" aria-label="Mois" value={m} onChange={(e) => setM(e.target.value)} style={{ width: 130 }}><option value="">Mois</option>{MONTHS.map((x, i) => <option key={x} value={String(i + 1).padStart(2, '0')}>{x}</option>)}</select>
            <Btn small kind="dark" disabled={!d || !m} onClick={() => run(() => api.updateMe({ birth_date: `${m}-${d}` }), 'C’est noté, Brio a hâte !')}>Enregistrer</Btn>
            <Btn small kind="ghost" onClick={() => later('nudge-anniv', 7)}>Plus tard</Btn>
          </span>
        </div>
      </div>
    );
  }
  const age = me.avatar_at ? (Date.now() - new Date(me.avatar_at).getTime()) / 864e5 : null;
  if ((!me.avatar_path || age === null || age > 30) && !snoozed('nudge-photo')) {
    return (
      <div className="nudge" role="note">
        <BrioStill mood="notification" width="64" height="58" />
        <div className="nudge-body">
          <b>{me.avatar_path ? `Votre photo a ${age === null ? 'plus d’un mois' : `${Math.floor(age)} jours`}. On la change ?` : 'Et si vous mettiez une photo de profil ?'}</b>
          <span className="small muted">Déguisement, grimace, filtre absurde : plus c’est fou, plus c’est super. Brio adore.</span>
        </div>
        <span className="row" style={{ gap: 6 }}>
          <Btn small kind="dark" onClick={() => go('me')}><Icon name="camera" size={14} /> Changer ma photo</Btn>
          <Btn small kind="ghost" onClick={() => later('nudge-photo', 7)}>Plus tard</Btn>
        </span>
      </div>
    );
  }
  return null;
}

/** Le bandeau « À la une » en haut des tableaux de bord. */
export function UneStrip() {
  const { me, data, people, go } = useApp();
  const md = mdToday();
  const bdays = data.users.filter((u) => u.active && u.birth_date === md);
  const posts = (data.posts || []).filter((p) => p.kind !== 'santa');
  const pub = posts.find((p) => p.kind === 'pub' && p.created_at.slice(0, 10) >= new Date(Date.now() - 864e5).toISOString().slice(0, 10));
  const own = posts.filter((p) => !p.auto);
  const top = [...own.filter((p) => p.pinned), ...own.filter((p) => !p.pinned)].filter((p) => p !== pub).slice(0, pub ? 2 : 3);
  const santa = data.santa?.participant ? data.santa : null;
  const items = [
    ...bdays.map((u) => (
      <button key={`b${u.id}`} type="button" className="une-card bday" onClick={() => go('chat', { channel: 'general' })}>
        <span className="une-ic"><Icon name="cake" size={18} /></span>
        <span><b>{u.id === me.id ? 'Joyeux anniversaire à vous !' : `Anniversaire de ${firstName(u.full_name)} 🎂`}</b><span className="small muted">{u.id === me.id ? 'Toute l’équipe le sait 😉' : 'Un petit mot dans le chat ?'}</span></span>
      </button>
    )),
    pub && (
      <button key="pub" type="button" className="une-card pub" onClick={() => go('home')}>
        <span className="pub-thumb">{pub.image_path ? <img src={api.imageUrl(pub.image_path)} alt="" /> : null}<Icon name="play" size={16} /></span>
        <span><b>{pub.auto ? 'L’actu créa du jour' : 'Pub du jour'}</b><span className="small muted">{pub.title}</span></span>
      </button>
    ),
    santa && (
      <button key="santa" type="button" className="une-card santa" onClick={() => go('home')}>
        <span className="une-ic"><Icon name="gift" size={18} /></span>
        <span><b>Secret Santa</b><span className="small muted">Votre mission secrète vous attend</span></span>
      </button>
    ),
    ...top.map((p) => (
      <button key={p.id} type="button" className="une-card" onClick={() => go('home')}>
        <span className="une-ic"><Icon name={p.pinned ? 'pin' : POST_KIND[p.kind]?.icon || 'spark'} size={18} /></span>
        <span><b>{p.title}</b><span className="small muted">{POST_KIND[p.kind]?.label} · {firstName(people(p.created_by)?.full_name)}</span></span>
      </button>
    )),
  ].filter(Boolean);
  return (
    <>
      <Nudges />
      {items.length > 0 && (
        <section className="une-strip" aria-label="À la une">
          <div className="spread"><b className="small eyebrow" style={{ margin: 0 }}>À la une</b><button type="button" className="linkish small" onClick={() => go('home')}>Tout voir et publier</button></div>
          <div className="une-row">{items}</div>
        </section>
      )}
    </>
  );
}
