/*
 * v2.5 : le carnet de souvenirs de Brio (clic droit « Nos souvenirs »), en petites cartes.
 * Les souvenirs sont calculés par le serveur (premier brief, 10e, 25e, 100e livré, anniversaire, victoires aux échecs et au Pong).
 * Le même composant sert dans FACTORAMA et dans Brio du bureau.
 */
import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { Icon } from './ui.jsx';
import { nextUnlock, unlocked } from '../lib/brioPerso.js';
import './brio-souvenirs.css';

const date = (iso) => { try { return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return ''; } };

export default function BrioSouvenirs({ compact = false }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(false);
  useEffect(() => { api.brio().then(setD).catch(() => setErr(true)); }, []);
  if (err) return <p className="small faint">Je n’arrive pas à ouvrir mon carnet pour l’instant.</p>;
  if (!d) return <p className="small faint">J’ouvre mon carnet…</p>;
  const next = nextUnlock(d.delivered); const got = unlocked(d.delivered);
  return (
    <div className={`brio-mem ${compact ? 'compact' : ''}`}>
      <p className="brio-mem-sum">
        <b>{d.delivered}</b> brief{d.delivered > 1 ? 's' : ''} livré{d.delivered > 1 ? 's' : ''} ensemble
        {next ? <span> · encore {next[0] - d.delivered} pour gagner : {next[2].toLowerCase()}</span> : <span> · tous les accessoires gagnés !</span>}
        {got.length > 0 && <span> · gagnés : {got.map((x) => x[2].toLowerCase()).join(', ')}</span>}
      </p>
      {d.souvenirs.length ? (
        <ul className="brio-mem-list">
          {d.souvenirs.map((s) => (
            <li key={`${s.title}-${s.at}`} className="brio-mem-card">
              <span className="brio-mem-ico"><Icon name={s.icon} size={14} /></span>
              <span><b>{s.title}</b>{s.text && <em>{s.text}</em>}<time>{date(s.at)}</time></span>
            </li>
          ))}
        </ul>
      ) : <p className="small faint">Notre carnet est encore vide. Livre ton premier brief, je m’en souviendrai !</p>}
    </div>
  );
}
