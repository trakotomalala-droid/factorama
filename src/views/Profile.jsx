import { useEffect, useState } from 'react';
import { NAV, useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { AVATAR_COLORS, MONTHS, PRESENCE, ROLE_LABEL } from '../lib/constants.js';
import { BadgeRow } from '../components/Social.jsx';
import BrioSouvenirs from '../components/BrioSouvenirs.jsx';
import { CHARS, LEVELS, TENUES, UNLOCKS } from '../lib/brioPerso.js';

/** Les couleurs d'accent proposées (le rouge Facto d'abord). */
const ACCENTS = [['#E9473F', 'Rouge Facto'], ['#FF7A1A', 'Orange'], ['#F5B700', 'Or'], ['#22C55E', 'Vert néon'], ['#14B8A6', 'Turquoise'], ['#3B82F6', 'Bleu électrique'], ['#8B5CF6', 'Violet'], ['#EC4899', 'Rose']];
import { Avatar, Btn, Field, Icon } from '../components/ui.jsx';

function Toggle({ label, hint, checked, onChange }) {
  return (
    <label className="toggle-row">
      <span><b>{label}</b>{hint && <small>{hint}</small>}</span>
      <input type="checkbox" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export default function Profile() {
  const { me, run, toast, prefs, startTour } = useApp();
  const [f, setF] = useState({ full_name: me.full_name, job_title: me.job_title || '', birth_date: me.birth_date || '' });
  const [note, setNote] = useState(me.presence_note || '');
  const [pw, setPw] = useState({ current: '', next: '', next2: '' });
  const setPref = (k, v) => run(() => api.updateMe({ prefs: { [k]: v } }));
  const [nick, setNick] = useState(prefs.brio_name || '');
  const [delivered, setDelivered] = useState(null);
  const [mem, showMem] = useState(false);
  useEffect(() => { api.brio().then((r) => setDelivered(r.delivered)).catch(() => setDelivered(0)); }, []);

  return (
    <div className="page">
      <div className="page-head">
        <div><p className="eyebrow">Mon espace</p><h1>Mon profil et mes réglages</h1><p className="sub">Votre compte personnel : {me.email} · {ROLE_LABEL[me.role]}</p></div>
      </div>
      <div className="two-col">
        <div className="card card-pad stack">
          <h2>Profil</h2>
          <div className="row" style={{ gap: 18 }}>
            <span className="stack" style={{ gap: 6, alignItems: 'center' }}><Avatar person={me} big /><BadgeRow userId={me.id} max={6} /></span>
            <div className="stack" style={{ gap: 8 }}>
              <span className="small muted">Plus c’est fou, plus c’est super : déguisement, grimace, filtre absurde…</span>
              <label className="drop" style={{ padding: '7px 12px' }}><Icon name="camera" size={15} /> Changer de photo
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => { const file = e.target.files[0]; e.target.value = ''; if (!file) return; if (file.size > 3 * 1048576) { toast('Photo trop lourde (3 Mo maximum)'); return; } run(() => api.uploadAvatar(file), 'Photo mise à jour'); }} />
              </label>
              <div className="swatches" role="group" aria-label="Couleur de mon avatar">
                {AVATAR_COLORS.map((c) => <button key={c} type="button" style={{ background: c }} aria-label={`Couleur ${c}`} aria-pressed={me.avatar_color === c} onClick={() => run(() => api.updateMe({ avatar_color: c }))} />)}
              </div>
            </div>
          </div>
          <div className="fields">
            <Field label="Prénom et nom" htmlFor="p-n"><input id="p-n" className="input" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
            <Field label="Fonction" htmlFor="p-j"><input id="p-j" className="input" value={f.job_title} onChange={(e) => setF({ ...f, job_title: e.target.value })} placeholder="Ex. Graphiste senior" /></Field>
            <Field label="Mon anniversaire" hint="Jour et mois : Brio vous le souhaitera en grand.">
              <span className="row" style={{ gap: 6 }}>
                <select className="input" aria-label="Jour d’anniversaire" value={f.birth_date.slice(3)} onChange={(e) => setF({ ...f, birth_date: e.target.value ? `${f.birth_date.slice(0, 2) || '01'}-${e.target.value}` : '' })}><option value="">Jour</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={String(i + 1).padStart(2, '0')}>{i + 1}</option>)}</select>
                <select className="input" aria-label="Mois d’anniversaire" value={f.birth_date.slice(0, 2)} onChange={(e) => setF({ ...f, birth_date: e.target.value ? `${e.target.value}-${f.birth_date.slice(3) || '01'}` : '' })}><option value="">Mois</option>{MONTHS.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}</select>
              </span>
            </Field>
          </div>
          <Btn kind="dark" style={{ alignSelf: 'flex-start' }} disabled={!f.full_name.trim()} onClick={() => run(() => api.updateMe(f), 'Profil enregistré')}>Enregistrer</Btn>

          <h2 style={{ marginTop: 10 }}>Mon statut</h2>
          <div className="chips">
            {Object.entries(PRESENCE).map(([k, p]) => <button key={k} type="button" className="chip" aria-pressed={me.presence === k} onClick={() => run(() => api.setPresence(k, note), `Statut : ${p.label}`)}>{p.label}</button>)}
          </div>
          <div className="row"><input className="input" aria-label="Précision du statut" value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} placeholder="Précision (ex. retour à 14 h, chez le client)" />
            <Btn small onClick={() => run(() => api.setPresence(me.presence, note), 'Précision enregistrée')}>OK</Btn></div>
        </div>

        <div className="stack">
          <div className="card card-pad stack">
            <h2>Personnaliser mon espace</h2>
            <Field label="Thème">
              <div className="theme-cards" role="group" aria-label="Thème">
                <button type="button" className="theme-card" aria-pressed={prefs.theme !== 'sombre'} onClick={() => setPref('theme', 'clair')}><span className="tc-view light"><i /><i /><i /></span><b>Clair</b></button>
                <button type="button" className="theme-card" aria-pressed={prefs.theme === 'sombre'} onClick={() => setPref('theme', 'sombre')}><span className="tc-view dark"><i /><i /><i /></span><b>Sombre, façon menu de jeu</b></button>
              </div>
            </Field>
            <Field label="Ma couleur">
              <div className="acc-pick" role="group" aria-label="Ma couleur">
                {ACCENTS.map(([c, n]) => <button key={c} type="button" title={n} aria-label={n} aria-pressed={(prefs.accent || '#E9473F').toUpperCase() === c} style={{ '--c': c }} onClick={() => setPref('accent', c)} />)}
              </div>
            </Field>
            {prefs.theme === 'sombre' && (
              <Field label="Le logo Facto en mode sombre">
                <div className="tabs" role="group" aria-label="Logo en mode sombre">
                  <button type="button" aria-pressed={prefs.logo !== 'blanc'} onClick={() => setPref('logo', 'rouge')}>Rouge qui s’illumine</button>
                  <button type="button" aria-pressed={prefs.logo === 'blanc'} onClick={() => setPref('logo', 'blanc')}>Blanc lumineux</button>
                </div>
              </Field>
            )}
            <Field label="Page d’accueil" htmlFor="p-home">
              <select id="p-home" className="input" value={prefs.home || NAV[me.role][0][0]} onChange={(e) => setPref('home', e.target.value)}>
                {NAV[me.role].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Toggle label="Brio, la mascotte" hint="Astuces, réactions animées, clic droit sur lui pour son grand écran (Pong…)" checked={prefs.brio !== false} onChange={(v) => setPref('brio', v)} />
            {prefs.brio !== false && <Toggle label="Brio en 3D" hint="Brio en volume, qui vous suit des yeux. Coupez-le si l’ordinateur rame." checked={prefs.brio3d !== false} onChange={(v) => setPref('brio3d', v)} />}
            {prefs.brio !== false && <Toggle label="Les conseils de Brio" hint="Pause de midi, reprise à 13 h 30, boire de l’eau, se lever après 3 h, le froid du matin" checked={prefs.brio_tips !== false} onChange={(v) => setPref('brio_tips', v)} />}
            {prefs.brio !== false && <Toggle label="Les petits numéros de Brio" hint="Quand rien ne se passe, il boit, se recharge, part en vacances…" checked={prefs.brio_gags !== false} onChange={(v) => setPref('brio_gags', v)} />}
            {prefs.brio !== false && (
              <div className="brio-perso stack">
                <h3>Mon Brio à moi</h3>
                <Toggle label="Voix de Brio" hint="Ses petits « bloups » quand il dit bonjour. Les sons des notifications restent, même s’il se tait." checked={prefs.brio_voice !== false} onChange={(v) => setPref('brio_voice', v)} />
                <Toggle label="Ne pas déranger quand je travaille" hint="Tant que vous tapez ou dessinez, Brio reste immobile et silencieux. Il attend une pause (30 secondes sans clavier ni souris)." checked={prefs.brio_dnd !== false} onChange={(v) => setPref('brio_dnd', v)} />
                <Field label="Niveau d’animation">
                  <div className="tabs" role="group" aria-label="Niveau d’animation">
                    {Object.entries(LEVELS).map(([k, l]) => <button key={k} type="button" aria-pressed={(prefs.brio_level || 'normal') === k} onClick={() => setPref('brio_level', k)}>{l.label}</button>)}
                  </div>
                  <small className="faint">{LEVELS[prefs.brio_level || 'normal']?.hint}</small>
                </Field>
                <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  <Field label="Son petit nom pour vous" htmlFor="b-nick">
                    <input id="b-nick" className="input" maxLength={16} value={nick} placeholder={me.full_name.split(' ')[0]} onChange={(e) => setNick(e.target.value)} onBlur={() => nick !== (prefs.brio_name || '') && setPref('brio_name', nick.trim())} />
                  </Field>
                  <Field label="Son caractère" htmlFor="b-char">
                    <select id="b-char" className="input" value={prefs.brio_char || 'joueur'} onChange={(e) => setPref('brio_char', e.target.value)}>
                      {Object.entries(CHARS).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
                    </select>
                  </Field>
                  <Field label="Sa tenue" htmlFor="b-skin">
                    <select id="b-skin" className="input" value={prefs.brio_skin || 'classique'} onChange={(e) => setPref('brio_skin', e.target.value)}>
                      {TENUES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
                    </select>
                  </Field>
                  <Field label="Son accessoire" htmlFor="b-acc">
                    <select id="b-acc" className="input" value={prefs.brio_acc || ''} onChange={(e) => setPref('brio_acc', e.target.value)}>
                      <option value="">Selon la saison et les fêtes</option>
                      <option value="aucun">Aucun</option>
                      {UNLOCKS.map(([n, id, l]) => <option key={id} value={id} disabled={delivered == null || delivered < n}>{l}{delivered != null && delivered < n ? ` (à ${n} briefs livrés)` : ''}</option>)}
                    </select>
                  </Field>
                </div>
                <small className="faint">« {CHARS[prefs.brio_char || 'joueur'].hello(nick.trim() || me.full_name.split(' ')[0])} » · Un accessoire gagné tous les 25 briefs livrés{delivered != null ? ` (vous en êtes à ${delivered})` : ''}.</small>
                <Btn small kind="ghost" style={{ alignSelf: 'flex-start' }} onClick={() => showMem((x) => !x)}><Icon name="star" size={14} /> {mem ? 'Fermer nos souvenirs' : 'Nos souvenirs'}</Btn>
                {mem && <BrioSouvenirs />}
              </div>
            )}
            <Toggle label="Cartes animées" hint="Reflets, halo et inclinaison des cartes projet au survol" checked={prefs.motion !== false} onChange={(v) => setPref('motion', v)} />
            <Toggle label="Sons" hint="Notifications, messages envoyés, Pong (et la voix de Brio si elle est allumée)" checked={prefs.sounds !== false} onChange={(v) => setPref('sounds', v)} />
            <Toggle label="Confettis" hint="Pour fêter les envois et validations" checked={prefs.confetti !== false} onChange={(v) => setPref('confetti', v)} />
            <Toggle label="Affichage compact" hint="Plus d’informations à l’écran" checked={!!prefs.compact} onChange={(v) => setPref('compact', v)} />
            <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
              <Btn small onClick={startTour}><Icon name="star" size={14} /> Revoir la visite guidée</Btn>
              <Btn small kind="ghost" onClick={() => window.dispatchEvent(new Event('factorama:shortcuts'))}><Icon name="compass" size={14} /> Raccourcis clavier</Btn>
            </div>
          </div>
          <div className="card card-pad stack">
            <h2>Mot de passe</h2>
            <input className="input" type="password" aria-label="Mot de passe actuel" placeholder="mot de passe actuel" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
            <input className="input" type="password" aria-label="Nouveau mot de passe" placeholder="nouveau (8 caractères min.)" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
            <input className="input" type="password" aria-label="Confirmer" placeholder="confirmer" autoComplete="new-password" value={pw.next2} onChange={(e) => setPw({ ...pw, next2: e.target.value })} />
            <Btn style={{ alignSelf: 'flex-start' }} disabled={!pw.current || pw.next.length < 8 || pw.next !== pw.next2} onClick={() => run(() => api.changePassword(pw.current, pw.next), 'Mot de passe changé').then((ok) => ok && setPw({ current: '', next: '', next2: '' }))}>Changer le mot de passe</Btn>
            {pw.next2 && pw.next !== pw.next2 && <p className="error small">Les deux mots de passe ne sont pas identiques.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
