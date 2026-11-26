import { useEffect, useMemo, useState } from 'react';

/*
 * Emplacement de la mascotte FACTORAMA.
 * Le personnage dessiné ici est PROVISOIRE : son vrai design est en préparation.
 * Pour le remplacer, il suffit de changer le composant <Face /> (ou d'y mettre une image),
 * en gardant les humeurs : 'neutre', 'contente', 'reflechit', 'wow', 'clin'.
 */

const NAME = 'Facto'; // nom provisoire

function Face({ mood }) {
  const eye = (cx) => {
    switch (mood) {
      case 'contente': return <path d={`M${cx - 7} 47 q7 -8 14 0`} stroke="#8FD3FF" strokeWidth="4" fill="none" strokeLinecap="round" />;
      case 'wow': return <circle cx={cx} cy="45" r="6.5" fill="#8FD3FF" />;
      case 'reflechit': return <rect x={cx - 7} y="43" width="14" height="4" rx="2" fill="#8FD3FF" />;
      case 'clin': return cx < 50
        ? <rect className="blink" x={cx - 4} y="37" width="8" height="15" rx="4" fill="#8FD3FF" />
        : <path d={`M${cx - 7} 46 l7 -4 l7 4`} stroke="#8FD3FF" strokeWidth="4" fill="none" strokeLinecap="round" />;
      default: return <rect className="blink" x={cx - 4} y="37" width="8" height="15" rx="4" fill="#8FD3FF" />;
    }
  };
  return (
    <svg width="76" height="76" viewBox="0 0 100 100" role="img" aria-label={`${NAME}, l'assistant`}>
      <ellipse cx="50" cy="94" rx="26" ry="4" fill="rgba(120,40,70,.12)" />
      <path d="M30 78 q20 -10 40 0 v12 q-20 6 -40 0z" fill="#fff" stroke="#EADDE1" />
      <rect x="12" y="16" width="76" height="60" rx="26" fill="#fff" stroke="#EADDE1" />
      <rect x="20" y="24" width="60" height="44" rx="18" fill="#1C1A1D" />
      {eye(38)}{eye(62)}
      {mood === 'contente' && <><circle cx="29" cy="56" r="4" fill="#EC8FA3" opacity=".7" /><circle cx="71" cy="56" r="4" fill="#EC8FA3" opacity=".7" /></>}
      {mood === 'reflechit' && <text x="72" y="36" fontSize="11" fill="#8FD3FF" fontFamily="Poppins, sans-serif" fontWeight="600">?</text>}
      <circle cx="50" cy="10" r="4" fill="#EC8FA3" />
      <path d="M50 14 v3" stroke="#EADDE1" strokeWidth="3" />
    </svg>
  );
}

const TIPS = {
  dash: ['Les briefs « À valider » attendent votre feu vert. Un clic et le créa est content.', 'Astuce : cliquez sur une case du haut pour filtrer vos briefs.'],
  new: ['Plus le brief est précis, moins il y a d’allers-retours. La jauge à droite vous dit ce qui manque.', 'Pensez à joindre la charte du client, ou son lien sur le serveur.', 'Choisissez le ou les créas à la dernière étape : ils sont prévenus tout de suite.'],
  clients: ['Ajoutez la charte d’un client une fois pour toutes : elle sera proposée dans chaque brief.'],
  board: ['« Démarrer » crée le dossier JPEG / MONTAGE / SOURCE pour vous.', 'Un doute sur un brief ? Le bouton « Brief oral » prévient la commerciale tout de suite.', 'Seul le dossier JPEG part en validation. Vos fichiers de travail restent dans MONTAGE.'],
  folders: ['Tous vos dossiers projet, rangés pareil, à chaque fois. Le rêve.'],
};

export default function Mascot({ view, event, shift }) {
  const [open, setOpen] = useState(false);
  const [mood, setMood] = useState('neutre');
  const [say, setSay] = useState(null);
  const [bounce, setBounce] = useState(false);
  const tips = useMemo(() => TIPS[view] || TIPS.dash, [view]);
  const [tipIdx, setTipIdx] = useState(0);

  // Réagit aux moments importants (brief envoyé, livraison, validation…)
  useEffect(() => {
    if (!event) return;
    setMood(event.mood || 'contente');
    setSay(event.text);
    setOpen(true);
    setBounce(true);
    const t1 = setTimeout(() => setBounce(false), 800);
    const t2 = setTimeout(() => { setMood('neutre'); setOpen(false); setSay(null); }, 5200);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [event]);

  useEffect(() => { setTipIdx(0); }, [view]);

  return (
    <div className={`mascot ${shift ? 'shift' : ''}`}>
      {open && (
        <div className="mascot-bubble" role="status">
          <span className="who">{NAME}</span>
          <p>{say || tips[tipIdx % tips.length]}</p>
          {!say && tips.length > 1 && (
            <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={() => setTipIdx((i) => i + 1)}>Une autre astuce</button>
          )}
        </div>
      )}
      <button
        type="button"
        className={`mascot-btn ${bounce ? 'bounce' : ''}`}
        onClick={() => { setOpen((o) => !o); setSay(null); setMood((m) => (m === 'clin' ? 'neutre' : 'clin')); }}
        aria-expanded={open}
        title={`${NAME} : besoin d'un coup de main ?`}
      >
        <Face mood={open && !say && mood === 'neutre' ? 'clin' : mood} />
      </button>
    </div>
  );
}
