import { Fragment, useEffect, useState } from 'react';
import { NAV, useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { ACTIVITIES, PRESENCE, ROLE_LABEL } from '../lib/constants.js';
import { unreadCounts, totalUnread } from '../lib/chat.js';
import { entryMinutes, fmtMinutes, isDone, todayISO } from '../lib/utils.js';
import { Avatar, Btn, Icon } from './ui.jsx';
import { BadgeRow } from './Social.jsx';

export function Brand() {
  return (
    <div className="brand">
      <div className="brand-mark"><img src="./facto-logo.png" alt="Facto" /></div>
      <div className="brand-name">FACTORAMA<small>Briefs · Facto</small></div>
    </div>
  );
}

/** Briefs sur lesquels je peux pointer du temps. */
export function myActiveBriefs(data, me) {
  const active = data.briefs.filter((b) => !isDone(b) && b.status !== 'brouillon');
  if (me.role === 'crea') return active.filter((b) => b.assignees.includes(me.id));
  if (me.role === 'commercial') return data.briefs.filter((b) => !isDone(b) && b.created_by === me.id);
  return active;
}

/** Projets mis en pause : chronométrés ces 7 derniers jours, encore actifs, pas en cours. */
export function pausedBriefs(data, me) {
  const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const running = data.time.find((t) => t.user_id === me.id && t.started_at && !t.ended_at);
  const ids = [...new Set(data.time.filter((t) => t.user_id === me.id && t.brief_id && t.day >= since).map((t) => t.brief_id))];
  return ids.map((id) => data.briefs.find((b) => b.id === id)).filter((b) => b && !isDone(b) && b.status !== 'brouillon' && b.id !== running?.brief_id);
}

/** Bouton chrono d'un projet : démarrer, mettre en pause, reprendre. Lancer un projet met l'autre en pause. */
export function ProjectTimer({ brief, small, label = true }) {
  const { me, data, run } = useApp();
  const running = data.time.find((t) => t.user_id === me.id && t.started_at && !t.ended_at);
  const on = running?.brief_id === brief.id;
  const before = data.time.some((t) => t.user_id === me.id && t.brief_id === brief.id);
  if (isDone(brief) || brief.status === 'brouillon') return null;
  const other = running && !on && data.briefs.find((b) => b.id === running.brief_id);
  return on
    ? <Btn small={small} kind="pause" title="Mettre ce projet en pause" onClick={(e) => { e.stopPropagation(); run(() => api.stopTimer(), `« ${brief.project_name} » en pause`); }}><Icon name="pause" size={13} />{label && ' Pause'}</Btn>
    : <Btn small={small} kind="play" title={other ? `Met « ${other.project_name} » en pause et chronomètre ce projet` : 'Chronométrer ce projet'}
      onClick={(e) => { e.stopPropagation(); run(() => api.startTimer({ brief_id: brief.id, activity: me.role === 'commercial' ? 'Gestion de projet' : 'Création graphique' }), other ? `« ${other.project_name} » en pause, chrono sur « ${brief.project_name} »` : `Chrono lancé sur « ${brief.project_name} »`); }}>
      <Icon name="play" size={12} />{label && (before ? ' Reprendre' : ' Chrono')}</Btn>;
}

export function useNow(ms = 30000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

/** Chronomètre : je lance, je change de projet, j'arrête. Le temps part dans mon rapport du jour. */
export function TimerWidget({ compact }) {
  const { me, data, run, clientName } = useApp();
  const now = useNow(15000);
  const [picking, setPicking] = useState(false);
  const briefs = myActiveBriefs(data, me);
  const [form, setForm] = useState({ brief_id: '', activity: me.role === 'commercial' ? 'Gestion de projet' : 'Création graphique' });
  const running = data.time.find((t) => t.user_id === me.id && t.started_at && !t.ended_at);
  const rb = running && data.briefs.find((b) => b.id === running.brief_id);

  if (running && !picking) {
    return (
      <div className={`timer on ${compact ? 'compact' : ''}`}>
        <span className="rec" aria-hidden="true" />
        <div style={{ minWidth: 0, flex: 1 }}>
          <b className="num">{fmtMinutes(entryMinutes(running, now))}</b>
          <small>{rb ? `${rb.project_name} · ${clientName(rb.client_id)}` : running.activity}</small>
        </div>
        <button type="button" className="icon-btn" title="Changer de tâche" aria-label="Changer de tâche" onClick={() => setPicking(true)}><Icon name="edit" size={14} /></button>
        <button type="button" className="icon-btn dark" title="Arrêter le chrono" aria-label="Arrêter le chrono" onClick={() => run(() => api.stopTimer(), 'Temps enregistré dans votre rapport du jour')}><Icon name="stop" size={13} /></button>
      </div>
    );
  }
  if (!picking) {
    const paused = pausedBriefs(data, me).slice(0, 3);
    return (
      <div className="stack" style={{ gap: 6 }}>
        <button type="button" className={`timer ${compact ? 'compact' : ''}`} onClick={() => setPicking(true)}>
          <span className="play"><Icon name="play" size={12} /></span>
          <span><b>Lancer le chrono</b><small>Le temps alimente le rapport de 17 h</small></span>
        </button>
        {paused.length > 0 && !compact && (
          <div className="paused" aria-label="Projets en pause">
            <small className="faint">En pause :</small>
            {paused.map((b) => <button key={b.id} type="button" className="paused-chip" title={`Reprendre « ${b.project_name} »`} onClick={() => run(() => api.startTimer({ brief_id: b.id, activity: form.activity }), `Chrono repris sur « ${b.project_name} »`)}><Icon name="play" size={10} /> {b.project_name}</button>)}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="timer pick">
      <label className="label" htmlFor="tm-brief">Sur quel projet ?</label>
      <select id="tm-brief" className="input sm" value={form.brief_id} onChange={(e) => setForm({ ...form, brief_id: e.target.value })}>
        <option value="">Hors projet (interne)</option>
        {briefs.map((b) => <option key={b.id} value={b.id}>B-{b.number} · {b.project_name} ({clientName(b.client_id)})</option>)}
      </select>
      <select className="input sm" aria-label="Activité" value={form.activity} onChange={(e) => setForm({ ...form, activity: e.target.value })}>
        {ACTIVITIES.map((a) => <option key={a}>{a}</option>)}
      </select>
      <div className="row">
        <Btn kind="dark" small onClick={() => run(() => api.startTimer({ brief_id: form.brief_id ? Number(form.brief_id) : null, activity: form.activity }), 'Chrono lancé').then(() => setPicking(false))}><Icon name="play" size={12} /> Démarrer</Btn>
        <Btn kind="ghost" small onClick={() => setPicking(false)}>Annuler</Btn>
      </div>
    </div>
  );
}

/** Le chrono flotte en bas à gauche quand une fiche projet est ouverte : il reste visible et se met en pause d'un clic. */
export function FloatingTimer() {
  const { me, data, run, clientName } = useApp();
  const now = useNow(15000);
  const running = data.time.find((t) => t.user_id === me.id && t.started_at && !t.ended_at);
  if (!running) return null;
  const rb = data.briefs.find((b) => b.id === running.brief_id);
  return (
    <div className="timer-float" role="status" aria-label="Chrono en cours">
      <span className="rec" aria-hidden="true" />
      <span className="tf-txt"><b className="num">{fmtMinutes(entryMinutes(running, now))}</b><small>{rb ? `${rb.project_name} · ${clientName(rb.client_id)}` : running.activity}</small></span>
      <button type="button" className="icon-btn" title="Mettre en pause" aria-label="Mettre le chrono en pause" onClick={() => run(() => api.stopTimer(), 'Chrono en pause, temps enregistré')}><Icon name="pause" size={14} /></button>
    </div>
  );
}

function PresenceSelect() {
  const { me, run } = useApp();
  return (
    <select className={`presence-select p-${PRESENCE[me.presence]?.tone}`} aria-label="Mon statut" value={me.presence}
      onChange={(e) => run(() => api.setPresence(e.target.value), `Statut : ${PRESENCE[e.target.value].label}`)}>
      {Object.entries(PRESENCE).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
    </select>
  );
}

const hm = (s) => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + m; };
const clock = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
/** Le chrono de la journée : depuis l'ouverture de l'app le matin jusqu'au soir. */
function DayClock() {
  const { me, data, run, reload, toast } = useApp();
  const now = useNow(30000);
  const w = (data.workdays || []).find((x) => x.user_id === me.id && x.day === todayISO());
  if (!w?.first_at) return null;
  const h = data.settings?.hours || { start: '08:30', lunch: '12:30', back: '13:30', end: '17:30' };
  const end = w.ended_at ? Date.parse(w.ended_at) : now;
  let mins = Math.max(0, Math.round((end - Date.parse(w.first_at)) / 60000));
  const d0 = new Date(w.first_at); const base = new Date(d0); base.setHours(0, 0, 0, 0);
  const lunchA = base.getTime() + hm(h.lunch) * 60000; const lunchB = base.getTime() + hm(h.back) * 60000;
  mins -= Math.max(0, Math.min(end, lunchB) - Math.max(Date.parse(w.first_at), lunchA)) / 60000 | 0;
  const target = (hm(h.lunch) - hm(h.start)) + (hm(h.end) - hm(h.back));
  const nd = new Date(now); const nowMin = nd.getHours() * 60 + nd.getMinutes();
  const weekend = [0, 6].includes(nd.getDay());
  const over = !w.ended_at && (weekend || nowMin > hm(h.end) + 15);
  const pct = Math.min(100, Math.round((mins / target) * 100));
  const endDay = async () => {
    const ok = await run(() => api.endDay());
    if (ok) { reload?.(); toast('Bonne soirée ! Le chrono de la journée est arrêté.'); window.dispatchEvent(new CustomEvent('factorama:brio', { detail: { text: 'Journée bouclée. Bravo, et à demain !', gag: 'dance' } })); }
  };
  return (
    <div className={`dayclock ${over ? 'over' : ''} ${w.ended_at ? 'ended' : ''}`} title={`Journée commencée à ${clock(w.first_at)}. Horaires : ${h.start}–${h.lunch} et ${h.back}–${h.end}`}>
      <span className="dc-ic"><Icon name="clock" size={14} /></span>
      <span className="dc-txt">
        <b className="num">{w.ended_at ? `Journée finie · ${fmtMinutes(mins)}` : `Ma journée · ${fmtMinutes(mins)}`}</b>
        {(w.ended_at || over) && <small>{w.ended_at ? `Arrêtée à ${clock(w.ended_at)}` : weekend ? 'Week-end : la direction est prévenue' : 'Après l’horaire : reposez-vous'}</small>}
        {!w.ended_at && <span className="dc-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>}
      </span>
      {w.ended_at
        ? <button type="button" className="dc-btn" onClick={() => run(() => api.resumeDay()).then(() => reload?.())} title="Reprendre la journée" aria-label="Reprendre la journée"><Icon name="play" size={13} /></button>
        : <button type="button" className="dc-btn" onClick={endDay} title="Fin de journée : arrête tous les chronos" aria-label="Fin de journée"><Icon name="finish" size={13} /></button>}
    </div>
  );
}

const COUNT_HINT = { dash: 'livraisons à valider', board: 'briefs à démarrer', chat: 'messages non lus', briefs: 'livraisons à valider', trafic: 'projets à attribuer', home: 'nouveautés à la une' };

export default function Sidebar({ view }) {
  const { me, data, go, signOut, toggleNotifs } = useApp();
  const unread = data.notifications.filter((n) => !n.read).length;
  const chatUnread = totalUnread(unreadCounts(data, me));
  const mine = (b) => (me.role === 'crea' ? b.assignees.includes(me.id) : b.created_by === me.id);
  const counts = {
    dash: data.briefs.filter((b) => mine(b) && b.status === 'relecture').length,
    board: data.briefs.filter((b) => mine(b) && b.status === 'envoye').length,
    chat: chatUnread,
    briefs: data.briefs.filter((b) => b.status === 'relecture').length,
    trafic: data.briefs.filter((b) => b.status === 'envoye' && !b.dispatch_at).length,
  };

  return (
    <aside className="side">
      <div className="spread" style={{ flexWrap: 'nowrap' }}>
        <Brand />
        <button type="button" className="icon-btn" onClick={toggleNotifs} aria-label={`Notifications (${unread} non lues)`}>
          <Icon name="bell" size={17} />
          {unread > 0 && <span className="dot num">{unread > 99 ? '99+' : unread}</span>}
        </button>
      </div>
      <button type="button" className="search-btn" onClick={() => window.dispatchEvent(new Event('factorama:search'))} title="Recherche éclair (Ctrl + K ou /)">
        <Icon name="search" size={16} /><span>Rechercher…</span><kbd>Ctrl K</kbd>
      </button>
      {NAV[me.role].filter((x) => x[4] === 'cta').map(([v, label, icon]) => (
        <button key={v} type="button" className={`nav-cta ${view === v ? 'on' : ''}`} onClick={() => go(v)} aria-current={view === v ? 'page' : undefined}><Icon name={icon} size={18} /> {label}</button>
      ))}
      <nav className="nav" aria-label="Navigation">
        {NAV[me.role].filter((x) => x[4] !== 'cta').map(([v, label, icon, color, group], i, list) => (
          <Fragment key={v}>
            {group && group !== list[i - 1]?.[4] && <span className="nav-group">{group}</span>}
            <button type="button" className={`c-${color}`} onClick={() => go(v)} aria-current={view === v ? 'page' : undefined}>
              <span className="ni"><Icon name={icon} size={17} /></span> <span>{label}</span>
              {counts[v] ? <span className={`count num ${v === 'chat' || v === 'dash' || v === 'board' || v === 'trafic' ? 'hot' : ''}`} title={COUNT_HINT[v]}>{counts[v]}</span> : null}
            </button>
          </Fragment>
        ))}
      </nav>
      <div className="side-foot">
        <DayClock />
        <TimerWidget />
        <div className="me">
          <button type="button" className="me-link" onClick={() => go('me')} title="Mon espace" aria-current={view === 'me' ? 'page' : undefined}>
            <Avatar person={me} presence={me.presence} />
            <span style={{ minWidth: 0 }}><b>{me.full_name}</b><span>{me.job_title || ROLE_LABEL[me.role]}</span><BadgeRow userId={me.id} max={3} /></span>
          </button>
          <button type="button" className="icon-btn" style={{ marginLeft: 'auto', width: 32, height: 32, flex: 'none' }} onClick={signOut} aria-label="Se déconnecter" title="Se déconnecter">
            <Icon name="logout" size={15} />
          </button>
        </div>
        <PresenceSelect />
      </div>
    </aside>
  );
}
