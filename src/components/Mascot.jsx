import { useEffect, useMemo, useState } from 'react';

/*
 * Brio, la mascotte de FACTORAMA (version 4 validée).
 * Chaque humeur est un SVG animé autonome dans public/brio/ :
 * neutre, accueil, succes, erreur, attente, notification, brief-oral.
 * À chaque événement, Brio rejoue une petite entrée animée.
 */
const NAME = 'Brio';
const MOODS = ['neutre', 'accueil', 'succes', 'erreur', 'attente', 'notification', 'brief-oral'];

const TIPS = {
  dash: ['Les briefs « À valider » attendent votre feu vert. Un clic et le créa est content.', 'Astuce : cliquez sur une case du haut pour filtrer vos briefs.', 'Dupliquez un ancien brief pour gagner du temps : tout est prérempli.'],
  new: ['Commencez par un modèle : formats, supports et préréglages se remplissent tout seuls.', 'Plus le brief est précis, moins il y a d’allers-retours. La jauge à droite vous dit ce qui manque.', 'Pensez à joindre la charte du client, ou son chemin sur le serveur.', 'Un brief qui revient souvent ? Enregistrez-le comme modèle à la dernière étape.'],
  clients: ['Ajoutez la charte d’un client une fois pour toutes : elle sera proposée dans chaque brief.'],
  board: ['« Démarrer » crée le dossier JPEG / MONTAGE / SOURCE sur le serveur pour vous.', 'Vos briefs oraux sont dans « Mon planning ». Je vous les rappelle 15 minutes avant.', 'Lancez le chrono en bas à gauche : votre rapport de 17 h se remplit tout seul.'],
  folders: ['Tous vos dossiers projet, rangés pareil, à chaque fois. Le rêve.'],
  chat: ['Tapez @Prénom pour mentionner quelqu’un : il reçoit une notification.', 'Le bouton GIF propose mes autocollants et la bibliothèque GIF de l’équipe. Tout reste au bureau.'],
  time: ['À 17 h, votre rapport du jour est prêt : « Copier pour Furious » et c’est collé.', 'Oublié le chrono ? Ajoutez une ligne à la main, ça marche aussi.'],
  team: ['Déclarez vos congés ici : Mika et l’équipe les voient tout de suite.', 'Changez votre statut en bas à gauche : au travail, en pause, en réunion…'],
  home: ['Publiez une actu, la pub du jour ou un événement : toute l’agence la voit ici.', 'Les badges du mois brillent sous votre photo. Qui sera la Fusée du mois prochain ?', 'Une photo de profil complètement folle ? C’est exactement ce qu’on veut.'],
  me: ['Choisissez votre couleur, votre photo et votre thème. C’est votre espace.'],
  pilotage: ['Tout le studio en un coup d’œil : charge des créas, retards, briefs oraux en attente.', 'Cliquez sur un créa pour voir ses projets actifs.'],
  briefs: ['Vous pouvez réassigner, changer le statut ou modifier n’importe quel brief.'],
  report: ['Le rapport du mois s’exporte en CSV pour Excel, ou s’imprime en PDF.'],
  accounts: ['Créez un compte par personne avec un mot de passe provisoire : il devra le changer à la première connexion.'],
};

export default function Mascot({ view, event, shift }) {
  const [open, setOpen] = useState(false);
  const [mood, setMood] = useState('accueil');
  const [say, setSay] = useState(null);
  const [play, setPlay] = useState(1); // change à chaque événement : relance l'animation d'entrée
  const tips = useMemo(() => TIPS[view] || TIPS.dash, [view]);
  const [tipIdx, setTipIdx] = useState(0);

  // Petit bonjour à l'arrivée.
  useEffect(() => { const t = setTimeout(() => setMood('neutre'), 4000); return () => clearTimeout(t); }, []);

  // Réagit aux moments importants (brief envoyé, livraison, validation, erreur, notification…)
  useEffect(() => {
    if (!event) return undefined;
    setMood(MOODS.includes(event.mood) ? event.mood : 'succes');
    setSay(event.text);
    setOpen(true);
    setPlay((p) => p + 1);
    const t = setTimeout(() => { setMood('neutre'); setOpen(false); setSay(null); }, event.mood === 'brief-oral' ? 8000 : 5500);
    return () => clearTimeout(t);
  }, [event]);

  useEffect(() => { setTipIdx(0); }, [view]);

  return (
    <div className={`mascot ${shift ? 'shift' : ''} ${view === 'chat' ? 'lift' : ''}`}>
      {open && (
        <div className={`mascot-bubble ${mood === 'erreur' ? 'err' : ''}`} role="status">
          <span className="who">{NAME}</span>
          <p>{say || tips[tipIdx % tips.length]}</p>
          {!say && tips.length > 1 && (
            <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={() => { setTipIdx((i) => i + 1); setPlay((p) => p + 1); }}>Une autre astuce</button>
          )}
        </div>
      )}
      <button
        type="button"
        className="mascot-btn"
        onClick={() => { setOpen((o) => !o); setSay(null); setMood((m) => (m === 'accueil' ? 'neutre' : 'accueil')); setPlay((p) => p + 1); }}
        aria-expanded={open}
        title={`${NAME} : besoin d'un coup de main ?`}
      >
        <img key={`${mood}-${play}`} className="brio-img enter" src={`./brio/brio-${mood}.svg`} alt={`${NAME}, ${mood.replace('-', ' ')}`} width="96" height="88" />
      </button>
    </div>
  );
}
