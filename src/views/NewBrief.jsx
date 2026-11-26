import { useMemo, useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { TONS, TYPES } from '../lib/constants.js';
import { briefChecks, fmtDate, todayISO } from '../lib/utils.js';
import { Avatar, Btn, Chips, DropZone, Field, Icon, TYPE_ICON } from '../components/ui.jsx';

const STEPS = ['Projet et client', 'Type', 'Détails', 'Message', 'Créas et envoi'];

const blank = (clientId, clients) => ({
  id: null, project_name: '', client_id: clientId || '', types: [], details: {}, objectif: '', cible: '', message: '',
  ton: [], eviter: '', refs: '', charte_url: clients.find((c) => c.id === clientId)?.charte_url || '',
  deadline: '', priority: 'normale', assignees: [],
});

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

export default function NewBrief({ seed }) {
  const { me, data, people, actions, run, go, toast, celebrate, reload } = useApp();
  const existing = seed?.briefId && data.briefs.find((b) => b.id === seed.briefId);
  const [d, setD] = useState(() => (existing
    ? { ...blank(null, data.clients), ...existing }
    : blank(seed?.clientId, data.clients)));
  const [files, setFiles] = useState({ pj: [], charte: [] });
  const [step, setStep] = useState(1);
  const [newClient, setNewClient] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (k, v) => setD((x) => ({ ...x, [k]: v }));
  const setDetail = (t, k, v) => setD((x) => ({ ...x, details: { ...x.details, [t]: { ...(x.details[t] || {}), [k]: v } } }));
  const checks = useMemo(() => briefChecks(d), [d]);
  const done = checks.filter((c) => c[1]).length;
  const pct = Math.round((done / checks.length) * 100);
  const ready = done === checks.length;
  const stepDone = (i) => checks.some((c) => c[2] === i) && checks.filter((c) => c[2] === i).every((c) => c[1]);
  const creas = data.profiles.filter((p) => p.role === 'crea');
  const client = data.clients.find((c) => c.id === d.client_id);

  async function save(send) {
    setBusy(true);
    const ok = await run(() => actions.saveBrief(d, files, { send }));
    setBusy(false);
    if (!ok) return;
    if (send) celebrate(`Brief parti chez ${d.assignees.map((id) => people(id)?.full_name.split(' ')[0]).join(' et ')} ! Ils sont prévenus.`, 'contente', true);
    else toast('Brouillon enregistré');
    go('dash');
  }

  async function addClient() {
    if (!newClient.name.trim()) return;
    try {
      const c = await api.createClient(newClient);
      await reload();
      setD((x) => ({ ...x, client_id: c.id, charte_url: c.charte_url || x.charte_url }));
      setNewClient(null);
      toast(`Client « ${c.name} » créé`);
    } catch (e) { toast('Oups : ' + e.message); }
  }

  const body = {
    1: (
      <>
        <div className="panel-head"><h2>Projet et client</h2><p>Un nom court que toute l’équipe reconnaîtra. Il servira aussi à nommer le dossier projet.</p></div>
        <div className="fields">
          <Field label="Nom du projet" required full htmlFor="f-name">
            <input id="f-name" className="input" value={d.project_name} onChange={(e) => set('project_name', e.target.value)} placeholder="Ex. Galette des rois 2027" />
          </Field>
          <Field label="Client" required full htmlFor="f-client">
            <select id="f-client" className="input" value={d.client_id} onChange={(e) => { const c = data.clients.find((x) => x.id === e.target.value); setD((x) => ({ ...x, client_id: e.target.value, charte_url: x.charte_url || c?.charte_url || '' })); }}>
              <option value="">Choisir un client…</option>
              {data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        </div>
        {newClient ? (
          <div className="inline-box">
            <h3>Nouveau client</h3>
            <div className="fields">
              <Field label="Nom du client" required htmlFor="nc-name"><input id="nc-name" className="input" autoFocus value={newClient.name} onChange={(e) => setNewClient({ ...newClient, name: e.target.value })} placeholder="Ex. Pharmacie du Lac" /></Field>
              <Field label="Contact" htmlFor="nc-contact"><input id="nc-contact" className="input" value={newClient.contact} onChange={(e) => setNewClient({ ...newClient, contact: e.target.value })} placeholder="Nom, e-mail ou téléphone" /></Field>
              <Field label="Secteur" htmlFor="nc-sector"><input id="nc-sector" className="input" value={newClient.sector} onChange={(e) => setNewClient({ ...newClient, sector: e.target.value })} placeholder="Ex. Santé" /></Field>
              <Field label="Lien de la charte graphique" htmlFor="nc-charte" hint="Lien web ou chemin sur le serveur de Facto"><input id="nc-charte" className="input" value={newClient.charte_url} onChange={(e) => setNewClient({ ...newClient, charte_url: e.target.value })} placeholder="\\NAS-FACTO\Clients\… ou https://…" /></Field>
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
        <div className="panel-head"><h2>Type de demande</h2><p>Plusieurs choix possibles. Les questions de l’étape suivante s’adaptent.</p></div>
        <div className="type-grid">
          {Object.entries(TYPES).map(([k, t]) => (
            <button key={k} type="button" className="type-card" aria-pressed={d.types.includes(k)}
              onClick={() => set('types', d.types.includes(k) ? d.types.filter((x) => x !== k) : [...d.types, k])}>
              <span className="ic"><Icon name={TYPE_ICON[k]} size={20} /></span>
              <span><b>{t.label}</b><span>{t.hint}</span></span>
            </button>
          ))}
        </div>
      </>
    ),
    3: (
      <>
        <div className="panel-head"><h2>Détails techniques</h2><p>Les champs marqués * sont indispensables au créa.</p></div>
        {!d.types.length && <p className="empty">Choisissez d’abord un type de demande à l’étape 2.</p>}
        {d.types.map((t) => (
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
        <div className="panel-head"><h2>Message et contexte</h2><p>Ce que le client veut obtenir, pour qui, et ce qu’il faut absolument dire.</p></div>
        <div className="fields">
          <Field label="Objectif de la campagne" required full htmlFor="f-obj"><textarea id="f-obj" className="input" value={d.objectif} onChange={(e) => set('objectif', e.target.value)} placeholder="Ex. Pousser la précommande en boutique" /></Field>
          <Field label="Cible" required htmlFor="f-cible"><input id="f-cible" className="input" value={d.cible} onChange={(e) => set('cible', e.target.value)} placeholder="Ex. Familles du quartier, 30-60 ans" /></Field>
          <Field label="Message clé" required htmlFor="f-msg"><input id="f-msg" className="input" value={d.message} onChange={(e) => set('message', e.target.value)} placeholder="La phrase à retenir" /></Field>
          <Field label="Ton" full><Chips options={TONS} value={d.ton} onChange={(v) => set('ton', v)} /></Field>
          <Field label="À éviter" htmlFor="f-avoid"><textarea id="f-avoid" className="input" value={d.eviter} onChange={(e) => set('eviter', e.target.value)} placeholder="Couleurs, mots, images interdites…" /></Field>
          <Field label="Références et inspirations" htmlFor="f-refs"><textarea id="f-refs" className="input" value={d.refs} onChange={(e) => set('refs', e.target.value)} placeholder="Liens, campagnes précédentes…" /></Field>
        </div>
        <div className="fieldset">
          <div className="fieldset-title"><Icon name="palette" /> Charte graphique du client</div>
          <p className="small muted">Joignez le fichier de la charte, ou collez son lien (site, Drive, ou chemin sur le serveur).</p>
          <input className="input" aria-label="Lien de la charte graphique" value={d.charte_url} onChange={(e) => set('charte_url', e.target.value)} placeholder="\\NAS-FACTO\Clients\… ou https://…" />
          <DropZone label="Joindre la charte (PDF, AI…)" onFiles={(fs) => setFiles((f) => ({ ...f, charte: [...f.charte, ...fs] }))} />
          <FileList files={files.charte} onRemove={(i) => setFiles((f) => ({ ...f, charte: f.charte.filter((_, j) => j !== i) }))} />
          {client?.charte_url && d.charte_url !== client.charte_url && <Btn kind="ghost" small style={{ alignSelf: 'flex-start' }} onClick={() => set('charte_url', client.charte_url)}>Utiliser la charte enregistrée pour {client.name}</Btn>}
        </div>
        <div className="fieldset">
          <div className="fieldset-title"><Icon name="upload" /> Éléments fournis par le client</div>
          <p className="small muted">Logos, photos, textes… Ils iront directement dans le dossier SOURCE du projet.</p>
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
              return (
                <button key={p.id} type="button" className="person" aria-pressed={on} onClick={() => set('assignees', on ? d.assignees.filter((x) => x !== p.id) : [...d.assignees, p.id])}>
                  <Avatar person={p} /><span><b style={{ fontWeight: 500 }}>{p.full_name}</b><small>{load} brief{load > 1 ? 's' : ''} en cours</small></span>
                  <span className="check">{on && <Icon name="check" size={12} />}</span>
                </button>
              );
            })}
            {!creas.length && <p className="small muted">Aucun créa inscrit pour l’instant. Invitez l’équipe créa à créer son compte.</p>}
          </div>
        </Field>
        <div className="fields">
          <Field label="Deadline de livraison" required htmlFor="f-dl"><input id="f-dl" type="date" className="input" min={todayISO()} value={d.deadline || ''} onChange={(e) => set('deadline', e.target.value)} /></Field>
          <Field label="Priorité"><Chips single options={['normale', 'urgente']} value={d.priority} onChange={(v) => set('priority', v || 'normale')} /></Field>
        </div>
        <dl className="recap">
          <dt>Projet</dt><dd>{d.project_name || '—'}</dd>
          <dt>Client</dt><dd>{client?.name || '—'}</dd>
          <dt>Demande</dt><dd>{d.types.map((t) => TYPES[t].label).join(', ') || '—'}</dd>
          <dt>Message clé</dt><dd>{d.message || '—'}</dd>
          <dt>Charte</dt><dd>{d.charte_url || (files.charte.length ? `${files.charte.length} fichier(s)` : '—')}</dd>
          <dt>Pour</dt><dd>{d.assignees.map((id) => people(id)?.full_name).join(', ') || '—'}</dd>
          <dt>Deadline</dt><dd>{d.deadline ? fmtDate(d.deadline, { weekday: 'long', day: 'numeric', month: 'long' }) : '—'}{d.priority === 'urgente' ? ' · urgent' : ''}</dd>
        </dl>
      </>
    ),
  }[step];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">{existing ? `Brouillon B-${existing.number}` : 'Nouveau brief'}</p>
          <h1>{existing ? 'On reprend ce brief' : 'Un brief clair, en 5 étapes'}</h1>
        </div>
        <Btn kind="ghost" onClick={() => go('dash')}><Icon name="back" size={15} /> Retour</Btn>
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
              <Btn onClick={() => save(false)} disabled={busy || !d.project_name.trim()}>Enregistrer le brouillon</Btn>
              {step < 5
                ? <Btn kind="dark" arrow onClick={() => { setStep(step + 1); window.scrollTo({ top: 0 }); }}>Suivant</Btn>
                : <Btn kind="dark" arrow onClick={() => save(true)} disabled={!ready || busy}>{busy ? 'Envoi…' : 'Envoyer au créa'}</Btn>}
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
                <button type="button" style={{ border: 0, background: 'none', padding: 0, textAlign: 'left', color: 'inherit' }} onClick={() => setStep(st)}>{label} <span className="faint small">· étape {st}</span></button></li>
            ))}
          </ul>
          <p className="small muted">{ready ? 'Tout est prêt. Le créa va adorer.' : 'Le brief part quand tout est coché. Vous pouvez l’enregistrer en brouillon à tout moment.'}</p>
        </aside>
      </div>
    </div>
  );
}
