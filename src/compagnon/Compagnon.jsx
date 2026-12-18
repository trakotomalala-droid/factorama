/*
 * Brio sur le bureau : la page affichée par l'application « Brio » (dossier bureau/).
 * Une fenêtre transparente, toujours au premier plan, en bas à gauche de l'écran :
 * Brio y vit, annonce les nouvelles notifications dans une bulle, et un clic ouvre FACTORAMA au bon endroit.
 * Hors de l'application (dans un navigateur, adresse /?compagnon), la page marche aussi, pour essayer.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { ding } from '../lib/browser.js';
import { Icon } from '../components/ui.jsx';
import { ICON } from '../components/Notifications.jsx';
import { BrioLive3D, setBrio3D, useBrio3D } from '../components/Brio3D.jsx';

/** Le pont vers l'application de bureau (preload de bureau/). Absent dans un navigateur. */
const bureau = typeof window !== 'undefined' ? window.brioBureau : null;

/** L'animation de Brio selon le type de notification (les mêmes que dans l'application). */
const REACT = {
  task_done: 'party', validated: 'party', finished: 'party', task_delivered: 'party', delivered: 'party', dispatch_ok: 'party',
  task_new: 'point', new_brief: 'fly', dispatch: 'fly', task: 'point', loop: 'point',
  dm: 'message', mention: 'message', message: 'message', post: 'point', oral: 'point', oral_ack: 'message', pong: 'jump',
  modif: 'surprise', retouche: 'surprise', updated: 'surprise', badge: 'dance', birthday: 'dance', santa: 'dance', overtime: 'yawn',
};
/** Ces notifications restent affichées jusqu'à ce qu'on les lise : on ne doit pas les rater. */
const STICKY = new Set(['new_brief', 'dispatch', 'oral', 'retouche', 'modif', 'pong']);
const URGENT = new Set(['new_brief', 'dispatch', 'oral']);
const IDLE = ['wave', 'look', 'wiggle', 'jump', 'look', 'coffee', 'read', 'spin', 'peek'];
const first = (n) => (n || '').split(' ')[0];
const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'à l’instant';
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  return h < 24 ? `il y a ${h} h` : `il y a ${Math.round(h / 24)} j`;
};

export default function Compagnon() {
  const [state, setState] = useState('loading'); // loading | login | offline | ok
  const [notifs, setNotifs] = useState([]);
  const [toasts, setToasts] = useState([]); // notifications qui viennent d'arriver
  const [panel, setPanel] = useState(false); // la liste complète (clic sur Brio)
  const [say, setSay] = useState(null); // une phrase de Brio
  const [mood, setMood] = useState('accueil');
  const [pulse, setPulse] = useState(0);
  const [fail3d, setFail3d] = useState(false);
  const [night, setNight] = useState(false);
  const on3d = useBrio3D() && !fail3d;
  const ctl = useRef(null);
  const seen = useRef(null); // ids déjà connus (null = premier chargement)
  const sayTimer = useRef();
  const stateRef = useRef('loading');

  const speak = useCallback((text, ms = 6000) => {
    clearTimeout(sayTimer.current); setSay(text);
    if (ms) sayTimer.current = setTimeout(() => setSay(null), ms);
  }, []);
  const gesture = useCallback((g) => { if (ctl.current) ctl.current.play(g); else setPulse((p) => p + 1); }, []);

  /* ---------- Les données : juste les notifications non lues ---------- */
  const load = useCallback(async () => {
    try {
      const r = await api.compagnon();
      setBrio3D(r.me.brio3d !== false);
      setNotifs(r.notifications);
      if (stateRef.current !== 'ok') { gesture('wave'); speak(`Bonjour ${first(r.me.full_name)} ! Je reste là, dans mon coin. Je vous préviens dès qu’il se passe quelque chose.`, 7000); }
      stateRef.current = 'ok'; setState('ok');
      const ids = new Set(r.notifications.map((n) => n.id));
      if (seen.current) {
        const fresh = r.notifications.filter((n) => !seen.current.has(n.id)).reverse();
        if (fresh.length) {
          setToasts((t) => [...fresh.map((n) => ({ ...n, until: STICKY.has(n.kind) ? 0 : Date.now() + 12000 })), ...t].slice(0, 3));
          const top = fresh[fresh.length - 1];
          gesture(REACT[top.kind] || 'bounce');
          if (r.me.sounds) ding(fresh.some((n) => URGENT.has(n.kind)) ? 'urgent' : 'soft');
          setSay(null); setPanel(false);
          bureau?.signal?.(fresh.length);
        }
        // Une notification lue ailleurs (dans FACTORAMA) disparaît aussi des bulles.
        setToasts((t) => t.filter((x) => ids.has(x.id)));
      }
      seen.current = ids;
    } catch (e) {
      stateRef.current = e.status === 401 ? 'login' : 'offline';
      if (e.status === 401) { setState('login'); seen.current = null; setNotifs([]); setToasts([]); }
      else setState('offline');
    }
  }, [gesture, speak]);

  useEffect(() => {
    load();
    let es; let closed = false; let t;
    const open = () => {
      if (closed) return;
      es = new EventSource('/api/events');
      es.onmessage = () => { clearTimeout(t); t = setTimeout(load, 400); };
      es.onerror = () => { es.close(); setTimeout(() => { if (!closed) { load(); open(); } }, 5000); };
    };
    open();
    const poll = setInterval(load, 60000);
    return () => { closed = true; es?.close(); clearInterval(poll); clearTimeout(t); };
  }, [load]);

  // Pas connecté ou serveur introuvable : Brio réessaie tout seul.
  useEffect(() => {
    if (state === 'login') { setMood('attente'); speak('Connectez-vous à FACTORAMA pour que je vous prévienne des nouveaux briefs.', 0); }
    if (state === 'offline') { setMood('erreur'); setPulse((p) => p + 1); speak('Je ne trouve pas le serveur FACTORAMA. Je réessaie toutes les 10 secondes.', 0); }
    if (state === 'login' || state === 'offline') { const i = setInterval(load, state === 'login' ? 5000 : 10000); return () => clearInterval(i); }
    return undefined;
  }, [state, load, speak]);

  // Les bulles non importantes partent seules.
  useEffect(() => {
    if (!toasts.some((t) => t.until)) return undefined;
    const i = setInterval(() => setToasts((ts) => ts.filter((t) => !t.until || t.until > Date.now())), 1000);
    return () => clearInterval(i);
  }, [toasts]);

  // Humeur : un brief oral non lu le rend attentif, sinon il est content quand il a des nouvelles.
  useEffect(() => {
    if (state !== 'ok') return;
    setMood(notifs.some((n) => n.kind === 'oral') ? 'brief-oral' : notifs.length ? 'notification' : 'neutre');
  }, [notifs, state]);

  // La nuit (après 19 h 30 et avant 7 h), il dort. Le jour, un petit geste de temps en temps.
  useEffect(() => {
    const check = () => { const d = new Date(); const h = d.getHours() + d.getMinutes() / 60; setNight(h >= 19.5 || h < 7); };
    check();
    const i = setInterval(check, 60000);
    let t;
    const idle = () => {
      t = setTimeout(() => { if (!document.querySelector('.cp-bubble') && ctl.current && !ctl.current.busy) ctl.current.play(IDLE[Math.floor(Math.random() * IDLE.length)]); idle(); }, 35000 + Math.random() * 45000);
    };
    idle();
    return () => { clearInterval(i); clearTimeout(t); };
  }, []);

  /* ---------- Les actions ---------- */
  const openApp = (hash = '') => {
    if (bureau) bureau.ouvrir(hash);
    else window.open(`/${hash}`, 'factorama');
  };
  const openNotif = (n) => {
    setToasts((t) => t.filter((x) => x.id !== n.id)); setPanel(false);
    setNotifs((l) => l.filter((x) => x.id !== n.id));
    openApp(`#notif=${n.id}`);
  };
  const dismiss = (n) => {
    setToasts((t) => t.filter((x) => x.id !== n.id));
    if (n.kind === 'oral') return; // un brief oral reste dans la liste tant qu'on ne l'a pas ouvert
  };
  const markAll = () => { api.markAllNotifsRead().then(load).catch(() => {}); setPanel(false); setToasts([]); gesture('jump'); speak('Tout est lu. Bon travail !', 3500); };
  const clickBrio = () => {
    if (state === 'login') { openApp(''); return; }
    if (state === 'offline') { load(); return; }
    setSay(null);
    setPanel((p) => !p);
    ctl.current?.poke?.();
  };

  /* ---------- Glisser Brio à la souris (l'application déplace la fenêtre) ---------- */
  const drag = useRef(null);
  const down = (e) => {
    if (e.button === 2) return;
    drag.current = { x: e.screenX, y: e.screenY, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e) => {
    const d = drag.current; if (!d) return;
    const dx = e.screenX - d.x; const dy = e.screenY - d.y;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    d.moved = true; d.x = e.screenX; d.y = e.screenY;
    bureau?.deplacer(dx, dy);
  };
  const up = () => {
    const d = drag.current; drag.current = null;
    if (!d) return;
    if (d.moved) { bureau?.finDeplacement(); ctl.current?.play('dizzy'); } else clickBrio();
  };
  const context = (e) => { e.preventDefault(); bureau?.menu(); };

  /* ---------- Les clics traversent la fenêtre, sauf sur Brio et ses bulles ---------- */
  useEffect(() => {
    if (!bureau) return undefined;
    let inside = null;
    const onMove = (e) => {
      if (drag.current) return;
      const hit = !!e.target.closest?.('[data-hit]');
      if (hit !== inside) { inside = hit; bureau.interactif(hit); }
    };
    const onLeave = () => { if (!drag.current && inside) { inside = false; bureau.interactif(false); } };
    window.addEventListener('mousemove', onMove);
    document.addEventListener('mouseleave', onLeave);
    return () => { window.removeEventListener('mousemove', onMove); document.removeEventListener('mouseleave', onLeave); };
  }, []);

  const count = notifs.length;
  const showToasts = !panel && toasts.length > 0;
  const asleep = night && state === 'ok' && !count && !toasts.length && !panel;

  return (
    <div className="cp-root">
      <div className="cp-bubbles">
        {panel && (
          <div className="cp-bubble cp-panel" data-hit role="dialog" aria-label="Mes notifications">
            <div className="cp-head">
              <b>{count ? `${count} notification${count > 1 ? 's' : ''} non lue${count > 1 ? 's' : ''}` : 'Rien de neuf pour l’instant'}</b>
              <button type="button" className="cp-x" aria-label="Fermer" onClick={() => setPanel(false)}><Icon name="x" size={13} /></button>
            </div>
            {count > 0 && (
              <ul className="cp-list">
                {notifs.slice(0, 6).map((n) => (
                  <li key={n.id}>
                    <button type="button" className={`cp-item ${URGENT.has(n.kind) ? 'hot' : ''}`} onClick={() => openNotif(n)}>
                      <span className="cp-ico"><Icon name={ICON[n.kind] || 'bell'} size={14} /></span>
                      <span className="cp-txt"><span>{n.body}</span><time>{ago(n.created_at)}</time></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="cp-actions">
              <button type="button" className="cp-btn dark" onClick={() => { setPanel(false); openApp(count > 6 ? '#ouvrir=notifs' : ''); }}>{count > 6 ? `Tout voir (${count})` : 'Ouvrir FACTORAMA'}</button>
              {count > 0 && <button type="button" className="cp-btn" onClick={markAll}>Tout marquer lu</button>}
            </div>
          </div>
        )}
        {showToasts && toasts.map((n) => (
          <div key={n.id} className={`cp-bubble cp-toast ${URGENT.has(n.kind) ? 'hot' : ''}`} data-hit>
            <button type="button" className="cp-item" onClick={() => openNotif(n)}>
              <span className="cp-ico"><Icon name={ICON[n.kind] || 'bell'} size={15} /></span>
              <span className="cp-txt"><span>{n.body}</span><time>Cliquez pour ouvrir</time></span>
            </button>
            <button type="button" className="cp-x" aria-label="Masquer" onClick={() => dismiss(n)}><Icon name="x" size={12} /></button>
          </div>
        ))}
        {!panel && !showToasts && say && (
          <div className="cp-bubble cp-say" data-hit onClick={() => (state === 'login' ? openApp('') : setSay(null))}>
            <span>{say}</span>
            {state === 'login' && <button type="button" className="cp-btn dark" onClick={() => openApp('')}>Se connecter</button>}
            {state === 'offline' && bureau && <button type="button" className="cp-btn" onClick={(e) => { e.stopPropagation(); bureau.reglages(); }}>Changer l’adresse du serveur</button>}
          </div>
        )}
      </div>

      <div className="cp-brio">
        {on3d
          ? <BrioLive3D className="cp-live" mood={mood} pulse={pulse} asleep={asleep} ctlRef={ctl} calm onFail={() => setFail3d(true)} />
          : <img key={`${mood}-${pulse}`} className="cp-still" src={`./brio/brio-${asleep ? 'attente' : mood}.svg`} alt="" />}
        <div
          className="cp-hit" data-hit role="button" tabIndex={0}
          aria-label={count ? `Brio : ${count} notification(s) non lue(s)` : 'Brio'}
          title={bureau ? 'Clic : mes notifications · Glisser : me déplacer · Clic droit : menu' : 'Mes notifications'}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onContextMenu={context}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') clickBrio(); }}
        />
        {count > 0 && <span className="cp-badge" aria-hidden="true">{count > 9 ? '9+' : count}</span>}
      </div>
    </div>
  );
}
