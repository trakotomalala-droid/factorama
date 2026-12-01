import { useMemo, useState } from 'react';
import { BadgeRow } from '../components/Social.jsx';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { LEAVE_KINDS, PRESENCE, ROLE_LABEL } from '../lib/constants.js';
import { useNow } from '../components/Sidebar.jsx';
import { entryMinutes, fmtDate, fmtDateTime, fmtMinutes, leaveToday, localISO, todayISO, fmtBirth } from '../lib/utils.js';
import { Avatar, Btn, Field, Icon, Modal, PresencePill } from '../components/ui.jsx';

function LeaveForm({ onClose }) {
  const { me, data, run } = useApp();
  const [f, setF] = useState({ user_id: me.id, start_date: todayISO(), end_date: todayISO(), kind: 'conge', note: '' });
  return (
    <Modal title="Déclarer une absence" onClose={onClose}>
      <div className="fields">
        {me.role === 'admin' && <Field label="Pour" full htmlFor="lv-u"><select id="lv-u" className="input" value={f.user_id} onChange={(e) => setF({ ...f, user_id: e.target.value })}>{data.users.filter((u) => u.active).map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select></Field>}
        <Field label="Du" htmlFor="lv-s"><input id="lv-s" type="date" className="input" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value, end_date: f.end_date < e.target.value ? e.target.value : f.end_date })} /></Field>
        <Field label="Au (inclus)" htmlFor="lv-e"><input id="lv-e" type="date" className="input" min={f.start_date} value={f.end_date} onChange={(e) => setF({ ...f, end_date: e.target.value })} /></Field>
        <Field label="Type" htmlFor="lv-k"><select id="lv-k" className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{Object.entries(LEAVE_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Note" htmlFor="lv-n"><input id="lv-n" className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Ex. matin seulement" /></Field>
      </div>
      <div className="row"><Btn kind="dark" onClick={() => run(() => api.addLeave(f), 'Absence enregistrée, l’équipe la voit').then((ok) => ok && onClose())}>Enregistrer</Btn><Btn kind="ghost" onClick={onClose}>Annuler</Btn></div>
    </Modal>
  );
}

/** Calendrier des absences sur 5 semaines. */
function LeaveCalendar({ start }) {
  const { data, me, run } = useApp();
  const days = useMemo(() => Array.from({ length: 35 }, (_, i) => { const d = new Date(`${start}T12:00:00`); d.setDate(d.getDate() + i); return localISO(d); }), [start]);
  const users = data.users.filter((u) => u.active);
  const today = todayISO();
  return (
    <div className="table-wrap">
      <table className="cal">
        <thead><tr><th />{days.map((d) => { const dt = new Date(`${d}T12:00:00`); const we = [0, 6].includes(dt.getDay()); return <th key={d} className={`${we ? 'we' : ''} ${d === today ? 'today' : ''}`}><span>{dt.toLocaleDateString('fr-FR', { weekday: 'narrow' })}</span>{dt.getDate()}</th>; })}</tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <th><span className="row" style={{ gap: 6 }}><Avatar person={u} small /> {u.full_name.split(' ')[0]}</span></th>
              {days.map((d) => {
                const l = data.leaves.find((x) => x.user_id === u.id && x.start_date <= d && x.end_date >= d);
                const we = [0, 6].includes(new Date(`${d}T12:00:00`).getDay());
                return <td key={d} className={`${we ? 'we' : ''} ${d === today ? 'today' : ''}`}>{l && <span className={`lv k-${l.kind}`} title={`${LEAVE_KINDS[l.kind]}${l.note ? ` · ${l.note}` : ''}`} />}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="legend">{Object.entries(LEAVE_KINDS).map(([k, l]) => <span key={k}><i className={`lv k-${k}`} /> {l}</span>)}</div>
      <div className="stack" style={{ gap: 6, marginTop: 10 }}>
        {data.leaves.filter((l) => l.end_date >= today).map((l) => {
          const u = data.users.find((x) => x.id === l.user_id);
          return (
            <div key={l.id} className="leave-row">
              <Avatar person={u} small /> <b>{u?.full_name}</b> <span className="tag">{LEAVE_KINDS[l.kind]}</span>
              <span className="muted small">du {fmtDate(l.start_date)} au {fmtDate(l.end_date)}{l.note ? ` · ${l.note}` : ''}</span>
              {(l.user_id === me.id || me.role === 'admin') && <button type="button" className="x" aria-label="Annuler cette absence" onClick={() => run(() => api.deleteLeave(l.id), 'Absence annulée')}><Icon name="x" size={14} /></button>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Team() {
  const { me, data, people, clientName, go, open } = useApp();
  const now = useNow(30000);
  const [form, setForm] = useState(false);
  const [start, setStart] = useState(() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return localISO(d); });
  const users = data.users.filter((u) => u.active);
  const shift = (n) => { const d = new Date(`${start}T12:00:00`); d.setDate(d.getDate() + n * 7); setStart(localISO(d)); };
  const counts = users.reduce((a, u) => { const p = leaveToday(data.leaves, u.id) ? 'conge' : u.presence; a[p] = (a[p] || 0) + 1; return a; }, {});

  return (
    <div className="page">
      <div className="page-head">
        <div><p className="eyebrow">Équipe Facto</p><h1>Qui est là aujourd’hui ?</h1>
          <p className="sub">{Object.entries(counts).map(([k, n]) => `${n} ${PRESENCE[k]?.label.toLowerCase()}`).join(' · ')}</p></div>
        <Btn kind="dark" onClick={() => setForm(true)}><Icon name="calendar" size={15} /> Déclarer une absence</Btn>
      </div>
      <div className="team-grid">
        {users.map((u) => {
          const leave = leaveToday(data.leaves, u.id);
          const run = data.time.find((t) => t.user_id === u.id && t.started_at && !t.ended_at);
          const rb = run && data.briefs.find((b) => b.id === run.brief_id);
          const active = data.briefs.filter((b) => b.assignees.includes(u.id) && b.status === 'en_cours');
          return (
            <div key={u.id} className={`card card-pad team-card ${u.id === me.id ? 'me' : ''}`}>
              <div className="row"><Avatar person={u} big presence={leave ? 'conge' : u.presence} />
                <div style={{ minWidth: 0 }}><b>{u.full_name}{u.id === me.id ? ' (moi)' : ''}</b><span className="small muted">{u.job_title || ROLE_LABEL[u.role]}{u.birth_date ? ` · 🎂 ${fmtBirth(u.birth_date)}` : ''}</span><BadgeRow userId={u.id} /></div></div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                {leave ? <span className="pill t-crit">{LEAVE_KINDS[leave.kind]} jusqu’au {fmtDate(leave.end_date)}</span> : <PresencePill presence={u.presence} note={u.presence_note} />}
                {u.presence_at && !leave && <span className="small faint">depuis {fmtDateTime(u.presence_at)}</span>}
              </div>
              {run && (
                <button type="button" className="now-on" onClick={() => rb && open(rb.id)} disabled={!rb}>
                  <span className="rec inline" /> {rb ? `${rb.project_name} · ${clientName(rb.client_id)}` : run.activity} · {fmtMinutes(entryMinutes(run, now))}
                </button>
              )}
              {(u.role === 'crea' || active.length > 0) && <p className="small muted">{active.length ? `${active.length} projet${active.length > 1 ? 's' : ''} en cours : ${active.map((b) => b.project_name).join(', ')}` : 'Aucun projet en cours'}</p>}
              {u.id !== me.id && <Btn small kind="ghost" style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={() => go('chat', { channel: `dm:${[me.id, u.id].sort().join(':')}` })}><Icon name="chat" size={14} /> Écrire</Btn>}
            </div>
          );
        })}
      </div>
      <div className="card card-pad stack">
        <div className="spread"><h2>Calendrier des absences</h2>
          <span className="row"><button type="button" className="icon-btn" aria-label="Semaines précédentes" onClick={() => shift(-4)}><Icon name="back" size={15} /></button>
            <span className="small muted">à partir du {fmtDate(start, { day: 'numeric', month: 'long' })}</span>
            <button type="button" className="icon-btn" aria-label="Semaines suivantes" onClick={() => shift(4)}><Icon name="arrow" size={15} /></button></span></div>
        <LeaveCalendar start={start} />
      </div>
      {form && <LeaveForm onClose={() => setForm(false)} />}
    </div>
  );
}
