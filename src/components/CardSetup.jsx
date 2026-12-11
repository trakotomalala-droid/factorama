import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../App.jsx';
import { CARD_COLORS, KIND_COLOR, speedLabel } from '../lib/constants.js';
import { Avatar, Btn, Icon } from './ui.jsx';
import { BriefCard } from './Cards.jsx';
import { FolderPicker } from './CardView.jsx';

/* La carte du projet, côté commercial : sa couleur, ses tâches et la boucle des personnes. */

let seq = 0;
const tid = () => `t${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Les tâches qu'on propose d'office, tirées de ce que le brief contient déjà. */
export function suggestTasks(d) {
  if (d.kind === 'campagne') return (d.pieces || []).filter((p) => p.title?.trim()).map((p) => ({ title: p.title.trim(), detail: p.note || p.detail || '', assignee_id: p.assignee_id || '' }));
  if (d.kind === 'speed') {
    const label = speedLabel(d.speed);
    return label ? label.split(/,\s*/).map((t) => ({ title: t, detail: d.speed?.description || '' })) : [];
  }
  return (d.deliverables || []).map((x) => ({ title: `${x.qty || 1} × ${x.format}`, detail: [x.dims, x.note].filter(Boolean).join(' · ') }));
}

/** Qui doit obligatoirement être dans la boucle, selon les comptes de l'agence. */
export function loopRoles(users) {
  const on = users.filter((u) => u.active !== false);
  return {
    directeur: on.filter((u) => u.duty === 'directeur'),
    dc: on.filter((u) => u.duty === 'dc'),
    trafic: on.filter((u) => u.role === 'trafic'),
    da: on.filter((u) => u.duty === 'da'),
  };
}
/** La boucle par défaut : direction, DC, trafic et le premier DA. */
export function defaultLoop(users) {
  const r = loopRoles(users);
  return [...r.directeur, ...r.dc, ...r.trafic, ...r.da.slice(0, 1)].map((u) => u.id);
}

function ColorPicker({ value, kind, onChange }) {
  const auto = KIND_COLOR[kind] || 'violet';
  return (
    <div className="cs-colors" role="radiogroup" aria-label="Couleur de la carte">
      <button type="button" role="radio" aria-checked={!value} className={`cs-sw auto ${!value ? 'on' : ''}`} onClick={() => onChange('')} title="Selon la catégorie du brief">
        <i style={{ '--c1': CARD_COLORS.find((c) => c[0] === auto)[2], '--c2': CARD_COLORS.find((c) => c[0] === auto)[3] }} /><span>Auto</span>
      </button>
      {CARD_COLORS.map(([k, label, c1, c2]) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} className={`cs-sw ${value === k ? 'on' : ''}`} onClick={() => onChange(k)} title={label}>
          <i style={{ '--c1': c1, '--c2': c2 }} /><span>{label}</span>
        </button>
      ))}
    </div>
  );
}

function TaskRow({ t, i, n, d, onChange, onRemove, onMove }) {
  const { people } = useApp();
  const [open, setOpen] = useState(!!t.detail || t.kind === 'tournage');
  const [pick, setPick] = useState(false);
  const set = (k, v) => onChange({ ...t, [k]: v });
  const team = [...new Set([...(d.assignees || []), ...(d.pieces || []).map((p) => p.assignee_id).filter(Boolean)])];
  return (
    <li className={`cs-task ${t.kind === 'tournage' ? 'shoot' : ''}`}>
      <span className="cs-n">{i + 1}</span>
      <div className="cs-body">
        <div className="cs-line">
          <input className="input" aria-label={`Tâche ${i + 1}`} value={t.title} onChange={(e) => set('title', e.target.value)} placeholder="Ex. Affiche 4x3, spot radio 30 s, post carré…" />
          <span className="cs-acts">
            <button type="button" className="icon-btn" title="Monter" disabled={i === 0} onClick={() => onMove(-1)}><Icon name="chevron-up" size={14} /></button>
            <button type="button" className="icon-btn" title="Descendre" disabled={i === n - 1} onClick={() => onMove(1)}><Icon name="chevron-down" size={14} /></button>
            <button type="button" className="icon-btn danger" title="Retirer la tâche" onClick={onRemove}><Icon name="trash" size={14} /></button>
          </span>
        </div>
        <div className="cs-chips">
          <button type="button" className={`chip sm ${open ? 'on' : ''}`} onClick={() => setOpen(!open)}><Icon name="doc" size={12} /> Petit brief</button>
          <button type="button" className={`chip sm ${t.delivery_dir ? 'on' : ''}`} onClick={() => setPick(true)} title={t.delivery_dir || 'Par défaut : le dossier JPEG du projet'}>
            <Icon name="folder" size={12} /> {t.delivery_dir ? t.delivery_dir.split('/').slice(-2).join(' / ') : 'Dossier de livraison'}
          </button>
          <button type="button" className={`chip sm ${t.kind === 'tournage' ? 'on' : ''}`} onClick={() => { set('kind', t.kind === 'tournage' ? 'tache' : 'tournage'); setOpen(true); }}><Icon name="video" size={12} /> Tournage</button>
          {team.length > 1 && (
            <select className="input sm cs-who" aria-label="Créa proposé pour cette tâche" value={t.assignee_id || ''} onChange={(e) => set('assignee_id', e.target.value)}>
              <option value="">Toute l’équipe</option>{team.map((u) => <option key={u} value={u}>{people(u)?.full_name}</option>)}
            </select>
          )}
        </div>
        {open && (
          <div className="cs-more">
            <textarea className="input" rows={2} aria-label="Petit brief de la tâche" value={t.detail || ''} onChange={(e) => set('detail', e.target.value)} placeholder="Format, dimensions, ce qui change par rapport au brief général…" />
            {t.kind === 'tournage' && (
              <span className="row" style={{ flexWrap: 'wrap' }}>
                <span className="small muted">Sur le terrain du</span>
                <input type="datetime-local" className="input sm" style={{ width: 'auto' }} aria-label="Début du tournage" value={t.shoot_start || ''} onChange={(e) => set('shoot_start', e.target.value)} />
                <span className="faint">au</span>
                <input type="datetime-local" className="input sm" style={{ width: 'auto' }} aria-label="Fin prévue du tournage" value={t.shoot_end || ''} onChange={(e) => set('shoot_end', e.target.value)} />
                <span className="small faint">Le temps est compté tout seul, sans l’app.</span>
              </span>
            )}
          </div>
        )}
      </div>
      {pick && <FolderPicker value={t.delivery_dir} onClose={() => setPick(false)} onPick={(p) => { set('delivery_dir', p); setPick(false); }} />}
    </li>
  );
}

/** Étape « La carte » du nouveau brief. */
export function CardSetup({ d, set }) {
  const { me, data } = useApp();
  const tasks = d.card_tasks || [];
  const sugg = useMemo(() => suggestTasks(d), [d]);
  const setTasks = (list) => set('card_tasks', list);
  const fromBrief = () => setTasks(sugg.map((t) => ({ id: tid(), kind: 'tache', delivery_dir: '', ...t })));
  // Première visite : on remplit tout seul avec ce que le brief contient.
  useEffect(() => { if (!tasks.length && sugg.length) fromBrief(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const preview = useMemo(() => ({
    id: '__preview', status: 'en_cours', dispatch_at: 'x', number: d.number || 0, version: 1, created_by: me.id, assignees: d.assignees || [], proposed: [],
    kind: d.kind, color: d.color, priority: d.priority, deadline: d.deadline, project_name: d.project_name || 'Votre projet', client_id: d.client_id, dossier_ref: d.dossier_ref,
    oral_at: d.oral_at, tasks: tasks.filter((t) => t.title?.trim()).map((t, i) => ({ id: `p${i}`, title: t.title, rev: 0, kind: t.kind })),
  }), [d, tasks, me.id]);

  return (
    <div key="carte" className="stack cs" style={{ gap: 18 }}>
      <div className="panel-head"><h2>La carte du projet</h2><p>Ce que les créas verront sur leur tableau. Une carte = un projet, avec ses tâches. Tout se modifie ensuite depuis la carte.</p></div>
      <div className="cs-grid">
        <div className="stack" style={{ gap: 18, minWidth: 0 }}>
          <div>
            <p className="cs-lbl">Sa couleur</p>
            <ColorPicker value={d.color} kind={d.kind} onChange={(v) => set('color', v)} />
            <p className="small faint" style={{ marginTop: 6 }}>Elle s’échauffe toute seule quand la deadline approche : orange à 48 h, rouge à 24 h.</p>
          </div>
          <div>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
              <p className="cs-lbl">Ses tâches <span className="faint">({tasks.length})</span></p>
              {sugg.length > 0 && <button type="button" className="linkish small" onClick={fromBrief}><Icon name="refresh" size={12} /> Reprendre les livrables du brief</button>}
            </div>
            <ol className="cs-tasks">
              {tasks.map((t, i) => (
                <TaskRow key={t.id || i} t={t} i={i} n={tasks.length} d={d}
                  onChange={(nt) => setTasks(tasks.map((x, j) => (j === i ? nt : x)))}
                  onRemove={() => setTasks(tasks.filter((_, j) => j !== i))}
                  onMove={(dir) => { const l = [...tasks]; [l[i], l[i + dir]] = [l[i + dir], l[i]]; setTasks(l); }} />
              ))}
            </ol>
            <Btn small onClick={() => setTasks([...tasks, { id: tid(), title: '', detail: '', kind: 'tache', delivery_dir: '' }])}><Icon name="plus" size={13} /> Ajouter une tâche</Btn>
            {!tasks.length && <p className="small muted" style={{ marginTop: 8 }}>Sans tâche, la carte en créera une à partir du brief.</p>}
          </div>
        </div>
        <div className="cs-preview" aria-label="Aperçu de la carte">
          <p className="cs-lbl">Aperçu en direct</p>
          <div className="cs-stage" inert="">
            <BriefCard b={preview} />
          </div>
          <p className="small faint">Survolez-la : c’est exactement ce que verra le créa.</p>
        </div>
      </div>
      <p className="small faint">{data.users.some((u) => u.role === 'trafic') ? 'La responsable trafic confirmera qui fait quoi. Vous proposez, elle dispose.' : ''}</p>
    </div>
  );
}

/** La boucle des personnes du projet (dans l'étape d'envoi). */
export function LoopPicker({ d, set }) {
  const { me, data } = useApp();
  const r = loopRoles(data.users);
  const loop = d.loop || [];
  const toggle = (id) => set('loop', loop.includes(id) ? loop.filter((x) => x !== id) : [...loop, id]);
  const locked = new Set([...r.directeur, ...r.dc, ...r.trafic].map((u) => u.id));
  const team = [...new Set([...(d.assignees || []), ...(d.pieces || []).map((p) => p.assignee_id).filter(Boolean)])];
  const others = data.users.filter((u) => u.active !== false && !locked.has(u.id) && u.duty !== 'da' && u.id !== me.id && !team.includes(u.id));
  const Person = ({ u, tag, lock, on }) => (
    <button type="button" className={`loop-p ${on ? 'on' : ''} ${lock ? 'lock' : ''}`} onClick={lock ? undefined : () => toggle(u.id)} aria-pressed={on} title={lock ? 'Obligatoire dans chaque projet' : on ? 'Retirer de la boucle' : 'Ajouter à la boucle'}>
      <Avatar person={u} small /><span><b>{u.full_name.split(' ')[0]}</b><small>{tag}</small></span>
      {lock ? <Icon name="lock" size={11} /> : on ? <Icon name="check" size={12} /> : <Icon name="plus" size={12} />}
    </button>
  );
  return (
    <div className="fieldset loop">
      <div className="fieldset-title"><Icon name="team" /> La boucle du projet</div>
      <p className="small muted">Tout le monde dans la boucle voit la carte, le chat du projet et reçoit les nouvelles. Les obligatoires sont déjà dedans.</p>
      <div className="loop-row">
        <Person u={me} tag="Commercial" lock on />
        {r.directeur.map((u) => <Person key={u.id} u={u} tag="Direction" lock on />)}
        {r.dc.map((u) => <Person key={u.id} u={u} tag="DC" lock on />)}
        {r.trafic.map((u) => <Person key={u.id} u={u} tag="Trafic" lock on />)}
        {team.map((id) => { const u = data.users.find((x) => x.id === id); return u && !locked.has(id) ? <Person key={id} u={u} tag="Créa" lock on /> : null; })}
      </div>
      {r.da.length > 0 && (
        <>
          <p className="cs-lbl" style={{ marginTop: 10 }}>Le DA du projet <span className="req">*</span></p>
          <div className="loop-row">{r.da.map((u) => <Person key={u.id} u={u} tag="DA" on={loop.includes(u.id)} />)}</div>
        </>
      )}
      {others.length > 0 && (
        <details className="loop-more"><summary className="small">Ajouter quelqu’un d’autre</summary>
          <div className="loop-row">{others.map((u) => <Person key={u.id} u={u} tag={u.role === 'commercial' ? 'Commercial' : u.role === 'crea' ? 'Créa' : 'Équipe'} on={loop.includes(u.id)} />)}</div>
        </details>
      )}
    </div>
  );
}
