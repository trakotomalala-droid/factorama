import { useState } from 'react';
import { useApp } from '../App.jsx';
import { LEAVE_KINDS, PRESENCE } from '../lib/constants.js';
import { cardState, cardVars, countdown, runningEntry } from '../lib/cards.js';
import { fmtDate, isActive, leaveToday, todayISO } from '../lib/utils.js';
import { BriefCard, CardBoard } from '../components/Cards.jsx';
import { creaLoad, PlanningCalendar } from '../components/Planning.jsx';
import { useNow } from '../components/Sidebar.jsx';
import { Avatar, FilterChips, Icon, NumberTicker } from '../components/ui.jsx';

/** Heure locale « 8 h 12 ». */
const hhmm = (iso) => (iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ') : '');

/** Le chrono qui tourne, à la seconde. */
function Tick({ since }) {
  const now = useNow(1000);
  const sec = Math.max(0, Math.floor((now - Date.parse(since)) / 1000));
  const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60); const s2 = sec % 60;
  return <span className="num">{h ? `${h}:` : ''}{String(m).padStart(h ? 2 : 1, '0')}:{String(s2).padStart(2, '0')}</span>;
}

/** Une petite carte projet dans le couloir d'un créa : sa tâche en cours, puis celles qui attendent. */
function LaneCard({ b, u, run, i }) {
  const { data, open } = useApp();
  const now = useNow(30000);
  const state = cardState(b, data.settings.hours, now);
  const client = data.clients.find((c) => c.id === b.client_id);
  const mine = (b.tasks || []).filter((t) => !t.assignee_id || t.assignee_id === u.id);
  const live = run && run.brief_id === b.id ? mine.find((t) => t.id === run.task_id) || null : null;
  const todo = mine.filter((t) => !t.done_at && t.id !== live?.id).sort((x, y) => (y.rev > 0) - (x.rev > 0));
  const waiting = mine.filter((t) => t.done_at && !t.validated_at);
  const done = mine.filter((t) => t.done_at).length;
  return (
    <button type="button" className={`lcard s-${state} ${live ? 'live' : ''}`} style={{ ...cardVars(b), '--i': i }} onClick={() => open(b.id)} aria-label={`Ouvrir la carte « ${b.project_name} »`}>
      <span className="lc-head"><b>{client?.name || 'Sans client'}</b><span className="lc-due"><Icon name="clock" size={10} /> {countdown(b, data.settings.hours, now)}</span></span>
      <span className="lc-title">{b.project_name}</span>
      {live ? (
        <span className="lc-now"><i className="lc-rec" /><span><small>En ce moment</small><b>{live.title}</b></span>{run && <span className="lc-clock">{run.started_at && <Tick since={run.started_at} />}</span>}</span>
      ) : run && run.brief_id === b.id ? (
        <span className="lc-now"><i className="lc-rec" /><span><small>En ce moment</small><b>Sur le projet</b></span></span>
      ) : null}
      {todo.length > 0 && (
        <span className="lc-list">
          <small>{live ? 'Ensuite' : 'En attente'} · {todo.length}</small>
          {todo.slice(0, 3).map((t) => <span key={t.id} className={`lc-task ${t.rev > 0 ? 'modif' : ''} ${t.kind === 'tournage' ? 'shoot' : ''}`}>{t.rev > 0 && <em>Modif {t.rev}</em>}{t.kind === 'tournage' && <Icon name="video" size={10} />}{t.title}</span>)}
          {todo.length > 3 && <span className="lc-more">+ {todo.length - 3} autre{todo.length - 3 > 1 ? 's' : ''}</span>}
        </span>
      )}
      {waiting.length > 0 && <span className="lc-wait"><Icon name="pin" size={10} /> {waiting.length} à valider par le commercial</span>}
      <span className="lc-bar" aria-hidden="true"><i style={{ width: `${mine.length ? (done / mine.length) * 100 : 0}%` }} /></span>
    </button>
  );
}

/** Un couloir par créa : qui il est, s'il est là, sa charge, puis ses cartes projet (celle en cours d'abord). */
function TeamAvailability({ creas }) {
  const { data } = useApp();
  const now = useNow(30000);
  const today = todayISO();
  const [openIds, setOpenIds] = useState(() => new Set(creas.map((u) => u.id)));
  const toggle = (id) => setOpenIds((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <div className="lanes">
      {creas.map((u, ui) => {
        const l = creaLoad(data, u.id);
        const leave = leaveToday(data.leaves, u.id);
        const day = (data.workdays || []).find((w) => w.user_id === u.id && w.day === today);
        const online = (data.online || []).includes(u.id);
        const run = runningEntry(data, u);
        const soonLeave = data.leaves.find((x) => x.user_id === u.id && x.start_date > today && x.start_date <= fmtISO(now + 14 * 864e5));
        const tone = leave ? 'crit' : l.level.tone;
        const cards = [...l.active].sort((a, b) => (b.id === run?.brief_id) - (a.id === run?.brief_id) || (a.deadline || '9').localeCompare(b.deadline || '9'));
        const isOpen = openIds.has(u.id);
        return (
          <section key={u.id} className={`lane t-${tone} ${run ? 'busy' : ''} ${isOpen ? 'open' : ''}`} style={{ '--i': ui }}>
            <button type="button" className="lane-head" onClick={() => toggle(u.id)} aria-expanded={isOpen}>
              <Avatar person={u} presence={leave ? 'conge' : u.presence} />
              <span className="lane-who"><b>{u.full_name}</b><small>{u.job_title || 'Créa'}</small></span>
              <span className={`pill t-${leave ? 'crit' : PRESENCE[u.presence]?.tone || 'neutral'}`}>{leave ? LEAVE_KINDS[leave.kind] : PRESENCE[u.presence]?.label || 'Au travail'}</span>
              <small className="lane-meta">{online ? <><i className="online-dot" /> en ligne</> : 'hors ligne'}{day ? ` · arrivé(e) à ${hhmm(day.first_at)}` : ''}</small>
              <span className="lane-load">
                <span className="cp-meter" aria-hidden="true"><i className={`t-${tone}`} style={{ width: `${leave ? 100 : l.level.pct}%` }} /></span>
                <small><b>{leave ? 'Absent(e)' : l.level.label}</b> · {l.active.length} projet{l.active.length > 1 ? 's' : ''} · {l.openTasks.length} tâche{l.openTasks.length > 1 ? 's' : ''}{soonLeave ? ` · absent(e) dès le ${fmtDate(soonLeave.start_date, { day: 'numeric', month: 'short' })}` : ''}</small>
              </span>
              <span className="lane-chev"><Icon name="chevron-down" size={16} /></span>
            </button>
            <div className="lane-body"><div className="lane-inner">
              {cards.length ? <div className="lane-cards">{cards.map((b, i) => <LaneCard key={b.id} b={b} u={u} run={run} i={i} />)}</div>
                : <p className="lane-empty"><Icon name="smile" size={14} /> Aucun projet : {u.full_name.split(' ')[0]} est libre.</p>}
            </div></div>
          </section>
        );
      })}
    </div>
  );
}
const fmtISO = (t) => new Date(t).toISOString().slice(0, 10);

/**
 * L'écran de la responsable trafic : ce qui attend une attribution, qui est libre, la charge de chacun,
 * et le planning de l'équipe. Elle décide qui fait quoi ; le commercial propose seulement.
 */
export default function Trafic() {
  const { data } = useApp();
  const now = useNow(30000);
  const [scope, setScope] = useState('actifs');
  const creas = data.users.filter((u) => u.active && (u.role === 'crea' || (u.role === 'admin' && u.takes_briefs)));
  const live = data.briefs.filter((b) => b.status !== 'brouillon');
  const pending = live.filter((b) => cardState(b, data.settings.hours, now) === 'dispatch');
  const urgent = live.filter((b) => ['urgent', 'late', 'crit'].includes(cardState(b, data.settings.hours, now)));
  const free = creas.filter((u) => !leaveToday(data.leaves, u.id) && creaLoad(data, u.id).active.length <= 2);
  const late = live.filter((b) => cardState(b, data.settings.hours, now) === 'late');
  const list = scope === 'actifs' ? live.filter((b) => isActive(b) && b.dispatch_at) : scope === 'urgences' ? urgent.filter((b) => b.dispatch_at) : live.filter((b) => b.dispatch_at);
  const stats = [
    ['À attribuer', pending.length, 'violet', 'team', pending.length > 0],
    ['Urgences et deadlines proches', urgent.length, 'coral', 'bolt', urgent.length > 0],
    ['Créas disponibles', free.length, 'green', 'smile', false],
    ['En retard', late.length, 'amber', 'clock', late.length > 0],
  ];
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Le trafic</h1>
          <p className="sub">{pending.length ? `${pending.length} brief${pending.length > 1 ? 's' : ''} à attribuer. ` : 'Tout est attribué. '}Vous décidez qui fait quoi : le commercial propose, vous confirmez.</p>
        </div>
      </div>
      <div className="stats">
        {stats.map(([label, n, color, icon, hot]) => <div key={label} className={`stat c-${color} ${hot ? 'hot' : ''}`}><span className="stat-ic"><Icon name={icon} size={16} /></span><b className="num"><NumberTicker value={n} /></b><span>{label}</span></div>)}
      </div>

      {pending.length > 0 && (
        <section className="card card-pad stack trafic-pending" style={{ gap: 12 }}>
          <div className="spread"><h2 className="row" style={{ gap: 8 }}><Icon name="team" /> À attribuer</h2><span className="small faint">Ouvrez la carte : le choix des créas est en haut, avec leur charge.</span></div>
          <div className="cgrid">{pending.map((b) => <div key={b.id} className="cslot"><BriefCard b={b} big={b.priority === 'urgente'} /></div>)}</div>
        </section>
      )}

      <section className="card card-pad stack" style={{ gap: 12 }}>
        <div className="spread"><h2 className="row" style={{ gap: 8 }}><Icon name="smile" /> Qui est disponible ?</h2><span className="small faint">Chaque créa, ses cartes et sa tâche en cours, en direct. Cliquez sur un nom pour replier.</span></div>
        <TeamAvailability creas={creas} />
      </section>

      <section className="card card-pad stack" style={{ gap: 10 }}>
        <PlanningCalendar users={creas} title="Planning de l’équipe : projets, briefs oraux, absences" />
      </section>

      <div className="spread" style={{ marginTop: 6 }}>
        <h2>Les projets en circulation</h2>
        <FilterChips label="Quels projets" value={scope} onChange={(v) => setScope(v || 'actifs')} options={[['actifs', 'En cours'], ['urgences', 'Urgences'], ['tous', 'Tous, avec les terminés']]} />
      </div>
      <CardBoard list={list} order={['urgent', 'doing', 'todo', 'review', 'done']} emptyText="Aucun projet ici." />
    </div>
  );
}
