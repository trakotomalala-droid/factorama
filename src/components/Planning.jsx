import { useMemo, useState } from 'react';
import { useApp } from '../App.jsx';
import { LEAVE_KINDS, STATUS } from '../lib/constants.js';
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

/* ---------- Planning des créas, façon « planning d'équipe » (une ligne par créa, des barres de projets) ---------- */
// Une couleur par client : le même projet a la même couleur chez tous les créas.
const HUES = ['coral', 'blue', 'green', 'violet', 'amber', 'teal', 'rose', 'slate'];
const hueOf = (id) => HUES[[...String(id || '')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];
const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return localISO(d); };
const mondayOf = (iso) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return localISO(d); };
const short = (iso) => fmtDate(iso, { day: 'numeric', month: 'short' });

/** Ce que fait un créa sur la période : projets (barres), briefs oraux, tâches datées, absences. */
function rowItems(data, userId, from, to, today) {
  const items = [];
  const col = (iso) => Math.round((new Date(`${iso}T12:00:00`) - new Date(`${from}T12:00:00`)) / 864e5);
  const last = col(to);
  for (const b of data.briefs) {
    if (!b.assignees.includes(userId) || b.status === 'brouillon' || b.status === 'termine') continue;
    const begin = (b.sent_at || b.created_at || today).slice(0, 10);
    const late = b.deadline && b.deadline < today && b.status !== 'livre';
    const end = late ? today : b.deadline || to;
    if (end >= from && begin <= to) {
      const s = Math.max(0, col(begin)); const e = Math.min(last, col(end));
      items.push({ type: 'bar', b, s, e, cutL: begin < from, cutR: end > to || !b.deadline, late, done: b.status === 'livre', len: e - s + 1 });
    }
    if (b.oral_at && !b.oral_done_at) { const d = b.oral_at.slice(0, 10); if (d >= from && d <= to) items.push({ type: 'oral', b, s: col(d), e: col(d), len: 1 }); }
    for (const t of b.tasks || []) {
      if (t.done_at || !t.deadline || t.deadline === b.deadline || (t.assignee_id && t.assignee_id !== userId)) continue;
      if (t.deadline >= from && t.deadline <= to) {
        // Les tâches d'un même jour sont regroupées en une seule pastille.
        const same = items.find((x) => x.type === 'task' && x.s === col(t.deadline));
        if (same) same.tasks.push({ t, b }); else items.push({ type: 'task', b, tasks: [{ t, b }], s: col(t.deadline), e: col(t.deadline), len: 1 });
      }
    }
  }
  // Rangement en couloirs : les barres longues d'abord, puis les petits repères là où il reste de la place.
  items.sort((x, y) => (x.type === 'bar' ? 0 : 1) - (y.type === 'bar' ? 0 : 1) || x.s - y.s || y.len - x.len);
  const lanes = [];
  for (const it of items) {
    let l = lanes.findIndex((used) => used.every(([a, z]) => it.e < a || it.s > z));
    if (l < 0) { lanes.push([]); l = lanes.length - 1; }
    lanes[l].push([it.s, it.e]); it.lane = l;
  }
  const away = data.leaves.filter((x) => x.user_id === userId && x.end_date >= from && x.start_date <= to)
    .map((x) => ({ x, s: Math.max(0, col(x.start_date)), e: Math.min(last, col(x.end_date)) }));
  return { items, lanes: Math.max(1, lanes.length), away };
}

/** Le planning des créas : qui fait quoi, jusqu'à quand, qui est absent. Clic sur une barre = la fiche projet. */
export function PlanningCalendar({ users, highlight = [], title = 'Planning des créas' }) {
  const { data, open, clientName } = useApp();
  const today = todayISO();
  const [week, setWeek] = useState(0);
  const [days, setDays] = useState(7); // 1 semaine (lisible) ou 2 semaines (vue d'ensemble)
  const from = useMemo(() => addDays(mondayOf(today), week * 7), [today, week]);
  const to = addDays(from, days - 1);
  const list = useMemo(() => Array.from({ length: days }, (_, i) => addDays(from, i)), [from, days]);
  const cols = list.map((d) => ([0, 6].includes(new Date(`${d}T12:00:00`).getDay()) ? 'minmax(22px, .45fr)' : 'minmax(46px, 1fr)')).join(' ');
  const grid = { gridTemplateColumns: `var(--pl-who) ${cols}` };
  const tip = (it) => {
    const b = it.b; const c = clientName(b.client_id);
    if (it.type === 'oral') return `Brief oral · ${b.project_name}\n${fmtOral(b.oral_at)}${b.oral_place ? ` · ${b.oral_place}` : ''}`;
    if (it.type === 'task') return `${it.tasks.length > 1 ? `${it.tasks.length} tâches` : 'Tâche'} pour le ${short(it.tasks[0].t.deadline)}\n${it.tasks.map((x) => `• ${x.t.title} (${x.b.project_name})`).join('\n')}`;
    return `${b.project_name} · ${c}\n${STATUS[b.status]?.com || ''}${b.deadline ? ` · deadline ${fmtDate(b.deadline, { weekday: 'long', day: 'numeric', month: 'long' })}` : ' · sans deadline'}${it.late ? ' · EN RETARD' : ''}${b.priority === 'urgente' ? ' · urgent' : ''}\nCliquez pour ouvrir la fiche`;
  };
  return (
    <div className="planning pl2">
      <div className="spread" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="stack" style={{ gap: 0 }}><b>{title}</b><span className="small muted">Du {fmtDate(from, { weekday: 'long', day: 'numeric', month: 'long' })} au {fmtDate(to, { day: 'numeric', month: 'long' })}</span></span>
        <span className="row" style={{ gap: 4 }}>
          <button type="button" className="icon-btn sm" aria-label="Semaine précédente" onClick={() => setWeek(week - 1)}><Icon name="back" size={13} /></button>
          <span className="pl-zoom" role="group" aria-label="Durée affichée">
            <button type="button" aria-pressed={days === 7} onClick={() => setDays(7)}>1 semaine</button>
            <button type="button" aria-pressed={days === 14} onClick={() => setDays(14)}>2 semaines</button>
          </span>
          {week !== 0 && <button type="button" className="btn ghost sm" onClick={() => setWeek(0)}>Aujourd’hui</button>}
          <button type="button" className="icon-btn sm" aria-label="Semaine suivante" onClick={() => setWeek(week + 1)}><Icon name="arrow" size={13} /></button>
        </span>
      </div>
      <div className="pl-scroll">
        <div className={`pl-grid d${days}`}>
          <div className="pl-head" style={grid}>
            <span className="pl-who-h small muted">Créa · charge</span>
            {list.map((d) => {
              const dt = new Date(`${d}T12:00:00`); const we = [0, 6].includes(dt.getDay());
              return <span key={d} className={`pl-day ${we ? 'we' : ''} ${d === today ? 'today' : ''} ${d < today ? 'past' : ''}`}><i>{dt.toLocaleDateString('fr-FR', { weekday: we ? 'narrow' : 'short' }).replace('.', '')}</i><b>{dt.getDate()}</b>{d === today && <em>auj.</em>}</span>;
            })}
          </div>
          {users.map((u) => {
            const r = rowItems(data, u.id, from, to, today);
            const l = creaLoad(data, u.id);
            const off = leaveToday(data.leaves, u.id);
            return (
              <div key={u.id} className={`pl-row ${highlight.includes(u.id) ? 'hl' : ''}`} style={{ ...grid, gridTemplateRows: `repeat(${r.lanes}, var(--pl-lane))` }}>
                <div className="pl-who" style={{ gridRow: '1 / -1' }}>
                  <Avatar person={u} small presence={off ? 'conge' : u.presence} />
                  <span className="pl-who-t">
                    <b>{u.full_name.split(' ')[0]}{highlight.includes(u.id) && <span className="pl-chosen"> · choisi(e)</span>}</b>
                    <span className={`pl-load t-${off ? 'crit' : l.level.tone}`}><i style={{ width: `${off ? 100 : l.level.pct}%` }} />{off ? LEAVE_KINDS[off.kind] : <>{l.level.label}<span className="n"> · {l.active.length} projet{l.active.length > 1 ? 's' : ''}</span></>}</span>
                  </span>
                </div>
                {list.map((d, i) => {
                  const we = [0, 6].includes(new Date(`${d}T12:00:00`).getDay());
                  return <span key={d} className={`pl-bg ${we ? 'we' : ''} ${d === today ? 'today' : ''} ${d < today ? 'past' : ''}`} style={{ gridColumn: i + 2, gridRow: '1 / -1' }} />;
                })}
                {r.away.map(({ x, s: a, e: z }) => (
                  <span key={x.id} className="pl-away" style={{ gridColumn: `${a + 2} / ${z + 3}`, gridRow: '1 / -1' }} title={`${LEAVE_KINDS[x.kind]} du ${short(x.start_date)} au ${short(x.end_date)}${x.note ? ` · ${x.note}` : ''}`}>
                    <span>{LEAVE_KINDS[x.kind]}</span>
                  </span>
                ))}
                {r.items.map((it, k) => {
                  const pos = { gridColumn: `${it.s + 2} / ${it.e + 3}`, gridRow: it.lane + 1 };
                  if (it.type === 'oral') return <button key={k} type="button" className="pl-chip oral" style={pos} title={tip(it)} aria-label={tip(it)} onClick={() => open(it.b.id)}><Icon name="mic" size={10} /><span>{String(Number(it.b.oral_at.slice(11, 13)))} h{it.b.oral_at.slice(14, 16) !== '00' ? ` ${it.b.oral_at.slice(14, 16)}` : ''}</span></button>;
                  if (it.type === 'task') return <button key={k} type="button" className="pl-chip task" style={pos} title={tip(it)} aria-label={tip(it)} onClick={() => open(it.b.id)}><Icon name="check" size={10} /><span>{it.tasks.length > 1 ? `${it.tasks.length} tâches` : it.tasks[0].t.title}</span></button>;
                  return (
                    <button key={k} type="button" style={pos} title={tip(it)} aria-label={tip(it)} onClick={() => open(it.b.id)}
                      className={`pl-bar h-${hueOf(it.b.client_id)} ${it.cutL ? 'cut-l' : ''} ${it.cutR ? 'cut-r' : ''} ${it.late ? 'late' : ''} ${it.done ? 'done' : ''} ${it.b.priority === 'urgente' ? 'urgent' : ''}`}>
                      {it.b.priority === 'urgente' && <Icon name="bolt" size={11} />}
                      <span className="t">{it.b.project_name}</span>
                      {!it.cutR && it.len > 1 && <span className="end" aria-hidden="true">{it.late ? 'en retard' : it.done ? '✓' : <Icon name="flag" size={11} />}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <div className="legend pl-legend">
        <span><i className="pl-bar h-blue sample" /> Projet, jusqu’à sa deadline <Icon name="flag" size={11} /></span>
        <span><i className="pl-chip oral sample"><Icon name="mic" size={10} /></i> Brief oral</span>
        <span><i className="pl-chip task sample"><Icon name="check" size={10} /></i> Tâche datée</span>
        <span><i className="pl-away sample" /> Absence</span>
        <span className="faint">Survolez pour le détail, cliquez pour ouvrir.</span>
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
  // Regroupé par jour : on lit sa semaine comme un agenda papier, avec « Aujourd'hui » bien visible.
  const days = [];
  for (const x of shown) { const last = days[days.length - 1]; if (last?.day === x.day) last.items.push(x); else days.push({ day: x.day, items: [x] }); }
  const tmr = new Date(); tmr.setHours(12); tmr.setDate(tmr.getDate() + 1);
  const KIND = { oral: ['Brief oral', 'mic'], task: ['Tâche', 'check'], deadline: ['Deadline', 'flag'] };
  return (
    <div className="agenda">
      {days.map(({ day, items: list }) => {
        const d = new Date(`${day}T12:00:00`);
        const rel = day === today ? 'Aujourd’hui' : day === localISO(tmr) ? 'Demain' : day < today ? 'En retard' : null;
        return (
          <div key={day} className={`ag-day-group ${day === today ? 'today' : ''} ${day < today ? 'past' : ''}`}>
            <span className="ag-day"><b>{d.getDate()}</b>{d.toLocaleDateString('fr-FR', { weekday: 'short' })} {d.toLocaleDateString('fr-FR', { month: 'short' })}{rel && <em>{rel}</em>}</span>
            <div className="ag-items">
              {list.map((x, i) => (
                <button key={i} type="button" className={`ag-row k-${x.kind}`} onClick={() => open(x.b.id)}>
                  <span className="ag-ic"><Icon name={KIND[x.kind][1]} size={14} /></span>
                  <span style={{ minWidth: 0 }}><b>{KIND[x.kind][0]}</b>
                    <span className="small muted"> · {x.kind === 'oral' ? fmtOral(x.b).replace(/^.*? à /, '') + ' · ' : ''}{x.task ? `${x.task.title} · ` : ''}{x.b.project_name}</span></span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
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
