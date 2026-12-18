/*
 * Les petits numéros de Brio quand il attend, et ses tenues de saison.
 * Tout est dessiné ici en SVG et animé en CSS (styles-v20.css) par-dessus l'image de Brio :
 * le rendu 3D de la mascotte v4 n'est jamais redessiné.
 * Repères (en % de l'image) : écran du visage centré à 49 % / 27 %, yeux à 43 % et 55 %, haut de la tête à 6 %.
 */

/** Chaque numéro : [nom, phrase, durée en ms]. Ils passent dans un ordre mélangé, sans jamais deux fois le même de suite. */
export const GAGS = [
  ['drink', 'Glou glou… oups, court-circuit !', 5200],
  ['dizzy', 'Je suis dans les vapes…', 4200],
  ['vacation', 'Moi aussi j’ai droit à des vacances !', 6400],
  ['charge', 'Recharge en cours… 100 % !', 5200],
  ['clean', 'Petit coup de chiffon sur l’écran.', 4600],
  ['dance', '♪ Petite danse de la créa ♪', 4200],
  ['juggle', 'Trois idées en l’air, je n’en lâche aucune.', 4800],
  ['yawn', 'Aaaah… pardon.', 3600],
  ['coffee', 'Un petit café et ça repart.', 4600],
  ['read', 'Je lis les nouvelles du studio.', 4800],
  ['music', 'Un peu de musique pour la concentration.', 4800],
  ['peek', 'Coucou ! Je surveille les deadlines.', 3800],
  ['laser', 'Pew pew ! Je me détends un peu.', 5200],
  ['doze', 'Je ne dors pas… je réfléchis les yeux fermés.', 11000],
  ['talk', '', 4600],
  ['sneeze', 'Atchoum ! Il y a de la poussière dans mes pixels.', 3600],
  ['stretch', 'Petit étirement, ça fait du bien.', 4300],
];
/** Ce que Brio raconte quand il fait des têtes (numéro « talk »). */
export const TALK = [
  'Bi-do-bi-do ! Banana ? Pardon, je parlais robot.',
  'Tu as vu ma tête de pirate ? Non ? Regarde bien.',
  'J’ai un œil sur tes deadlines. Littéralement.',
  'Bla bla bli… un brief, deux briefs, trois briefs…',
  'Je fais des têtes bizarres pour détendre l’atmosphère. Ça marche ?',
  'Psst… tu savais que je suis en 3D ? Je me la pète un peu.',
  'Bello ! Poopaye ! Hum, je regarde trop de films.',
];
export const gagText = (g) => (g === 'talk' ? TALK[Math.floor(Math.random() * TALK.length)] : GAGS.find((x) => x[0] === g)?.[1] || '');
export const gagMs = (g) => GAGS.find((x) => x[0] === g)?.[2] || 4000;

/** Un sac mélangé : on pioche jusqu'à épuisement, puis on remélange (le dernier ne revient pas en premier). */
export function makeBag() {
  let bag = [];
  let last = '';
  return () => {
    if (!bag.length) {
      bag = GAGS.map((g) => g[0]).sort(() => Math.random() - 0.5);
      if (bag[0] === last) bag.push(bag.shift());
    }
    last = bag.shift();
    return last;
  };
}

/** Les accessoires dessinés par-dessus Brio, selon le numéro en cours. */
function GagProps({ gag }) {
  switch (gag) {
    case 'drink':
      return (<>
        <svg className="gp gp-glass" viewBox="0 0 24 30" aria-hidden="true"><path d="M3 2h18l-2.5 25a2 2 0 0 1-2 1.8H7.5a2 2 0 0 1-2-1.8z" fill="rgba(190,230,255,.55)" stroke="#9fd3f5" strokeWidth="1.4" /><path d="M5 12h14l-1.6 15H6.6z" fill="#5fb6f0" opacity=".85" /></svg>
        <span className="gp gp-spark s1">⚡</span><span className="gp gp-spark s2">⚡</span><span className="gp gp-smoke" />
      </>);
    case 'dizzy':
      return (<span className="gp gp-orbit"><i>★</i><i>★</i><i>★</i></span>);
    case 'vacation':
      return (
        <span className="gp gp-sign" aria-hidden="true">
          <svg viewBox="0 0 40 40"><path d="M20 38V18" stroke="#8a5a2b" strokeWidth="2.4" /><path d="M20 18c-6-6-14-4-16 0 6-2 11-1 16 0zm0 0c6-6 14-4 16 0-6-2-11-1-16 0zm0 0c-2-7 2-13 8-14-4 3-6 8-8 14z" fill="#2fa36b" /><circle cx="31" cy="30" r="5" fill="#ffcf4a" /></svg>
          <b>En vacances</b><small>retour dans 1 min</small>
        </span>
      );
    case 'charge':
      return (<>
        <svg className="gp gp-plug" viewBox="0 0 60 30" aria-hidden="true"><path d="M2 26c14 0 18-14 34-14" fill="none" stroke="#3b3b3b" strokeWidth="2.4" strokeLinecap="round" /><rect x="36" y="7" width="12" height="10" rx="2" fill="#4a4a4a" /><path d="M48 9h6M48 15h6" stroke="#aaa" strokeWidth="2" /></svg>
        <span className="gp gp-battery"><i /></span>
      </>);
    case 'clean':
      return (<><span className="gp gp-cloth" /><span className="gp gp-shine">✦</span></>);
    case 'dance':
    case 'music':
      return (<><span className="gp gp-note n1">♪</span><span className="gp gp-note n2">♫</span><span className="gp gp-note n3">♪</span></>);
    case 'juggle':
      return (<span className="gp gp-juggle"><i /><i /><i /></span>);
    case 'yawn':
    case 'doze':
      return (<span className="gp gp-zz">Z</span>);
    case 'sneeze':
      return (<span className="gp gp-sneeze"><i /><i /><i /><i /><i /></span>);
    case 'laser':
      return (<><span className="gp gp-boom b1">✸</span><span className="gp gp-boom b2">✸</span></>);
    case 'eat':
      return (<svg className="gp gp-plate" viewBox="0 0 60 30" aria-hidden="true"><ellipse cx="30" cy="20" rx="28" ry="8" fill="#fff" stroke="#ddd" /><ellipse cx="30" cy="18" rx="16" ry="5" fill="#F2B544" /><circle cx="24" cy="16" r="3" fill="#E9473F" /><circle cx="35" cy="17" r="2.5" fill="#5DBB63" /></svg>);
    case 'coffee':
      return (<svg className="gp gp-cup" viewBox="0 0 30 34" aria-hidden="true"><path className="steam" d="M10 10c-2-3 2-4 0-8M16 10c-2-3 2-4 0-8" fill="none" stroke="#ccc" strokeWidth="1.6" strokeLinecap="round" /><path d="M4 13h18v10a8 8 0 0 1-8 8h-2a8 8 0 0 1-8-8z" fill="#E9473F" /><path d="M22 16h2a4 4 0 0 1 0 8h-2" fill="none" stroke="#E9473F" strokeWidth="2.4" /></svg>);
    case 'read':
      return (<span className="gp gp-paper"><b>FACTO NEWS</b><i /><i /><i /></span>);
    default:
      return null;
  }
}

/** La tenue du jour (bonnet de Noël, écharpe, lunettes de soleil, chapeau de fête…). */
function Outfit({ outfit }) {
  switch (outfit) {
    case 'bonnet':
      return (
        <svg className="outfit o-bonnet" viewBox="0 0 64 44" aria-hidden="true">
          <path d="M8 34C10 16 22 4 38 6c8 1 14 6 18 14-6-3-11-3-14 1 2 4 3 9 3 13z" fill="#D7262E" />
          <path d="M8 34C10 16 22 4 38 6" fill="none" stroke="#ff6b6b" strokeWidth="2" opacity=".5" />
          <rect x="4" y="31" width="46" height="10" rx="5" fill="#fff" />
          <circle cx="57" cy="22" r="6" fill="#fff" />
        </svg>
      );
    case 'echarpe':
      return (<svg className="outfit o-scarf" viewBox="0 0 80 40" aria-hidden="true"><path d="M6 8c20 8 48 8 68 0l-2 12c-20 8-44 8-64 0z" fill="#E9473F" /><path d="M54 18l4 20h-10l-2-18z" fill="#C2362F" /><path d="M14 13v8M24 15v8M34 16v8M44 16v8M56 15v8M66 13v8" stroke="#fff" strokeWidth="2.2" opacity=".55" /></svg>);
    case 'lunettes':
      return (<svg className="outfit o-sun" viewBox="0 0 60 20" aria-hidden="true"><rect x="3" y="3" width="22" height="14" rx="6" fill="#111" stroke="#E9473F" strokeWidth="1.6" /><rect x="35" y="3" width="22" height="14" rx="6" fill="#111" stroke="#E9473F" strokeWidth="1.6" /><path d="M25 8h10" stroke="#E9473F" strokeWidth="2" /><path d="M7 6l6 0" stroke="#fff" strokeWidth="1.4" opacity=".6" /></svg>);
    case 'fete':
      return (<svg className="outfit o-party" viewBox="0 0 40 48" aria-hidden="true"><path d="M20 2L34 44H6z" fill="#E9473F" /><path d="M13 22l14 6M10 32l20 7" stroke="#FFD166" strokeWidth="3" /><circle cx="20" cy="4" r="4" fill="#FFD166" /></svg>);
    case 'drapeau':
      return (<svg className="outfit o-flag" viewBox="0 0 40 40" aria-hidden="true"><path d="M6 2v38" stroke="#555" strokeWidth="2" /><rect x="7" y="3" width="10" height="18" fill="#fff" /><rect x="17" y="3" width="20" height="9" fill="#FC3D32" /><rect x="17" y="12" width="20" height="9" fill="#007E3A" /></svg>);
    default:
      return null;
  }
}

export default function BrioOverlay({ gag, outfit, inline = true }) {
  return (
    <span className={`brio-overlay ${gag ? `gag-${gag}` : ''}`} aria-hidden="true">
      {/* Les tenues et les yeux des numéros sont dans le dessin lui-même (BrioLive) : ils suivent la tête. */}
      {outfit && gag !== 'vacation' && !inline && <Outfit outfit={outfit} />}
      {gag && <GagProps gag={gag} />}
    </span>
  );
}
