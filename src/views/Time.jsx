import { useMemo, useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { copyText, download } from '../lib/browser.js';
import { ACTIVITIES } from '../lib/constants.js';
import { myActiveBriefs, TimerWidget, useNow } from '../components/Sidebar.jsx';
import { entryMinutes, fmtDate, fmtMinutes, hoursDecimal, localISO, todayISO, toCSV, toTSV } from '../lib/utils.js';
import { Avatar, Btn, Empty, Field, Icon, Modal } from '../components/ui.jsx';

const hhmm = (iso) => (iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '');

function EntryForm({ entry, onClose, defaultDay, forUser }) {
  const { me, data, run, clientName } = useApp();
  const briefs = me.role === 'admin' ? data.briefs.filter((b) => b.status !== 'brouillon') : [...myActiveBriefs(data, me), ...data.briefs.filter((b) => b.id === entry?.brief_id && !myActiveBriefs(data, me).includes(b))];
  const m0 = entry ? entryMinutes(entry) : 60;
  const [f, setF] = useState({ day: entry?.day || defaultDay, brief_id: entry?.brief_id || '', activity: entry?.activity || ACTIVITIES[0], note: entry?.note || '', h: Math.floor(m0 / 60), m: m0 % 60 });
  const running = entry && entry.started_at && !entry.ended_at;
  const minutes = Number(f.h) * 60 + Number(f.m);
  const save = () => {
    const body = { day: f.day, brief_id: f.brief_id ? Number(f.brief_id) : null, activity: f.activity, note: f.note };
    if (!running) body.minutes = minutes;
    return run(() => (entry ? api.updateTime(entry.id, body) : api.addTime({ ...body, minutes, user_id: forUser })), entry ? 'Temps modifié' : 'Temps ajouté').then((ok) => ok && onClose());
  };
  return (
    <Modal title={entry ? 'Modifier le temps' : 'Ajouter du temps'} onClose={onClose}>
      <div className="fields">
        <Field label="Date" htmlFor="te-d"><input id="te-d" type="date" className="input" value={f.day} max={todayISO()} onChange={(e) => setF({ ...f, day: e.target.value })} /></Field>
        {!running && <Field label="Durée">
          <span className="row"><input className="input sm" style={{ width: 70 }} type="number" min="0" max="23" aria-label="Heures" value={f.h} onChange={(e) => setF({ ...f, h: e.target.value })} /> h
            <input className="input sm" style={{ width: 70 }} type="number" min="0" max="59" step="5" aria-label="Minutes" value={f.m} onChange={(e) => setF({ ...f, m: e.target.value })} /> min</span>
        </Field>}
        <Field label="Projet" full htmlFor="te-b"><select id="te-b" className="input" value={f.brief_id} onChange={(e) => setF({ ...f, brief_id: e.target.value })}>
          <option value="">Hors projet (interne)</option>
          {briefs.map((b) => <option key={b.id} value={b.id}>B-{b.number} · {b.project_name} ({clientName(b.client_id)})</option>)}
        </select></Field>
        <Field label="Activité" htmlFor="te-a"><select id="te-a" className="input" value={f.activity} onChange={(e) => setF({ ...f, activity: e.target.value })}>{ACTIVITIES.map((a) => <option key={a}>{a}</option>)}</select></Field>
        <Field label="Commentaire" htmlFor="te-n"><input id="te-n" className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Ex. déclinaisons stories" /></Field>
      </div>
      <div className="row"><Btn kind="dark" disabled={!running && !(minutes > 0)} onClick={save}>Enregistrer</Btn><Btn kind="ghost" onClick={onClose}>Annuler</Btn></div>
    </Modal>
  );
}

/** Les journées de l'équipe : arrivée, départ, dépassements d'horaires. */
function Workdays({ day }) {
  const { data, people } = useApp();
  const now = useNow(60000);
  const h = data.settings?.hours || { start: '08:30', end: '17:30' };
  const rows = (data.workdays || []).filter((w) => w.day === day && people(w.user_id)).sort((a, b) => a.first_at.localeCompare(b.first_at));
  if (!rows.length) return null;
  const late = (iso, ref, after) => { if (!iso) return false; const d = new Date(iso); const m = d.getHours() * 60 + d.getMinutes(); const [hh, mm] = ref.split(':').map(Number); return after ? m > hh * 60 + mm + 15 : m < hh * 60 + mm - 30; };
  const weekend = [0, 6].includes(new Date(`${day}T12:00:00`).getDay());
  return (
    <div className="card card-pad stack">
      <div className="spread"><h2 className="row" style={{ gap: 8 }}><Icon name="clock" /> Les journées</h2><span className="small muted">Horaires de l’agence : {h.start}–{h.lunch} et {h.back}–{h.end}</span></div>
      <div className="wd-grid">
        {rows.map((w) => {
          const endIso = w.ended_at || w.last_at;
          const open = !w.ended_at && day === todayISO();
          const flag = weekend || late(w.first_at, h.start, false) || (w.ended_at || !open ? late(endIso, h.end, true) : late(new Date(now).toISOString(), h.end, true));
          const mins = Math.round(((w.ended_at ? Date.parse(w.ended_at) : open ? now : Date.parse(w.last_at)) - Date.parse(w.first_at)) / 60000);
          return (
            <div key={w.user_id} className={`wd ${flag ? 'flag' : ''} ${open ? 'open' : ''}`}>
              <Avatar person={people(w.user_id)} small />
              <span className="wd-n"><b>{people(w.user_id).full_name}</b><small>{hhmm(w.first_at)} → {open ? 'en cours' : hhmm(endIso)}</small></span>
              <span className="wd-t num">{fmtMinutes(mins)}</span>
              {flag && <span className="wd-flag" title={weekend ? 'Travail le week-end' : 'En dehors des horaires'}>{weekend ? 'Week-end' : 'Hors horaires'}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function TimeView({ seed }) {
  const { me, data, people, clientName, run, toast } = useApp();
  const now = useNow(30000);
  const isAdmin = me.role === 'admin';
  const seeAll = isAdmin || me.role === 'trafic';
  const [day, setDay] = useState(todayISO());
  const [who, setWho] = useState(seeAll ? 'all' : me.id);
  const [range, setRange] = useState(seed?.tab === 'semaine' ? 'semaine' : 'jour');
  const [form, setForm] = useState(null);

  const days = useMemo(() => {
    if (range === 'jour') return [day];
    const d = new Date(`${day}T12:00:00`); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow);
    return Array.from({ length: 7 }, (_, i) => { const x = new Date(d); x.setDate(d.getDate() + i); return localISO(x); });
  }, [day, range]);

  const entries = data.time.filter((t) => days.includes(t.day) && (who === 'all' || t.user_id === who))
    .sort((a, b) => a.day.localeCompare(b.day) || (people(a.user_id)?.full_name || '').localeCompare(people(b.user_id)?.full_name || '') || (a.started_at || a.created_at).localeCompare(b.started_at || b.created_at));
  const total = entries.reduce((s, t) => s + entryMinutes(t, now), 0);
  const brief = (t) => data.briefs.find((b) => b.id === t.brief_id);
  const rows = entries.map((t) => {
    const b = brief(t); const m = entryMinutes(t, now);
    return [t.day.split('-').reverse().join('/'), people(t.user_id)?.full_name || '', b ? clientName(b.client_id) : 'Facto (interne)', b ? b.project_name : '', b ? `B-${b.number}` : '', t.activity, hhmm(t.started_at), hhmm(t.ended_at), fmtMinutes(m).replace(' min', ' min'), hoursDecimal(m), t.note || ''];
  });
  const head = ['Date', 'Collaborateur', 'Client', 'Projet', 'Référence', 'Activité', 'Début', 'Fin', 'Durée', 'Heures', 'Commentaire'];
  const fileName = `FACTORAMA_temps_${who === 'all' ? 'equipe' : (people(who)?.full_name || 'moi').replace(/\s+/g, '-')}_${days[0]}${days.length > 1 ? `_au_${days.at(-1)}` : ''}`;

  // Résumé par projet (ce que Furious attend le plus souvent : un total par client / projet).
  const byProject = Object.values(entries.reduce((acc, t) => {
    const b = brief(t); const k = `${t.user_id}|${b?.id || 'interne'}|${t.activity}`;
    acc[k] = acc[k] || { user: t.user_id, b, activity: t.activity, m: 0 };
    acc[k].m += entryMinutes(t, now); return acc;
  }, {})).sort((a, b) => b.m - a.m);

  const shift = (n) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + n * (range === 'jour' ? 1 : 7)); setDay(localISO(d)); };

  return (
    <div className="page">
      <div className="page-head">
        <div><p className="eyebrow">Suivi du temps</p><h1>{seeAll ? 'Temps de l’équipe' : 'Mon temps'}</h1>
          <p className="sub">Chaque jour à {data.settings.report_hour || 17} h, le rapport est prêt : « Copier pour Furious » puis collez-le dans Furious, ou téléchargez le CSV.</p></div>
        <Btn kind="dark" onClick={() => setForm({ entry: null })}><Icon name="plus" size={15} /> Ajouter du temps</Btn>
      </div>

      {!seeAll && <div className="card card-pad timer-card"><TimerWidget /></div>}
      {seeAll && range === 'jour' && <Workdays day={day} />}

      <div className="card card-pad stack">
        <div className="spread">
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <div className="tabs" role="group" aria-label="Période">
              <button type="button" aria-pressed={range === 'jour'} onClick={() => setRange('jour')}>Jour</button>
              <button type="button" aria-pressed={range === 'semaine'} onClick={() => setRange('semaine')}>Semaine</button>
            </div>
            <button type="button" className="icon-btn" aria-label="Précédent" onClick={() => shift(-1)}><Icon name="back" size={15} /></button>
            <input type="date" className="input sm" style={{ width: 160 }} aria-label="Date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
            <button type="button" className="icon-btn" aria-label="Suivant" onClick={() => shift(1)}><Icon name="arrow" size={15} /></button>
            {day !== todayISO() && <Btn small kind="ghost" onClick={() => setDay(todayISO())}>Aujourd’hui</Btn>}
            {seeAll && (
              <select className="input sm" style={{ width: 'auto' }} aria-label="Personne" value={who} onChange={(e) => setWho(e.target.value)}>
                <option value="all">Toute l’équipe</option>
                {data.users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
              </select>
            )}
          </div>
          <div className="row">
            <span className="total-pill num">{range === 'jour' ? fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' }) : `Semaine du ${fmtDate(days[0], { day: 'numeric', month: 'long' })}`} · <b>{fmtMinutes(total)}</b></span>
            <Btn small kind="dark" disabled={!rows.length} onClick={async () => { const ok = await copyText(toTSV([head, ...rows])); toast(ok ? 'Rapport copié : collez-le dans Furious (Ctrl+V)' : 'Copie impossible, utilisez le CSV'); }}><Icon name="copy" size={14} /> Copier pour Furious</Btn>
            <Btn small disabled={!rows.length} onClick={() => download(`${fileName}.csv`, toCSV([head, ...rows]))}><Icon name="download" size={14} /> CSV</Btn>
          </div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead><tr>{range === 'semaine' && <th>Date</th>}{who === 'all' && <th>Personne</th>}<th>Client · Projet</th><th>Activité</th><th>Horaires</th><th>Durée</th><th>Commentaire</th><th /></tr></thead>
            <tbody>
              {entries.map((t) => {
                const b = brief(t); const live = t.started_at && !t.ended_at;
                const canEdit = t.user_id === me.id || isAdmin;
                return (
                  <tr key={t.id} className={live ? 'live' : ''}>
                    {range === 'semaine' && <td>{fmtDate(t.day)}</td>}
                    {who === 'all' && <td><span className="row" style={{ gap: 6 }}><Avatar person={people(t.user_id)} small /> {people(t.user_id)?.full_name}</span></td>}
                    <td>{b ? <><b>{b.project_name}</b><span className="faint small"> · {clientName(b.client_id)} · B-{b.number}</span></> : <span className="faint">Interne</span>}</td>
                    <td>{t.activity}</td>
                    <td className="num small">{t.started_at ? `${hhmm(t.started_at)} – ${live ? 'en cours' : hhmm(t.ended_at)}` : <span className="faint">saisie</span>}</td>
                    <td className="num"><b>{fmtMinutes(entryMinutes(t, now))}</b>{live && <span className="rec inline" aria-label="en cours" />}</td>
                    <td className="small">{t.note}</td>
                    <td className="actions">{canEdit && <>
                      <button type="button" className="icon-btn" aria-label="Modifier" onClick={() => setForm({ entry: t })}><Icon name="edit" size={14} /></button>
                      {!live && <button type="button" className="icon-btn" aria-label="Supprimer" onClick={() => run(() => api.deleteTime(t.id), 'Ligne supprimée')}><Icon name="trash" size={14} /></button>}
                    </>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!entries.length && <Empty mood="attente"><p>Aucun temps sur cette période. Lancez le chrono ou ajoutez une ligne.</p></Empty>}
        </div>
      </div>

      {byProject.length > 0 && (
        <div className="card card-pad stack">
          <h2>Résumé par projet et activité</h2>
          <div className="table-wrap"><table className="table">
            <thead><tr>{who === 'all' && <th>Personne</th>}<th>Client</th><th>Projet</th><th>Activité</th><th>Heures</th><th>Durée</th></tr></thead>
            <tbody>{byProject.map((r, i) => (
              <tr key={i}>{who === 'all' && <td>{people(r.user)?.full_name}</td>}<td>{r.b ? clientName(r.b.client_id) : 'Facto (interne)'}</td><td>{r.b ? `${r.b.project_name} (B-${r.b.number})` : '—'}</td><td>{r.activity}</td><td className="num">{hoursDecimal(r.m)}</td><td className="num"><b>{fmtMinutes(r.m)}</b></td></tr>
            ))}</tbody>
          </table></div>
        </div>
      )}
      {form && <EntryForm entry={form.entry} defaultDay={day} forUser={who !== 'all' ? who : undefined} onClose={() => setForm(null)} />}
    </div>
  );
}
