import { useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { Brand } from '../components/Sidebar.jsx';
import { BrioStill } from '../components/Brio3D.jsx';
import { Btn, Icon } from '../components/ui.jsx';

function DateCard({ line = 'Un bon jour pour un brief clair.' }) {
  const d = new Date();
  const month = d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '');
  return (
    <div className="glass date-card">
      <BrioStill className="date-brio" mood="accueil" alt="Brio vous salue" width="170" height="155" />
      <div className="big">{month.charAt(0).toUpperCase() + month.slice(1)}<span>{d.getFullYear()}</span></div>
      <p className="muted" style={{ maxWidth: 170 }}>
        {d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
        <br />{line}
      </p>
      <p className="eyebrow">Facto · serveur du bureau</p>
    </div>
  );
}

function Shell({ children, line }) {
  return (
    <div className="login-wrap">
      <div className="orb a" aria-hidden="true" />
      <div className="orb b" aria-hidden="true" />
      <div className="login-grid">{children}<DateCard line={line} /></div>
    </div>
  );
}

function Input({ icon, ...rest }) {
  return <div className="input-icon"><span className="ic"><Icon name={icon} size={15} /></span><input className="input" {...rest} /></div>;
}

export default function Login({ onLogged }) {
  const [form, setForm] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try { await api.login(form.email, form.password); await onLogged(); }
    catch (e2) { setErr(e2.message); }
    setBusy(false);
  }

  return (
    <Shell>
      <form className="glass login-card" onSubmit={submit}>
        <Brand />
        <h1>Log in</h1>
        <p className="muted">Votre compte personnel Facto. Pas encore de compte ? Demandez-le à la direction.</p>
        <Input icon="mail" type="email" required placeholder="adresse e-mail" value={form.email} onChange={set('email')} autoComplete="username" aria-label="Adresse e-mail" autoFocus />
        <Input icon="key" type="password" required placeholder="mot de passe" value={form.password} onChange={set('password')} autoComplete="current-password" aria-label="Mot de passe" />
        {err && <p className="error" role="alert">{err}</p>}
        {forgot && <p className="success">Mot de passe oublié : demandez à la direction de vous en donner un provisoire depuis « Comptes ». Vous le changerez à la connexion.</p>}
        <div className="spread">
          <button type="button" className="btn ghost sm" style={{ paddingLeft: 0 }} onClick={() => setForgot(true)}>Mot de passe oublié ?</button>
          <Btn kind="dark" arrow type="submit" disabled={busy}>{busy ? 'Connexion…' : 'Entrer'}</Btn>
        </div>
        <p className="small faint"><Icon name="key" size={12} /> Connexion sécurisée au serveur du bureau. Aucune donnée ne sort de chez Facto.</p>
      </form>
    </Shell>
  );
}

/** Premier lancement : création du compte du directeur de création. */
export function Setup({ onDone }) {
  const [f, setF] = useState({ full_name: '', email: '', password: '', password2: '', job_title: 'Directeur de création', agency: 'Facto' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault(); setErr('');
    if (f.password !== f.password2) { setErr('Les deux mots de passe ne sont pas identiques.'); return; }
    setBusy(true);
    try { await api.setup(f); await onDone(); } catch (e2) { setErr(e2.message); }
    setBusy(false);
  }
  return (
    <Shell line="Bienvenue dans FACTORAMA !">
      <form className="glass login-card" onSubmit={submit}>
        <Brand />
        <h1>Premier lancement</h1>
        <p className="muted">Créez le compte du directeur de création. C’est lui qui créera ensuite le compte de chaque membre de l’équipe.</p>
        <Input icon="user" required placeholder="Prénom et nom" value={f.full_name} onChange={set('full_name')} aria-label="Prénom et nom" autoFocus />
        <Input icon="mail" type="email" required placeholder="adresse e-mail" value={f.email} onChange={set('email')} aria-label="Adresse e-mail" autoComplete="username" />
        <Input icon="key" type="password" required minLength={8} placeholder="mot de passe (8 caractères min.)" value={f.password} onChange={set('password')} aria-label="Mot de passe" autoComplete="new-password" />
        <Input icon="key" type="password" required minLength={8} placeholder="confirmer le mot de passe" value={f.password2} onChange={set('password2')} aria-label="Confirmer le mot de passe" autoComplete="new-password" />
        {err && <p className="error" role="alert">{err}</p>}
        <div className="spread"><span className="small muted">Rôle : directeur de création (administrateur)</span><Btn kind="dark" arrow type="submit" disabled={busy}>Créer et entrer</Btn></div>
      </form>
    </Shell>
  );
}

/** Mot de passe provisoire : on le change avant d'entrer. */
export function ForcePassword({ onDone }) {
  const { me, signOut } = useApp();
  const [f, setF] = useState({ current: '', next: '', next2: '' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault(); setErr('');
    if (f.next !== f.next2) { setErr('Les deux mots de passe ne sont pas identiques.'); return; }
    try { await api.changePassword(f.current, f.next); await onDone(); } catch (e2) { setErr(e2.message); }
  }
  return (
    <Shell line="Votre espace vous attend.">
      <form className="glass login-card" onSubmit={submit}>
        <Brand />
        <h1>Bienvenue {me.full_name.split(' ')[0]} !</h1>
        <p className="muted">Choisissez votre mot de passe personnel pour remplacer le mot de passe provisoire.</p>
        <Input icon="key" type="password" required placeholder="mot de passe provisoire" value={f.current} onChange={set('current')} aria-label="Mot de passe provisoire" autoComplete="current-password" />
        <Input icon="key" type="password" required minLength={8} placeholder="nouveau mot de passe (8 caractères min.)" value={f.next} onChange={set('next')} aria-label="Nouveau mot de passe" autoComplete="new-password" />
        <Input icon="key" type="password" required minLength={8} placeholder="confirmer" value={f.next2} onChange={set('next2')} aria-label="Confirmer le nouveau mot de passe" autoComplete="new-password" />
        {err && <p className="error" role="alert">{err}</p>}
        <div className="spread"><button type="button" className="btn ghost sm" onClick={signOut}>Se déconnecter</button><Btn kind="dark" arrow type="submit">Enregistrer</Btn></div>
      </form>
    </Shell>
  );
}
