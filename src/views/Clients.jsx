import { useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { Btn, Field, Icon } from '../components/ui.jsx';

export default function Clients() {
  const { data, go, reload, toast } = useApp();
  const [form, setForm] = useState(null);
  const [q, setQ] = useState('');
  const list = data.clients.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()));

  async function add() {
    try { await api.createClient(form); await reload(); toast(`Client « ${form.name} » créé`); setForm(null); }
    catch (e) { toast('Oups : ' + e.message); }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div><p className="eyebrow">Carnet</p><h1>Clients</h1><p className="sub">Un client créé ici est proposé dans chaque nouveau brief, avec sa charte.</p></div>
        <Btn kind="dark" arrow onClick={() => setForm({ name: '', contact: '', sector: '', charte_url: '' })}>Nouveau client</Btn>
      </div>
      {form && (
        <div className="card card-pad stack">
          <h2>Nouveau client</h2>
          <div className="fields">
            <Field label="Nom du client" required htmlFor="c-n"><input id="c-n" className="input" autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Contact" htmlFor="c-c"><input id="c-c" className="input" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} /></Field>
            <Field label="Secteur" htmlFor="c-s"><input id="c-s" className="input" value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })} /></Field>
            <Field label="Lien de la charte graphique" htmlFor="c-ch" hint="Lien web ou chemin sur le serveur"><input id="c-ch" className="input" value={form.charte_url} onChange={(e) => setForm({ ...form, charte_url: e.target.value })} placeholder="\\NAS-FACTO\Clients\… ou https://…" /></Field>
          </div>
          <div className="row"><Btn kind="dark" disabled={!form.name.trim()} onClick={add}>Ajouter</Btn><Btn kind="ghost" onClick={() => setForm(null)}>Annuler</Btn></div>
        </div>
      )}
      <input className="input" style={{ maxWidth: 360 }} placeholder="Rechercher un client" aria-label="Rechercher un client" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="person-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
        {list.map((c) => {
          const briefs = data.briefs.filter((b) => b.client_id === c.id);
          const active = briefs.filter((b) => b.status !== 'livre').length;
          return (
            <div key={c.id} className="card card-pad stack" style={{ gap: 10 }}>
              <div className="spread"><h3>{c.name}</h3>{c.sector && <span className="tag">{c.sector}</span>}</div>
              <p className="small muted">{c.contact || 'Contact non renseigné'}</p>
              <p className="small" style={{ overflowWrap: 'anywhere' }}><Icon name="palette" size={14} /> {c.charte_url ? <span className="mono">{c.charte_url}</span> : <span className="faint">Pas de charte enregistrée</span>}</p>
              <div className="spread">
                <span className="small faint num">{briefs.length} brief{briefs.length > 1 ? 's' : ''} · {active} actif{active > 1 ? 's' : ''}</span>
                <Btn small onClick={() => go('new', { clientId: c.id })}>Nouveau brief</Btn>
              </div>
            </div>
          );
        })}
      </div>
      {!list.length && <p className="empty">Aucun client trouvé.</p>}
    </div>
  );
}
