import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { ROLE_LABEL } from '../lib/constants.js';
import { Brand } from '../components/Sidebar.jsx';
import { Avatar, Btn, Icon } from '../components/ui.jsx';

function DateCard() {
  const d = new Date();
  const month = d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '');
  return (
    <div className="glass date-card">
      <div className="sphere" aria-hidden="true" />
      <div className="big">{month.charAt(0).toUpperCase() + month.slice(1)}<span>{d.getFullYear()}</span></div>
      <p className="muted" style={{ maxWidth: 150 }}>
        {d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
        <br />Un bon jour pour un brief clair.
      </p>
      <p className="eyebrow">Facto · interne</p>
    </div>
  );
}

export default function Login({ onLogged }) {
  const [tab, setTab] = useState('in');
  const [form, setForm] = useState({ email: '', password: '', full_name: '', role: 'commercial' });
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [demoPeople, setDemoPeople] = useState([]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    if (api.mode === 'demo') api.loadAll(null).then((d) => setDemoPeople(d.profiles));
  }, []);

  async function submit(e) {
    e.preventDefault();
    setErr(''); setInfo(''); setBusy(true);
    try {
      if (tab === 'in') { await api.signIn(form.email, form.password); onLogged(); }
      else if (tab === 'up') {
        if (!form.full_name.trim()) throw new Error('Indiquez votre prénom et nom.');
        if (form.password.length < 8) throw new Error('Le mot de passe doit faire au moins 8 caractères.');
        const r = await api.signUp(form);
        if (r.needsConfirmation) { setInfo('Compte créé. Ouvrez le lien reçu par e-mail pour le confirmer, puis connectez-vous.'); setTab('in'); }
        else onLogged();
      } else {
        await api.resetPassword(form.email);
        setInfo('Si ce compte existe, un e-mail de réinitialisation vient de partir.');
      }
    } catch (e2) { setErr(e2.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : e2.message); }
    setBusy(false);
  }

  return (
    <div className="login-wrap">
      <div className="orb a" aria-hidden="true" />
      <div className="orb b" aria-hidden="true" />
      <div className="login-grid">
        <form className="glass login-card" onSubmit={submit}>
          <div className="spread"><Brand />
            {api.mode !== 'demo' && (
              <div className="tabs" role="group">
                <button type="button" aria-pressed={tab !== 'up'} onClick={() => setTab('in')}>Connexion</button>
                <button type="button" aria-pressed={tab === 'up'} onClick={() => setTab('up')}>Créer un compte</button>
              </div>
            )}
          </div>
          <h1>{tab === 'up' ? 'Bienvenue' : tab === 'reset' ? 'Mot de passe' : 'Log in'}</h1>

          {api.mode === 'demo' ? (
            <>
              <p className="muted">Mode démo : choisissez qui vous êtes pour essayer FACTORAMA. Les données restent dans ce navigateur.</p>
              <div className="demo-people">
                {demoPeople.map((p) => (
                  <button key={p.id} type="button" className="person" onClick={async () => { await api.demoLogin(p.id); onLogged(); }}>
                    <Avatar person={p} />
                    <span><b style={{ fontWeight: 500 }}>{p.full_name}</b><small>{ROLE_LABEL[p.role]}</small></span>
                    <span className="check" style={{ border: 0 }}><Icon name="arrow" size={15} /></span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              {tab === 'up' && (
                <>
                  <div className="input-icon"><span className="ic"><Icon name="user" size={15} /></span>
                    <input className="input" placeholder="Prénom et nom" value={form.full_name} onChange={set('full_name')} autoComplete="name" aria-label="Prénom et nom" /></div>
                  <div className="tabs" role="group" aria-label="Mon métier" style={{ alignSelf: 'flex-start' }}>
                    <button type="button" aria-pressed={form.role === 'commercial'} onClick={() => setForm((f) => ({ ...f, role: 'commercial' }))}>Je suis commercial(e)</button>
                    <button type="button" aria-pressed={form.role === 'crea'} onClick={() => setForm((f) => ({ ...f, role: 'crea' }))}>Je suis créa</button>
                  </div>
                </>
              )}
              <div className="input-icon"><span className="ic"><Icon name="mail" size={15} /></span>
                <input className="input" type="email" required placeholder="adresse e-mail" value={form.email} onChange={set('email')} autoComplete="email" aria-label="Adresse e-mail" /></div>
              {tab !== 'reset' && (
                <div className="input-icon"><span className="ic"><Icon name="key" size={15} /></span>
                  <input className="input" type="password" required placeholder="mot de passe" value={form.password} onChange={set('password')} autoComplete={tab === 'up' ? 'new-password' : 'current-password'} aria-label="Mot de passe" style={{ paddingRight: 110 }} />
                  {tab === 'in' && <button type="button" className="btn sm" style={{ position: 'absolute', right: 6, top: 6 }} onClick={() => setTab('reset')}>Oublié ?</button>}
                </div>
              )}
              {err && <p className="error">{err}</p>}
              {info && <p className="success">{info}</p>}
              <div className="spread">
                <p className="small muted" style={{ maxWidth: 210 }}>{tab === 'reset' ? <button type="button" className="btn ghost sm" style={{ paddingLeft: 0 }} onClick={() => setTab('in')}>Retour à la connexion</button> : 'Accès réservé à l’équipe Facto.'}</p>
                <Btn kind="dark" arrow type="submit" disabled={busy}>{tab === 'up' ? 'Créer' : tab === 'reset' ? 'Envoyer' : 'Entrer'}</Btn>
              </div>
            </>
          )}
        </form>
        <DateCard />
      </div>
    </div>
  );
}
