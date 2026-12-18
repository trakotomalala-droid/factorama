import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { ding } from '../lib/browser.js';
import { channelLabel, totalUnread, unreadCounts } from '../lib/chat.js';
import { ICON, openNotif } from './Notifications.jsx';
import { Avatar, Icon } from './ui.jsx';
import { play } from './Pong.jsx';
import { BrioHead, DiamondGrid } from './BrioFace.jsx';
import BrioOverlay, { gagMs, gagText, makeBag } from './BrioGags.jsx';
import BrioChess, { randomPuzzle } from './BrioChess.jsx';
import BrioLive from './BrioLive.jsx';
import { BrioLive3D, useBrio3D } from './Brio3D.jsx';
import { createTimeline } from 'animejs';

/** L'animation de Brio selon le type de notification. */
const REACT = {
  task_done: 'party', validated: 'party', finished: 'party', task_delivered: 'party', delivered: 'party', dispatch_ok: 'party',
  task_new: 'flyin', new_brief: 'flyin', dispatch: 'flyin', task: 'flyin', loop: 'flyin',
  chat: 'message', dm: 'message', mention: 'message', message: 'message', post: 'point', oral: 'point', oral_ack: 'message',
  modif: 'surprise', retouche: 'surprise', updated: 'surprise', badge: 'dance', birthday: 'dance', santa: 'dance', overtime: 'yawn',
};
import { CHARS, brioConf, dayMood, mayTalk, nextGap, nickOf, noteTic, noteWin, outfitFor, pickIdle, spendTalk, working } from '../lib/brioPerso.js';
import BrioSouvenirs from './BrioSouvenirs.jsx';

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

/** Toutes les nouveautés (messages non lus par canal, notifications non lues), les plus récentes d'abord. */
function useNews(counts) {
  const { me, data, people, go, open, reload } = useApp();
  const chats = Object.entries(counts).map(([ch, n]) => {
    const last = data.messages.filter((m) => m.channel === ch && m.author_id !== me.id && m.kind !== 'system').reduce((a, m) => (!a || m.created_at > a.created_at ? m : a), null);
    const who = first(people(last?.author_id)?.full_name);
    return {
      id: `chat-${ch}`, key: `chat-${ch}-${last?.id || n}`, chat: true, kind: 'chat', at: last?.created_at || '', icon: 'chat', hot: true,
      title: `${n > 1 ? `${n} nouveaux messages` : 'Nouveau message'} · ${channelLabel(ch, people, me.id)}`,
      text: last ? `${who ? `${who} : ` : ''}${last.gif ? 'un GIF' : last.body}` : '',
      go: () => go('chat', { channel: ch }),
    };
  });
  const notifs = data.notifications.filter((n) => !n.read).map((n) => ({
    id: n.id, key: `n-${n.id}`, kind: n.kind, at: n.created_at, icon: ICON[n.kind] || 'bell', hot: n.kind === 'oral', title: n.body, text: '', go: () => openNotif(n, { data, go, open, reload }),
  }));
  return { notifs, all: [...chats, ...notifs].sort((a, b) => (a.at < b.at ? 1 : -1)) };
}

/** Les petites alertes de Brio : en bas de l'écran, elles partent seules et ne cachent pas le travail. */
function BrioToasts({ toasts, dismiss }) {
  if (!toasts.length) return null;
  return (
    <div className="brio-toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.key} className={`brio-toast ${t.hot ? 'hot' : ''}`}>
          <button type="button" className="bt-main" onClick={() => { dismiss(t.key); t.go?.(); }}>
            <span className="ico"><Icon name={t.icon} size={14} /></span>
            <span className="txt"><b>{t.title}</b>{t.text && <span>{t.text}</span>}</span>
          </button>
          <button type="button" className="bt-x" aria-label="Fermer l’alerte" onClick={() => dismiss(t.key)}><Icon name="x" size={12} /></button>
        </div>
      ))}
    </div>
  );
}

/** La bulle des nouveautés (au clic sur Brio) : les 6 dernières, et un clic mène directement au bon écran. */
function NewsBubble({ counts, onClose }) {
  const { reload, toggleNotifs } = useApp();
  const { notifs, all } = useNews(counts);

  const list = all.slice(0, 6);
  return (
    <div className="mascot-bubble news" role="dialog" aria-label="Les nouveautés de Brio">
      <span className="spread"><span className="who">{NAME} · {all.length} nouveauté{all.length > 1 ? 's' : ''}</span><button type="button" className="x" aria-label="Masquer les nouveautés" onClick={onClose}><Icon name="x" size={13} /></button></span>
      <ul className="news-list">
        {list.map((it) => (
          <li key={it.id}>
            <button type="button" className={`news-item ${it.hot ? 'hot' : ''}`} onClick={() => { onClose(); it.go(); }}>
              <span className="ico"><Icon name={it.icon} size={14} /></span>
              <span className="txt"><b>{it.title}</b>{it.text && <span>{it.text}</span>}</span>
              <Icon name="arrow" size={13} />
            </button>
          </li>
        ))}
      </ul>
      {(all.length > 6 || notifs.length > 0) && (
        <span className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
          {all.length > 6 && <button type="button" className="btn ghost sm" style={{ paddingLeft: 0 }} onClick={() => { onClose(); toggleNotifs(); }}>Tout voir ({all.length})</button>}
          {notifs.length > 0 && <button type="button" className="btn ghost sm" onClick={() => api.markAllNotifsRead().then(reload).catch(() => {})}>Tout marquer lu</button>}
        </span>
      )}
    </div>
  );
}

const IDLE = ['idle-wave', 'idle-jump', 'idle-spin', 'idle-look', 'idle-wiggle', 'idle-wave'];
const first = (n) => (n || '').split(' ')[0];

/** Le grand écran de Brio (clic droit sur lui) : sa tête grandit et tout se passe sur l'écran de son visage. */
function BrioScreen({ onClose, tips, unread, chatUnread }) {
  const { me, data, go, toggleNotifs, prefs, run } = useApp();
  const [panel, setPanel] = useState(null); // null | 'duel' | 'tip'
  const [focus, setFocus] = useState(0);
  const [page, setPage] = useState(0);
  const [online, setOnline] = useState([]);
  const [tipIdx, setTipIdx] = useState(() => Math.floor(Math.random() * tips.length));
  useEffect(() => { if (panel === 'duel') api.pongOnline().then((r) => setOnline(r.ids)).catch(() => setOnline([])); }, [panel]);
  const act = (fn) => () => { onClose(); fn(); };
  const open = (p) => () => { setPanel(p); setFocus(p === 'duel' ? 4 : 0); setPage(0); };
  const back = () => { setPanel(null); setFocus(panel === 'duel' ? 7 : 8); };
  const sounds = prefs.sounds !== false;
  const brioVoice = prefs.brio_voice !== false;
  const ic = (name) => <Icon name={name} size={20} />;
  // Les cases gauche et droite du milieu restent libres : ce sont les yeux de Brio.
  const menu = [
    { key: 'notifs', icon: ic('bell'), label: 'Notifs', title: 'Notifications', sub: unread ? `${unread} non lue${unread > 1 ? 's' : ''}` : 'Rien de neuf', hot: unread > 0, badge: unread || null, onClick: act(toggleNotifs) },
    { key: 'chat', icon: ic('chat'), label: 'Messages', title: 'Messages', sub: chatUnread ? `${chatUnread} non lu${chatUnread > 1 ? 's' : ''}` : 'Discuter avec l’équipe', hot: chatUnread > 0, badge: chatUnread || null, onClick: act(() => go('chat')) },
    me.role === 'crea'
      ? { key: 'board', icon: ic('board'), label: 'Tableau', title: 'Mon tableau', sub: 'Mes briefs et mon planning', onClick: act(() => go('board')) }
      : { key: 'new', icon: ic('plus'), label: 'Brief', title: 'Nouveau brief', sub: 'Speed, tactique, campagne…', onClick: act(() => go('new')) },
    null, // œil gauche
    { key: 'pong', icon: ic('play'), label: 'Pong', title: 'Pong contre Brio', sub: 'Premier à 5 points, dans mon visage !', onClick: act(() => play({ mode: 'solo' })) },
    null, // œil droit
    { key: 'home', icon: ic('spark'), label: 'À la une', title: 'À la une', sub: 'Actus, actu créa, badges', onClick: act(() => go('home')) },
    { key: 'duel', icon: ic('team'), label: 'Défier', title: 'Défier un collègue', sub: 'Pong en direct, au bureau', onClick: open('duel') },
    { key: 'tip', icon: ic('star'), label: 'Astuce', title: 'Une astuce', sub: 'Brio en a plein', onClick: open('tip') },
  ];
  const settings = [
    { key: 'voice', icon: ic(brioVoice ? 'chat' : 'x'), title: brioVoice ? 'Couper la voix de Brio' : 'Remettre la voix de Brio', onClick: () => run(() => api.updateMe({ prefs: { brio_voice: !brioVoice } }), brioVoice ? 'Brio se tait. Les sons des notifications restent.' : 'Brio a retrouvé sa voix') },
    { key: 'sounds', icon: ic(sounds ? 'bell' : 'x'), label: sounds ? 'Sons' : 'Muet', title: sounds ? 'Couper tous les sons' : 'Remettre les sons', sub: sounds ? 'Les sons sont activés' : 'Les sons sont coupés', onClick: () => run(() => api.updateMe({ prefs: { sounds: !sounds } }), sounds ? 'Sons coupés' : 'Sons activés') },
    { key: 'souvenirs', icon: ic('star'), title: 'Nos souvenirs', onClick: () => setPanel('souvenirs') },
    { key: 'pause', icon: ic('pause'), label: 'Pause', title: 'Mettre Brio en pause', sub: 'Il revient depuis « Mon espace »', onClick: act(() => run(() => api.updateMe({ prefs: { brio: false } }), 'Brio fait une pause. Il revient depuis « Mon espace ».')) },
  ];
  // Défier : les collègues en losanges (connectés d'abord), « Retour » au centre.
  const colleagues = data.users.filter((u) => u.active && u.id !== me.id).sort((a, b) => online.includes(b.id) - online.includes(a.id));
  const perPage = colleagues.length > 6 ? 5 : 6;
  const shown = colleagues.slice(page * perPage, page * perPage + perPage);
  const people = shown.map((u) => ({
    key: u.id, icon: <Avatar person={u} small />, label: first(u.full_name), title: `Défier ${u.full_name}`,
    sub: online.includes(u.id) ? 'connecté(e) : prêt(e) à jouer' : 'pas connecté(e) pour l’instant', hot: online.includes(u.id), onClick: act(() => play({ mode: 'invite', to: u.id })),
  }));
  const duel = Array(9).fill(null);
  [0, 1, 2, 6, 7, 8].forEach((slot, k) => { duel[slot] = people[k] || null; });
  duel[4] = { key: 'back', icon: ic('back'), label: 'Retour', title: 'Retour au menu', sub: 'Revenir au menu de Brio', onClick: back };
  if (colleagues.length > 6) duel[8] = { key: 'more', icon: ic('arrow'), label: 'Suivants', title: 'Collègues suivants', sub: 'Voir les autres collègues', onClick: () => setPage((p) => ((p + 1) * perPage >= colleagues.length ? 0 : p + 1)) };
  const items = panel === 'duel' ? duel : menu;
  const cur = panel !== 'tip' && panel !== 'souvenirs' ? items[focus] || items.find(Boolean) : null;
  const title = panel === 'duel' ? 'Qui veut perdre au Pong ?' : panel === 'tip' ? 'L’astuce de Brio' : panel === 'souvenirs' ? 'Nos souvenirs' : `Salut ${nickOf(brioConf(prefs), me.full_name)} ! On fait quoi ?`;
  return (
    <BrioHead
      label="Le menu de Brio"
      onClose={onClose}
      eyes={panel === 'tip' ? null : 'happy'}
      text={panel === 'tip' ? <p className="brio-dtip">{tips[tipIdx % tips.length]}</p> : null}
      caption={(
        <>
          <p className="brio-cap-hello">{title}</p>
          {panel === 'souvenirs' && <BrioSouvenirs />}
          {cur && <p className="brio-cap-now" aria-live="polite"><b>{cur.title}</b><span>{cur.sub}</span></p>}
          <span className="row" style={{ gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            {panel === 'tip' && <button type="button" className="btn pink sm" onClick={() => setTipIdx((i) => i + 1)}>Une autre astuce</button>}
            {panel && <button type="button" className="btn ghost sm" onClick={back}><Icon name="back" size={13} /> Retour</button>}
            {!panel && settings.map((x) => <button key={x.key} type="button" className="btn ghost sm" onClick={x.onClick}>{x.icon}{x.title}</button>)}
            <button type="button" className="btn sm" onClick={onClose}>Fermer</button>
          </span>
          <span className="small faint">Flèches du clavier pour choisir, Entrée pour valider, Échap pour fermer.</span>
        </>
      )}
    >
      {panel !== 'tip' && panel !== 'souvenirs' && <DiamondGrid key={`${panel}-${page}`} items={items} focus={items[focus] ? focus : items.findIndex(Boolean)} setFocus={setFocus} />}
    </BrioHead>
  );
}

export default function Mascot({ view, event, shift }) {
  const { me, data, prefs, run } = useApp();
  // v2.5 : ses réglages (niveau, ne pas déranger, voix, petit nom, caractère, mémoire).
  const conf = useMemo(() => brioConf(prefs), [prefs]);
  const confRef = useRef(conf); confRef.current = conf;
  const saveMem = (mem) => run(() => api.updateMe({ prefs: { brio_mem: mem } }));
  const [delivered, setDelivered] = useState(0);
  useEffect(() => { const f = () => api.brio().then((r) => setDelivered(r.delivered)).catch(() => {}); f(); const t = setInterval(f, 15 * 60e3); return () => clearInterval(t); }, [me.id]);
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
  const on3d = useBrio3D();
  const [fail3d, setFail3d] = useState(false);
  const use3d = on3d && !fail3d;
  const use3dRef = useRef(use3d); use3dRef.current = use3d;
  const ctl = useRef(null);
  const root = useRef(null);
  const flying = useRef(false);
  /** Brio s'envole et fait un tour de l'écran, puis revient à sa place. */
  const fly = (then) => {
    const el = root.current; const c = ctl.current;
    if (!el || !c || flying.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { if (then) c?.play(then); return; }
    flying.current = true; setToasts([]);
    const W = window.innerWidth; const H = window.innerHeight;
    const r = () => Math.random();
    const p1 = { x: -W * (0.25 + r() * 0.2), y: -H * (0.35 + r() * 0.2) };
    const p2 = { x: -W * (0.5 + r() * 0.2), y: -H * (0.15 + r() * 0.2) };
    const ms = 3600;
    c.play('fly', ms - 200);
    createTimeline({ defaults: { ease: 'inOutSine' } })
      .add(el, { x: p1.x * 0.4, y: p1.y, rotate: -8, duration: ms * 0.3, ease: 'outQuad' })
      .add(el, { x: p2.x, y: p2.y, rotate: 10, duration: ms * 0.3 })
      .add(el, { x: p1.x, y: p1.y * 0.5, rotate: -6, duration: ms * 0.2 })
      .add(el, { x: 0, y: 0, rotate: 0, duration: ms * 0.25, ease: 'inOutCubic' })
      .then(() => { flying.current = false; el.style.transform = ''; if (then) setTimeout(() => ctl.current?.play(then), 500); });
  };
  const reactTo = (kind) => {
    const k = REACT[kind] || 'bounce';
    if (!use3d) { setIdle(k === 'party' ? 'idle-jump' : 'idle-wave'); setTimeout(() => setIdle(''), 1700); return; }
    setAsleep(false); activity.current = Date.now();
    if (k === 'flyin') fly('point'); else ctl.current?.play(k);
  };
  const voice = () => ding('brio'); // la voix de Brio suit son propre interrupteur (setBrioVoice)
  /** Il parle de lui-même : seulement dans le budget du jour (Normal : 3 fois). */
  const talk = () => { if (!mayTalk(me.id, confRef.current)) return false; spendTalk(me.id); voice(); return true; };
  // Les numéros de Brio (boire de l'eau et griller un circuit, partir en vacances, se recharger…) : jamais deux fois de suite le même.
  const [gag, setGag] = useState('');
  const bag = useRef(makeBag());
  const gagTimer = useRef();
  const [gagLine, setGagLine] = useState('');
  const playGag = (g, ms) => {
    clearTimeout(gagTimer.current);
    // En 3D, le numéro est entièrement en volume : pas de dessin par-dessus. Il ne commente que s'il lui reste des paroles (niveau Animé).
    if (use3d) { ctl.current?.play(g); const line = gagText(g); if (line && confRef.current.level === 'anime' && mayTalk(me.id, confRef.current)) { spendTalk(me.id); setGag(g); setGagLine(line); gagTimer.current = setTimeout(() => setGag(''), ms || gagMs(g)); } return; }
    setGag(g); setGagLine(gagText(g)); ctl.current?.play(g); gagTimer.current = setTimeout(() => setGag(''), ms || gagMs(g));
  };
  // v2.4 : une partie d'échecs proposée de temps en temps (mat en un coup).
  const [chess, setChess] = useState(null); // null | { ask: true } | { puzzle }
  // v2.4 : il lévite avec une loupe pendant une recherche.
  useEffect(() => {
    const on = () => { activity.current = Date.now(); setAsleep(false); ctl.current?.hold('search'); };
    const off = () => ctl.current?.release('search');
    window.addEventListener('factorama:recherche-on', on); window.addEventListener('factorama:recherche-off', off);
    return () => { window.removeEventListener('factorama:recherche-on', on); window.removeEventListener('factorama:recherche-off', off); };
  }, []);
  const [outfit, setOutfit] = useState(() => outfitFor(me, conf, delivered));
  useEffect(() => { setOutfit(outfitFor(me, conf, delivered)); const t = setInterval(() => setOutfit(outfitFor(me, confRef.current, delivered)), 10 * 60e3); return () => clearInterval(t); }, [me, conf.acc, delivered]); // eslint-disable-line react-hooks/exhaustive-deps
  // Les conseils de Brio (bon appétit, pause, verre d'eau…) arrivent par un événement.
  useEffect(() => {
    const on = (e) => {
      const { text, mood: m, gag: g } = e.detail || {};
      setAsleep(false); activity.current = Date.now();
      setMood(MOODS.includes(m) ? m : 'accueil'); setSay(text); setOpen(true); setPlay((p) => p + 1);
      const map = { eat: 'eat', stretch: 'stretch', shiver: 'shiver', yawn: 'yawn', drink: 'drink', dance: 'dance' };
      if (g) playGag(map[g] || g, 5200);
      talk();
      clearTimeout(on.t); on.t = setTimeout(() => { setMood('neutre'); setOpen(false); setSay(null); }, 9000);
    };
    window.addEventListener('factorama:brio', on);
    return () => window.removeEventListener('factorama:brio', on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const unread = data.notifications.filter((n) => !n.read).length;
  // v2.4 : un brief urgent non lu ? Brio panique, gyrophare allumé (et recommence tant que ce n'est pas lu).
  const urgent = data.notifications.find((n) => !n.read && ['new_brief', 'dispatch', 'loop', 'task_new'].includes(n.kind) && data.briefs.find((b) => b.id === n.brief_id)?.priority === 'urgente');
  useEffect(() => {
    if (!urgent) return undefined;
    const go = () => { setAsleep(false); ctl.current?.play('panic'); };
    const t0 = setTimeout(go, 600); const iv = setInterval(go, 60000);
    return () => { clearTimeout(t0); clearInterval(iv); };
  }, [urgent?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = useMemo(() => unreadCounts(data, me), [data, me]);
  const chatUnread = totalUnread(counts);
  const alert = unread + chatUnread > 0;
  // Quand quelque chose arrive, Brio montre une petite alerte en bas (3 au plus) au lieu d'ouvrir sa grande bulle.
  const [news, setNews] = useState(false);
  const total = unread + chatUnread;
  const { all: newsAll } = useNews(counts);
  const [toasts, setToasts] = useState([]);
  const known = useRef(null);
  const hover = useRef(false);
  const dismiss = (key) => setToasts((l) => l.filter((t) => t.key !== key));
  useEffect(() => {
    const keys = new Set(newsAll.map((x) => x.key));
    if (known.current === null) {
      // À la connexion : une seule alerte qui résume, si besoin.
      if (newsAll.length) setToasts([{ key: 'hello', icon: 'bell', title: `${newsAll.length} nouveauté${newsAll.length > 1 ? 's' : ''} depuis votre dernière visite`, text: 'Cliquez ici ou sur Brio pour les voir.', go: () => setNews(true) }]);
    } else if (!screen) {
      const fresh = newsAll.filter((x) => !known.current.has(x.key) && !(x.chat && view === 'chat'));
      if (fresh.length) { setToasts((l) => [...fresh.slice(0, 3), ...l.filter((t) => !fresh.some((f) => f.id === t.id))].slice(0, 3)); reactTo(fresh[0].kind); }
    }
    known.current = keys;
    if (!total) { setNews(false); setToasts((l) => l.filter((t) => t.key !== 'hello')); }
  }, [newsAll.map((x) => x.key).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!toasts.length) return undefined;
    const t = setTimeout(() => { if (!hover.current) setToasts((l) => l.slice(0, -1)); }, 6500);
    return () => clearTimeout(t);
  }, [toasts]);
  useEffect(() => {
    if (!news) return undefined;
    const t = setInterval(() => { if (!hover.current) setNews(false); }, 15000);
    return () => clearInterval(t);
  }, [news]);

  // Petit bonjour à l'arrivée (une fois par jour, avec son caractère et l'humeur de la journée).
  useEffect(() => {
    const t = setTimeout(() => setMood('neutre'), 4000);
    const key = `fz_brio_bonjour_${me.id}_${new Date().toISOString().slice(0, 10)}`;
    let said = false; try { said = !!localStorage.getItem(key); } catch { /* rien */ }
    const t2 = setTimeout(() => {
      if (said || confRef.current.level === 'discret') return;
      try { localStorage.setItem(key, '1'); } catch { /* rien */ }
      const c = confRef.current; const dm = dayMood();
      if (!talk()) return;
      setSay(`${CHARS[c.char].hello(nickOf(c, me.full_name))}${dm ? ` ${dm.line}` : ''}`); setMood('accueil'); setOpen(true); setPlay((p) => p + 1);
      if (dm) setTimeout(() => ctl.current?.play(dm.gesture), 1800);
      setTimeout(() => { setOpen(false); setSay(null); setMood('neutre'); }, 8000);
    }, 2500);
    return () => { clearTimeout(t); clearTimeout(t2); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
  useEffect(() => { if (idle) ctl.current?.play(idle); }, [idle]);
  useEffect(() => { const on = (e) => reactTo(e.detail?.kind); window.addEventListener('factorama:brio-react', on); return () => window.removeEventListener('factorama:brio-react', on); });

  // Vie de Brio (v2.5) : il respire et cligne des yeux ; un petit geste seulement de temps en temps, selon son niveau,
  // jamais pendant qu'on tape ou qu'on dessine (« Ne pas déranger »), et une sieste si personne ne bouge.
  useEffect(() => {
    const wake = () => { activity.current = Date.now(); setAsleep((a) => { if (a) { setMood('accueil'); setPlay((p) => p + 1); setTimeout(() => setMood('neutre'), 2500); } return false; }); };
    const evs = ['mousemove', 'keydown', 'pointerdown', 'scroll'];
    evs.forEach((e) => window.addEventListener(e, wake, { passive: true }));
    let t;
    const schedule = (ms) => { clearTimeout(t); t = setTimeout(tick, ms); };
    function tick() {
      const c = confRef.current;
      if (Date.now() - activity.current > 3 * 60e3) { setAsleep(true); schedule(60e3); return; }
      const gap = nextGap(c);
      if (gap == null) { schedule(60e3); return; } // Discret : aucun geste spontané
      const free = !document.hidden && !document.querySelector('.mascot-bubble') && !flying.current && !ctl.current?.busy;
      if (!free || working(c)) { schedule(30e3); return; } // il attend une pause
      const g = pickIdle(c);
      if (!use3dRef.current) { setIdle(IDLE[Math.floor(Math.random() * IDLE.length)]); setTimeout(() => setIdle(''), 1700); }
      else if (g === 'fly') fly();
      else if (g === 'chess') { setChess({ ask: true }); ctl.current?.play('think'); }
      else if (!c.gags && !['walk', 'look', 'wave', 'stretch'].includes(g)) ctl.current?.play('look');
      else playGag(g);
      schedule(gap);
    }
    schedule(Math.min(60e3, nextGap(confRef.current) ?? 60e3));
    return () => { clearTimeout(t); evs.forEach((e) => window.removeEventListener(e, wake)); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Une notification arrive : la tête grossit et Brio fait coucou (toutes les 20 s tant que c'est non lu).
  // v2.5 : il rappelle les nouveautés toutes les 3 minutes (pas pendant qu'on travaille), au lieu de toutes les 20 secondes.
  useEffect(() => {
    if (!alert) return undefined;
    setIdle('idle-wave');
    const off = setTimeout(() => setIdle(''), 1700);
    const iv = setInterval(() => { if (working(confRef.current)) return; setIdle('idle-wave'); setTimeout(() => setIdle(''), 1700); }, 180000);
    return () => { clearTimeout(off); clearInterval(iv); };
  }, [alert, unread, chatUnread]);

  const click = () => {
    // Ses manies : le geste sur lequel on clique le plus devient son tic.
    const g = ctl.current?.gesture; if (g && !['wave', 'bounce', 'surprise', 'point', 'message'].includes(g)) saveMem(noteTic(confRef.current.mem, g));
    voice();
    if (alert && !open) { setToasts([]); setNews((x) => !x); return; }
    setOpen((o) => !o); setSay(null); setMood((m) => (m === 'accueil' ? 'neutre' : 'accueil')); setPlay((p) => p + 1);
  };

  const shownMood = asleep ? 'attente' : alert && !say ? 'notification' : mood;
  return (
    <>
      <div ref={root} className={`mascot ${shift ? 'shift' : ''} ${view === 'chat' ? 'lift' : ''} ${alert ? 'alert' : ''}`} onMouseEnter={() => { hover.current = true; }} onMouseLeave={() => { hover.current = false; }}>
        {news && alert && !open && <NewsBubble counts={counts} onClose={() => setNews(false)} />}
        {!news && !open && <BrioToasts toasts={toasts} dismiss={dismiss} />}
        {open && (
          <div className={`mascot-bubble brio-says ${mood === 'erreur' ? 'err' : ''}`} role="status">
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
        {asleep && !open && !use3d && <span className="zzz" aria-hidden="true"><i>z</i><i>z</i><i>Z</i></span>}
        {gag && !open && !asleep && gagLine && <span className="gag-say" aria-hidden="true">{gagLine}</span>}
        {chess && !open && (
          <div className="mascot-bubble brio-says chess-bubble" role="dialog" aria-label="Échecs avec Brio">
            {chess.ask ? (<>
              <p>Un petit coup d’échecs ? Mat en un coup, promis c’est rapide.</p>
              <span className="row" style={{ gap: 6 }}>
                <button type="button" className="cp-btn dark" onClick={() => { setChess({ puzzle: randomPuzzle() }); ctl.current?.play('think'); }}>Allez !</button>
                <button type="button" className="cp-btn" onClick={() => setChess(null)}>Pas maintenant</button>
              </span>
            </>) : (
              <BrioChess puzzle={chess.puzzle} onWin={() => { ctl.current?.play('party'); saveMem(noteWin(confRef.current.mem, 'chess')); }} onMiss={() => ctl.current?.play('shake')} onClose={() => setChess(null)} />
            )}
          </div>
        )}
        <button
          type="button"
          className={`mascot-btn ${use3d ? 'b3d' : ''} ${gag ? '' : idle} ${asleep ? 'asleep' : ''} ${gag && !use3d ? `gag gag-${gag}` : ''}`}
          onClick={click}
          onContextMenu={(e) => { e.preventDefault(); voice(); setOpen(false); setNews(false); setScreen(true); }}
          aria-expanded={open || news}
          title={alert ? `${unread + chatUnread} nouveauté${unread + chatUnread > 1 ? 's' : ''} : cliquez pour les voir` : `${NAME} : clic pour une astuce, clic droit pour son grand écran`}
        >
          <span className="brio-body">
            {use3d
              ? <BrioLive3D ctlRef={ctl} mood={shownMood} pulse={play2} outfit={outfit} skin={conf.skin} asleep={asleep} onFail={() => setFail3d(true)} />
              : <BrioLive key={`${shownMood}-${play2}`} className="brio-img enter" mood={shownMood} outfit={outfit} gag={asleep ? '' : gag} alt={`${NAME}, ${shownMood.replace('-', ' ')}`} />}
            {use3d && <span className="brio-img brio3d-box" role="img" aria-label={`${NAME}, ${shownMood.replace('-', ' ')}`} />}
            {!use3d && <BrioOverlay gag={asleep ? '' : gag} outfit={outfit} />}
          </span>
          {alert && <span className="brio-count" aria-label={`${unread + chatUnread} nouveautés`}><Icon name={chatUnread && !unread ? 'chat' : 'bell'} size={13} />{unread + chatUnread > 99 ? '99+' : unread + chatUnread}</span>}
        </button>
      </div>
      {screen && <BrioScreen onClose={() => setScreen(false)} tips={Object.values(TIPS).flat()} unread={unread} chatUnread={chatUnread} />}
    </>
  );
}
