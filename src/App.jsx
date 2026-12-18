import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, setUnauthorizedHandler } from './lib/api.js';
import { ding } from './lib/browser.js';
import Login, { Setup, ForcePassword } from './views/Login.jsx';
import Sidebar from './components/Sidebar.jsx';
import Mascot from './components/Mascot.jsx';
import BriefDrawer from './components/BriefDrawer.jsx';
import CardView from './components/CardView.jsx';
import BrioLife from './components/BrioLife.jsx';
import Trafic from './views/Trafic.jsx';
import Notifications, { openNotif } from './components/Notifications.jsx';
import { Confetti, Skeleton } from './components/ui.jsx';
import CommandPalette from './components/CommandPalette.jsx';
import Tour from './components/Tour.jsx';
import { FloatingTimer } from './components/Sidebar.jsx';
import ComDashboard from './views/ComDashboard.jsx';
import NewBrief from './views/NewBrief.jsx';
import Une from './views/Une.jsx';
import { BirthdayParty } from './components/Social.jsx';
import PongHub, { play } from './components/Pong.jsx';
import Clients from './views/Clients.jsx';
import CreaBoard from './views/CreaBoard.jsx';
import Folders from './views/Folders.jsx';
import Chat from './views/Chat.jsx';
import TimeView from './views/Time.jsx';
import Team from './views/Team.jsx';
import Profile from './views/Profile.jsx';
import Pilotage from './views/Pilotage.jsx';
import AllBriefs from './views/AllBriefs.jsx';
import MonthlyReport from './views/MonthlyReport.jsx';
import { BrioStill, setBrio3D } from './components/Brio3D.jsx';
import { setBrioVoice } from './lib/brioSound.js';
import Studio from './views/Studio.jsx';
import Accounts from './views/Accounts.jsx';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const EMPTY = { users: [], clients: [], briefs: [], messages: [], reads: {}, notifications: [], time: [], leaves: [], templates: [], gifs: [], activity: [], settings: {}, posts: [], badges: [], santa: null };

/** Les pages de chaque rôle, dans l'ordre du menu. */
/*
 * Le menu : [vue, libellé, picto, couleur, groupe]. « À la une » d'abord : c'est la première page vue.
 * Une couleur par rubrique, la même partout (menu, titres de page, raccourcis de Brio).
 */
export const NAV = {
  commercial: [['home', 'À la une', 'spark', 'coral', ''], ['new', 'Nouveau brief', 'plus', 'ink', 'cta'], ['dash', 'Mes briefs', 'list', 'blue', 'Mon travail'], ['clients', 'Clients', 'users', 'amber', 'Mon travail'], ['time', 'Mon temps', 'clock', 'violet', 'Mon travail'], ['chat', 'Messages', 'chat', 'green', 'L’équipe'], ['team', 'Équipe et congés', 'team', 'teal', 'L’équipe']],
  crea: [['home', 'À la une', 'spark', 'coral', ''], ['board', 'Mon tableau', 'board', 'blue', 'Mon travail'], ['folders', 'Mes dossiers projet', 'folder', 'amber', 'Mon travail'], ['time', 'Mon temps', 'clock', 'violet', 'Mon travail'], ['chat', 'Messages', 'chat', 'green', 'L’équipe'], ['team', 'Équipe et congés', 'team', 'teal', 'L’équipe']],
  trafic: [['home', 'À la une', 'spark', 'coral', ''], ['trafic', 'Le trafic', 'compass', 'violet', 'Mon travail'], ['briefs', 'Tous les briefs', 'list', 'indigo', 'Mon travail'], ['time', 'Temps de l’équipe', 'clock', 'blue', 'Mon travail'], ['chat', 'Messages', 'chat', 'green', 'L’équipe'], ['team', 'Équipe et congés', 'team', 'teal', 'L’équipe']],
  admin: [['home', 'À la une', 'spark', 'coral', ''], ['new', 'Nouveau brief', 'plus', 'ink', 'cta'], ['pilotage', 'Pilotage', 'gauge', 'blue', 'Le studio'], ['trafic', 'Le trafic', 'compass', 'violet', 'Le studio'], ['briefs', 'Tous les briefs', 'list', 'indigo', 'Le studio'], ['clients', 'Clients', 'users', 'amber', 'Le studio'], ['time', 'Temps de l’équipe', 'clock', 'violet', 'Le studio'], ['report', 'Rapport mensuel', 'chart', 'rose', 'Le studio'], ['chat', 'Messages', 'chat', 'green', 'L’équipe'], ['team', 'Équipe et congés', 'team', 'teal', 'L’équipe'], ['contenu', 'Studio de contenu', 'megaphone', 'rose', 'Direction'], ['accounts', 'Comptes et réglages', 'key', 'slate', 'Direction']],
};


export default function App() {
  const [phase, setPhase] = useState('loading'); // loading | setup | login | password | app | offline
  const [data, setData] = useState(EMPTY);
  const [view, setView] = useState(null);
  const [seed, setSeed] = useState(null);
  const [navTick, setNavTick] = useState(0);
  const [openId, setOpenId] = useState(null);
  const [cardId, setCardId] = useState(null);
  const [showNotifs, setShowNotifs] = useState(false);
  const [toast, setToast] = useState(null);
  const [event, setEvent] = useState(null);
  const [confetti, setConfetti] = useState(0);
  const [offline, setOffline] = useState(false);
  const [tour, setTour] = useState(false);
  const toastTimer = useRef();
  const me = data.me;
  const prefs = me?.prefs || {};

  const reload = useCallback(async () => {
    try {
      const d = await api.bootstrap();
      setData(d); setOffline(false);
      setPhase(d.me.must_change_password ? 'password' : 'app');
      return d;
    } catch (e) {
      if (e.status === 401) { setPhase('login'); setData(EMPTY); }
      else setOffline(true);
      return null;
    }
  }, []);

  // Démarrage : premier lancement (création du compte du DC) ou connexion.
  useEffect(() => {
    setUnauthorizedHandler(() => { setPhase('login'); setData(EMPTY); });
    api.setupStatus()
      .then((s) => (s.needsSetup ? setPhase('setup') : reload()))
      .catch(() => setPhase('offline'));
  }, [reload]);

  // Temps réel : on recharge dès que le serveur signale un changement (regroupé).
  const timer = useRef();
  useEffect(() => {
    if (phase !== 'app') return undefined;
    return api.subscribe(() => { clearTimeout(timer.current); timer.current = setTimeout(reload, 150); });
  }, [phase, reload]);

  useEffect(() => {
    if (!me) return;
    setView((v) => v || prefs.home || NAV[me.role][0][0]);
  }, [me]); // eslint-disable-line react-hooks/exhaustive-deps

  // La visite guidée de la v2.0 : une seule fois par personne, au premier passage.
  useEffect(() => {
    if (phase !== 'app' || !me || prefs.tour_v20) return undefined;
    // On attend que la fête d'anniversaire éventuelle soit fermée avant de commencer.
    let t;
    const tryStart = () => { if (document.querySelector('.party')) t = setTimeout(tryStart, 1500); else setTour(true); };
    t = setTimeout(tryStart, 1200);
    return () => clearTimeout(t);
  }, [phase, me?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const endTour = useCallback(() => {
    setTour(false);
    if (!data.me?.prefs?.tour_v20) api.updateMe({ prefs: { tour_v19: true, tour_v20: true } }).then(reload).catch(() => {});
  }, [data.me, reload]);

  // Thème et densité choisis dans « Mon espace ».
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme === 'sombre' ? 'dark' : 'light';
    document.body.classList.toggle('compact', !!prefs.compact);
  }, [prefs.theme, prefs.compact]);
  useEffect(() => {
    const r = document.documentElement;
    const acc = /^#[0-9a-f]{6}$/i.test(prefs.accent || '') ? prefs.accent : '';
    if (acc && acc.toUpperCase() !== '#E9473F') { r.dataset.accent = '1'; r.style.setProperty('--acc', acc); } else { delete r.dataset.accent; r.style.removeProperty('--acc'); }
    r.dataset.logo = prefs.logo === 'blanc' ? 'blanc' : 'rouge';
  }, [prefs.accent, prefs.logo]);
  useEffect(() => { setBrio3D(prefs.brio3d !== false); }, [prefs.brio3d]);
  useEffect(() => { setBrioVoice(prefs.sounds !== false, prefs.brio_voice !== false); }, [prefs.sounds, prefs.brio_voice]);

  // Nouvelle notification reçue : Brio réagit, petit son si activé.
  const seen = useRef(null);
  useEffect(() => {
    if (!data.me) { seen.current = null; return; }
    const unread = data.notifications.filter((n) => !n.read);
    if (seen.current) {
      const fresh = unread.filter((n) => !seen.current.has(n.id));
      if (fresh.length) {
        const n = fresh[0];
        const urgent = n.kind === 'oral';
        setEvent({ text: n.body, mood: urgent ? 'brief-oral' : n.kind === 'validated' ? 'succes' : 'notification', at: Date.now() });
        if (prefs.sounds !== false) ding(urgent ? 'urgent' : 'soft');
      }
    }
    seen.current = new Set(unread.map((n) => n.id));
  }, [data.notifications]); // eslint-disable-line react-hooks/exhaustive-deps

  const showToast = useCallback((text) => {
    clearTimeout(toastTimer.current);
    setToast(text);
    toastTimer.current = setTimeout(() => setToast(null), 3600);
  }, []);

  const people = useCallback((id) => data.users.find((p) => p.id === id), [data.users]);
  const clientName = useCallback((id) => data.clients.find((c) => c.id === id)?.name || 'Sans client', [data.clients]);

  const ctx = useMemo(() => ({
    me, data, people, clientName, reload, view, prefs,
    go: (v, s = null) => { setSeed(s); setView(v); setNavTick((n) => n + 1); setOpenId(null); setCardId(null); setShowNotifs(false); window.scrollTo({ top: 0 }); },
    /** Ouvre un projet : sa carte (v2.0), ou la fiche pour un brouillon. */
    open: (id) => {
      const b = data.briefs.find((x) => x.id === id);
      setShowNotifs(false);
      if (!b || b.status === 'brouillon') { setCardId(null); setOpenId(id); } else { setOpenId(null); setCardId(id); }
    },
    /** La fiche complète d'un projet (brief général, fichiers, timeline, rapport PDF). */
    openFiche: (id) => { setOpenId(id); setShowNotifs(false); },
    toast: showToast,
    celebrate: (text, mood = 'succes', party = false) => {
      setEvent({ text, mood, at: Date.now() });
      if (party && prefs.confetti !== false) { setConfetti(Date.now()); setTimeout(() => setConfetti(0), 2400); }
      if (party && prefs.sounds !== false) ding('party');
    },
    /** Lance une action serveur, recharge les données et gère les erreurs proprement. */
    run: async (fn, okText) => {
      try { const r = await fn(); await reload(); if (okText) showToast(okText); return r ?? true; }
      catch (e) { showToast('Oups : ' + e.message); setEvent({ text: e.message, mood: 'erreur', at: Date.now() }); return false; }
    },
    signOut: async () => { try { await api.logout(); } catch { /* déjà déconnecté */ } setData(EMPTY); setView(null); setOpenId(null); setPhase('login'); },
    toggleNotifs: () => setShowNotifs((s) => !s),
    startTour: () => { setOpenId(null); setCardId(null); setShowNotifs(false); setTour(true); },
    cardId,
  }), [me, data, people, clientName, reload, view, prefs, showToast, cardId]);

  // Brio sur le bureau : un clic sur une de ses notifications ouvre FACTORAMA avec « #notif=… » (ou « #ouvrir=vue »).
  const ctxRef = useRef(ctx); ctxRef.current = ctx;
  useEffect(() => {
    if (phase !== 'app') return undefined;
    const handle = () => {
      const m = window.location.hash.match(/^#(notif|ouvrir)=([\w:-]+)$/);
      if (!m) return;
      history.replaceState(null, '', window.location.pathname + window.location.search);
      const c = ctxRef.current;
      if (m[1] === 'ouvrir') {
        const v = m[2];
        if (v === 'notifs') setShowNotifs(true);
        else if (v === 'pong') play({ mode: 'solo' });
        else if (v.startsWith('chat:')) c.go('chat', { channel: v.slice(5) });
        else if (v.startsWith('brief:')) c.open(Number(v.slice(6)));
        else c.go(v);
        return;
      }
      const n = c.data.notifications.find((x) => x.id === m[2]);
      if (n) openNotif(n, c); else setShowNotifs(true);
    };
    handle();
    window.addEventListener('hashchange', handle);
    return () => window.removeEventListener('hashchange', handle);
  }, [phase, data.me?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (phase === 'loading') return (
    <div className="shell" aria-busy="true" aria-label="Chargement de FACTORAMA">
      <aside className="side skel-side"><Skeleton lines={7} /></aside>
      <main className="main"><div className="page"><div className="skel-title" /><div className="card card-pad"><Skeleton lines={5} /></div><div className="card card-pad"><Skeleton lines={4} /></div></div></main>
    </div>
  );
  if (phase === 'offline') return (
    <div className="login-wrap"><div className="glass login-card" style={{ maxWidth: 460 }}>
      <BrioStill mood="erreur" alt="" width="160" style={{ alignSelf: 'center' }} />
      <h2>Le serveur FACTORAMA ne répond pas</h2>
      <p className="muted">Vérifiez que l’ordinateur serveur du bureau est allumé et que FACTORAMA y est lancé, puis rechargez la page.</p>
      <button type="button" className="btn dark" onClick={() => window.location.reload()}>Réessayer</button>
    </div></div>
  );
  if (phase === 'setup') return <Setup onDone={reload} />;
  if (phase === 'login') return <Login onLogged={reload} />;
  if (phase === 'password') return <Ctx.Provider value={ctx}><ForcePassword onDone={reload} /></Ctx.Provider>;
  if (!me) return null;

  const pages = {
    dash: <ComDashboard />, new: <NewBrief seed={seed} tick={navTick} key={JSON.stringify(seed)} />, clients: <Clients />,
    board: <CreaBoard />, folders: <Folders />,
    chat: <Chat seed={seed} />, time: <TimeView seed={seed} />, team: <Team />, me: <Profile />,
    pilotage: <Pilotage />, trafic: <Trafic />, home: <Une />, briefs: <AllBriefs seed={seed} />, report: <MonthlyReport />, accounts: <Accounts />, contenu: <Studio seed={seed} key={JSON.stringify(seed)} />,
  };
  const allowed = [...NAV[me.role].map((x) => x[0]), 'me'];
  const current = allowed.includes(view) ? view : NAV[me.role][0][0];

  return (
    <Ctx.Provider value={ctx}>
      <div className="shell">
        <Sidebar view={current} />
        <main className="main" id="main">
          {offline && <div className="offline-bar" role="alert">Connexion au serveur perdue. Nouvelle tentative en cours…</div>}
          <div className="view-anim" key={current}>{pages[current]}</div>
        </main>
      </div>
      {showNotifs && <Notifications onClose={() => setShowNotifs(false)} />}
      {cardId && <CardView key={cardId} id={cardId} onClose={() => setCardId(null)} />}
      {openId && <BriefDrawer id={openId} onClose={() => setOpenId(null)} />}
      {prefs.brio !== false && <Mascot view={current} event={event} shift={!!openId} />}
      <BrioLife />
      {confetti > 0 && <Confetti key={confetti} />}
      <BirthdayParty key={me.id} />
      <PongHub />
      {openId && !cardId && <FloatingTimer />}
      <CommandPalette />
      {tour && <Tour onDone={endTour} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </Ctx.Provider>
  );
}
