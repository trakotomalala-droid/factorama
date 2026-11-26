import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './lib/api.js';
import { makeActions } from './lib/actions.js';
import Login from './views/Login.jsx';
import Sidebar from './components/Sidebar.jsx';
import Mascot from './components/Mascot.jsx';
import BriefDrawer from './components/BriefDrawer.jsx';
import Notifications from './components/Notifications.jsx';
import { Confetti } from './components/ui.jsx';
import ComDashboard from './views/ComDashboard.jsx';
import NewBrief from './views/NewBrief.jsx';
import Clients from './views/Clients.jsx';
import CreaBoard from './views/CreaBoard.jsx';
import Folders from './views/Folders.jsx';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const EMPTY = { profiles: [], clients: [], briefs: [], notifications: [] };

export default function App() {
  const [me, setMe] = useState(undefined); // undefined = chargement, null = déconnecté
  const [data, setData] = useState(EMPTY);
  const [view, setView] = useState(null);
  const [seed, setSeed] = useState(null); // pour reprendre un brouillon ou préremplir un client
  const [openId, setOpenId] = useState(null);
  const [showNotifs, setShowNotifs] = useState(false);
  const [toast, setToast] = useState(null);
  const [event, setEvent] = useState(null);
  const [confetti, setConfetti] = useState(0);
  const toastTimer = useRef();

  const loadMe = useCallback(async () => {
    const p = await api.getSessionProfile();
    setMe(p);
    if (p) setView((v) => v || (p.role === 'crea' ? 'board' : 'dash'));
    else setView(null);
  }, []);

  const reload = useCallback(async () => {
    if (!me) return;
    try { setData(await api.loadAll(me)); } catch (e) { showToast('Connexion perdue : ' + e.message); }
  }, [me]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadMe(); return api.onAuthChange(loadMe); }, [loadMe]);
  useEffect(() => { if (!me) return; reload(); return api.onChange(reload); }, [me, reload]);

  // Nouvelle notification reçue pendant qu'on est sur l'app : petit signal.
  const seen = useRef(null);
  useEffect(() => {
    const unread = data.notifications.filter((n) => !n.read);
    if (seen.current && unread.length) {
      const fresh = unread.filter((n) => !seen.current.has(n.id));
      if (fresh.length) {
        const n = fresh[0];
        setEvent({ text: n.body, mood: n.kind === 'oral' ? 'wow' : n.kind === 'retouche' ? 'reflechit' : 'contente', at: Date.now() });
      }
    }
    seen.current = new Set(unread.map((n) => n.id));
  }, [data.notifications]);

  function showToast(text) {
    clearTimeout(toastTimer.current);
    setToast(text);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const people = useCallback((id) => data.profiles.find((p) => p.id === id), [data.profiles]);
  const clientName = useCallback((id) => data.clients.find((c) => c.id === id)?.name || 'Client', [data.clients]);
  const actions = useMemo(() => (me ? makeActions({ me, people, clientName }) : null), [me, people, clientName]);

  const ctx = {
    me, data, people, clientName, actions, reload, view,
    go: (v, s = null) => { setSeed(s); setView(v); setOpenId(null); setShowNotifs(false); window.scrollTo({ top: 0 }); },
    open: (id) => { setOpenId(id); setShowNotifs(false); },
    toast: showToast,
    celebrate: (text, mood = 'contente', party = false) => { setEvent({ text, mood, at: Date.now() }); if (party) { setConfetti(Date.now()); setTimeout(() => setConfetti(0), 2200); } },
    /** Lance un geste métier, recharge les données et gère les erreurs proprement. */
    run: async (fn, okText) => {
      try { await fn(); await reload(); if (okText) showToast(okText); return true; }
      catch (e) { showToast('Oups : ' + e.message); return false; }
    },
    signOut: async () => { await api.signOut(); setData(EMPTY); setView(null); setOpenId(null); setMe(null); },
    toggleNotifs: () => setShowNotifs((s) => !s),
  };

  if (me === undefined) return <div className="login-wrap"><p className="muted">Chargement…</p></div>;
  if (!me) return <Ctx.Provider value={ctx}><Login onLogged={loadMe} /></Ctx.Provider>;

  const role = me.role === 'crea' ? 'crea' : 'com';
  const views = role === 'com'
    ? { dash: <ComDashboard />, new: <NewBrief seed={seed} key={JSON.stringify(seed)} />, clients: <Clients /> }
    : { board: <CreaBoard />, folders: <Folders /> };
  const current = views[view] ? view : Object.keys(views)[0];

  return (
    <Ctx.Provider value={ctx}>
      <div className="shell">
        <Sidebar view={current} />
        <main className="main">{views[current]}</main>
      </div>
      {showNotifs && <Notifications onClose={() => setShowNotifs(false)} />}
      {openId && <BriefDrawer id={openId} onClose={() => setOpenId(null)} />}
      <Mascot view={current} event={event} shift={!!openId} />
      {confetti > 0 && <Confetti key={confetti} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </Ctx.Provider>
  );
}
