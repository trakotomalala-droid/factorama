import { useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { isActive, searchText } from '../lib/utils.js';
import { Btn, Empty, Field, Icon, Modal } from '../components/ui.jsx';
import { ClientLogo } from '../components/Social.jsx';

const EMPTY_CLIENT = { name: '', sector: '', charte_url: '', notes: '', address: '', website: '', contacts: [] };
const EMPTY_CONTACT = { name: '', role: '', phone: '', email: '' };

/** Anciennes fiches : le contact unique devient le premier contact de la liste. */
const contactsOf = (c) => (c.contacts?.length ? c.contacts : (c.contact || c.phone || c.email) ? [{ name: c.contact || '', role: '', phone: c.phone || '', email: c.email || '' }] : []);

function ClientForm({ initial, onClose }) {
  const { run, toast } = useApp();
  const [f, setF] = useState({ ...EMPTY_CLIENT, ...initial, contacts: initial?.id ? contactsOf(initial) : [{ ...EMPTY_CONTACT }] });
  const [logo, setLogo] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setC = (i, k, v) => setF({ ...f, contacts: f.contacts.map((c, j) => (j === i ? { ...c, [k]: v } : c)) });
  const save = async () => {
    const first = f.contacts.find((c) => c.name || c.phone || c.email) || EMPTY_CONTACT;
    const body = { ...f, contact: first.name, phone: first.phone, email: first.email };
    const ok = await run(async () => {
      const id = initial?.id || (await api.createClient(body)).id;
      if (initial?.id) await api.updateClient(id, body);
      if (logo) await api.uploadClientLogo(id, logo);
      return true;
    }, initial?.id ? 'Fiche client mise à jour' : `Client « ${f.name} » ajouté au carnet`);
    if (ok) onClose();
  };
  const pickLogo = (file) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { toast('Logo en PNG, JPEG, WebP ou GIF'); return; }
    if (file.size > 3 * 1048576) { toast('Logo trop lourd (3 Mo maximum)'); return; }
    setLogo(file);
  };
  return (
    <Modal title={initial?.id ? `Fiche de ${initial.name}` : 'Nouveau client'} onClose={onClose} wide>
      <div className="row" style={{ gap: 14 }}>
        {logo ? <span className="client-logo" style={{ width: 64, height: 64 }}><img src={URL.createObjectURL(logo)} alt="" /></span> : <ClientLogo client={{ name: f.name || '?', logo_path: initial?.logo_path }} size={64} />}
        <span className="stack" style={{ gap: 6 }}>
          <label className="drop" style={{ padding: '7px 12px' }}><Icon name="image" size={15} /> {initial?.logo_path || logo ? 'Changer le logo' : 'Ajouter le logo'}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => { pickLogo(e.target.files[0]); e.target.value = ''; }} />
          </label>
          {initial?.logo_path && !logo && <button type="button" className="linkish small" onClick={() => run(() => api.removeClientLogo(initial.id), 'Logo retiré').then((ok) => ok && onClose())}>Retirer le logo</button>}
        </span>
      </div>
      <div className="fields">
        <Field label="Nom du client" required htmlFor="c-n"><input id="c-n" className="input" autoFocus value={f.name} onChange={set('name')} /></Field>
        <Field label="Secteur" htmlFor="c-s"><input id="c-s" className="input" value={f.sector} onChange={set('sector')} placeholder="Ex. Grande distribution" /></Field>
        <Field label="Adresse" htmlFor="c-a"><input id="c-a" className="input" value={f.address} onChange={set('address')} placeholder="Ex. Lot II J 45, Ivandry" /></Field>
        <Field label="Site web" htmlFor="c-w"><input id="c-w" className="input" value={f.website} onChange={set('website')} placeholder="https://…" /></Field>
        <Field label="Charte graphique" full htmlFor="c-ch" hint="Lien web ou chemin sur le serveur : proposé dans chaque brief de ce client."><input id="c-ch" className="input" value={f.charte_url} onChange={set('charte_url')} placeholder="\\SERVEUR-FACTO\Clients\… ou https://…" /></Field>
      </div>
      <div className="fieldset">
        <div className="fieldset-title"><Icon name="users" /> Contacts ({f.contacts.length})</div>
        {f.contacts.map((c, i) => (
          <div key={i} className="contact-row">
            <input className="input sm" aria-label="Nom du contact" placeholder="Nom" value={c.name} onChange={(e) => setC(i, 'name', e.target.value)} />
            <input className="input sm" aria-label={`Fonction de ${c.name || 'ce contact'}`} placeholder="Fonction (ex. cheffe de marque)" value={c.role} onChange={(e) => setC(i, 'role', e.target.value)} />
            <input className="input sm" aria-label={`Téléphone de ${c.name || 'ce contact'}`} placeholder="Téléphone" value={c.phone} onChange={(e) => setC(i, 'phone', e.target.value)} />
            <input className="input sm" type="email" aria-label={`E-mail de ${c.name || 'ce contact'}`} placeholder="E-mail" value={c.email} onChange={(e) => setC(i, 'email', e.target.value)} />
            <button type="button" className="x" aria-label={`Retirer ${c.name || 'ce contact'}`} onClick={() => setF({ ...f, contacts: f.contacts.filter((_, j) => j !== i) })}><Icon name="x" size={14} /></button>
          </div>
        ))}
        <Btn small kind="ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setF({ ...f, contacts: [...f.contacts, { ...EMPTY_CONTACT }] })}><Icon name="plus" size={13} /> Ajouter un contact</Btn>
      </div>
      <Field label="Notes" htmlFor="c-no"><textarea id="c-no" className="input" value={f.notes} onChange={set('notes')} placeholder="Habitudes, préférences, ce qu’il ne faut jamais proposer…" /></Field>
      <div className="row"><Btn kind="dark" disabled={!f.name.trim()} onClick={save}>{initial?.id ? 'Enregistrer' : 'Ajouter au carnet'}</Btn><Btn kind="ghost" onClick={onClose}>Annuler</Btn></div>
    </Modal>
  );
}

export default function Clients() {
  const { data, go } = useApp();
  const [form, setForm] = useState(null);
  const [q, setQ] = useState('');
  const list = data.clients.filter((c) => searchText(`${c.name} ${c.sector} ${contactsOf(c).map((x) => `${x.name} ${x.role}`).join(' ')}`).includes(searchText(q)));

  return (
    <div className="page">
      <div className="page-head">
        <div><p className="eyebrow">Carnet clients</p><h1>Clients</h1><p className="sub">Logos, contacts et chartes. Réservé aux commerciaux et à la direction : les créas ne voient que le nom et la charte.</p></div>
        <Btn kind="dark" arrow onClick={() => setForm({})}>Nouveau client</Btn>
      </div>
      <span className="input-icon" style={{ maxWidth: 360 }}><span className="ic"><Icon name="search" size={14} /></span><input className="input" placeholder="Rechercher un client ou un contact" aria-label="Rechercher un client" value={q} onChange={(e) => setQ(e.target.value)} /></span>
      <div className="client-grid">
        {list.map((c) => {
          const briefs = data.briefs.filter((b) => b.client_id === c.id);
          const active = briefs.filter(isActive).length;
          const contacts = contactsOf(c);
          return (
            <div key={c.id} className="card card-pad stack client-card" style={{ gap: 10 }}>
              <div className="row" style={{ gap: 12 }}>
                <ClientLogo client={c} size={48} />
                <span style={{ minWidth: 0 }}><h3>{c.name}</h3>{c.sector && <span className="small muted">{c.sector}</span>}</span>
              </div>
              {contacts.length ? (
                <ul className="contacts">
                  {contacts.slice(0, 3).map((x, i) => (
                    <li key={i}><b className="small">{x.name || 'Contact'}</b>{x.role && <span className="small muted"> · {x.role}</span>}
                      <span className="small">{x.phone && <a href={`tel:${x.phone.replace(/\s+/g, '')}`}>{x.phone}</a>}{x.phone && x.email && ' · '}{x.email && <a href={`mailto:${x.email}`}>{x.email}</a>}</span></li>
                  ))}
                  {contacts.length > 3 && <li className="small faint">+{contacts.length - 3} autre{contacts.length > 4 ? 's' : ''}</li>}
                </ul>
              ) : <p className="small faint">Aucun contact renseigné</p>}
              {(c.address || c.website) && <p className="small muted" style={{ overflowWrap: 'anywhere' }}>{c.address}{c.address && c.website && ' · '}{c.website && <a href={c.website} target="_blank" rel="noreferrer noopener">{c.website.replace(/^https?:\/\//, '')}</a>}</p>}
              <p className="small" style={{ overflowWrap: 'anywhere' }}><Icon name="palette" size={14} /> {c.charte_url ? <span className="mono">{c.charte_url}</span> : <span className="faint">Pas de charte enregistrée</span>}</p>
              {c.notes && <p className="small faint">{c.notes}</p>}
              <div className="spread" style={{ marginTop: 'auto' }}>
                <span className="small faint num">{briefs.length} brief{briefs.length > 1 ? 's' : ''} · {active} en cours</span>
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
