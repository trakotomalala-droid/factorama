import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { uploadAll } from '../components/FolderTree.jsx';
import { CreaPick, PlanningCalendar } from '../components/Planning.jsx';
import {
  BRIEF_KINDS, BUILTIN_TEMPLATES, CAMPAIGN_MEDIA, CANAUX, CHECKLIST, CIBLES, CTAS, CUSTOM_SECTIONS, FORMATS, LANGUES, OBJECTIFS, ORAL_PLACES,
  SPEED_GROUPS, speedLabel, speedNatures, STRATEGY_FIELDS, TONS, TYPES,
} from '../lib/constants.js';
import { briefChecks, canTakeBriefs, fmtDate, fmtOral, kindSections, localISO, todayISO } from '../lib/utils.js';
import { CardSetup, LoopPicker, defaultLoop, loopRoles } from '../components/CardSetup.jsx';
import { Btn, Chips, DropZone, Field, Icon, TYPE_ICON } from '../components/ui.jsx';

const DATA_KEYS = ['types', 'details', 'deliverables', 'objectif', 'objectifs', 'cible', 'cibles', 'message', 'ton', 'eviter', 'refs', 'charte_url',
  'mentions', 'cta', 'langues', 'canaux', 'tags', 'contexte', 'concurrents', 'checklist', 'template_name', 'speed', 'strategie', 'sections', 'pieces', 'campagne', 'color', 'loop', 'card_tasks'];

const blank = (clientId, clients, kind = '') => ({
  id: null, kind, project_name: '', client_id: clientId || '', dossier_ref: '', types: [], details: {}, deliverables: [], objectif: '', objectifs: [], cible: '', cibles: [],
  message: '', ton: [], eviter: '', refs: '', charte_url: clients.find((c) => c.id === clientId)?.charte_url || '', mentions: '', cta: '',
  langues: ['Français'], canaux: [], tags: [], contexte: '', concurrents: '', checklist: [], template_name: '',
  speed: {}, strategie: {}, sections: ['types', 'objectif', 'message'], pieces: [], campagne: {},
  deadline: '', priority: 'normale', assignees: [], oral_at: '', oral_place: '', color: '', loop: [], card_tasks: [],
});
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return localISO(d); };
const pad = (n) => String(n).padStart(2, '0');
const at = (d, h, m) => `${localISO(d)}T${pad(h)}:${pad(m)}`;

/** Les étapes du formulaire selon la sorte de brief. */
function stepsFor(d) {
  switch (d.kind) {
    case 'speed': return [['Le speed brief', ['projet', 'speed']], ['La carte et l’envoi', ['carte', 'envoi']]];
    case 'strategique': return [['Projet et client', ['projet']], ['Stratégie', ['objectif', 'strategie']], ['Demande et livrables', ['types', 'details']], ['Message et contexte', ['message', 'contexte', 'charte', 'mentions']], ['La carte', ['carte']], ['Créas et brief oral', ['envoi']]];
    case 'campagne': return [['Campagne et client', ['projet']], ['Objectif et message', ['objectif', 'message', 'strategie']], ['Pièces de la campagne', ['campagne']], ['Contexte et charte', ['contexte', 'charte', 'mentions']], ['La carte', ['carte']], ['Créas et brief oral', ['envoi']]];
    case 'sur_mesure': return [['Projet et rubriques', ['projet', 'choix']], ...(d.sections?.length ? [['Votre brief', d.sections]] : []), ['La carte', ['carte']], ['Créas et brief oral', ['envoi']]];
    default: return [['Modèle et client', ['projet']], ['Demande et livrables', ['types']], ['Détails techniques', ['details']], ['Message et contexte', ['objectif', 'message', 'contexte', 'charte', 'mentions']], ['La carte', ['carte']], ['Créas et brief oral', ['envoi']]];
  }
}

function FileList({ files, onRemove }) {
  if (!files.length) return null;
  return (
    <div className="file-list">
      {files.map((f, i) => (
        <span key={i} className="file-item"><Icon name="folder" size={14} /><span className="name">{f.name}</span>
          {onRemove && <button type="button" className="x" onClick={() => onRemove(i)} aria-label={`Retirer ${f.name}`}><Icon name="x" size={14} /></button>}
        </span>
      ))}
    </div>
  );
}

/** Bibliothèque de formats : un clic ajoute le livrable avec ses dimensions. */
function DeliverablesEditor({ d, set }) {
  const [custom, setCustom] = useState({ format: '', dims: '', qty: 1 });
  const list = d.deliverables || [];
  const update = (i, k, v) => set('deliverables', list.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const add = (type, format, dims) => {
    const i = list.findIndex((x) => x.type === type && x.format === format);
    if (i >= 0) update(i, 'qty', (Number(list[i].qty) || 1) + 1);
    else set('deliverables', [...list, { type, format, dims, qty: 1, note: '' }]);
  };
  return (
    <div className="stack" style={{ gap: 12 }}>
      {d.types.map((t) => (
        <div key={t} className="fieldset">
          <div className="fieldset-title"><Icon name={TYPE_ICON[t]} /> Formats {TYPES[t].short}</div>
          <div className="format-lib">
            {(FORMATS[t] || []).map(([label, dims]) => (
              <button key={label} type="button" className="fmt" onClick={() => add(t, label, dims)} aria-label={`Ajouter ${label}`}>
                <b>{label}</b><span className="mono">{dims}</span><Icon name="plus" size={13} />
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="fieldset">
        <div className="fieldset-title"><Icon name="list" /> Livrables demandés ({list.reduce((s, x) => s + (Number(x.qty) || 1), 0)})</div>
        {list.length === 0 && <p className="small muted">Cliquez sur un format ci-dessus, ou ajoutez un format sur mesure.</p>}
        {list.map((x, i) => (
          <div key={i} className="deliv-row">
            <input className="input sm qty" type="number" min="1" aria-label="Quantité" value={x.qty} onChange={(e) => update(i, 'qty', Math.max(1, Number(e.target.value) || 1))} />
            <span className="deliv-name"><b>{x.format}</b><span className="mono faint">{x.dims}</span></span>
            <input className="input sm" placeholder="Précision (ex. version FR et MG)" aria-label={`Précision pour ${x.format}`} value={x.note} onChange={(e) => update(i, 'note', e.target.value)} />
            <button type="button" className="x" aria-label={`Retirer ${x.format}`} onClick={() => set('deliverables', list.filter((_, j) => j !== i))}><Icon name="x" size={14} /></button>
          </div>
        ))}
        <div className="deliv-row custom">
          <input className="input sm qty" type="number" min="1" aria-label="Quantité du format sur mesure" value={custom.qty} onChange={(e) => setCustom({ ...custom, qty: Math.max(1, Number(e.target.value) || 1) })} />
          <input className="input sm" placeholder="Format sur mesure (ex. Vitrophanie)" aria-label="Format sur mesure" value={custom.format} onChange={(e) => setCustom({ ...custom, format: e.target.value })} />
          <input className="input sm" placeholder="Dimensions" aria-label="Dimensions du format sur mesure" value={custom.dims} onChange={(e) => setCustom({ ...custom, dims: e.target.value })} />
          <Btn small disabled={!custom.format.trim()} onClick={() => { set('deliverables', [...list, { type: d.types[0] || 'digital', format: custom.format.trim(), dims: custom.dims.trim(), qty: custom.qty, note: '' }]); setCustom({ format: '', dims: '', qty: 1 }); }}><Icon name="plus" size={13} /> Ajouter</Btn>
        </div>
      </div>
    </div>
  );
}

/** Campagne : chaque pièce (spot TV, KV, goodies…) devient une tâche avec son créa et sa date. */
function PiecesEditor({ d, set, creas }) {
  const list = d.pieces || [];
  const update = (i, k, v) => set('pieces', list.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const add = (m) => set('pieces', [...list, { media: m.key, title: m.key === 'autre' ? '' : m.label, detail: '', assignee_id: '', deadline: d.deadline || '' }]);
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="media-lib">
        {CAMPAIGN_MEDIA.map((m) => (
          <button key={m.key} type="button" className="media-btn" onClick={() => add(m)}>
            <span className="ic"><Icon name={m.icon} size={18} /></span><b>{m.label}</b><Icon name="plus" size={13} />
          </button>
        ))}
      </div>
      <div className="fieldset">
        <div className="fieldset-title"><Icon name="layers" /> Pièces de la campagne ({list.length})</div>
        {!list.length && <p className="small muted">Cliquez sur les supports ci-dessus : chaque pièce devient une tâche suivie, avec son créa et sa date. Rien n’est oublié.</p>}
        {list.map((p, i) => {
          const m = CAMPAIGN_MEDIA.find((x) => x.key === p.media) || CAMPAIGN_MEDIA.at(-1);
          return (
            <div key={i} className="piece-row">
              <span className="piece-ic" title={m.label}><Icon name={m.icon} size={16} /></span>
              <input className="input sm" aria-label="Pièce" placeholder="Ex. Spot TV 30 s" value={p.title} onChange={(e) => update(i, 'title', e.target.value)} />
              <input className="input sm" aria-label={`Précision pour ${p.title || 'la pièce'}`} placeholder="Précision (format, quantité, idée…)" value={p.detail} onChange={(e) => update(i, 'detail', e.target.value)} />
              <select className="input sm" aria-label={`Créa pour ${p.title || 'la pièce'}`} value={p.assignee_id} onChange={(e) => update(i, 'assignee_id', e.target.value)}>
                <option value="">Créa : toute l’équipe</option>
                {creas.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
              </select>
              <input className="input sm" type="date" aria-label={`Date de rendu pour ${p.title || 'la pièce'}`} value={p.deadline || ''} onChange={(e) => update(i, 'deadline', e.target.value)} />
              <button type="button" className="x" aria-label={`Retirer ${p.title || 'la pièce'}`} onClick={() => set('pieces', list.filter((_, j) => j !== i))}><Icon name="x" size={14} /></button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Brief oral obligatoire : date, heure, lieu. */
function OralPlanner({ d, set, setD }) {
  const { data } = useApp();
  const date = d.oral_at?.slice(0, 10) || '';
  const time = d.oral_at?.slice(11, 16) || '';
  const setAt = (dt, tm) => set('oral_at', dt && tm ? `${dt}T${tm}` : dt ? `${dt}T` : '');
  const custom = d.oral_place && !ORAL_PLACES.includes(d.oral_place);
  const [other, setOther] = useState(custom);
  const quick = [
    ['Dans 15 min', () => { const n = new Date(Date.now() + 15 * 60000); n.setMinutes(Math.ceil(n.getMinutes() / 5) * 5, 0, 0); return at(n, n.getHours(), n.getMinutes()); }],
    ['Aujourd’hui 14 h', () => at(new Date(), 14, 0)],
    ['Demain 9 h', () => { const n = new Date(); n.setDate(n.getDate() + 1); return at(n, 9, 0); }],
    ['Demain 14 h', () => { const n = new Date(); n.setDate(n.getDate() + 1); return at(n, 14, 0); }],
  ];
  const team = [...new Set([...(d.assignees || []), ...(d.pieces || []).map((p) => p.assignee_id).filter(Boolean)])];
  const clash = d.oral_at?.length === 16 && data.briefs.find((b) => b.id !== d.id && b.oral_at === d.oral_at && !b.oral_done_at && b.status !== 'termine' && b.assignees.some((a) => team.includes(a)));
  return (
    <div className="fieldset oral-plan">
      <div className="fieldset-title"><Icon name="mic" /> Brief oral <span className="req">obligatoire</span></div>
      <p className="small muted">Un moment de vive voix avec le créa avant qu’il démarre. Il est inscrit dans son planning et Brio lui rappelle 15 minutes avant.</p>
      <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{quick.map(([l, fn]) => <button key={l} type="button" className="chip sm" onClick={() => set('oral_at', fn())}>{l}</button>)}</span>
      <div className="fields">
        <Field label="Date" required htmlFor="or-d"><input id="or-d" type="date" className="input" min={todayISO()} value={date} onChange={(e) => setAt(e.target.value, time || '10:00')} /></Field>
        <Field label="Heure" required htmlFor="or-t"><input id="or-t" type="time" className="input" step="300" value={time} onChange={(e) => setAt(date || todayISO(), e.target.value)} /></Field>
        <Field label="Lieu" required full>
          <div className="chips">
            {ORAL_PLACES.map((p) => <button key={p} type="button" className="chip" aria-pressed={d.oral_place === p && !other} onClick={() => { setOther(false); setD((x) => ({ ...x, oral_place: p })); }}>{p}</button>)}
            <button type="button" className="chip" aria-pressed={other} onClick={() => { setOther(true); setD((x) => ({ ...x, oral_place: custom ? x.oral_place : '' })); }}>Autre lieu…</button>
          </div>
          {other && <input className="input" autoFocus aria-label="Autre lieu" value={d.oral_place} onChange={(e) => set('oral_place', e.target.value)} placeholder="Ex. chez le client, café d’en face" />}
        </Field>
      </div>
      {d.oral_at?.length === 16 && d.oral_place && <p className="small good-text"><Icon name="check" size={13} /> Brief oral le {fmtOral(d)}</p>}
      {clash && <p className="small warn-text">Attention : un autre brief oral est déjà prévu à cette heure avec ce créa (« {clash.project_name} »).</p>}
    </div>
  );
}

/** Premier écran : quelle sorte de brief ? */
function KindPicker({ onPick, templates, onTemplate }) {
  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="kind-grid">
        {Object.entries(BRIEF_KINDS).map(([k, x]) => (
          <button key={k} type="button" className={`kind-card k-${k}`} onClick={() => onPick(k)}>
            <span className="ic"><Icon name={x.icon} size={24} /></span>
            <b>{x.label}</b><span>{x.hint}</span>
            <span className="go"><Icon name="arrow" size={15} /></span>
          </button>
        ))}
      </div>
      {templates.length > 0 && (
        <div className="card card-pad stack" style={{ gap: 10 }}>
          <h2>Ou repartez d’un modèle de l’équipe</h2>
          <div className="chips">{templates.map((t) => <button key={t.id} type="button" className="chip" onClick={() => onTemplate(t)}><Icon name={BRIEF_KINDS[t.data.kind]?.icon || 'star'} size={13} /> {t.name}</button>)}</div>
        </div>
      )}
    </div>
  );
}

export default function NewBrief({ seed, tick }) {
  const { me, data, people, run, go, toast, celebrate } = useApp();
  const existing = seed?.briefId && data.briefs.find((b) => b.id === seed.briefId);
  const [d, setD] = useState(() => { const x = existing ? { ...blank(null, data.clients), ...existing } : blank(seed?.clientId, data.clients, seed?.kind || ''); return x.loop?.length ? x : { ...x, loop: defaultLoop(data.users) }; });
  const [files, setFiles] = useState({ pj: [], charte: [] });
  const [step, setStep] = useState(1);
  // Un nouveau clic sur « Nouveau brief » ramène au choix de la sorte de brief (ce qui est déjà rempli est gardé).
  const firstTick = useRef(tick);
  useEffect(() => { if (tick !== firstTick.current && !existing && !seed?.kind) { setD((x) => ({ ...x, kind: '' })); setStep(1); } }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const [newClient, setNewClient] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tplSave, setTplSave] = useState(null);

  const set = (k, v) => setD((x) => ({ ...x, [k]: v }));
  const setDetail = (t, k, v) => setD((x) => ({ ...x, details: { ...x.details, [t]: { ...(x.details[t] || {}), [k]: v } } }));
  const setIn = (group, k, v) => setD((x) => ({ ...x, [group]: { ...(x[group] || {}), [k]: v } }));
  const steps = stepsFor(d);
  const checks = useMemo(() => briefChecks(d, data.users), [d, data.users]);
  const stepOf = (sec) => Math.max(1, steps.findIndex(([, secs]) => secs.includes(sec)) + 1);
  const done = checks.filter((c) => c[1]).length;
  const pct = Math.round((done / checks.length) * 100);
  const ready = done === checks.length;
  const stepDone = (i) => { const secs = steps[i - 1][1]; const mine = checks.filter((c) => secs.includes(c[2])); return mine.length > 0 && mine.every((c) => c[1]); };
  const creas = data.users.filter(canTakeBriefs).sort((a, b) => (a.role === 'admin') - (b.role === 'admin'));
  const client = data.clients.find((c) => c.id === d.client_id);
  const isDraft = !existing || existing.status === 'brouillon';
  const builtin = BUILTIN_TEMPLATES.map((t) => ({ ...t, builtin: true }));
  const teamTpl = data.templates;
  const kindLabel = BRIEF_KINDS[d.kind]?.label || 'Brief';
  const last = steps.length;
  const back = () => go(me.role === 'admin' ? 'briefs' : 'dash');

  function applyTemplate(t) {
    setD((x) => ({ ...x, ...JSON.parse(JSON.stringify(t.data)), kind: t.data.kind || x.kind || 'tactique', template_name: t.name, project_name: x.project_name, client_id: x.client_id, charte_url: x.charte_url || t.data.charte_url || '' }));
    toast(`Modèle « ${t.name} » appliqué : vérifiez et complétez`);
    celebrate(`Modèle « ${t.name} » chargé. Il ne reste que l’essentiel à remplir !`, 'succes');
  }

  async function save(send) {
    setBusy(true);
    const payload = { project_name: d.project_name.trim(), client_id: d.client_id || null, deadline: d.deadline || null, priority: d.priority, assignees: d.assignees,
      kind: d.kind || 'tactique', dossier_ref: d.dossier_ref || '', oral_at: d.oral_at?.length === 16 ? d.oral_at : '', oral_place: d.oral_place || '' };
    for (const k of DATA_KEYS) payload[k] = d[k];
    { const r = loopRoles(data.users); payload.loop = [...new Set([...[...r.directeur, ...r.dc, ...r.trafic].map((u) => u.id), ...(d.loop || [])])]; }
    payload.card_tasks = (d.card_tasks || []).filter((t) => t.title?.trim());
    payload.tags = (d.tags || []).map((x) => x.trim()).filter(Boolean);
    payload.pieces = (d.pieces || []).filter((p) => p.title?.trim());
    const id = await run(async () => {
      const b = existing ? await api.updateBrief(existing.id, payload) : await api.createBrief(payload);
      await uploadAll(b, 'source', files.pj, 'pj', toast);
      await uploadAll(b, 'source', files.charte, 'charte', toast);
      if (send && b.status === 'brouillon') await api.briefAction(b.id, 'send');
      if (tplSave?.name?.trim()) {
        const tdata = Object.fromEntries(DATA_KEYS.filter((k) => !['template_name', 'charte_url'].includes(k)).map((k) => [k, d[k]]));
        tdata.kind = d.kind;
        tdata.pieces = (d.pieces || []).map((p) => ({ ...p, assignee_id: '', deadline: '' }));
        await api.saveTemplate({ name: tplSave.name.trim(), description: tplSave.description || '', data: tdata, shared: tplSave.shared !== false });
      }
      return b.id;
    });
    setBusy(false);
    if (!id) return;
    const team = [...new Set([...d.assignees, ...(d.pieces || []).map((p) => p.assignee_id).filter(Boolean)])];
    if (send && isDraft) celebrate(`Brief parti chez ${team.map((x) => people(x)?.full_name.split(' ')[0]).join(' et ')} ! Brief oral ${fmtOral(d)}.`, 'succes', true);
    else toast(isDraft ? 'Brouillon enregistré' : 'Modifications enregistrées, le créa est prévenu');
    back();
  }

  async function addClient() {
    if (!newClient.name.trim()) return;
    const c = await run(() => api.createClient(newClient), `Client « ${newClient.name} » créé`);
    if (c?.id) { setD((x) => ({ ...x, client_id: c.id, charte_url: c.charte_url || x.charte_url })); setNewClient(null); }
  }

  /* ---------- Premier écran : choisir la sorte de brief ---------- */
  if (!d.kind) {
    return (
      <div className="page">
        <div className="page-head">
          <div><p className="eyebrow">Nouveau brief</p><h1>Quel brief préparez-vous ?</h1>
            <p className="sub">Choisissez la forme qui colle à la demande. Tout se personnalise ensuite, en cliquant.</p></div>
          <Btn kind="ghost" onClick={back}><Icon name="back" size={15} /> Retour</Btn>
        </div>
        <KindPicker onPick={(k) => set('kind', k)} templates={teamTpl} onTemplate={applyTemplate} />
      </div>
    );
  }

  const hasTrafic = data.users.some((u) => u.role === 'trafic');
  const S = {
    carte: <CardSetup key="carte" d={d} set={set} />,
    projet: (
      <div key="projet" className="stack" style={{ gap: 14 }}>
        {!existing && ['tactique', 'strategique', 'sur_mesure'].includes(d.kind) && (
          <>
            <div className="panel-head"><h2>Partir d’un modèle</h2><p>Un clic remplit le type, les formats, les supports et les préréglages. Vous ajustez ensuite.</p></div>
            <div className="tpl-grid">
              {[...builtin, ...teamTpl.filter((t) => !t.data.kind || t.data.kind === d.kind)].map((t) => (
                <button key={t.id} type="button" className={`tpl ${d.template_name === t.name ? 'on' : ''}`} onClick={() => applyTemplate(t)}>
                  <span className="tpl-ic">{(t.data.types || []).slice(0, 3).map((ty) => <Icon key={ty} name={TYPE_ICON[ty] || 'star'} size={14} />)}</span>
                  <b>{t.name}</b><span>{t.description || 'Modèle de l’équipe'}</span>
                  {!t.builtin && <span className="tag">équipe</span>}
                </button>
              ))}
            </div>
          </>
        )}
        {d.kind === 'campagne' && !existing && teamTpl.some((t) => t.data.kind === 'campagne') && (
          <div className="chips">{teamTpl.filter((t) => t.data.kind === 'campagne').map((t) => <button key={t.id} type="button" className="chip" onClick={() => applyTemplate(t)}><Icon name="layers" size={13} /> {t.name}</button>)}</div>
        )}
        <div className="panel-head"><h2>{d.kind === 'campagne' ? 'La campagne et le client' : 'Projet et client'}</h2><p>Un nom court que toute l’équipe reconnaîtra. Il nomme aussi le dossier projet sur le serveur.</p></div>
        <div className="fields">
          <Field label={d.kind === 'campagne' ? 'Nom de la campagne' : 'Nom du projet'} required full htmlFor="f-name">
            <input id="f-name" className="input" value={d.project_name} onChange={(e) => set('project_name', e.target.value)} placeholder={d.kind === 'campagne' ? 'Ex. Noël 2026 Biscuiterie' : d.kind === 'speed' ? 'Ex. Retouche affiche promo' : 'Ex. Galette des rois 2027'} />
          </Field>
          <Field label="Client" required htmlFor="f-client">
            <select id="f-client" className="input" value={d.client_id} onChange={(e) => { const c = data.clients.find((x) => x.id === e.target.value); setD((x) => ({ ...x, client_id: e.target.value, charte_url: x.charte_url || c?.charte_url || '' })); }}>
              <option value="">Choisir un client…</option>
              {data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="N° de dossier" htmlFor="f-ref" hint="Facultatif. Plus tard, il viendra directement de Furious.">
            <input id="f-ref" className="input" value={d.dossier_ref || ''} onChange={(e) => set('dossier_ref', e.target.value)} placeholder="Ex. 26-0153" />
          </Field>
          {d.kind === 'campagne' && <>
            <Field label="Période de la campagne" htmlFor="f-per"><input id="f-per" className="input" value={d.campagne?.periode || ''} onChange={(e) => setIn('campagne', 'periode', e.target.value)} placeholder="Ex. du 1er au 31 décembre" /></Field>
            <Field label="Thème / temps fort" htmlFor="f-th"><input id="f-th" className="input" value={d.campagne?.theme || ''} onChange={(e) => setIn('campagne', 'theme', e.target.value)} placeholder="Ex. Noël, rentrée, fête des mères" /></Field>
          </>}
          {d.kind !== 'speed' && (
            <Field label="Mots-clés (pour retrouver le brief)" htmlFor="f-tags">
              <input id="f-tags" className="input" value={(d.tags || []).join(', ')} onChange={(e) => set('tags', e.target.value.split(',').map((x) => x.trimStart()).filter((x, i, a) => x || i === a.length - 1))} placeholder="Ex. fêtes, promo, rentrée" />
            </Field>
          )}
        </div>
        {newClient ? (
          <div className="inline-box">
            <h3>Nouveau client</h3>
            <div className="fields">
              <Field label="Nom du client" required htmlFor="nc-name"><input id="nc-name" className="input" autoFocus value={newClient.name} onChange={(e) => setNewClient({ ...newClient, name: e.target.value })} placeholder="Ex. Pharmacie du Lac" /></Field>
              <Field label="Contact" htmlFor="nc-contact"><input id="nc-contact" className="input" value={newClient.contact} onChange={(e) => setNewClient({ ...newClient, contact: e.target.value })} placeholder="Nom, e-mail ou téléphone" /></Field>
              <Field label="Secteur" htmlFor="nc-sector"><input id="nc-sector" className="input" value={newClient.sector} onChange={(e) => setNewClient({ ...newClient, sector: e.target.value })} placeholder="Ex. Santé" /></Field>
              <Field label="Lien de la charte graphique" htmlFor="nc-charte" hint="Lien web ou chemin sur le serveur de Facto"><input id="nc-charte" className="input" value={newClient.charte_url} onChange={(e) => setNewClient({ ...newClient, charte_url: e.target.value })} placeholder="\\SERVEUR-FACTO\Clients\… ou https://…" /></Field>
            </div>
            <div className="row"><Btn kind="dark" small onClick={addClient} disabled={!newClient.name.trim()}>Ajouter le client</Btn><Btn kind="ghost" small onClick={() => setNewClient(null)}>Annuler</Btn></div>
          </div>
        ) : (
          <Btn kind="ghost" small style={{ alignSelf: 'flex-start' }} onClick={() => setNewClient({ name: '', contact: '', sector: '', charte_url: '' })}><Icon name="plus" size={15} /> Créer un nouveau client</Btn>
        )}
      </div>
    ),
    choix: (
      <div key="choix" className="stack" style={{ gap: 12 }}>
        <div className="panel-head"><h2>Les rubriques de votre brief</h2><p>Cochez seulement ce dont le créa a besoin. Le formulaire s’adapte tout de suite.</p></div>
        <div className="section-picks">
          {CUSTOM_SECTIONS.map((s) => {
            const on = (d.sections || []).includes(s.key);
            return (
              <button key={s.key} type="button" className="type-card" aria-pressed={on} onClick={() => set('sections', on ? d.sections.filter((x) => x !== s.key) : CUSTOM_SECTIONS.map((x) => x.key).filter((k) => k === s.key || d.sections.includes(k)))}>
                <span className="ic"><Icon name={on ? 'check' : 'plus'} size={18} /></span><span><b>{s.label}</b><span>{s.hint}</span></span>
              </button>
            );
          })}
        </div>
        <p className="small muted">Astuce : à la dernière étape, enregistrez-le comme modèle pour le retrouver tel quel la prochaine fois.</p>
      </div>
    ),
    speed: (
      <div key="speed" className="stack" style={{ gap: 14 }}>
        <div className="panel-head"><h2>La demande</h2><p>L’essentiel, en deux clics et une phrase.</p></div>
        <Field label="C’est pour…" required full hint="Plusieurs choix possibles.">
          <div className="speed-groups">
            {SPEED_GROUPS.map(([g, opts]) => (
              <div key={g} className="speed-group"><span className="eyebrow">{g}</span><Chips options={opts} value={speedNatures(d.speed)} onChange={(v) => setIn('speed', 'nature', v)} /></div>
            ))}
            <div className="speed-group"><span className="eyebrow">Autre chose</span>
              <span className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <Chips options={['Autre']} value={speedNatures(d.speed)} onChange={(v) => setIn('speed', 'nature', v)} />
                {speedNatures(d.speed).includes('Autre') && <input className="input sm" style={{ flex: '1 1 220px' }} aria-label="Précisez la demande" placeholder="Précisez : ex. fond d’écran pour la caisse" value={d.speed?.autre || ''} onChange={(e) => setIn('speed', 'autre', e.target.value)} autoFocus />}
              </span>
            </div>
          </div>
          {speedNatures(d.speed).length > 0 && <p className="small muted" style={{ marginTop: 6 }}>Choisi : {speedLabel(d.speed)}</p>}
        </Field>
        <div className="fields">
          <Field label="Ce qu’il faut faire" required full htmlFor="sp-desc"><textarea id="sp-desc" className="input" value={d.speed?.description || ''} onChange={(e) => setIn('speed', 'description', e.target.value)} placeholder="Ex. Remplacer le prix 12 000 Ar par 9 900 Ar sur l’affiche A3 et la story, garder le reste" /></Field>
          <Field label="Format / dimensions" htmlFor="sp-fmt"><input id="sp-fmt" className="input" value={d.speed?.format || ''} onChange={(e) => setIn('speed', 'format', e.target.value)} placeholder="Ex. A3 + story 1080×1920" /></Field>
          <Field label="Fichier existant (chemin ou lien)" htmlFor="sp-src"><input id="sp-src" className="input" value={d.refs} onChange={(e) => set('refs', e.target.value)} placeholder="\\SERVEUR-FACTO\Projets\… ou https://…" /></Field>
        </div>
        <DropZone label="Joindre les fichiers utiles" onFiles={(fs) => setFiles((f) => ({ ...f, pj: [...f.pj, ...fs] }))} />
        <FileList files={files.pj} onRemove={(i) => setFiles((f) => ({ ...f, pj: f.pj.filter((_, j) => j !== i) }))} />
      </div>
    ),
    types: (
      <div key="types" className="stack" style={{ gap: 14 }}>
        <div className="panel-head"><h2>Type de demande</h2><p>Plusieurs choix possibles. Les formats et les questions s’adaptent.</p></div>
        <div className="type-grid">
          {Object.entries(TYPES).map(([k, t]) => (
            <button key={k} type="button" className="type-card" aria-pressed={d.types.includes(k)}
              onClick={() => set('types', d.types.includes(k) ? d.types.filter((x) => x !== k) : [...d.types, k])}>
              <span className="ic"><Icon name={t.icon} size={20} /></span>
              <span><b>{t.label}</b><span>{t.hint}</span></span>
            </button>
          ))}
        </div>
        {d.types.length > 0 && <><div className="panel-head" style={{ marginTop: 8 }}><h2>Livrables</h2><p>La liste exacte de ce que le créa doit rendre, avec les dimensions.</p></div><DeliverablesEditor d={d} set={set} /></>}
      </div>
    ),
    details: (
      <div key="details" className="stack" style={{ gap: 14 }}>
        <div className="panel-head"><h2>Détails techniques</h2><p>Les champs marqués * sont indispensables au créa.</p></div>
        {!d.types.length && <p className="empty">Choisissez d’abord un type de demande.</p>}
        {d.types.filter((t) => TYPES[t]).map((t) => (
          <div key={t} className="fieldset">
            <div className="fieldset-title"><Icon name={TYPE_ICON[t]} /> {TYPES[t].label}</div>
            <div className="fields">
              {TYPES[t].fields.map((f) => {
                const v = d.details[t]?.[f.key];
                const id = `d-${t}-${f.key}`;
                if (f.kind === 'chips') return <Field key={f.key} label={f.label} required={f.required} full><Chips options={f.options} value={v || []} onChange={(nv) => setDetail(t, f.key, nv)} /></Field>;
                if (f.kind === 'select') return <Field key={f.key} label={f.label} required={f.required} htmlFor={id}><select id={id} className="input" value={v || ''} onChange={(e) => setDetail(t, f.key, e.target.value)}><option value="">Choisir…</option>{f.options.map((o) => <option key={o}>{o}</option>)}</select></Field>;
                if (f.kind === 'textarea') return <Field key={f.key} label={f.label} required={f.required} full htmlFor={id}><textarea id={id} className="input" value={v || ''} placeholder={f.placeholder} onChange={(e) => setDetail(t, f.key, e.target.value)} /></Field>;
                return <Field key={f.key} label={f.label} required={f.required} htmlFor={id}><input id={id} className="input" type={f.kind === 'number' ? 'number' : 'text'} min="0" value={v || ''} placeholder={f.placeholder} onChange={(e) => setDetail(t, f.key, e.target.value)} /></Field>;
              })}
            </div>
          </div>
        ))}
      </div>
    ),
    objectif: (
      <div key="objectif" className="stack" style={{ gap: 14 }}>
        <div className="panel-head"><h2>Objectif et cible</h2><p>Cliquez les préréglages, précisez si besoin.</p></div>
        <div className="fields">
          <Field label="Objectif" required full><Chips options={OBJECTIFS} value={d.objectifs} onChange={(v) => set('objectifs', v)} /></Field>
          <Field full htmlFor="f-obj"><textarea id="f-obj" className="input" aria-label="Objectif en détail" value={d.objectif} onChange={(e) => set('objectif', e.target.value)} placeholder="En détail : ex. pousser la précommande en boutique avant le 6 janvier" /></Field>
          <Field label="Cible" required full><Chips options={CIBLES} value={d.cibles} onChange={(v) => set('cibles', v)} /></Field>
          <Field full htmlFor="f-cible"><input id="f-cible" className="input" aria-label="Cible en détail" value={d.cible} onChange={(e) => set('cible', e.target.value)} placeholder="Précision : ex. familles du quartier, 30-60 ans" /></Field>
        </div>
      </div>
    ),
    message: (
      <div key="message" className="stack" style={{ gap: 14 }}>
        <div className="panel-head"><h2>Message, ton et canaux</h2><p>Ce qu’il faut absolument dire, et où.</p></div>
        <div className="fields">
          <Field label="Message clé" required full htmlFor="f-msg"><input id="f-msg" className="input" value={d.message} onChange={(e) => set('message', e.target.value)} placeholder="La phrase à retenir" /></Field>
          <Field label="Ton" full><Chips options={TONS} value={d.ton} onChange={(v) => set('ton', v)} /></Field>
          <Field label="Canaux de diffusion" full><Chips options={CANAUX} value={d.canaux} onChange={(v) => set('canaux', v)} /></Field>
          <Field label="Langues" full><Chips options={LANGUES} value={d.langues} onChange={(v) => set('langues', v)} /></Field>
          <Field label="Appel à l’action" htmlFor="f-cta">
            <input id="f-cta" className="input" list="cta-list" value={d.cta} onChange={(e) => set('cta', e.target.value)} placeholder="Ex. Commandez maintenant" />
            <datalist id="cta-list">{CTAS.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
        </div>
      </div>
    ),
    strategie: (
      <div key="strategie" className="stack" style={{ gap: 14 }}>
        <div className="panel-head"><h2>Stratégie</h2><p>{d.kind === 'strategique' ? 'Le fond du brief. Les champs marqués * sont indispensables.' : 'Facultatif, mais précieux pour une campagne.'}</p></div>
        <div className="fields">
          {STRATEGY_FIELDS.map((f) => (
            <Field key={f.key} label={f.label} required={f.required && d.kind === 'strategique'} full={['enjeu', 'kpi', 'calendrier'].includes(f.key)} htmlFor={`st-${f.key}`}>
              <textarea id={`st-${f.key}`} className="input" rows={2} value={d.strategie?.[f.key] || ''} onChange={(e) => setIn('strategie', f.key, e.target.value)} placeholder={f.placeholder} />
            </Field>
          ))}
        </div>
      </div>
    ),
    campagne: (
      <div key="campagne" className="stack" style={{ gap: 14 }}>
        <div className="panel-head"><h2>Les pièces de la campagne</h2><p>Spots, KV, digital, event, goodies… Ajoutez chaque pièce : elle aura son créa, sa date et son bouton « Terminé ».</p></div>
        <PiecesEditor d={d} set={set} creas={creas} />
      </div>
    ),
    contexte: (
      <div key="contexte" className="stack" style={{ gap: 14 }}>
        <div className="panel-head"><h2>Contexte et références</h2><p>Ce qui aide le créa à viser juste du premier coup.</p></div>
        <div className="fields">
          <Field label="Contexte" full htmlFor="f-ctx"><textarea id="f-ctx" className="input" value={d.contexte} onChange={(e) => set('contexte', e.target.value)} placeholder="Historique, actualité du client, campagne précédente…" /></Field>
          <Field label="Concurrents" htmlFor="f-conc"><input id="f-conc" className="input" value={d.concurrents} onChange={(e) => set('concurrents', e.target.value)} placeholder="Marques à surveiller" /></Field>
          <Field label="Références et inspirations" htmlFor="f-refs"><textarea id="f-refs" className="input" value={d.refs} onChange={(e) => set('refs', e.target.value)} placeholder="Liens, campagnes précédentes…" /></Field>
        </div>
      </div>
    ),
    charte: (
      <div key="charte" className="stack" style={{ gap: 14 }}>
        <div className="fieldset">
          <div className="fieldset-title"><Icon name="palette" /> Charte graphique du client</div>
          <p className="small muted">Joignez le fichier de la charte, ou collez son lien (site, ou chemin sur le serveur du bureau).</p>
          <input className="input" aria-label="Lien de la charte graphique" value={d.charte_url} onChange={(e) => set('charte_url', e.target.value)} placeholder="\\SERVEUR-FACTO\Clients\… ou https://…" />
          <DropZone label="Joindre la charte (PDF, AI…)" onFiles={(fs) => setFiles((f) => ({ ...f, charte: [...f.charte, ...fs] }))} />
          <FileList files={files.charte} onRemove={(i) => setFiles((f) => ({ ...f, charte: f.charte.filter((_, j) => j !== i) }))} />
          {client?.charte_url && d.charte_url !== client.charte_url && <Btn kind="ghost" small style={{ alignSelf: 'flex-start' }} onClick={() => set('charte_url', client.charte_url)}>Utiliser la charte enregistrée pour {client.name}</Btn>}
        </div>
        <div className="fieldset">
          <div className="fieldset-title"><Icon name="upload" /> Éléments fournis par le client</div>
          <p className="small muted">Logos, photos, textes… Ils iront directement dans le dossier SOURCE du projet, sur le serveur.</p>
          <DropZone label="Joindre des fichiers" onFiles={(fs) => setFiles((f) => ({ ...f, pj: [...f.pj, ...fs] }))} />
          <FileList files={files.pj} onRemove={(i) => setFiles((f) => ({ ...f, pj: f.pj.filter((_, j) => j !== i) }))} />
          {existing?.files?.filter((f) => f.tag).length > 0 && <p className="small faint">Déjà joints : {existing.files.filter((f) => f.tag).map((f) => f.name).join(', ')}</p>}
        </div>
      </div>
    ),
    mentions: (
      <div key="mentions" className="stack" style={{ gap: 14 }}>
        <div className="fields">
          <Field label="Mentions obligatoires" htmlFor="f-ment"><textarea id="f-ment" className="input" value={d.mentions} onChange={(e) => set('mentions', e.target.value)} placeholder="Prix, conditions, logos partenaires…" /></Field>
          <Field label="À éviter" htmlFor="f-avoid"><textarea id="f-avoid" className="input" value={d.eviter} onChange={(e) => set('eviter', e.target.value)} placeholder="Couleurs, mots, images interdites…" /></Field>
          <Field label="À vérifier avant livraison" full><Chips options={CHECKLIST} value={d.checklist} onChange={(v) => set('checklist', v)} /></Field>
        </div>
      </div>
    ),
    envoi: (
      <div key="envoi" className="stack" style={{ gap: 16 }}>
        <div className="panel-head"><h2>{d.kind === 'campagne' ? 'L’équipe de la campagne' : hasTrafic ? 'Quel créa proposez-vous ?' : 'Qui s’en occupe ?'}</h2>
          <p>{d.kind === 'campagne' ? 'Les créas choisis pour une pièce sont déjà dans l’équipe. Ajoutez-en d’autres si besoin.' : hasTrafic ? 'Voyez qui est libre. La responsable trafic confirme ensuite qui fait quoi, et le créa est prévenu à ce moment-là.' : 'Voyez d’un coup d’œil qui est libre, chargé ou en urgence. Chaque créa choisi est prévenu tout de suite.'}</p></div>
        <div className="person-grid wide">
          {creas.map((p) => {
            const on = d.assignees.includes(p.id) || (d.pieces || []).some((x) => x.assignee_id === p.id);
            const locked = !d.assignees.includes(p.id) && on;
            return <CreaPick key={p.id} person={p} on={on} deadline={d.deadline} onToggle={() => { if (locked) { toast('Ce créa est choisi sur une pièce de la campagne'); return; } set('assignees', on ? d.assignees.filter((x) => x !== p.id) : [...d.assignees, p.id]); }} />;
          })}
          {!creas.length && <p className="small muted">Aucun créa pour l’instant. La direction peut créer leurs comptes dans « Comptes ».</p>}
        </div>
        {creas.length > 0 && <PlanningCalendar users={creas} highlight={[...d.assignees, ...(d.pieces || []).map((x) => x.assignee_id)]} title="Planning des créas : deadlines, briefs oraux, absences" />}
        <LoopPicker d={d} set={set} />
        <div className="fields">
          <Field label={d.kind === 'campagne' ? 'Fin de la campagne (deadline finale)' : 'Deadline de livraison'} required htmlFor="f-dl">
            <input id="f-dl" type="date" className="input" min={isDraft ? todayISO() : undefined} value={d.deadline || ''} onChange={(e) => set('deadline', e.target.value)} />
            <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{(d.kind === 'speed' ? [['Aujourd’hui', 0], ['Demain', 1], ['Dans 2 j', 2]] : [['Demain', 1], ['Dans 3 j', 3], ['1 semaine', 7], ['2 semaines', 14]]).map(([l, n]) => <button key={l} type="button" className="chip sm" onClick={() => set('deadline', addDays(n))}>{l}</button>)}</span>
          </Field>
          <Field label="Priorité"><Chips single options={['normale', 'urgente']} value={d.priority} onChange={(v) => set('priority', v || 'normale')} /></Field>
        </div>
        <OralPlanner d={d} set={set} setD={setD} />
        <dl className="recap">
          <dt>Brief</dt><dd>{kindLabel}{d.dossier_ref ? ` · dossier ${d.dossier_ref}` : ''}</dd>
          <dt>Projet</dt><dd>{d.project_name || '—'}</dd>
          <dt>Client</dt><dd>{client?.name || '—'}</dd>
          {d.kind === 'speed' ? <><dt>Demande</dt><dd>{[speedLabel(d.speed), d.speed?.description].filter(Boolean).join(' : ') || '—'}</dd></>
            : d.kind === 'campagne' ? <><dt>Pièces</dt><dd>{(d.pieces || []).filter((p) => p.title).map((p) => p.title).join(', ') || '—'}</dd></>
              : <><dt>Livrables</dt><dd>{d.deliverables.map((x) => `${x.qty}× ${x.format}`).join(', ') || '—'}</dd></>}
          {d.message && <><dt>Message clé</dt><dd>{d.message}</dd></>}
          <dt>Pour</dt><dd>{[...new Set([...d.assignees, ...(d.pieces || []).map((p) => p.assignee_id).filter(Boolean)])].map((x) => people(x)?.full_name).join(', ') || '—'}</dd>
          <dt>Deadline</dt><dd>{d.deadline ? fmtDate(d.deadline, { weekday: 'long', day: 'numeric', month: 'long' }) : '—'}{d.priority === 'urgente' ? ' · urgent' : ''}</dd>
          <dt>Brief oral</dt><dd>{d.oral_at?.length === 16 && d.oral_place ? fmtOral(d) : '—'}</dd>
        </dl>
        {d.kind !== 'speed' && (
          <div className="fieldset">
            <label className="toggle"><input type="checkbox" checked={!!tplSave} onChange={(e) => setTplSave(e.target.checked ? { name: d.template_name ? `${d.template_name} (perso)` : '', description: '', shared: true } : null)} /> Enregistrer aussi ce brief comme modèle réutilisable</label>
            {tplSave && (
              <div className="fields">
                <Field label="Nom du modèle" required htmlFor="tpl-n"><input id="tpl-n" className="input" value={tplSave.name} onChange={(e) => setTplSave({ ...tplSave, name: e.target.value })} placeholder="Ex. Promo mensuelle supermarché" /></Field>
                <Field label="Description" htmlFor="tpl-d"><input id="tpl-d" className="input" value={tplSave.description} onChange={(e) => setTplSave({ ...tplSave, description: e.target.value })} /></Field>
                <label className="toggle"><input type="checkbox" checked={tplSave.shared} onChange={(e) => setTplSave({ ...tplSave, shared: e.target.checked })} /> Partager avec toute l’équipe</label>
              </div>
            )}
          </div>
        )}
      </div>
    ),
  };

  const cur = steps[Math.min(step, last) - 1];
  const sectionsHere = cur[1].filter((k) => S[k] && (k === 'projet' || k === 'envoi' || k === 'choix' || k === 'carte' || kindSections(d).includes(k)));
  const goStep = (n) => { setStep(n); window.scrollTo({ top: 0 }); };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">{existing ? `${existing.dossier_ref ? `Dossier ${existing.dossier_ref}` : `B-${existing.number}`} · ${isDraft ? 'brouillon' : 'modification'}` : 'Nouveau brief'}</p>
          <h1 className="row" style={{ gap: 10 }}><span className={`kind-ic k-${d.kind}`}><Icon name={BRIEF_KINDS[d.kind]?.icon} size={20} /></span>{existing ? (isDraft ? `On reprend ce ${kindLabel.toLowerCase()}` : 'Modifier le brief') : kindLabel}</h1>
          {isDraft && <button type="button" className="linkish small" onClick={() => { set('kind', ''); setStep(1); }}>Changer de sorte de brief</button>}
        </div>
        <Btn kind="ghost" onClick={back}><Icon name="back" size={15} /> Retour</Btn>
      </div>
      <div className="wiz">
        <div className="stack" style={{ gap: 16, minWidth: 0 }}>
          {last > 1 && (
            <ol className="steps">
              {steps.map(([s], i) => (
                <li key={s}><button type="button" className={stepDone(i + 1) ? 'done' : ''} aria-current={step === i + 1 ? 'step' : undefined} onClick={() => goStep(i + 1)}>
                  <span className="n">{stepDone(i + 1) ? <Icon name="check" size={12} /> : i + 1}</span><span className="l">{s}</span>
                </button></li>
              ))}
            </ol>
          )}
          {last > 1 && (
            <div className="step-progress" aria-hidden="true">
              <span className="sp-bar"><i style={{ width: `${(Math.min(step, last) / last) * 100}%` }} /></span>
              <span className="sp-txt">Étape {Math.min(step, last)} sur {last}{step < last ? ` · ensuite : ${steps[step][0]}` : ' · dernière ligne droite'}</span>
            </div>
          )}
          <section className="card panel">{sectionsHere.map((k) => S[k])}</section>
          <div className="wiz-nav">
            <Btn kind="ghost" disabled={step === 1} onClick={() => goStep(step - 1)} style={last === 1 ? { visibility: 'hidden' } : undefined}><Icon name="back" size={15} /> Précédent</Btn>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              {isDraft && <Btn onClick={() => save(false)} disabled={busy || !d.project_name.trim()}>Enregistrer le brouillon</Btn>}
              {step < last
                ? <Btn kind="dark" arrow onClick={() => goStep(step + 1)}>Suivant</Btn>
                : isDraft
                  ? <Btn kind="dark" arrow onClick={() => save(true)} disabled={!ready || busy}>{busy ? 'Envoi…' : hasTrafic ? 'Envoyer au trafic' : 'Envoyer au créa'}</Btn>
                  : <Btn kind="dark" arrow onClick={() => save(false)} disabled={busy || !d.project_name.trim()}>{busy ? 'Enregistrement…' : 'Enregistrer les modifications'}</Btn>}
            </div>
          </div>
        </div>
        <aside className="card wiz-side">
          <p className="eyebrow">Complétude du brief</p>
          <div className="row" style={{ alignItems: 'baseline' }}><span className="big-pct num">{pct}%</span><span className="muted">{done} sur {checks.length}</span></div>
          <div className={`meter ${ready ? 'full' : ''}`}><i style={{ width: `${pct}%` }} /></div>
          <ul className="checks">
            {checks.map(([label, ok, sec]) => (
              <li key={label} className={ok ? 'ok' : ''}><span className="b">{ok && <Icon name="check" size={10} />}</span>
                <button type="button" className="linkish" onClick={() => goStep(stepOf(sec))}>{label}{last > 1 && <span className="faint small"> · étape {stepOf(sec)}</span>}</button></li>
            ))}
          </ul>
          <p className="small muted">{ready ? 'Tout est prêt. Le créa va adorer.' : 'Le brief part quand tout est coché. Vous pouvez l’enregistrer en brouillon à tout moment.'}</p>
        </aside>
      </div>
    </div>
  );
}
