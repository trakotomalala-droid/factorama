import { useMemo, useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { uploadAll } from '../components/FolderTree.jsx';
import { BUILTIN_TEMPLATES, CANAUX, CHECKLIST, CIBLES, CTAS, FORMATS, LANGUES, LEAVE_KINDS, OBJECTIFS, PRESENCE, TONS, TYPES } from '../lib/constants.js';
import { briefChecks, fmtDate, leaveToday, localISO, todayISO } from '../lib/utils.js';
import { Avatar, Btn, Chips, DropZone, Field, Icon, TYPE_ICON } from '../components/ui.jsx';

const STEPS = ['Modèle et client', 'Demande et livrables', 'Détails techniques', 'Message et contexte', 'Créas et envoi'];
const DATA_KEYS = ['types', 'details', 'deliverables', 'objectif', 'objectifs', 'cible', 'cibles', 'message', 'ton', 'eviter', 'refs', 'charte_url',
  'mentions', 'cta', 'langues', 'canaux', 'tags', 'contexte', 'concurrents', 'checklist', 'template_name'];

const blank = (clientId, clients) => ({
  id: null, project_name: '', client_id: clientId || '', types: [], details: {}, deliverables: [], objectif: '', objectifs: [], cible: '', cibles: [],
  message: '', ton: [], eviter: '', refs: '', charte_url: clients.find((c) => c.id === clientId)?.charte_url || '', mentions: '', cta: '',
  langues: ['Français'], canaux: [], tags: [], contexte: '', concurrents: '', checklist: [], template_name: '',
  deadline: '', priority: 'normale', assignees: [],
});
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return localISO(d); };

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

export default function NewBrief({ seed }) {
  const { me, data, people, run, go, toast, celebrate } = useApp();
  const existing = seed?.briefId && data.briefs.find((b) => b.id === seed.briefId);
  const [d, setD] = useState(() => (existing ? { ...blank(null, data.clients), ...existing } : blank(seed?.clientId, data.clients)));
  const [files, setFiles] = useState({ pj: [], charte: [] });
  const [step, setStep] = useState(1);
  const [newClient, setNewClient] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tplSave, setTplSave] = useState(null);

  const set = (k, v) => setD((x) => ({ ...x, [k]: v }));
  const setDetail = (t, k, v) => setD((x) => ({ ...x, details: { ...x.details, [t]: { ...(x.details[t] || {}), [k]: v } } }));
  const checks = useMemo(() => briefChecks(d), [d]);
  const done = checks.filter((c) => c[1]).length;
  const pct = Math.round((done / checks.length) * 100);
  const ready = done === checks.length;
  const stepDone = (i) => checks.some((c) => c[2] === i) && checks.filter((c) => c[2] === i).every((c) => c[1]);
  const creas = data.users.filter((p) => p.active && (p.role === 'crea' || p.role === 'admin')).sort((a, b) => (a.role === 'admin') - (b.role === 'admin'));
  const client = data.clients.find((c) => c.id === d.client_id);
  const isDraft = !existing || existing.status === 'brouillon';
  const templates = [...BUILTIN_TEMPLATES.map((t) => ({ ...t, builtin: true })), ...data.templates];

  function applyTemplate(t) {
    setD((x) => ({ ...x, ...JSON.parse(JSON.stringify(t.data)), template_name: t.name, project_name: x.project_name, client_id: x.client_id, charte_url: x.charte_url || t.data.charte_url || '' }));
    toast(`Modèle « ${t.name} » appliqué : vérifiez et complétez`);
    celebrate(`Modèle « ${t.name} » chargé. Il ne reste que l’essentiel à remplir !`, 'succes');
  }

  async function save(send) {
    setBusy(true);
    const payload = { project_name: d.project_name.trim(), client_id: d.client_id || null, deadline: d.deadline || null, priority: d.priority, assignees: d.assignees };
    for (const k of DATA_KEYS) payload[k] = d[k];
    payload.tags = (d.tags || []).map((x) => x.trim()).filter(Boolean);
    const id = await run(async () => {
      const b = existing ? await api.updateBrief(existing.id, payload) : await api.createBrief(payload);
      await uploadAll(b, 'source', files.pj, 'pj', toast);
      await uploadAll(b, 'source', files.charte, 'charte', toast);
      if (send && b.status === 'brouillon') await api.briefAction(b.id, 'send');
      if (tplSave?.name?.trim()) {
        const tdata = Object.fromEntries(DATA_KEYS.filter((k) => !['template_name', 'charte_url'].includes(k)).map((k) => [k, d[k]]));
        await api.saveTemplate({ name: tplSave.name.trim(), description: tplSave.description || '', data: tdata, shared: tplSave.shared !== false });
      }
      return b.id;
    });
    setBusy(false);
    if (!id) return;
    if (send && isDraft) celebrate(`Brief parti chez ${d.assignees.map((x) => people(x)?.full_name.split(' ')[0]).join(' et ')} ! Ils sont prévenus.`, 'succes', true);
    else toast(isDraft ? 'Brouillon enregistré' : 'Modifications enregistrées, le créa est prévenu');
    go(me.role === 'admin' ? 'briefs' : 'dash');
  }

  async function addClient() {
    if (!newClient.name.trim()) return;
    const c = await run(() => api.createClient(newClient), `Client « ${newClient.name} » créé`);
    if (c?.id) { setD((x) => ({ ...x, client_id: c.id, charte_url: c.charte_url || x.charte_url })); setNewClient(null); }
  }

  const body = {
    1: (
      <>
        {!existing && (
          <>
            <div className="panel-head"><h2>Partir d’un modèle</h2><p>Un clic remplit le type, les formats, les supports et les préréglages. Vous ajustez ensuite.</p></div>
            <div className="tpl-grid">
              {templates.map((t) => (
                <button key={t.id} type="button" className={`tpl ${d.template_name === t.name ? 'on' : ''}`} onClick={() => applyTemplate(t)}>
                  <span className="tpl-ic">{(t.data.types || []).slice(0, 3).map((ty) => <Icon key={ty} name={TYPE_ICON[ty] || 'star'} size={14} />)}</span>
                  <b>{t.name}</b><span>{t.description || 'Modèle de l’équipe'}</span>
                  {!t.builtin && <span className="tag">équipe</span>}
                </button>
              ))}
            </div>
          </>
        )}
        <div className="panel-head" style={{ marginTop: existing ? 0 : 8 }}><h2>Projet et client</h2><p>Un nom court que toute l’équipe reconnaîtra. Il servira aussi à nommer le dossier projet sur le serveur.</p></div>
        <div className="fields">
          <Field label="Nom du projet" required full htmlFor="f-name">
            <input id="f-name" className="input" value={d.project_name} onChange={(e) => set('project_name', e.target.value)} placeholder="Ex. Galette des rois 2027" />
          </Field>
          <Field label="Client" required htmlFor="f-client">
            <select id="f-client" className="input" value={d.client_id} onChange={(e) => { const c = data.clients.find((x) => x.id === e.target.value); setD((x) => ({ ...x, client_id: e.target.value, charte_url: x.charte_url || c?.charte_url || '' })); }}>
              <option value="">Choisir un client…</option>
              {data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Mots-clés (pour retrouver le brief)" htmlFor="f-tags">
            <input id="f-tags" className="input" value={(d.tags || []).join(', ')} onChange={(e) => set('tags', e.target.value.split(',').map((x) => x.trimStart()).filter((x, i, a) => x || i === a.length - 1))} placeholder="Ex. fêtes, promo, rentrée" />
          </Field>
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
      </>
    ),
    2: (
      <>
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
      </>
    ),
    3: (
      <>
        <div className="panel-head"><h2>Détails techniques</h2><p>Les champs marqués * sont indispensables au créa.</p></div>
        {!d.types.length && <p className="empty">Choisissez d’abord un type de demande à l’étape 2.</p>}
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
      </>
    ),
    4: (
      <>
        <div className="panel-head"><h2>Message et contexte</h2><p>Ce que le client veut obtenir, pour qui, et ce qu’il faut absolument dire. Cliquez les préréglages, précisez si besoin.</p></div>
        <div className="fields">
          <Field label="Objectif" required full><Chips options={OBJECTIFS} value={d.objectifs} onChange={(v) => set('objectifs', v)} /></Field>
          <Field full htmlFor="f-obj"><textarea id="f-obj" className="input" aria-label="Objectif en détail" value={d.objectif} onChange={(e) => set('objectif', e.target.value)} placeholder="En détail : ex. pousser la précommande en boutique avant le 6 janvier" /></Field>
          <Field label="Cible" required full><Chips options={CIBLES} value={d.cibles} onChange={(v) => set('cibles', v)} /></Field>
          <Field full htmlFor="f-cible"><input id="f-cible" className="input" aria-label="Cible en détail" value={d.cible} onChange={(e) => set('cible', e.target.value)} placeholder="Précision : ex. familles du quartier, 30-60 ans" /></Field>
          <Field label="Message clé" required full htmlFor="f-msg"><input id="f-msg" className="input" value={d.message} onChange={(e) => set('message', e.target.value)} placeholder="La phrase à retenir" /></Field>
          <Field label="Ton" full><Chips options={TONS} value={d.ton} onChange={(v) => set('ton', v)} /></Field>
          <Field label="Canaux de diffusion" full><Chips options={CANAUX} value={d.canaux} onChange={(v) => set('canaux', v)} /></Field>
          <Field label="Langues" full><Chips options={LANGUES} value={d.langues} onChange={(v) => set('langues', v)} /></Field>
          <Field label="Appel à l’action" htmlFor="f-cta">
            <input id="f-cta" className="input" list="cta-list" value={d.cta} onChange={(e) => set('cta', e.target.value)} placeholder="Ex. Commandez maintenant" />
            <datalist id="cta-list">{CTAS.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Concurrents" htmlFor="f-conc"><input id="f-conc" className="input" value={d.concurrents} onChange={(e) => set('concurrents', e.target.value)} placeholder="Marques à surveiller" /></Field>
          <Field label="Contexte" full htmlFor="f-ctx"><textarea id="f-ctx" className="input" value={d.contexte} onChange={(e) => set('contexte', e.target.value)} placeholder="Historique, actualité du client, campagne précédente…" /></Field>
          <Field label="Mentions obligatoires" htmlFor="f-ment"><textarea id="f-ment" className="input" value={d.mentions} onChange={(e) => set('mentions', e.target.value)} placeholder="Prix, conditions, logos partenaires…" /></Field>
          <Field label="À éviter" htmlFor="f-avoid"><textarea id="f-avoid" className="input" value={d.eviter} onChange={(e) => set('eviter', e.target.value)} placeholder="Couleurs, mots, images interdites…" /></Field>
          <Field label="Références et inspirations" full htmlFor="f-refs"><textarea id="f-refs" className="input" value={d.refs} onChange={(e) => set('refs', e.target.value)} placeholder="Liens, campagnes précédentes…" /></Field>
          <Field label="À vérifier avant livraison" full><Chips options={CHECKLIST} value={d.checklist} onChange={(v) => set('checklist', v)} /></Field>
        </div>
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
      </>
    ),
    5: (
      <>
        <div className="panel-head"><h2>Créas et envoi</h2><p>Choisissez qui va travailler sur ce brief. Chaque créa choisi est prévenu tout de suite.</p></div>
        <Field label="Créa(s) destinataire(s)" required full>
          <div className="person-grid">
            {creas.map((p) => {
              const on = d.assignees.includes(p.id);
              const load = data.briefs.filter((b) => b.assignees.includes(p.id) && ['envoye', 'en_cours'].includes(b.status)).length;
              const leave = leaveToday(data.leaves, p.id);
              const upcoming = d.deadline && data.leaves.find((l) => l.user_id === p.id && l.start_date <= d.deadline && l.end_date >= todayISO());
              return (
                <button key={p.id} type="button" className="person" aria-pressed={on} onClick={() => set('assignees', on ? d.assignees.filter((x) => x !== p.id) : [...d.assignees, p.id])}>
                  <Avatar person={p} presence={leave ? 'conge' : p.presence} />
                  <span><b style={{ fontWeight: 500 }}>{p.full_name}{p.role === 'admin' ? ' (DC)' : ''}</b>
                    <small>{leave ? `${LEAVE_KINDS[leave.kind]} jusqu’au ${fmtDate(leave.end_date)}` : PRESENCE[p.presence]?.label} · {load} brief{load > 1 ? 's' : ''} en cours</small>
                    {upcoming && !leave && <small className="warn-text">Absent(e) du {fmtDate(upcoming.start_date)} au {fmtDate(upcoming.end_date)}</small>}
                  </span>
                  <span className="check">{on && <Icon name="check" size={12} />}</span>
                </button>
              );
            })}
            {!creas.length && <p className="small muted">Aucun créa pour l’instant. Le directeur de création peut créer leurs comptes dans « Comptes ».</p>}
          </div>
        </Field>
        <div className="fields">
          <Field label="Deadline de livraison" required htmlFor="f-dl">
            <input id="f-dl" type="date" className="input" min={isDraft ? todayISO() : undefined} value={d.deadline || ''} onChange={(e) => set('deadline', e.target.value)} />
            <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{[['Demain', 1], ['Dans 3 j', 3], ['1 semaine', 7], ['2 semaines', 14]].map(([l, n]) => <button key={l} type="button" className="chip sm" onClick={() => set('deadline', addDays(n))}>{l}</button>)}</span>
          </Field>
          <Field label="Priorité"><Chips single options={['normale', 'urgente']} value={d.priority} onChange={(v) => set('priority', v || 'normale')} /></Field>
        </div>
        <dl className="recap">
          <dt>Projet</dt><dd>{d.project_name || '—'}</dd>
          <dt>Client</dt><dd>{client?.name || '—'}</dd>
          <dt>Demande</dt><dd>{d.types.map((t) => TYPES[t]?.label).join(', ') || '—'}</dd>
          <dt>Livrables</dt><dd>{d.deliverables.map((x) => `${x.qty}× ${x.format}`).join(', ') || '—'}</dd>
          <dt>Message clé</dt><dd>{d.message || '—'}</dd>
          <dt>Charte</dt><dd>{d.charte_url || (files.charte.length ? `${files.charte.length} fichier(s)` : '—')}</dd>
          <dt>Pour</dt><dd>{d.assignees.map((x) => people(x)?.full_name).join(', ') || '—'}</dd>
          <dt>Deadline</dt><dd>{d.deadline ? fmtDate(d.deadline, { weekday: 'long', day: 'numeric', month: 'long' }) : '—'}{d.priority === 'urgente' ? ' · urgent' : ''}</dd>
        </dl>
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
      </>
    ),
  }[step];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">{existing ? `B-${existing.number} · ${isDraft ? 'brouillon' : 'modification'}` : 'Nouveau brief'}</p>
          <h1>{existing ? (isDraft ? 'On reprend ce brief' : 'Modifier le brief') : 'Un brief clair, en 5 étapes'}</h1>
        </div>
        <Btn kind="ghost" onClick={() => go(me.role === 'admin' ? 'briefs' : 'dash')}><Icon name="back" size={15} /> Retour</Btn>
      </div>
      <div className="wiz">
        <div className="stack" style={{ gap: 16, minWidth: 0 }}>
          <ol className="steps">
            {STEPS.map((s, i) => (
              <li key={s}><button type="button" className={stepDone(i + 1) ? 'done' : ''} aria-current={step === i + 1 ? 'step' : undefined} onClick={() => setStep(i + 1)}>
                <span className="n">{stepDone(i + 1) ? <Icon name="check" size={12} /> : i + 1}</span><span className="l">{s}</span>
              </button></li>
            ))}
          </ol>
          <section className="card panel">{body}</section>
          <div className="wiz-nav">
            <Btn kind="ghost" disabled={step === 1} onClick={() => { setStep(step - 1); window.scrollTo({ top: 0 }); }}><Icon name="back" size={15} /> Précédent</Btn>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              {isDraft && <Btn onClick={() => save(false)} disabled={busy || !d.project_name.trim()}>Enregistrer le brouillon</Btn>}
              {step < 5
                ? <Btn kind="dark" arrow onClick={() => { setStep(step + 1); window.scrollTo({ top: 0 }); }}>Suivant</Btn>
                : isDraft
                  ? <Btn kind="dark" arrow onClick={() => save(true)} disabled={!ready || busy}>{busy ? 'Envoi…' : 'Envoyer au créa'}</Btn>
                  : <Btn kind="dark" arrow onClick={() => save(false)} disabled={busy || !d.project_name.trim()}>{busy ? 'Enregistrement…' : 'Enregistrer les modifications'}</Btn>}
            </div>
          </div>
        </div>
        <aside className="card wiz-side">
          <p className="eyebrow">Complétude du brief</p>
          <div className="row" style={{ alignItems: 'baseline' }}><span className="big-pct num">{pct}%</span><span className="muted">{done} sur {checks.length}</span></div>
          <div className={`meter ${ready ? 'full' : ''}`}><i style={{ width: `${pct}%` }} /></div>
          <ul className="checks">
            {checks.map(([label, ok, st]) => (
              <li key={label} className={ok ? 'ok' : ''}><span className="b">{ok && <Icon name="check" size={10} />}</span>
                <button type="button" className="linkish" onClick={() => setStep(st)}>{label} <span className="faint small">· étape {st}</span></button></li>
            ))}
          </ul>
          <p className="small muted">{ready ? 'Tout est prêt. Le créa va adorer.' : 'Le brief part quand tout est coché. Vous pouvez l’enregistrer en brouillon à tout moment.'}</p>
        </aside>
      </div>
    </div>
  );
}
