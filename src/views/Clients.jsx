import { useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { searchText } from '../lib/utils.js';
import { Btn, Empty, Field, Icon, Modal } from '../components/ui.jsx';

const EMPTY_CLIENT = { name: '', contact: '', email: '', phone: '', sector: '', charte_url: '', notes: '' };

function ClientForm({ initial, onClose }) {
  const { run } = useApp();
  const [f, setF] = useState({ ...EMPTY_CLIENT, ...initial });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = () => run(() => (initial?.id ? api.updateClient(initial.id, f) : api.createClient(f)), initial?.id ? 'Client mis à jour' : `Client « ${f.name} » créé`).then((ok) => ok && onClose());
  return (
    <Modal title={initial?.id ? `Modifier ${initial.name}` : 'Nouveau client'} onClose={onClose} wide>
      <div className="fields">
        <Field label="Nom du client" required htmlFor="c-n"><input id="c-n" className="input" autoFocus value={f.name} onChange={set('name')} /></Field>
        <Field label="Secteur" htmlFor="c-s"><input id="c-s" className="input" value={f.sector} onChange={set('sector')} placeholder="Ex. Grande distribution" /></Field>
        <Field label="Contact" htmlFor="c-c"><input id="c-c" className="input" value={f.contact} onChange={set('contact')} placeholder="Nom du contact" /></Field>
        <Field label="Téléphone" htmlFor="c-p"><input id="c-p" className="input" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="E-mail" htmlFor="c-e"><input id="c-e" className="input" type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Lien de la charte graphique" htmlFor="c-ch" hint="Lien web ou chemin sur le serveur"><input id="c-ch" className="input" value={f.charte_url} onChange={set('charte_url')} placeholder="\\SERVEUR-FACTO\Clients\… ou https://…" /></Field>
        <Field label="Notes" full htmlFor="c-no"><textarea id="c-no" className="input" value={f.notes} onChange={set('notes')} placeholder="Habitudes, interlocuteurs, préférences…" /></Field>
      </div>
      <div className="row"><Btn kind="dark" disabled={!f.name.trim()} onClick={save}>{initial?.id ? 'Enregistrer' : 'Ajouter'}</Btn><Btn kind="ghost" onClick={onClose}>Annuler</Btn></div>
    </Modal>
  );
}

export default function Clients() {
  const { data, go } = useApp();
  const [form, setForm] = useState(null);
  const [q, setQ] = useState('');
  const list = data.clients.filter((c) => searchText(`${c.name} ${c.sector} ${c.contact}`).includes(searchText(q)));

  return (
    <div className="page">
      <div className="page-head">
        <div><p className="eyebrow">Carnet</p><h1>Clients</h1><p className="sub">Un client créé ici est proposé dans chaque nouveau brief, avec sa charte.</p></div>
        <Btn kind="dark" arrow onClick={() => setForm({})}>Nouveau client</Btn>
      </div>
      <span className="input-icon" style={{ maxWidth: 360 }}><span className="ic"><Icon name="search" size={14} /></span><input className="input" placeholder="Rechercher un client" aria-label="Rechercher un client" value={q} onChange={(e) => setQ(e.target.value)} /></span>
      <div className="client-grid">
        {list.map((c) => {
          const briefs = data.briefs.filter((b) => b.client_id === c.id);
          const active = briefs.filter((b) => !['livre', 'termine'].includes(b.status)).length;
          return (
            <div key={c.id} className="card card-pad stack" style={{ gap: 10 }}>
              <div className="spread"><h3>{c.name}</h3>{c.sector && <span className="tag">{c.sector}</span>}</div>
              <p className="small muted">{[c.contact, c.phone, c.email].filter(Boolean).join(' · ') || 'Contact non renseigné'}</p>
              <p className="small" style={{ overflowWrap: 'anywhere' }}><Icon name="palette" size={14} /> {c.charte_url ? <span className="mono">{c.charte_url}</span> : <span className="faint">Pas de charte enregistrée</span>}</p>
              {c.notes && <p className="small faint">{c.notes}</p>}
              <div className="spread">
                <span className="small faint num">{briefs.length} brief{briefs.length > 1 ? 's' : ''} · {active} actif{active > 1 ? 's' : ''}</span>
                <span className="row" style={{ gap: 6 }}>
                  <Btn small kind="ghost" onClick={() => setForm(c)} aria-label={`Modifier ${c.name}`}><Icon name="edit" size={14} /></Btn>
                  <Btn small onClick={() => go('new', { clientId: c.id })}>Nouveau brief</Btn>
                </span>
              </div>
            </div>
          );
        })}
      </div>
      {!list.length && <Empty mood="attente"><p>Aucun client trouvé.</p></Empty>}
      {form && <ClientForm initial={form} onClose={() => setForm(null)} />}
    </div>
  );
}
