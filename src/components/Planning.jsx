import { useMemo, useState } from 'react';
import { useApp } from '../App.jsx';
import { LEAVE_KINDS } from '../lib/constants.js';
import { daysUntil, fmtDate, fmtOral, isActive, leaveToday, localISO, todayISO } from '../lib/utils.js';
import { Avatar, Icon } from './ui.jsx';

/** Charge d'un créa : projets actifs, tâches ouvertes, urgences, chrono en cours. */
export function creaLoad(data, userId) {
  const active = data.briefs.filter((b) => isActive(b) && b.assignees.includes(userId));
  const openTasks = active.flatMap((b) => (b.tasks || []).filter((t) => !t.done_at && (!t.assignee_id || t.assignee_id === userId)));
  const late = active.filter((b) => b.deadline && daysUntil(b.deadline) < 0);
  const urgent = active.filter((b) => b.priority === 'urgente' || (b.deadline && daysUntil(b.deadline) <= 1));
  const running = data.time.find((t) => t.user_id === userId && t.started_at && !t.ended_at);
  const runningBrief = running && data.briefs.find((b) => b.id === running.brief_id);
  const next = active.filter((b) => b.deadline).sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
  const n = active.length;
  const level = n === 0 ? { label: 'Libre', tone: 'good', pct: 4 }
    : n <= 2 ? { label: 'Disponible', tone: 'good', pct: n * 20 }
      : n <= 4 ? { label: 'Chargé(e)', tone: 'warn', pct: n * 20 }
        : { label: 'Complet', tone: 'crit', pct: 100 };
  return { active, openTasks, late, urgent, running, runningBrief, next, level };
}

/** Carte de choix d'un créa : qui est libre, chargé, en urgence. */
export function CreaPick({ person, on, onToggle, deadline }) {
  const { data } = useApp();
  const l = creaLoad(data, person.id);
  const leave = leaveToday(data.leaves, person.id);
  const away = deadline && data.leaves.find((x) => x.user_id === person.id && x.start_date <= deadline && x.end_date >= todayISO());
  return (
    <button type="button" className={`person crea-pick ${on ? 'on' : ''}`} aria-pressed={on} onClick={onToggle}>
      <Avatar person={person} presence={leave ? 'conge' : person.presence} />
      <span className="cp-body">
        <span className="cp-top"><b>{person.full_name}{person.role === 'admin' ? ' (Direction)' : ''}</b>
          <span className={`pill t-${leave ? 'crit' : l.level.tone}`}>{leave ? LEAVE_KINDS[leave.kind] : l.level.label}</span></span>
        <span className="cp-meter" aria-hidden="true"><i className={`t-${l.level.tone}`} style={{ width: `${leave ? 100 : l.level.pct}%` }} /></span>
        <small>{l.active.length} projet{l.active.length > 1 ? 's' : ''} · {l.openTasks.length} tâche{l.openTasks.length > 1 ? 's' : ''} ouverte{l.openTasks.length > 1 ? 's' : ''}
          {l.next ? ` · prochaine deadline ${fmtDate(l.next.deadline, { day: 'numeric', month: 'short' })}` : ''}</small>
        {l.runningBrief && <small className="cp-now"><span className="rec inline" /> En ce moment : {l.runningBrief.project_name}</small>}
        {l.urgent.length > 0 && !leave && <small className="warn-text"><Icon name="bolt" size={12} /> {l.urgent.length} urgence{l.urgent.length > 1 ? 's' : ''}{l.late.length ? `, dont ${l.late.length} en retard` : ''}</small>}
        {away && !leave && <small className="warn-text">Absent(e) du {fmtDate(away.start_date)} au {fmtDate(away.end_date)}</small>}
      </span>
      <span className="check">{on && <Icon name="check" size={12} />}</span>
    </button>
  );
}

/** Ce qui tombe un jour donné pour une personne : deadlines, briefs oraux, absences. */
function dayItems(data, userId, day) {
  const mine = data.briefs.filter((b) => b.status !== 'brouillon' && b.status !== 'termine' && b.assignees.includes(userId));
  const items = [];
  for (const b of mine) {
    if (b.deadline === day && b.status !== 'livre') items.push({ kind: 'deadline', b, label: `Deadline · ${b.project_name}` });
    if (b.oral_at?.startsWith(day) && !b.oral_done_at) items.push({ kind: 'oral', b, label: `Brief oral ${b.oral_at.slice(11)} · ${b.project_name}${b.oral_place ? ` (${b.oral_place})` : ''}` });
    for (const t of b.tasks || []) if (!t.done_at && t.deadline === day && t.deadline !== b.deadline && (!t.assignee_id || t.assignee_id === userId)) items.push({ kind: 'task', b, task: t, label: `${t.title} · ${b.project_name}` });
  }
  // Dans la journée : les briefs oraux d'abord (par heure), puis les tâches, puis les deadlines.
  const rank = { oral: 0, task: 1, deadline: 2 };
  return items.sort((x, y) => rank[x.kind] - rank[y.kind] || (x.kind === 'oral' ? x.b.oral_at.localeCompare(y.b.oral_at) : 0));
}

/** Petit calendrier des créas : deadlines, briefs oraux et absences sur 2 semaines. */
export function PlanningCalendar({ users, highlight = [], days = 14, title = 'Planning des créas' }) {
  const { data, open } = useApp();
  const [offset, setOffset] = useState(0);
  const list = useMemo(() => Array.from({ length: days }, (_, i) => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() + offset + i); return localISO(d); }), [days, offset]);
  const today = todayISO();
  return (
    <div className="planning">
      <div className="spread"><b className="small">{title}</b>
        <span className="row" style={{ gap: 4 }}>
          <button type="button" className="icon-btn sm" aria-label="Jours précédents" disabled={offset <= 0} onClick={() => setOffset(Math.max(0, offset - 7))}><Icon name="back" size={13} /></button>
          <button type="button" className="icon-btn sm" aria-label="Jours suivants" onClick={() => setOffset(offset + 7)}><Icon name="arrow" size={13} /></button>
        </span>
      </div>
      <div className="table-wrap">
        <table className="cal plan">
          <thead><tr><th />{list.map((d) => { const dt = new Date(`${d}T12:00:00`); const we = [0, 6].includes(dt.getDay()); return <th key={d} className={`${we ? 'we' : ''} ${d === today ? 'today' : ''}`}><span>{dt.toLocaleDateString('fr-FR', { weekday: 'narrow' })}</span>{dt.getDate()}</th>; })}</tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={highlight.includes(u.id) ? 'hl' : ''}>
                <th><span className="row" style={{ gap: 6 }}><Avatar person={u} small /> {u.full_name.split(' ')[0]}</span></th>
                {list.map((d) => {
                  const we = [0, 6].includes(new Date(`${d}T12:00:00`).getDay());
                  const lv = data.leaves.find((x) => x.user_id === u.id && x.start_date <= d && x.end_date >= d);
                  const items = dayItems(data, u.id, d);
                  return (
                    <td key={d} className={`${we ? 'we' : ''} ${d === today ? 'today' : ''} ${lv ? 'leave' : ''}`} title={[lv && LEAVE_KINDS[lv.kind], ...items.map((x) => x.label)].filter(Boolean).join('\n')}>
                      {items.slice(0, 3).map((x, i) => (
                        <button key={i} type="button" className={`pl-dot k-${x.kind} ${x.b.priority === 'urgente' ? 'urgent' : ''}`} aria-label={x.label} onClick={() => open(x.b.id)}>
                          {x.kind === 'oral' ? <Icon name="mic" size={10} /> : null}
                        </button>
                      ))}
                      {items.length > 3 && <span className="pl-more">+{items.length - 3}</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="legend">
        <span><i className="pl-dot k-deadline" /> Deadline</span>
        <span><i className="pl-dot k-oral"><Icon name="mic" size={10} /></i> Brief oral</span>
        <span><i className="pl-dot k-task" /> Tâche</span>
        <span><i className="lv k-conge" /> Absence</span>
      </div>
    </div>
  );
}

/** Mon planning : les prochains briefs oraux, tâches et deadlines, dans l'ordre. */
export function Agenda({ userId, limit = 8 }) {
  const { data, open } = useApp();
  const today = todayISO();
  const items = [];
  for (let i = -1; i < 21; i++) {
    const d = new Date(); d.setHours(12); d.setDate(d.getDate() + i);
    const day = localISO(d);
    for (const x of dayItems(data, userId, day)) items.push({ ...x, day });
  }
  const shown = items.filter((x) => x.day >= today || x.kind === 'oral').slice(0, limit);
  if (!shown.length) return <p className="small muted">Rien de prévu pour les 3 prochaines semaines.</p>;
  return (
    <div className="agenda">
      {shown.map((x, i) => (
        <button key={i} type="button" className={`ag-row k-${x.kind}`} onClick={() => open(x.b.id)}>
          <span className="ag-day"><b>{new Date(`${x.day}T12:00:00`).getDate()}</b>{new Date(`${x.day}T12:00:00`).toLocaleDateString('fr-FR', { month: 'short' })}</span>
          <span className="ag-ic"><Icon name={x.kind === 'oral' ? 'mic' : x.kind === 'task' ? 'check' : 'flag'} size={14} /></span>
          <span style={{ minWidth: 0 }}><b>{x.kind === 'oral' ? 'Brief oral' : x.kind === 'task' ? 'Tâche' : 'Deadline'}</b>
            <span className="small muted"> · {x.kind === 'oral' ? fmtOral(x.b).replace(/^.*? à /, '') + ' · ' : ''}{x.task ? `${x.task.title} · ` : ''}{x.b.project_name}</span></span>
        </button>
      ))}
    </div>
  );
}

/** Pastille « Brief oral » avec la date, la plus parlante possible. */
export function OralTag({ b }) {
  if (!b?.oral_at || b.status === 'brouillon' || b.status === 'termine') return null;
  if (b.oral_done_at) return <span className="tag" title="Brief oral fait"><Icon name="mic" size={12} /> oral fait</span>;
  const mins = Math.round((new Date(b.oral_at).getTime() - Date.now()) / 60000);
  const soon = mins <= 60 && mins > -120;
  const day = b.oral_at.slice(0, 10); const hour = `${Number(b.oral_at.slice(11, 13))} h${b.oral_at.slice(14, 16) === '00' ? '' : ` ${b.oral_at.slice(14, 16)}`}`;
  const tmr = new Date(); tmr.setHours(12); tmr.setDate(tmr.getDate() + 1);
  const when = day === todayISO() ? hour : day === localISO(tmr) ? `demain ${hour}` : `${new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ${hour}`;
  return <span className={`pill ${soon ? 't-crit' : 't-accent'}`} title={`Brief oral : ${fmtOral(b)}`}><Icon name="mic" size={11} /> {soon ? (mins > 0 ? `oral dans ${mins} min` : 'oral maintenant') : `oral ${when}`}</span>;
}
