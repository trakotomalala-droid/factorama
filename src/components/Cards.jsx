import { useEffect, useRef, useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { BRIEF_KINDS } from '../lib/constants.js';
import { cardOrder, cardState, cardVars, countdown, currentTask, mySeconds, runningEntry, sections, tasksFor, fmtClock } from '../lib/cards.js';
import { dossierLabel, fmtOral } from '../lib/utils.js';
import { ICON } from './Notifications.jsx';
import { ClientLogo } from './Social.jsx';
import { useNow } from './Sidebar.jsx';
import { Avatar, Empty, Icon } from './ui.jsx';

/**
 * Effet « carte de collection » : la carte penche vers la souris et un reflet holographique la suit.
 * Inspiré de la lumière des cartes FC27, sans leur forme. Rien ne bouge si l'ordinateur demande moins d'animations.
 */
export function useTilt(max = 6) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let raf = 0;
    const move = (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width; const y = (e.clientY - r.top) / r.height;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
        el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
        el.style.setProperty('--ry', `${((x - 0.5) * 2 * max).toFixed(2)}deg`);
        el.style.setProperty('--rx', `${((0.5 - y) * 2 * max).toFixed(2)}deg`);
      });
    };
    const leave = () => { cancelAnimationFrame(raf); el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => { cancelAnimationFrame(raf); el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); };
  }, [max]);
  return ref;
}

const STATE_PILL = {
  urgent: ['bolt', 'Urgent'], late: ['clock', 'En retard'], crit: ['clock', 'Dernière ligne droite'], soon: ['clock', 'Bientôt'],
  dispatch: ['team', 'À attribuer'], done: ['check', 'Terminé'],
};

/** La bulle de notification qui sort au-dessus d'une carte (la plus récente non lue du projet). */
function CardPop({ b }) {
  const { me, data, reload } = useApp();
  const list = data.notifications.filter((n) => !n.read && n.brief_id === b.id);
  const unreadChat = data.messages.filter((m) => m.channel === `brief:${b.id}` && m.author_id && m.author_id !== me.id && m.kind !== 'system' && m.created_at > (data.reads[`brief:${b.id}`] || '')).length;
  if (!list.length) return unreadChat ? <span className="bc-chatdot num" title={`${unreadChat} message${unreadChat > 1 ? 's' : ''} non lu${unreadChat > 1 ? 's' : ''}`}><Icon name="chat" size={11} />{unreadChat}</span> : null;
  const n = list[0];
  return (
    <span className="bc-pop" role="status">
      <span className="bc-pop-ic"><Icon name={ICON[n.kind] || 'bell'} size={12} /></span>
      <span className="bc-pop-txt">{n.body}</span>
      {list.length > 1 && <span className="bc-pop-n num">+{list.length - 1}</span>}
      <button type="button" className="bc-pop-x" aria-label="Marquer comme lu" onClick={(e) => { e.stopPropagation(); api.markNotifsRead(list.map((x) => x.id)).then(reload).catch(() => {}); }}><Icon name="x" size={10} /></button>
    </span>
  );
}

/** Une carte fermée : on sait en deux secondes de quoi il s'agit, pour quand, et où on en est. */
export function BriefCard({ b, big }) {
  const { me, data, people, open, prefs } = useApp();
  const now = useNow(15000);
  const hours = data.settings.hours;
  const state = cardState(b, hours, now);
  const ref = useTilt(big ? 4 : 7);
  const client = data.clients.find((c) => c.id === b.client_id);
  const tasks = tasksFor(b, me);
  const done = tasks.filter((t) => t.done_at).length;
  const modifs = tasks.filter((t) => !t.done_at && t.rev > 0).length;
  const waiting = tasks.filter((t) => t.done_at && !t.validated_at).length;
  const cur = state !== 'done' && state !== 'dispatch' ? currentTask(b, me, data) : null;
  const run = runningEntry(data, me);
  const live = run && run.brief_id === b.id;
  const team = (b.assignees.length ? b.assignees : b.proposed || []).map(people).filter(Boolean);
  const k = BRIEF_KINDS[b.kind];
  const pill = live ? ['play', 'En cours'] : STATE_PILL[state];
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  return (
    <article ref={ref} className={`bcard s-${state} ${live ? 'live' : ''} ${big ? 'big' : ''} ${prefs.motion === false ? 'still' : ''}`} style={cardVars(b)}>
      <CardPop b={b} />
      <button type="button" className="bc-hit" onClick={() => open(b.id)} aria-label={`Ouvrir la carte « ${b.project_name} »`}>
        <span className="bc-glow" aria-hidden="true" />
        <span className="bc-shine" aria-hidden="true" />
        <span className="bc-head">
          <ClientLogo client={client || { name: '?' }} size={big ? 46 : 38} />
          <span className="bc-client"><b>{client?.name || 'Sans client'}</b><span>{dossierLabel(b)}</span></span>
          {pill && <span className={`bc-state ${live ? 'on' : ''}`}><Icon name={pill[0]} size={11} />{pill[1]}</span>}
        </span>
        <span className="bc-title">{b.project_name}</span>
        <span className="bc-kind">{k && <><Icon name={k.icon} size={11} /> {k.short}</>}{b.version > 1 ? ` · V${b.version}` : ''}</span>
        {cur && (
          <span className={`bc-now ${live ? 'on' : ''}`}>
            <span className="bc-now-l"><small>{live ? 'En ce moment' : 'Prochaine tâche'}</small><b>{cur.title}</b></span>
            {cur.rev > 0 && <span className="bc-modif">Modif n°{cur.rev}</span>}
            {live && <LiveClock taskId={cur.id} />}
          </span>
        )}
        {state === 'dispatch' && <span className="bc-now"><span className="bc-now-l"><small>Proposé par le commercial</small><b>{team.map((p) => p.full_name.split(' ')[0]).join(', ') || 'personne'}</b></span></span>}
        {state === 'done' && <span className="bc-now"><span className="bc-now-l"><small>Projet bouclé</small><b>{tasks.length} tâche{tasks.length > 1 ? 's' : ''} livrée{tasks.length > 1 ? 's' : ''}</b></span></span>}
        {tasks.length > 0 && state !== 'done' && (
          <span className="bc-progress">
            <span className="bc-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
            <span className="bc-meta"><span className="num">{done}/{tasks.length} tâches</span>
              {modifs > 0 && <span className="bc-tag red">{modifs} modif{modifs > 1 ? 's' : ''}</span>}
              {waiting > 0 && <span className="bc-tag">{waiting} à valider</span>}
            </span>
          </span>
        )}
        <span className="bc-foot">
          <span className="bc-due"><Icon name={state === 'done' ? 'check' : 'clock'} size={12} />{state === 'done' ? 'Terminé' : countdown(b, hours, now)}</span>
          {b.oral_at && !b.oral_done_at && state !== 'done' && <span className="bc-oral" title={`Brief oral : ${fmtOral(b)}`}><Icon name="mic" size={11} /></span>}
          <span className="bc-team">{team.slice(0, 3).map((p) => <Avatar key={p.id} person={p} small />)}</span>
        </span>
      </button>
    </article>
  );
}

function LiveClock({ taskId }) {
  const { me, data } = useApp();
  const now = useNow(1000);
  return <span className="bc-clock num">{fmtClock(mySeconds(data, me, taskId, now))}</span>;
}

const SECTION = {
  urgent: ['Urgences', 'bolt', 'Elles restent ici, en grand, tant que personne ne les a démarrées.'],
  dispatch: ['À attribuer', 'team', 'Le commercial a fait une proposition : à vous de confirmer qui s’en occupe.'],
  doing: ['En cours', 'play', ''],
  todo: ['À démarrer', 'flag', ''],
  review: ['En attente de validation', 'search', 'Tout est livré : le commercial valide ou demande une modif.'],
  done: ['Terminés', 'check', 'Grisés, mais toujours consultables.'],
};

/** Le tableau de cartes : urgences en grand tout en haut, puis les projets par étape, les terminés grisés en bas. */
export function CardBoard({ list, order = ['urgent', 'dispatch', 'doing', 'todo', 'review', 'done'], emptyText = 'Aucune carte pour l’instant.', doneMax = 6 }) {
  const { me, data } = useApp();
  const now = useNow(30000);
  const [allDone, setAllDone] = useState(false);
  const sec = sections(list, me, data.settings.hours, now);
  cardOrder.ids = order.flatMap((k) => sec[k]).map((b) => b.id);
  if (!list.length) return <Empty mood="accueil"><p>{emptyText}</p></Empty>;
  return (
    <div className="cboard">
      {order.filter((k) => sec[k].length).map((k) => {
        const items = k === 'done' && !allDone ? sec[k].slice(0, doneMax) : sec[k];
        return (
          <section key={k} className={`csec csec-${k}`} aria-label={SECTION[k][0]}>
            <div className="csec-head">
              <h2><span className="csec-ic"><Icon name={SECTION[k][1]} size={14} /></span>{SECTION[k][0]}<span className="count num">{sec[k].length}</span></h2>
              {SECTION[k][2] && <p className="small faint">{SECTION[k][2]}</p>}
            </div>
            <div className={`cgrid ${k === 'urgent' ? 'urgent-grid' : ''}`}>
              {items.map((b, i) => <div key={b.id} className="cslot" style={{ '--i': i }}><BriefCard b={b} big={k === 'urgent'} /></div>)}
            </div>
            {k === 'done' && sec.done.length > doneMax && <button type="button" className="linkish small" onClick={() => setAllDone((x) => !x)}>{allDone ? 'Réduire' : `Voir les ${sec.done.length} projets terminés`}</button>}
          </section>
        );
      })}
    </div>
  );
}

/** Une ligne de liste aux couleurs de la carte (retour 1 : toute la ligne colorée par catégorie, grisée une fois finie). */
export const rowVars = cardVars;
