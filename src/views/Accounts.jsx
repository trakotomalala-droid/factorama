import { useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { copyText } from '../lib/browser.js';
import { DUTIES, MONTHS, PRESENCE, ROLE_CHOICES } from '../lib/constants.js';
import { fmtBirth, fmtDateTime } from '../lib/utils.js';
import { Avatar, Btn, Field, Icon, Modal } from '../components/ui.jsx';

const genPw = () => `facto-${Math.random().toString(36).slice(2, 6)}${Math.floor(10 + Math.random() * 89)}`;

function UserForm({ user, onClose }) {
  const { run } = useApp();
  const [f, setF] = useState(user ? { ...user, birth_date: user.birth_date || '', takes_briefs: user.takes_briefs !== 0, duty: user.duty || '' } : { full_name: '', email: '', role: 'crea', job_title: '', password: genPw(), birth_date: '', takes_briefs: true, duty: '' });
  const [created, setCreated] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = () => run(() => (user ? api.updateUser(user.id, { full_name: f.full_name, role: f.role, job_title: f.job_title, birth_date: f.birth_date, takes_briefs: f.takes_briefs, duty: f.duty }) : api.createUser(f)), user ? 'Compte modifié' : 'Compte créé').then((ok) => ok && (user ? onClose() : setCreated(true)));
  if (created) return <Credentials title="Compte créé" name={f.full_name} email={f.email} password={f.password} onClose={onClose} />;
  return (
    <Modal title={user ? `Modifier ${user.full_name}` : 'Nouveau compte'} onClose={onClose}>
      <div className="fields">
        <Field label="Prénom et nom" required htmlFor="u-n"><input id="u-n" className="input" autoFocus value={f.full_name} onChange={set('full_name')} /></Field>
        <Field label="E-mail (identifiant)" required htmlFor="u-e"><input id="u-e" className="input" type="email" value={f.email} onChange={set('email')} disabled={!!user} /></Field>
        <Field label="Rôle" htmlFor="u-r"><select id="u-r" className="input" value={f.role} onChange={set('role')}>{ROLE_CHOICES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Place dans la boucle des projets" htmlFor="u-du" hint="Directeur, DC et DA sont ajoutés d’office aux projets (le DA est choisi par le commercial)."><select id="u-du" className="input" value={f.duty} onChange={set('duty')}>{Object.entries(DUTIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Fonction" htmlFor="u-j"><input id="u-j" className="input" value={f.job_title} onChange={set('job_title')} placeholder="Ex. Graphiste, Chargée de clientèle" /></Field>
        <Field label="Anniversaire" required={!user} hint="Jour et mois : Brio le fêtera à sa connexion.">
          <span className="row" style={{ gap: 6 }}>
            <select className="input" aria-label="Jour d’anniversaire" value={f.birth_date.slice(3)} onChange={(e) => setF({ ...f, birth_date: e.target.value ? `${f.birth_date.slice(0, 2) || '01'}-${e.target.value}` : '' })}><option value="">Jour</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={String(i + 1).padStart(2, '0')}>{i + 1}</option>)}</select>
            <select className="input" aria-label="Mois d’anniversaire" value={f.birth_date.slice(0, 2)} onChange={(e) => setF({ ...f, birth_date: e.target.value ? `${e.target.value}-${f.birth_date.slice(3) || '01'}` : '' })}><option value="">Mois</option>{MONTHS.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}</select>
          </span>
        </Field>
        {f.role === 'admin' && <label className="toggle" style={{ gridColumn: '1 / -1' }}><input type="checkbox" checked={f.takes_briefs} onChange={(e) => setF({ ...f, takes_briefs: e.target.checked })} /> Peut aussi recevoir des briefs, comme un créa</label>}
        {!user && <Field label="Mot de passe provisoire" full hint="À donner à la personne : elle le changera à sa première connexion." htmlFor="u-p"><input id="u-p" className="input mono" value={f.password} onChange={set('password')} /></Field>}
      </div>
      <div className="row"><Btn kind="dark" disabled={!f.full_name.trim() || !f.email.trim() || (!user && (f.password.length < 8 || !/^\d{2}-\d{2}$/.test(f.birth_date)))} onClick={save}>{user ? 'Enregistrer' : 'Créer le compte'}</Btn><Btn kind="ghost" onClick={onClose}>Annuler</Btn></div>
    </Modal>
  );
}

function Credentials({ title, name, email, password, onClose }) {
  const { toast } = useApp();
  const text = `FACTORAMA\nAdresse : ${window.location.origin}\nIdentifiant : ${email}\nMot de passe provisoire : ${password}`;
  return (
    <Modal title={title} onClose={onClose}>
      <p className="muted">Donnez ces informations à {name.split(' ')[0]}. Le mot de passe sera changé à la première connexion.</p>
      <pre className="cred">{text}</pre>
      <div className="row"><Btn kind="dark" onClick={async () => { await copyText(text); toast('Identifiants copiés'); }}><Icon name="copy" size={14} /> Copier</Btn><Btn kind="ghost" onClick={onClose}>Fermer</Btn></div>
    </Modal>
  );
}

function ResetForm({ user, onClose }) {
  const { run } = useApp();
  const [pw, setPw] = useState(genPw());
  const [done, setDone] = useState(false);
  if (done) return <Credentials title="Mot de passe réinitialisé" name={user.full_name} email={user.email} password={pw} onClose={onClose} />;
  return (
    <Modal title={`Nouveau mot de passe pour ${user.full_name}`} onClose={onClose}>
      <p className="muted small">Le mot de passe est provisoire : {user.full_name.split(' ')[0]} devra le changer à la connexion. Ses sessions ouvertes sont fermées.</p>
      <input className="input mono" aria-label="Mot de passe provisoire" value={pw} onChange={(e) => setPw(e.target.value)} />
      <div className="row"><Btn kind="dark" disabled={pw.length < 8} onClick={() => run(() => api.resetPassword(user.id, pw), 'Mot de passe réinitialisé').then((ok) => ok && setDone(true))}>Valider</Btn><Btn kind="ghost" onClick={onClose}>Annuler</Btn></div>
    </Modal>
  );
}

/** L'actu créa automatique : le serveur lit le flux Creapills toutes les heures. */
function FeedSettings({ feed }) {
  const { run, toast } = useApp();
  const [url, setUrl] = useState(feed.url);
  const [busy, setBusy] = useState(false);
  const check = async () => {
    setBusy(true);
    const r = await run(() => api.refreshFeed());
    setBusy(false);
    if (r) toast(r.error ? `Lecture impossible : ${r.error}` : r.added ? `${r.added} nouvel${r.added > 1 ? 's' : ''} article${r.added > 1 ? 's' : ''} ajouté${r.added > 1 ? 's' : ''}` : 'Actu créa à jour : rien de nouveau');
  };
  return (
    <div className="card card-pad stack">
      <h2>L’actu créa automatique</h2>
      <p className="small muted">Toutes les heures, le serveur lit le flux public de Creapills et met le dernier article en « Actu créa du jour », avec son image et un bouton « En savoir plus ». Rien n’est envoyé vers l’extérieur. Sans Internet, les derniers articles restent affichés.</p>
      <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={feed.on} onChange={(e) => run(() => api.updateSettings({ feed_on: e.target.checked }), e.target.checked ? 'Actu créa automatique activée' : 'Actu créa automatique en pause')} /> Lire le flux automatiquement</label>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <label htmlFor="feed-url">Adresse du flux</label>
        <input id="feed-url" className="input sm" style={{ flex: '1 1 260px', maxWidth: 420 }} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://creapills.com/feed/" />
        <Btn small disabled={url.trim() === feed.url} onClick={() => run(() => api.updateSettings({ feed_url: url }), 'Adresse du flux enregistrée')}>Enregistrer</Btn>
        <Btn small kind="ghost" disabled={busy} onClick={check}><Icon name="history" size={14} /> {busy ? 'Lecture…' : 'Vérifier maintenant'}</Btn>
      </div>
      <p className="small feed-state">
        {feed.error
          ? <><span className="pill t-warn">dernière lecture impossible</span><span className="muted">{feed.error}. Les {feed.count} derniers articles restent affichés.</span></>
          : feed.ok_at
            ? <><span className="pill t-good">fonctionne</span><span className="muted">Dernière lecture : {fmtDateTime(feed.ok_at)} · {feed.count} article{feed.count > 1 ? 's' : ''} en mémoire</span></>
            : <span className="muted">Première lecture dans quelques instants.</span>}
      </p>
    </div>
  );
}

export default function Accounts() {
  const { me, data, run, toast } = useApp();
  const [form, setForm] = useState(null);
  const [hour, setHour] = useState(data.settings.report_hour || 17);
  const groups = [['admin', 'Direction (mêmes droits que le directeur de création)'], ['commercial', 'Commerciaux'], ['trafic', 'Responsable trafic'], ['crea', 'Créas']];

  return (
    <div className="page">
      <div className="page-head">
        <div><p className="eyebrow">Administration</p><h1>Comptes de l’équipe</h1><p className="sub">Un compte par personne, chacun son espace. Personne ne peut créer de compte sans la direction.</p></div>
        <Btn kind="dark" arrow onClick={() => setForm({ type: 'new' })}>Nouveau compte</Btn>
      </div>
      {groups.map(([role, label]) => (
        <div key={role} className="card">
          <div className="spread" style={{ padding: '16px 22px 8px' }}><h2>{label}</h2></div>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Personne</th><th>E-mail</th><th>Fonction</th><th>Anniversaire</th><th>Statut</th><th>Créé le</th><th /></tr></thead>
            <tbody>{data.users.filter((u) => u.role === role).map((u) => (
              <tr key={u.id} className={u.active ? '' : 'inactive'}>
                <td><span className="row" style={{ gap: 8 }}><Avatar person={u} small presence={u.active ? u.presence : undefined} /> <b>{u.full_name}</b>{!u.active && <span className="pill t-neutral">désactivé</span>}{u.must_change_password && u.active && <span className="pill t-warn">mot de passe provisoire</span>}</span></td>
                <td className="small">{u.email}</td><td className="small">{u.job_title}{u.duty ? ` · ${DUTIES[u.duty].split(' (')[0].replace(/^Directeur \/ Directrice$/, 'Direction')}` : ''}{u.role === 'admin' && u.takes_briefs === 0 ? ' · ne reçoit pas de briefs' : ''}</td><td className="small">{fmtBirth(u.birth_date) || <span className="faint">—</span>}</td><td className="small">{PRESENCE[u.presence]?.label}</td><td className="small faint">{fmtDateTime(u.created_at)}</td>
                <td className="actions">
                  <button type="button" className="icon-btn" aria-label={`Modifier ${u.full_name}`} onClick={() => setForm({ type: 'edit', user: u })}><Icon name="edit" size={14} /></button>
                  <button type="button" className="icon-btn" aria-label={`Mot de passe de ${u.full_name}`} title="Nouveau mot de passe provisoire" onClick={() => setForm({ type: 'reset', user: u })}><Icon name="key" size={14} /></button>
                  {u.id !== me.id && <Btn small kind="ghost" onClick={() => run(() => api.updateUser(u.id, { active: !u.active }), u.active ? 'Compte désactivé' : 'Compte réactivé')}>{u.active ? 'Désactiver' : 'Réactiver'}</Btn>}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      ))}
      {data.settings.urls && (
        <div className="card card-pad stack">
          <h2>Adresse à donner à l’équipe</h2>
          <p className="small muted">Sur n’importe quel ordinateur du bureau, ouvrez cette adresse dans le navigateur puis ajoutez-la aux favoris.</p>
          {[data.settings.urls.name, ...data.settings.urls.ips].map((u, i) => (
            <div key={u} className="row" style={{ flexWrap: 'wrap' }}>
              <code className="addr">{u}</code>
              <Btn small kind="ghost" onClick={() => copyText(u).then(() => toast('Adresse copiée'))}><Icon name="copy" size={14} /> Copier</Btn>
              {i === 1 && <span className="small faint">si le nom ne marche pas sur un poste</span>}
            </div>
          ))}
        </div>
      )}
      <div className="card card-pad stack">
        <h2>Réglages</h2>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <label htmlFor="rh">Heure du rapport quotidien</label>
          <select id="rh" className="input sm" style={{ width: 100 }} value={hour} onChange={(e) => setHour(Number(e.target.value))}>{Array.from({ length: 15 }, (_, i) => i + 8).map((h) => <option key={h} value={h}>{h} h</option>)}</select>
          <Btn small onClick={() => run(() => api.updateSettings({ report_hour: hour }), `Rapport quotidien à ${hour} h`)}>Enregistrer</Btn>
        </div>
        <p className="small muted">À cette heure, chaque membre reçoit une notification : son rapport de temps du jour est prêt à copier dans Furious.</p>
      </div>
      {data.settings.feed && <FeedSettings feed={data.settings.feed} />}
      {form?.type === 'new' && <UserForm onClose={() => setForm(null)} />}
      {form?.type === 'edit' && <UserForm user={form.user} onClose={() => setForm(null)} />}
      {form?.type === 'reset' && <ResetForm user={form.user} onClose={() => setForm(null)} />}
    </div>
  );
}
