import { useMemo, useState } from 'react';
import { useApp } from '../App.jsx';
import { download } from '../lib/browser.js';
import { TYPES } from '../lib/constants.js';
import { ACTION_LABEL } from '../lib/activity.js';
import { entryMinutes, fmtMinutes, hoursDecimal, localISO, toCSV } from '../lib/utils.js';
import { Avatar, Btn, Icon } from '../components/ui.jsx';

const monthLabel = (m) => { const s = new Date(`${m}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); return s.charAt(0).toUpperCase() + s.slice(1); };
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)} %` : '—');
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
const avg = (arr) => (arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : null);
const fmtDays = (d) => (d === null ? '—' : `${d.toFixed(1).replace('.', ',')} j`);

function Table({ title, head, rows, note }) {
  return (
    <div className="card card-pad stack report-block">
      <div className="spread"><h2>{title}</h2>{note && <span className="small faint">{note}</span>}</div>
      <div className="table-wrap"><table className="table">
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j ? 'num' : ''}>{c}</td>)}</tr>)}</tbody>
      </table></div>
      {!rows.length && <p className="small faint">Rien ce mois-ci.</p>}
    </div>
  );
}

export default function MonthlyReport() {
  const { data, people, clientName } = useApp();
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(15); d.setMonth(d.getMonth() - i); return localISO(d).slice(0, 7); }), []);
  const [month, setMonth] = useState(months[0]);
  const inM = (iso) => !!iso && localISO(new Date(iso)).slice(0, 7) === month;

  const r = useMemo(() => {
    const created = data.briefs.filter((b) => inM(b.created_at));
    const sent = data.briefs.filter((b) => inM(b.sent_at));
    const doneAt = (b) => b.validated_at || b.finished_at;
    const validated = data.briefs.filter((b) => inM(doneAt(b)));
    const onTime = validated.filter((b) => !b.deadline || localISO(new Date(doneAt(b))) <= b.deadline);
    const turn = validated.filter((b) => b.sent_at).map((b) => days(b.sent_at, doneAt(b)));
    const act = data.activity.filter((a) => inM(a.created_at));
    const time = data.time.filter((t) => t.day.slice(0, 7) === month);
    const mins = (f) => time.filter(f).reduce((s, t) => s + entryMinutes(t), 0);
    const count = (action, f = () => true) => act.filter((a) => a.action === action && f(a)).length;
    const briefOf = (id) => data.briefs.find((b) => b.id === id);
    const users = data.users;

    const com = users.filter((u) => u.role !== 'crea').map((u) => {
      const v = validated.filter((b) => b.created_by === u.id);
      return { u, row: [created.filter((b) => b.created_by === u.id).length, sent.filter((b) => b.created_by === u.id).length, v.length,
        count('retouche', (a) => a.user_id === u.id), count('brief_oral_fait', (a) => briefOf(a.brief_id)?.created_by === u.id), pct(v.filter((b) => onTime.includes(b)).length, v.length), fmtMinutes(mins((t) => t.user_id === u.id))] };
    }).filter((x) => x.row.slice(0, 5).some((n) => n) || x.u.role === 'commercial');

    const crea = users.filter((u) => u.role !== 'commercial').map((u) => {
      const v = validated.filter((b) => b.assignees.includes(u.id));
      return { u, row: [sent.filter((b) => b.assignees.includes(u.id)).length, count('livraison', (a) => a.user_id === u.id), v.length, pct(v.filter((b) => onTime.includes(b)).length, v.length),
        count('retouche', (a) => briefOf(a.brief_id)?.assignees.includes(u.id)), count('brief_oral_fait', (a) => briefOf(a.brief_id)?.assignees.includes(u.id)), fmtMinutes(mins((t) => t.user_id === u.id)), hoursDecimal(mins((t) => t.user_id === u.id && t.brief_id))] };
    }).filter((x) => x.u.role === 'crea' || x.row.slice(0, 3).some((n) => n));

    const clientIds = [...new Set([...created.map((b) => b.client_id), ...validated.map((b) => b.client_id), ...time.map((t) => briefOf(t.brief_id)?.client_id).filter(Boolean)])];
    const clients = clientIds.map((c) => [clientName(c), created.filter((b) => b.client_id === c).length, validated.filter((b) => b.client_id === c).length, fmtMinutes(mins((t) => briefOf(t.brief_id)?.client_id === c)), mins((t) => briefOf(t.brief_id)?.client_id === c)])
      .sort((a, b) => b[4] - a[4] || b[1] - a[1]).map((x) => x.slice(0, 4));
    const types = Object.entries(TYPES).map(([k, t]) => [t.label, created.filter((b) => b.types.includes(k)).length, validated.filter((b) => b.types.includes(k)).length]).filter((x) => x[1] || x[2]);
    const activities = Object.entries(time.reduce((a, t) => { a[t.activity] = (a[t.activity] || 0) + entryMinutes(t); return a; }, {})).sort((a, b) => b[1] - a[1]);
    const totalMin = mins(() => true);
    const projectMin = mins((t) => !!t.brief_id);
    return { created, sent, validated, onTime, turn, act, totalMin, projectMin, com, crea, clients, types, activities, retouches: count('retouche'), orals: count('brief_oral_fait') };
  }, [data, month]); // eslint-disable-line react-hooks/exhaustive-deps

  const kpis = [
    ['Briefs créés', r.created.length], ['Briefs envoyés', r.sent.length], ['Projets validés ou terminés', r.validated.length],
    ['Livrés à l’heure', pct(r.onTime.length, r.validated.length)], ['Délai moyen envoi → validation', fmtDays(avg(r.turn))],
    ['Retouches demandées', r.retouches], ['Briefs oraux', r.orals], ['Heures saisies', fmtMinutes(r.totalMin)], ['Part du temps sur projets', pct(r.projectMin, r.totalMin)],
  ];
  const H = {
    com: ['Commercial(e)', 'Créés', 'Envoyés', 'Validés', 'Retouches demandées', 'Briefs oraux faits', 'À l’heure', 'Temps saisi'],
    crea: ['Créa', 'Briefs reçus', 'Livraisons', 'Validés', 'À l’heure', 'Retouches reçues', 'Briefs oraux faits', 'Temps saisi', 'Heures projets'],
  };

  const exportCsv = () => download(`FACTORAMA_rapport_${month}.csv`, toCSV([
    [`Rapport d'activité ${monthLabel(month)}`], [],
    ['Indicateur', 'Valeur'], ...kpis, [],
    H.com, ...r.com.map((x) => [x.u.full_name, ...x.row]), [],
    H.crea, ...r.crea.map((x) => [x.u.full_name, ...x.row]), [],
    ['Client', 'Créés', 'Validés', 'Temps'], ...r.clients, [],
    ['Type', 'Créés', 'Validés'], ...r.types, [],
    ['Activité', 'Heures', 'Durée'], ...r.activities.map(([a, m]) => [a, hoursDecimal(m), fmtMinutes(m)]), [],
    ['Date', 'Personne', 'Action', 'Projet / détail'], ...[...r.act].reverse().map((a) => [a.created_at.slice(0, 16).replace('T', ' '), people(a.user_id)?.full_name || '', ACTION_LABEL[a.action] || a.action, data.briefs.find((b) => b.id === a.brief_id)?.project_name || a.detail]),
  ]));

  const maxAct = Math.max(1, ...r.activities.map((x) => x[1]));
  return (
    <div className="page report">
      <div className="page-head">
        <div><p className="eyebrow">Rapport d’activité mensuel</p><h1>{monthLabel(month)}</h1><p className="sub">Briefs, délais, retouches, temps passé : par commercial, par créa, par client et par type.</p></div>
        <span className="row no-print">
          <select className="input" style={{ width: 'auto' }} aria-label="Mois" value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select>
          <Btn onClick={exportCsv}><Icon name="download" size={15} /> CSV</Btn>
          <Btn kind="dark" onClick={() => window.print()}><Icon name="print" size={15} /> Imprimer / PDF</Btn>
        </span>
      </div>
      <div className="stats kpis">{kpis.map(([l, v]) => <div key={l} className="stat"><b className="num">{v}</b><span>{l}</span></div>)}</div>
      <Table title="Commerciaux" head={H.com} rows={r.com.map((x) => [<span key="n" className="row" style={{ gap: 6 }}><Avatar person={x.u} small />{x.u.full_name}</span>, ...x.row])} />
      <Table title="Créas" head={H.crea} rows={r.crea.map((x) => [<span key="n" className="row" style={{ gap: 6 }}><Avatar person={x.u} small />{x.u.full_name}</span>, ...x.row])} note="« À l’heure » : validé au plus tard le jour de la deadline" />
      <div className="two-col">
        <Table title="Clients" head={['Client', 'Créés', 'Validés', 'Temps']} rows={r.clients} />
        <Table title="Types de demande" head={['Type', 'Créés', 'Validés']} rows={r.types} />
      </div>
      <div className="card card-pad stack report-block">
        <h2>Temps par activité</h2>
        {r.activities.map(([a, m]) => (
          <div key={a} className="hbar"><span>{a}</span><span className="hbar-track"><i style={{ width: `${(m / maxAct) * 100}%` }} /></span><b className="num">{fmtMinutes(m)}</b></div>
        ))}
        {!r.activities.length && <p className="small faint">Aucun temps saisi ce mois-ci.</p>}
      </div>
    </div>
  );
}
