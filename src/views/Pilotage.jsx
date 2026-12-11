import { useMemo, useState } from 'react';
import { useApp } from '../App.jsx';
import { LEAVE_KINDS, PRESENCE } from '../lib/constants.js';
import { useNow } from '../components/Sidebar.jsx';
import { ACTION_LABEL } from '../lib/activity.js';
import { UpcomingOrals } from './ComDashboard.jsx';
import { daysUntil, entryMinutes, fmtDate, fmtDateTime, fmtMinutes, leaveToday, localISO, todayISO } from '../lib/utils.js';
import { Avatar, Due, Icon, NumberTicker, PresencePill, Sparkline, StatusPill } from '../components/ui.jsx';

export { ACTION_LABEL };

const mondayOf = (d) => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

/** Briefs créés par semaine (8 dernières semaines), détail par commercial au survol. */
function WeeklyChart() {
  const { data, people } = useApp();
  const [hover, setHover] = useState(null);
  const weeks = useMemo(() => {
    const start = mondayOf(new Date()); start.setDate(start.getDate() - 7 * 7);
    return Array.from({ length: 8 }, (_, i) => {
      const a = new Date(start); a.setDate(start.getDate() + i * 7);
      const b = new Date(a); b.setDate(a.getDate() + 7);
      const from = localISO(a); const to = localISO(b);
      const list = data.briefs.filter((x) => { const d = localISO(new Date(x.created_at)); return d >= from && d < to; });
      const by = {}; for (const x of list) by[x.created_by] = (by[x.created_by] || 0) + 1;
      return { from, n: list.length, by };
    });
  }, [data.briefs]);
  const max = Math.max(4, ...weeks.map((w) => w.n));
  const ticks = [0, Math.round(max / 2), max];
  return (
    <div className="wchart" role="img" aria-label={`Briefs créés par semaine : ${weeks.map((w) => `${fmtDate(w.from, { day: 'numeric', month: 'short' })} ${w.n}`).join(', ')}`}>
      <div className="wchart-plot">
        {ticks.map((t) => <span key={t} className="grid" style={{ bottom: `${(t / max) * 100}%` }}><i>{t}</i></span>)}
        {weeks.map((w, i) => (
          <div key={w.from} className="wbar-slot" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0}>
            <div className={`wbar ${hover === i ? 'on' : ''}`} style={{ height: `${(w.n / max) * 100}%` }} />
            {hover === i && (
              <div className="tip">
                <b>Semaine du {fmtDate(w.from, { day: 'numeric', month: 'long' })}</b>
                <span>{w.n} brief{w.n > 1 ? 's' : ''}</span>
                {Object.entries(w.by).map(([u, n]) => <span key={u} className="small">{people(u)?.full_name || '—'} : {n}</span>)}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="wchart-x">{weeks.map((w) => <span key={w.from}>{fmtDate(w.from, { day: 'numeric', month: 'short' })}</span>)}</div>
    </div>
  );
}

export default function Pilotage() {
  const { me, data, people, clientName, open, go } = useApp();
  const now = useNow(30000);
  const today = todayISO();
  const active = data.briefs.filter((b) => ['envoye', 'en_cours', 'relecture'].includes(b.status));
  const late = active.filter((b) => b.deadline && daysUntil(b.deadline) < 0);
  const soon = active.filter((b) => b.deadline && daysUntil(b.deadline) >= 0 && daysUntil(b.deadline) <= 2);
  const oral = data.briefs.filter((b) => b.oral_at?.startsWith(today) && !b.oral_done_at && !['brouillon', 'termine'].includes(b.status));
  const users = data.users.filter((u) => u.active);
  const present = users.filter((u) => !leaveToday(data.leaves, u.id) && ['travail', 'teletravail', 'reunion'].includes(u.presence)).length;
  const todayMinutes = data.time.filter((t) => t.day === today).reduce((s, t) => s + entryMinutes(t, now), 0);
  const commerciaux = users.filter((u) => u.role === 'commercial');
  const creas = users.filter((u) => u.role === 'crea');
  const monthStart = today.slice(0, 7);

  // Tendance des 7 derniers jours (de J-6 à aujourd'hui) pour les cartes qui ont un historique.
  const last7 = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - 6 + i); return localISO(d); });
  const createdTrend = last7.map((day) => data.briefs.filter((b) => b.created_at && localISO(new Date(b.created_at)) === day).length);
  const timeTrend = last7.map((day) => data.time.filter((t) => t.day === day).reduce((x, t) => x + entryMinutes(t, now), 0));
  const trend = {
    'Briefs actifs': [createdTrend, `Briefs créés ces 7 derniers jours : ${createdTrend.join(', ')}`, `${createdTrend.reduce((a, b) => a + b, 0)} créés en 7 j`],
    'Temps saisi aujourd’hui': [timeTrend, `Temps saisi ces 7 derniers jours (minutes) : ${timeTrend.join(', ')}`, '7 derniers jours'],
  };
  const stats = [
    ['Briefs actifs', active.length, null, () => go('briefs', { status: 'actifs' }), 'blue', 'layers'],
    ['En retard', late.length, late.length ? 'crit' : null, () => go('briefs', { status: 'retard' }), 'coral', 'flag'],
    ['À valider', active.filter((b) => b.status === 'relecture').length, null, () => go('briefs', { status: 'relecture' }), 'amber', 'check'],
    ['Briefs oraux aujourd’hui', oral.length, null, null, 'rose', 'mic'],
    ['Présents', `${present}/${users.length}`, null, () => go('team'), 'teal', 'team'],
    ['Temps saisi aujourd’hui', fmtMinutes(todayMinutes), null, () => go('time'), 'violet', 'clock'],
  ];

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Pilotage du studio</h1>
          <p className="sub">{active.length} brief{active.length > 1 ? 's' : ''} en circulation{late.length ? `, ${late.length} en retard` : ''}{soon.length ? `, ${soon.length} à rendre sous 48 h` : ''}.</p></div>
      </div>

      <UpcomingOrals briefs={data.briefs} />

      <div className="stats six">
        {stats.map(([label, v, tone, fn, color, icon]) => (
          <button key={label} type="button" className={`stat c-${color} ${tone === 'crit' ? 'hot' : ''}`} onClick={fn || undefined} disabled={!fn}>
            <span className="stat-ic"><Icon name={icon} size={16} /></span><b className="num"><NumberTicker value={v} /></b><span>{label}</span>
            {trend[label] && <span className="stat-trend"><Sparkline values={trend[label][0]} label={trend[label][1]} /><small>{trend[label][2]}</small></span>}
          </button>
        ))}
      </div>

      <div className="two-col">
        <div className="card card-pad stack">
          <div className="spread"><h2>Charge des créas</h2><span className="small faint">Projets en cours et chrono en direct</span></div>
          {creas.map((u) => {
            const mine = active.filter((b) => b.assignees.includes(u.id));
            const run = data.time.find((t) => t.user_id === u.id && t.started_at && !t.ended_at);
            const rb = run && data.briefs.find((b) => b.id === run.brief_id);
            const leave = leaveToday(data.leaves, u.id);
            const mins = data.time.filter((t) => t.user_id === u.id && t.day === today).reduce((s, t) => s + entryMinutes(t, now), 0);
            const lateN = mine.filter((b) => b.deadline && daysUntil(b.deadline) < 0).length;
            return (
              <div key={u.id} className="load-row">
                <div className="row" style={{ minWidth: 0 }}>
                  <Avatar person={u} presence={leave ? 'conge' : u.presence} />
                  <div style={{ minWidth: 0 }}>
                    <b>{u.full_name}</b>
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      {leave ? <span className="pill t-crit">{LEAVE_KINDS[leave.kind]}</span> : <PresencePill presence={u.presence} />}
                      <span className="small muted">{fmtMinutes(mins)} aujourd’hui</span>
                    </div>
                  </div>
                </div>
                <div className="load-meter" title={`${mine.length} brief(s) actif(s)`}>
                  <div className="lm-track"><i style={{ width: `${Math.min(100, mine.length * 20)}%` }} className={mine.length >= 5 ? 'full' : ''} /></div>
                  <span className="num small"><b>{mine.length}</b> actif{mine.length > 1 ? 's' : ''}{lateN ? <span className="crit-text"> · {lateN} en retard</span> : ''}</span>
                </div>
                <div className="load-projects">
                  {rb && <button type="button" className="now-on" onClick={() => open(rb.id)}><span className="rec inline" /> {rb.project_name} · {fmtMinutes(entryMinutes(run, now))}</button>}
                  {run && !rb && <span className="now-on"><span className="rec inline" /> {run.activity}</span>}
                  {mine.filter((b) => b.id !== rb?.id).slice(0, 4).map((b) => <button key={b.id} type="button" className="mini-brief" onClick={() => open(b.id)}>{b.project_name}<StatusPill status={b.status} /></button>)}
                  {!mine.length && !run && <span className="small faint">Disponible</span>}
                </div>
              </div>
            );
          })}
          {!creas.length && <p className="small muted">Aucun créa. Créez les comptes dans « Comptes ».</p>}
        </div>

        <div className="stack">
          <div className="card card-pad stack">
            <div className="spread"><h2>Briefs créés par semaine</h2><span className="small faint">8 dernières semaines</span></div>
            <WeeklyChart />
          </div>
          <div className="card card-pad stack">
            <h2>Commerciaux ce mois-ci</h2>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Commercial(e)</th><th>Créés</th><th>Actifs</th><th>À valider</th><th>Validés</th></tr></thead>
              <tbody>{commerciaux.map((u) => {
                const m = data.briefs.filter((b) => b.created_by === u.id);
                return <tr key={u.id}><td><span className="row" style={{ gap: 6 }}><Avatar person={u} small presence={u.presence} />{u.full_name}</span></td>
                  <td className="num">{m.filter((b) => b.created_at.slice(0, 7) === monthStart).length}</td>
                  <td className="num">{m.filter((b) => ['envoye', 'en_cours'].includes(b.status)).length}</td>
                  <td className="num">{m.filter((b) => b.status === 'relecture').length}</td>
                  <td className="num">{m.filter((b) => b.validated_at?.slice(0, 7) === monthStart).length}</td></tr>;
              })}</tbody>
            </table></div>
          </div>
        </div>
      </div>

      <div className="two-col">
        <div className="card card-pad stack">
          <h2>Retards et urgences</h2>
          {[...late, ...soon].map((b) => (
            <button key={b.id} type="button" className="mini-row" onClick={() => open(b.id)}>
              <span style={{ minWidth: 0 }}><b>{b.project_name}</b><span className="small muted"> · {clientName(b.client_id)} · {b.assignees.map((a) => people(a)?.full_name.split(' ')[0]).join(', ') || 'non assigné'}</span></span>
              <span className="row"><StatusPill status={b.status} /><Due date={b.deadline} /></span>
            </button>
          ))}
          {!late.length && !soon.length && <p className="small muted"><Icon name="check" size={14} /> Aucun retard, rien d’urgent sous 48 h. Bravo l’équipe.</p>}
        </div>
        <div className="card card-pad stack">
          <h2>Activité récente</h2>
          <div className="feed">
            {data.activity.slice(0, 25).map((a) => {
              const b = a.brief_id && data.briefs.find((x) => x.id === a.brief_id);
              return (
                <div key={a.id} className="feed-row">
                  <Avatar person={people(a.user_id)} small />
                  <span className="small"><b>{people(a.user_id)?.full_name || '—'}</b> {ACTION_LABEL[a.action] || a.action} {b ? <button type="button" className="linkish" onClick={() => open(b.id)}>« {b.project_name} »</button> : a.detail && `« ${a.detail} »`}
                    <span className="faint"> · {fmtDateTime(a.created_at)}</span></span>
                </div>
              );
            })}
            {!data.activity.length && <p className="small muted">Pas encore d’activité.</p>}
          </div>
        </div>
      </div>
      <p className="small faint">Statuts : {Object.values(PRESENCE).map((p) => p.label).join(', ')}. Les absences déclarées passent avant le statut.</p>
    </div>
  );
}
