import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { ding } from '../lib/browser.js';
import { totalUnread, unreadCounts } from '../lib/chat.js';
import { Avatar, Icon } from './ui.jsx';
import { play } from './Pong.jsx';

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

const IDLE = ['idle-wave', 'idle-jump', 'idle-spin', 'idle-look', 'idle-wiggle', 'idle-wave'];
const first = (n) => (n || '').split(' ')[0];

/** Le grand écran de Brio (clic droit sur lui) : raccourcis, Pong, réglages. */
function BrioScreen({ onClose, tips, unread, chatUnread }) {
  const { me, data, go, toggleNotifs, prefs, run } = useApp();
  const [panel, setPanel] = useState(null); // null | 'duel' | 'tip'
  const [online, setOnline] = useState([]);
  const [tip] = useState(() => tips[Math.floor(Math.random() * tips.length)]);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  useEffect(() => { if (panel === 'duel') api.pongOnline().then((r) => setOnline(r.ids)).catch(() => setOnline([])); }, [panel]);
  const act = (fn) => () => { onClose(); fn(); };
  const colleagues = data.users.filter((u) => u.active && u.id !== me.id).sort((a, b) => online.includes(b.id) - online.includes(a.id));
  const tiles = [
    ['bell', 'Notifications', unread ? `${unread} non lue${unread > 1 ? 's' : ''}` : 'Rien de neuf', act(toggleNotifs), unread > 0],
    ['chat', 'Messages', chatUnread ? `${chatUnread} non lu${chatUnread > 1 ? 's' : ''}` : 'Discuter avec l’équipe', act(() => go('chat')), chatUnread > 0],
    me.role === 'crea' ? ['board', 'Mon tableau', 'Mes briefs et mon planning', act(() => go('board'))] : ['plus', 'Nouveau brief', 'Speed, tactique, campagne…', act(() => go('new'))],
    ['spark', 'À la une', 'Actus, pub du jour, badges', act(() => go('home'))],
    ['play', 'Pong contre Brio', 'Premier à 5 points', act(() => play({ mode: 'solo' }))],
    ['team', 'Défier un collègue', 'Pong en direct, au bureau', () => setPanel('duel')],
    ['star', 'Une astuce', 'Brio en a plein', () => setPanel('tip')],
    [prefs.sounds !== false ? 'bell' : 'x', prefs.sounds !== false ? 'Couper les sons' : 'Remettre les sons', 'Notifications, messages, Brio', () => run(() => api.updateMe({ prefs: { sounds: prefs.sounds === false } }), prefs.sounds === false ? 'Sons activés' : 'Sons coupés')],
  ];
  return (
    <div className="brio-screen" role="dialog" aria-label="Le grand écran de Brio" onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }}>
      <div className="brio-screen-card" onClick={(e) => e.stopPropagation()}>
        <img className="brio-screen-head" src={`./brio/brio-${panel === 'duel' ? 'succes' : 'accueil'}.svg`} alt="Brio" width="230" height="210" />
        <h2>{panel === 'duel' ? 'Qui veut perdre au Pong ?' : panel === 'tip' ? 'L’astuce de Brio' : `Salut ${first(me.full_name)} ! On fait quoi ?`}</h2>
        {!panel && (
          <div className="brio-tiles">
            {tiles.map(([ic, l, sub, fn, hot]) => (
              <button key={l} type="button" className={`brio-tile ${hot ? 'hot' : ''}`} onClick={fn}>
                <span className="ic"><Icon name={ic} size={20} /></span><b>{l}</b><span>{sub}</span>
              </button>
            ))}
          </div>
        )}
        {panel === 'tip' && <p className="brio-tip">{tip}</p>}
        {panel === 'duel' && (
          <div className="duel-list">
            {colleagues.map((u) => (
              <button key={u.id} type="button" className="duel" onClick={act(() => play({ mode: 'invite', to: u.id }))}>
                <Avatar person={u} small /><b>{u.full_name}</b>
                <span className={`small ${online.includes(u.id) ? 'good-text' : 'faint'}`}>{online.includes(u.id) ? '● connecté(e)' : 'pas connecté(e)'}</span>
              </button>
            ))}
          </div>
        )}
        <div className="row" style={{ gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
          {panel && <button type="button" className="btn ghost sm" onClick={() => setPanel(null)}><Icon name="back" size={13} /> Retour</button>}
          <button type="button" className="btn ghost sm" onClick={act(() => run(() => api.updateMe({ prefs: { brio: false } }), 'Brio fait une pause. Il revient depuis « Mon espace ».'))}>Mettre Brio en pause</button>
          <button type="button" className="btn sm" onClick={onClose}>Fermer</button>
        </div>
        <p className="small faint">Astuce : clic droit sur Brio pour revenir ici, à tout moment.</p>
      </div>
    </div>
  );
}

export default function Mascot({ view, event, shift }) {
  const { me, data, go, toggleNotifs, prefs } = useApp();
  const [open, setOpen] = useState(false);
  const [mood, setMood] = useState('accueil');
  const [say, setSay] = useState(null);
  const [play2, setPlay] = useState(1); // change à chaque événement : relance l'animation d'entrée
  const [idle, setIdle] = useState('');
  const [asleep, setAsleep] = useState(false);
  const [screen, setScreen] = useState(false);
  const tips = useMemo(() => TIPS[view] || TIPS.dash, [view]);
  const [tipIdx, setTipIdx] = useState(0);
  const activity = useRef(Date.now());
  const voice = () => { if (prefs.sounds !== false) ding('brio'); };

  const unread = data.notifications.filter((n) => !n.read).length;
  const chatUnread = useMemo(() => totalUnread(unreadCounts(data, me)), [data, me]);
  const alert = unread + chatUnread > 0;

  // Petit bonjour à l'arrivée.
  useEffect(() => { const t = setTimeout(() => setMood('neutre'), 4000); return () => clearTimeout(t); }, []);

  // Réagit aux moments importants (brief envoyé, livraison, validation, erreur, notification…)
  useEffect(() => {
    if (!event) return undefined;
    setAsleep(false); activity.current = Date.now();
    setMood(MOODS.includes(event.mood) ? event.mood : 'succes');
    setSay(event.text);
    setOpen(true);
    setPlay((p) => p + 1);
    const t = setTimeout(() => { setMood('neutre'); setOpen(false); setSay(null); }, event.mood === 'brief-oral' ? 8000 : 5500);
    return () => clearTimeout(t);
  }, [event]);

  useEffect(() => { setTipIdx(0); }, [view]);

  // Vie de Brio : un petit geste de temps en temps, une sieste si personne ne bouge, un réveil en douceur.
  useEffect(() => {
    const wake = () => { activity.current = Date.now(); setAsleep((a) => { if (a) { setMood('accueil'); setPlay((p) => p + 1); setTimeout(() => setMood('neutre'), 2500); } return false; }); };
    const evs = ['mousemove', 'keydown', 'pointerdown', 'scroll'];
    evs.forEach((e) => window.addEventListener(e, wake, { passive: true }));
    let t;
    const tick = () => {
      if (Date.now() - activity.current > 3 * 60e3) setAsleep(true);
      else if (!document.hidden) { setIdle(IDLE[Math.floor(Math.random() * IDLE.length)]); setTimeout(() => setIdle(''), 1700); }
      t = setTimeout(tick, 16000 + Math.random() * 18000);
    };
    t = setTimeout(tick, 9000);
    return () => { clearTimeout(t); evs.forEach((e) => window.removeEventListener(e, wake)); };
  }, []);

  // Une notification arrive : la tête grossit et Brio fait coucou (toutes les 20 s tant que c'est non lu).
  useEffect(() => {
    if (!alert) return undefined;
    setIdle('idle-wave');
    const off = setTimeout(() => setIdle(''), 1700);
    const iv = setInterval(() => { setIdle('idle-wave'); setTimeout(() => setIdle(''), 1700); }, 20000);
    return () => { clearTimeout(off); clearInterval(iv); };
  }, [alert, unread, chatUnread]);

  const click = () => {
    voice();
    if (alert && !open) { if (chatUnread && !unread) go('chat'); else toggleNotifs(); return; }
    setOpen((o) => !o); setSay(null); setMood((m) => (m === 'accueil' ? 'neutre' : 'accueil')); setPlay((p) => p + 1);
  };

  const shownMood = asleep ? 'attente' : alert && !say ? 'notification' : mood;
  return (
    <>
      <div className={`mascot ${shift ? 'shift' : ''} ${view === 'chat' ? 'lift' : ''} ${alert ? 'alert' : ''}`}>
        {open && (
          <div className={`mascot-bubble ${mood === 'erreur' ? 'err' : ''}`} role="status">
            <span className="who">{NAME}</span>
            <p>{say || tips[tipIdx % tips.length]}</p>
            {!say && (
              <span className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                {tips.length > 1 && <button type="button" className="btn ghost sm" style={{ paddingLeft: 0 }} onClick={() => { setTipIdx((i) => i + 1); setPlay((p) => p + 1); voice(); }}>Une autre astuce</button>}
                <button type="button" className="btn ghost sm" onClick={() => { setOpen(false); setScreen(true); }}>Mon grand écran</button>
              </span>
            )}
          </div>
        )}
        {asleep && !open && <span className="zzz" aria-hidden="true"><i>z</i><i>z</i><i>Z</i></span>}
        <button
          type="button"
          className={`mascot-btn ${idle} ${asleep ? 'asleep' : ''}`}
          onClick={click}
          onContextMenu={(e) => { e.preventDefault(); voice(); setOpen(false); setScreen(true); }}
          aria-expanded={open}
          title={alert ? `${unread + chatUnread} nouveauté${unread + chatUnread > 1 ? 's' : ''} : cliquez pour voir` : `${NAME} : clic pour une astuce, clic droit pour son grand écran`}
        >
          <img key={`${shownMood}-${play2}`} className="brio-img enter" src={`./brio/brio-${shownMood}.svg`} alt={`${NAME}, ${shownMood.replace('-', ' ')}`} width="96" height="88" />
          {alert && <span className="brio-count" aria-label={`${unread + chatUnread} nouveautés`}><Icon name={chatUnread && !unread ? 'chat' : 'bell'} size={13} />{unread + chatUnread > 99 ? '99+' : unread + chatUnread}</span>}
        </button>
      </div>
      {screen && <BrioScreen onClose={() => setScreen(false)} tips={Object.values(TIPS).flat()} unread={unread} chatUnread={chatUnread} />}
    </>
  );
}
