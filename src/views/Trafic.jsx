import { useState } from 'react';
import { useApp } from '../App.jsx';
import { LEAVE_KINDS, PRESENCE } from '../lib/constants.js';
import { cardState, countdown, runningEntry } from '../lib/cards.js';
import { fmtDate, isActive, leaveToday, todayISO } from '../lib/utils.js';
import { BriefCard, CardBoard } from '../components/Cards.jsx';
import { creaLoad, PlanningCalendar } from '../components/Planning.jsx';
import { useNow } from '../components/Sidebar.jsx';
import { Avatar, FilterChips, Icon, NumberTicker } from '../components/ui.jsx';

/** Heure locale « 8 h 12 ». */
const hhmm = (iso) => (iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ') : '');

/** Une ligne par créa : présent ou non, depuis quand, sur quoi, combien de projets, ses congés. */
function TeamAvailability({ creas }) {
  const { data, people, open } = useApp();
  const now = useNow(30000);
  const today = todayISO();
  return (
    <div className="avail">
      {creas.map((u) => {
        const l = creaLoad(data, u.id);
        const leave = leaveToday(data.leaves, u.id);
        const day = (data.workdays || []).find((w) => w.user_id === u.id && w.day === today);
        const online = (data.online || []).includes(u.id);
        const run = runningEntry(data, u);
        const rb = run && data.briefs.find((b) => b.id === run.brief_id);
        const rt = rb && (rb.tasks || []).find((t) => t.id === run.task_id);
        const soonLeave = data.leaves.find((x) => x.user_id === u.id && x.start_date > today && x.start_date <= fmtISO(now + 14 * 864e5));
        const tone = leave ? 'crit' : l.level.tone;
        return (
          <div key={u.id} className={`avail-row t-${tone}`}>
            <span className="avail-who">
              <Avatar person={u} presence={leave ? 'conge' : u.presence} />
              <span><b>{u.full_name}</b><small>{u.job_title || 'Créa'}</small></span>
            </span>
            <span className="avail-state">
              <span className={`pill t-${leave ? 'crit' : PRESENCE[u.presence]?.tone || 'neutral'}`}>{leave ? LEAVE_KINDS[leave.kind] : PRESENCE[u.presence]?.label || 'Au travail'}</span>
              <small>{online ? <><i className="online-dot" /> en ligne</> : 'hors ligne'}{day ? ` · arrivé(e) à ${hhmm(day.first_at)}` : ''}</small>
            </span>
            <span className="avail-now">
              {rb ? <button type="button" className="linkish" onClick={() => open(rb.id)}><i className="rec inline" /> {rt ? `${rt.title} · ` : ''}{rb.project_name}</button> : <small className="faint">Pas de chrono en cours</small>}
            </span>
            <span className="avail-load">
              <span className="cp-meter" aria-hidden="true"><i className={`t-${tone}`} style={{ width: `${leave ? 100 : l.level.pct}%` }} /></span>
              <small><b>{leave ? 'Absent(e)' : l.level.label}</b> · {l.active.length} projet{l.active.length > 1 ? 's' : ''} · {l.openTasks.length} tâche{l.openTasks.length > 1 ? 's' : ''}{l.late.length ? ` · ${l.late.length} en retard` : ''}</small>
              {soonLeave && <small className="warn-text">Absent(e) dès le {fmtDate(soonLeave.start_date, { day: 'numeric', month: 'short' })}</small>}
            </span>
            <span className="avail-next">
              {l.next ? <small>Prochaine deadline : <b>{l.next.project_name}</b> · {countdown(l.next, data.settings.hours, now)}</small> : <small className="faint">Aucune deadline</small>}
            </span>
            <span className="avail-cards">{l.active.slice(0, 4).map((b) => <button key={b.id} type="button" className="mini-card" style={{ '--mc': `var(--k-${b.kind})` }} title={b.project_name} onClick={() => open(b.id)} aria-label={`Ouvrir ${b.project_name}`}>{(people(b.created_by)?.full_name || '?')[0]}</button>)}</span>
          </div>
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
        <div className="spread"><h2 className="row" style={{ gap: 8 }}><Icon name="smile" /> Qui est disponible ?</h2><span className="small faint">Présence, chrono en cours, charge, congés : en direct</span></div>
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
