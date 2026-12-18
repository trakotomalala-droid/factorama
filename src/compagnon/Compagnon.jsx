/*
 * Brio sur le bureau : la page affichée par l'application « Brio » (dossier bureau/).
 * Une fenêtre transparente, toujours au premier plan : Brio y vit comme dans FACTORAMA (mêmes gestes, mêmes numéros,
 * mêmes tenues), annonce les notifications et les messages dans des bulles, et un clic ouvre FACTORAMA au bon endroit.
 * Ses bulles se placent du côté où il y a de la place (l'application dit où Brio se trouve à l'écran).
 * Hors de l'application (dans un navigateur, adresse /?compagnon), la page marche aussi, pour essayer.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { animate } from 'animejs';
import { api } from '../lib/api.js';
import { setBrioVoice } from '../lib/brioSound.js';
import { ding } from '../lib/browser.js';
import { CHARS, brioConf, coffeeTime, dayMood, mayTalk, nextGap, nickOf, noteBreak, noteTic, noteWin, outfitFor, pickIdle, setSystemIdle, spendTalk, working } from '../lib/brioPerso.js';
import BrioSouvenirs from '../components/BrioSouvenirs.jsx';
import { Icon } from '../components/ui.jsx';
import { ICON } from '../components/Notifications.jsx';
import { BrioLive3D, setBrio3D, useBrio3D } from '../components/Brio3D.jsx';
import BrioOverlay, { gagMs, gagText, makeBag } from '../components/BrioGags.jsx';
import BrioChess, { randomPuzzle } from '../components/BrioChess.jsx';

/** Le pont vers l'application de bureau (preload de bureau/). Absent dans un navigateur. */
const bureau = typeof window !== 'undefined' ? window.brioBureau : null;

/** L'animation de Brio selon le type de notification (les mêmes que dans l'application). */
const REACT = {
  task_done: 'party', validated: 'party', finished: 'party', task_delivered: 'party', delivered: 'party', dispatch_ok: 'party',
  task_new: 'point', new_brief: 'fly', dispatch: 'fly', task: 'point', loop: 'point', chat: 'message',
  dm: 'message', mention: 'message', message: 'message', post: 'point', oral: 'point', oral_ack: 'message', pong: 'jump',
  modif: 'surprise', retouche: 'surprise', updated: 'surprise', badge: 'dance', birthday: 'dance', santa: 'dance', overtime: 'yawn',
};
/** Ces notifications restent affichées jusqu'à ce qu'on les lise : on ne doit pas les rater. */
const STICKY = new Set(['new_brief', 'dispatch', 'oral', 'retouche', 'modif', 'pong']);
const HOT = new Set(['new_brief', 'dispatch', 'oral']);
const LACHE = ['Hé ! Lâche-moi !', 'Wouaaah, doucement !', 'Je vais avoir le mal de mer…', 'Pose-moi, pose-moi !', 'Wiiiii !', 'Attention, je suis fragile !'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const first = (n) => (n || '').split(' ')[0];
const hm = (d = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'à l’instant';
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  return h < 24 ? `il y a ${h} h` : `il y a ${Math.round(h / 24)} j`;
};

/** Notifications et messages non lus, en une seule liste (comme les nouveautés de Brio dans FACTORAMA). */
function newsOf(d) {
  const notifs = d.notifications.map((n) => ({
    key: `n-${n.id}`, id: n.id, kind: n.kind, at: n.created_at, icon: ICON[n.kind] || 'bell', title: n.urgent ? `URGENT · ${n.body}` : n.body,
    hot: HOT.has(n.kind) || n.urgent, urgent: n.urgent, sticky: STICKY.has(n.kind) || n.urgent, open: `#notif=${n.id}`, notif: n,
  }));
  const chats = (d.chats || []).map((c) => ({
    key: `c-${c.channel}-${c.last?.id || c.count}`, id: `c-${c.channel}`, kind: 'chat', at: c.last?.created_at || '', icon: 'chat',
    title: `${c.count > 1 ? `${c.count} nouveaux messages` : 'Nouveau message'} · ${c.label}`, text: c.last ? `${first(c.last.author)} : ${c.last.body}` : '',
    open: `#ouvrir=chat:${c.channel}`,
  }));
  return [...notifs, ...chats].sort((a, b) => (a.at < b.at ? 1 : -1));
}

export default function Compagnon() {
  const [state, setState] = useState('loading'); // loading | login | offline | ok
  const [data, setData] = useState({ me: null, notifications: [], chats: [], total: 0, hours: null });
  const [toasts, setToasts] = useState([]); // ce qui vient d'arriver
  const [panel, setPanel] = useState(false); // true : la liste complète (clic sur Brio) · 'souvenirs' : son carnet
  const [say, setSay] = useState(null); // ce que dit Brio (bulle rouge)
  const [chess, setChess] = useState(null); // null | { ask } | { puzzle }
  const [mood, setMood] = useState('accueil');
  const [pulse, setPulse] = useState(0);
  const [gag, setGag] = useState('');
  const [fail3d, setFail3d] = useState(false);
  const [night, setNight] = useState(false);
  const [away, setAway] = useState(false); // personne devant l'ordinateur depuis 3 min
  const [layout, setLayout] = useState({ h: 'gauche', v: 'bas' });
  const on3d = useBrio3D() && !fail3d;
  const ctl = useRef(null);
  const seen = useRef(null); // clés déjà connues (null = premier chargement)
  const sayTimer = useRef();
  const gagTimer = useRef();
  const stateRef = useRef('loading');
  const meRef = useRef(null);
  const bag = useRef(makeBag());
  const badge = useRef(null);
  const confRef = useRef(brioConf({}, false));
  const [delivered, setDelivered] = useState(0);
  const saveMem = useCallback((mem) => { confRef.current = { ...confRef.current, mem }; api.updateMe({ prefs: { brio_mem: mem } }).catch(() => {}); }, []);
  /** Il parle de lui-même seulement dans le budget du jour (Normal : 3 fois). Renvoie true s'il peut parler. */
  const talk = useCallback(() => { const id = meRef.current?.id; if (!mayTalk(id, confRef.current)) return false; spendTalk(id); ding('brio'); return true; }, []);

  const news = newsOf(data);
  const count = data.total;
  const urgent = news.find((n) => n.urgent);

  /* ---------- Paroles et gestes ---------- */
  const speak = useCallback((text, ms = 6000, extra = null) => {
    clearTimeout(sayTimer.current); setSay(text ? { text, ...extra } : null);
    if (text && ms) sayTimer.current = setTimeout(() => setSay(null), ms);
  }, []);
  const gesture = useCallback((g, arg) => { if (ctl.current) ctl.current.play(g, arg); else setPulse((p) => p + 1); }, []);
  const playGag = useCallback((g, ms) => {
    clearTimeout(gagTimer.current); setGag(g); gesture(g);
    // v2.5 : il ne commente ses numéros qu'au niveau Animé, et dans son budget de paroles.
    const line = gagText(g); if (line && confRef.current.level === 'anime' && talk()) speak(line, ms || gagMs(g));
    gagTimer.current = setTimeout(() => setGag(''), ms || gagMs(g));
  }, [gesture, speak, talk]);
  /** Brio s'envole et fait un tour de l'écran (l'application déplace la fenêtre), puis revient à sa place. */
  const fly = useCallback(async () => {
    if (!bureau?.voler || !ctl.current) { gesture('jump'); return; }
    gesture('fly', 3400);
    await bureau.voler(3600).catch(() => {});
  }, [gesture]);

  /* ---------- Les données ---------- */
  const load = useCallback(async () => {
    try {
      const r = await api.compagnon();
      meRef.current = r.me; setBrio3D(r.me.brio3d !== false); setBrioVoice(r.me.sounds, r.me.voice);
      confRef.current = brioConf(r.me, false);
      bureau?.etat?.({ voice: r.me.voice, level: confRef.current.level, dnd: confRef.current.dnd, sounds: r.me.sounds });
      setData(r);
      if (stateRef.current !== 'ok') {
        gesture('wave');
        // Bonjour une fois par jour, avec son petit nom et son caractère (une des 3 paroles du jour).
        const key = `fz_brio_bureau_bonjour_${r.me.id}_${new Date().toISOString().slice(0, 10)}`;
        let said = false; try { said = !!localStorage.getItem(key); } catch { /* rien */ }
        if (!said) { try { localStorage.setItem(key, '1'); } catch { /* rien */ } const c = confRef.current; const dm = dayMood(); if (talk()) { speak(`${CHARS[c.char].hello(nickOf(c, r.me.full_name))}${dm ? ` ${dm.line}` : ''}`, 7000); if (dm) setTimeout(() => gesture(dm.gesture), 2200); } }
      }
      stateRef.current = 'ok'; setState('ok');
      const list = newsOf(r); const keys = new Set(list.map((x) => x.key)); const ids = new Set(list.map((x) => x.id));
      if (seen.current) {
        const fresh = list.filter((x) => !seen.current.has(x.key));
        if (fresh.length) {
          setToasts((t) => [...fresh.slice(0, 3).map((x) => ({ ...x, until: x.sticky ? 0 : Date.now() + 12000 })), ...t.filter((x) => !fresh.some((f) => f.id === x.id))].slice(0, 3));
          const top = fresh[0];
          setAway(false); setSay(null); setPanel(false); setChess(null);
          if (top.urgent) gesture('panic'); else if (REACT[top.kind] === 'fly') fly(); else gesture(REACT[top.kind] || 'bounce');
          if (r.me.sounds) ding(top.urgent ? 'urgent' : 'soft'); // les sons de travail : jamais coupés par l'interrupteur de voix
          bureau?.signal?.(fresh.length);
          if (badge.current) animate(badge.current, { scale: [1.8, 1], rotate: [-20, 0], duration: 700, ease: 'outElastic(1, .4)' });
        }
        // Ce qui a été lu dans FACTORAMA disparaît aussi des bulles.
        setToasts((t) => t.filter((x) => ids.has(x.id)));
      }
      seen.current = keys;
    } catch (e) {
      stateRef.current = e.status === 401 ? 'login' : 'offline';
      if (e.status === 401) { setState('login'); seen.current = null; setData((d) => ({ ...d, notifications: [], chats: [], total: 0 })); setToasts([]); }
      else setState('offline');
    }
  }, [gesture, speak, fly, talk]);

  // Les briefs livrés (accessoires gagnés), relus toutes les 15 minutes.
  useEffect(() => {
    if (state !== 'ok') return undefined;
    const f = () => api.brio().then((r) => setDelivered(r.delivered)).catch(() => {}); f();
    const t = setInterval(f, 15 * 60e3); return () => clearInterval(t);
  }, [state]);

  useEffect(() => {
    load();
    let es; let closed = false; let t;
    const soon = () => { clearTimeout(t); t = setTimeout(load, 400); };
    const open = () => {
      if (closed) return;
      es = new EventSource('/api/events');
      es.onmessage = soon;
      es.addEventListener('lu', soon); // un fil de discussion lu dans FACTORAMA
      es.onerror = () => { es.close(); setTimeout(() => { if (!closed) { load(); open(); } }, 5000); };
    };
    open();
    const poll = setInterval(load, 60000);
    return () => { closed = true; es?.close(); clearInterval(poll); clearTimeout(t); };
  }, [load]);

  // Pas connecté ou serveur introuvable : Brio réessaie tout seul.
  useEffect(() => {
    if (state === 'login') { setMood('attente'); speak('Connecte-toi à FACTORAMA pour que je te prévienne des nouveaux briefs.', 0, { login: true }); }
    if (state === 'offline') { setMood('erreur'); setPulse((p) => p + 1); speak('Je ne trouve pas le serveur FACTORAMA. Je réessaie toutes les 10 secondes.', 0, { offline: true }); }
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
    setMood(data.notifications.some((n) => n.kind === 'oral') ? 'brief-oral' : count ? 'notification' : 'neutre');
  }, [data, count, state]);

  // Un brief urgent non lu : il panique, gyrophare allumé, toutes les 40 secondes.
  useEffect(() => {
    if (!urgent || state !== 'ok') return undefined;
    const go = () => { setAway(false); gesture('panic'); speak(`🚨 Brief URGENT : « ${urgent.notif?.project_name || urgent.title} » ! Clique ici pour l’ouvrir.`, 9000, { open: urgent.open, id: urgent.id }); };
    const t0 = setTimeout(go, 800); const iv = setInterval(go, 60000);
    return () => { clearTimeout(t0); clearInterval(iv); };
  }, [urgent?.id, state]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- Sa vie : tenues, numéros, repas, nuit, sieste ---------- */
  const [outfit, setOutfit] = useState('');
  useEffect(() => { const f = () => setOutfit(outfitFor(meRef.current, confRef.current, delivered)); f(); const t = setInterval(f, 10 * 60e3); return () => clearInterval(t); }, [data.me?.id, data.me?.acc, delivered]);

  useEffect(() => {
    const check = () => { const d = new Date(); const h = d.getHours() + d.getMinutes() / 60; setNight(h >= 19.5 || h < 7); };
    check();
    const i = setInterval(check, 60000);
    // v2.5 : un petit geste seulement de temps en temps, selon son niveau, et jamais pendant qu'on tape ou dessine.
    let t;
    const schedule = (ms) => { clearTimeout(t); t = setTimeout(tick, ms); };
    function tick() {
      const c = confRef.current; const gap = nextGap(c);
      if (gap == null) { schedule(60e3); return; } // Discret : il respire, c'est tout
      const busy = document.querySelector('.cp-bubble') || !ctl.current || ctl.current.busy || stateRef.current !== 'ok';
      if (busy || working(c)) { schedule(30e3); return; } // il attend une pause (30 s sans clavier ni souris)
      const g = pickIdle(c);
      if (g === 'fly') fly();
      else if (g === 'chess') { setChess({ ask: true }); gesture('think'); }
      else if (!c.gags && !['walk', 'look', 'wave', 'stretch'].includes(g)) gesture('look');
      else playGag(g);
      schedule(gap);
    }
    schedule(Math.min(60e3, nextGap(confRef.current) ?? 60e3));
    return () => { clearInterval(i); clearTimeout(t); };
  }, [fly, gesture, playGag]);

  // Les rendez-vous de la journée : midi et demi, retour, fin de journée. Une seule fois par jour.
  useEffect(() => {
    if (state !== 'ok') return undefined;
    const H = { start: '08:30', lunch: '12:30', back: '13:30', end: '17:30', ...(data.hours || {}) };
    const tick = () => {
      const day = new Date().toISOString().slice(0, 10); const key = `fz_brio_bureau_${meRef.current?.id}_${day}`;
      let d = {}; try { d = JSON.parse(localStorage.getItem(key) || '{}'); } catch { /* rien */ }
      const mark = (k) => { try { localStorage.setItem(key, JSON.stringify({ ...d, [k]: 1 })); } catch { /* rien */ } };
      const t = hm(); const fr = (x) => x.replace(':', ' h ');
      const c = confRef.current; const n = nickOf(c, meRef.current?.full_name);
      const cafe = coffeeTime(c.mem);
      if (!d.lunch && t >= H.lunch && t < H.back) { mark('lunch'); setAway(false); gesture('eat'); if (talk()) speak(CHARS[c.char].lunch(n), 10000); }
      else if (!d.back && t >= H.back && t < H.end) { mark('back'); if (c.level !== 'discret') gesture('stretch'); }
      else if (!d.end && t >= H.end && t < '23:00') { mark('end'); gesture('yawn'); if (talk()) speak(CHARS[c.char].end(n), 9000); }
      // Ses manies : il prend son café à la même heure que toi.
      else if (cafe && !d.cafe && t >= cafe && t < `${cafe.slice(0, 3)}59` && c.level !== 'discret' && !working(c)) { mark('cafe'); gesture('coffee'); }
    };
    const first0 = setTimeout(tick, 5000); const iv = setInterval(tick, 60000);
    return () => { clearTimeout(first0); clearInterval(iv); };
  }, [state, data.hours, gesture, speak, talk]);

  // Personne devant l'ordinateur depuis 3 minutes : il somnole (la tête tombe…), puis s'endort.
  useEffect(() => {
    if (!bureau?.onInactif) return undefined;
    return bureau.onInactif((s) => {
      setSystemIdle(s);
      // Une pause du matin (4 min sans clavier ni souris entre 9 h et 11 h 30) : c'est peut-être l'heure de ton café.
      const h = new Date().getHours() + new Date().getMinutes() / 60;
      if (s >= 240 && h >= 9 && h < 11.5) { const m = noteBreak(confRef.current.mem, new Date(Date.now() - s * 1000)); if (m) saveMem(m); }
      if (s >= 180) setAway((a) => { if (!a && ctl.current) ctl.current.play('doze'); return true; });
      else setAway((a) => { if (a) { setTimeout(() => { gesture('surprise'); speak(pick(['Hein ? Quoi ? Je ne dormais pas !', 'Ah, te revoilà ! Je surveillais, promis.', 'Oh ! Bon retour !']), 4500); }, 300); } return false; });
    });
  }, [gesture, speak, saveMem]);

  // Une recherche tapée dans FACTORAMA : il lévite avec sa loupe.
  useEffect(() => {
    if (!bureau?.onRecherche) return undefined;
    return bureau.onRecherche((on) => { if (on) { setAway(false); ctl.current?.hold('search'); } else ctl.current?.release('search'); });
  }, []);
  // L'application dit où se trouve Brio : les bulles se placent du côté où il y a de la place.
  useEffect(() => (bureau?.onLayout ? bureau.onLayout((l) => setLayout({ h: l?.h === 'droite' ? 'droite' : 'gauche', v: l?.v === 'haut' ? 'haut' : 'bas' })) : undefined), []);
  // Le menu (clic droit) peut lancer une partie d'échecs ou un numéro.
  useEffect(() => (bureau?.onAction ? bureau.onAction((a) => {
    if (a === 'echecs') { setPanel(false); setChess({ puzzle: randomPuzzle() }); gesture('think'); }
    else if (a === 'numero') playGag(bag.current());
    else if (a === 'vol') fly();
    else if (a === 'promenade') gesture('walk');
    else if (a === 'geste') gesture('geste');
    else if (a === 'souvenirs') { setChess(null); setPanel('souvenirs'); }
    else if (a === 'voix' || a.startsWith?.('niveau:') || a === 'dnd') {
      const c = confRef.current;
      const p = a === 'voix' ? { brio_voice: !c.voice } : a === 'dnd' ? { brio_dnd: !c.dnd } : { brio_level: a.slice(7) };
      api.updateMe({ prefs: p }).then(load).catch(() => {});
      if (a === 'voix') speak(c.voice ? 'D’accord, je me tais. Tu entendras quand même les notifications.' : 'Me revoilà !', 3500);
      if (a.startsWith?.('niveau:')) speak({ discret: 'Mode discret : je ne bouge plus que pour les notifications.', normal: 'Mode normal : un petit geste de temps en temps.', anime: 'Mode animé : c’est parti !' }[a.slice(7)] || '', 3500);
    }
  }) : undefined), [gesture, playGag, fly, load, speak]);
  // Pour les essais (et la démo) : la télécommande de Brio.
  useEffect(() => { window.__brio = { gesture, playGag, speak, fly, chess: () => setChess({ puzzle: randomPuzzle() }), layout: setLayout, ctl }; }, [gesture, playGag, speak, fly]);

  /* ---------- Les actions ---------- */
  const openApp = (hash = '') => {
    if (bureau) bureau.ouvrir(hash);
    else window.open(`/${hash}`, 'factorama');
  };
  const openItem = (it) => {
    setToasts((t) => t.filter((x) => x.id !== it.id)); setPanel(false); setSay(null);
    if (it.notif) setData((d) => ({ ...d, notifications: d.notifications.filter((x) => x.id !== it.id), total: Math.max(0, d.total - 1) }));
    openApp(it.open);
  };
  const markAll = () => { api.markAllNotifsRead().then(load).catch(() => {}); setPanel(false); setToasts([]); gesture('jump'); speak('Notifications lues. Bon travail !', 3500); };
  const clickBrio = () => {
    if (state === 'login') { openApp(''); return; }
    if (state === 'offline') { load(); return; }
    setAway(false); setSay(null); setChess(null);
    const g = ctl.current?.gesture; if (g && !['wave', 'bounce', 'surprise', 'point', 'message', 'wriggle'].includes(g)) saveMem(noteTic(confRef.current.mem, g));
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
    if (!d.moved) { setPanel(false); setToasts([]); setChess(null); setAway(false); ctl.current?.hold('wriggle'); if (Math.random() < 0.55) speak(pick(LACHE), 2500); }
    d.moved = true; d.x = e.screenX; d.y = e.screenY;
    bureau?.deplacer(dx, dy);
  };
  const up = () => {
    const d = drag.current; drag.current = null;
    if (!d) return;
    if (d.moved) { ctl.current?.release('wriggle'); bureau?.finDeplacement(); } else clickBrio();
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

  const showToasts = !panel && !chess && toasts.length > 0;
  const asleep = (night || away) && state === 'ok' && !count && !toasts.length && !panel && !chess;
  const shownMood = asleep ? 'attente' : mood;

  return (
    <div className={`cp-root h-${layout.h} v-${layout.v}`}>
      <div className="cp-bubbles">
        {panel === 'souvenirs' && (
          <div className="cp-bubble cp-panel" data-hit role="dialog" aria-label="Nos souvenirs">
            <div className="cp-head">
              <b>Nos souvenirs</b>
              <button type="button" className="cp-x" aria-label="Fermer" onClick={() => setPanel(false)}><Icon name="x" size={13} /></button>
            </div>
            <BrioSouvenirs compact />
          </div>
        )}
        {panel === true && (
          <div className="cp-bubble cp-panel" data-hit role="dialog" aria-label="Mes nouveautés">
            <div className="cp-head">
              <b>{count ? `${count} nouveauté${count > 1 ? 's' : ''}` : 'Rien de neuf pour l’instant'}</b>
              <button type="button" className="cp-x" aria-label="Fermer" onClick={() => setPanel(false)}><Icon name="x" size={13} /></button>
            </div>
            {news.length > 0 && (
              <ul className="cp-list">
                {news.slice(0, 7).map((n) => (
                  <li key={n.key}>
                    <button type="button" className={`cp-item ${n.hot ? 'hot' : ''}`} onClick={() => openItem(n)}>
                      <span className="cp-ico"><Icon name={n.icon} size={14} /></span>
                      <span className="cp-txt"><span>{n.title}</span>{n.text && <em>{n.text}</em>}<time>{ago(n.at)}</time></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="cp-actions">
              <button type="button" className="cp-btn dark" onClick={() => { setPanel(false); openApp(news.length > 7 ? '#ouvrir=notifs' : ''); }}>{news.length > 7 ? `Tout voir (${count})` : 'Ouvrir FACTORAMA'}</button>
              {data.notifications.length > 0 && <button type="button" className="cp-btn" onClick={markAll}>Notifications lues</button>}
            </div>
          </div>
        )}
        {chess && !panel && (
          <div className="cp-bubble cp-say brio-says cp-chess" data-hit role="dialog" aria-label="Échecs avec Brio">
            {chess.ask ? (<>
              <span>Un petit coup d’échecs ? Mat en un coup, promis c’est rapide.</span>
              <span className="cp-actions" style={{ padding: 0 }}>
                <button type="button" className="cp-btn dark" onClick={() => { setChess({ puzzle: randomPuzzle() }); gesture('think'); }}>Allez !</button>
                <button type="button" className="cp-btn" onClick={() => { setChess(null); speak('Une autre fois alors !', 2500); }}>Pas maintenant</button>
              </span>
            </>) : (
              <BrioChess puzzle={chess.puzzle} onWin={() => { gesture('party'); saveMem(noteWin(confRef.current.mem, 'chess')); }} onMiss={() => gesture('shake')} onClose={() => setChess(null)} />
            )}
          </div>
        )}
        {showToasts && toasts.map((n) => (
          <div key={n.key} className={`cp-bubble cp-toast ${n.hot ? 'hot' : ''} ${n.urgent ? 'urgent' : ''}`} data-hit>
            <button type="button" className="cp-item" onClick={() => openItem(n)}>
              <span className="cp-ico"><Icon name={n.icon} size={15} /></span>
              <span className="cp-txt"><span>{n.title}</span>{n.text && <em>{n.text}</em>}<time>Clique pour ouvrir</time></span>
            </button>
            <button type="button" className="cp-x" aria-label="Masquer" onClick={() => setToasts((t) => t.filter((x) => x.key !== n.key))}><Icon name="x" size={12} /></button>
          </div>
        ))}
        {!panel && !chess && !showToasts && say && (
          <div className="cp-bubble cp-say brio-says" data-hit onClick={() => { if (say.login) openApp(''); else if (say.open) openItem(news.find((x) => x.id === say.id) || { open: say.open }); else setSay(null); }}>
            <span>{say.text}</span>
            {say.login && <button type="button" className="cp-btn dark" onClick={() => openApp('')}>Se connecter</button>}
            {say.offline && bureau && <button type="button" className="cp-btn" onClick={(e) => { e.stopPropagation(); bureau.reglages(); }}>Changer l’adresse du serveur</button>}
          </div>
        )}
      </div>

      <div className="cp-brio">
        {on3d
          ? <BrioLive3D className="cp-live" mood={shownMood} pulse={pulse} outfit={outfit} skin={data.me?.skin || 'classique'} asleep={asleep} ctlRef={ctl} calm onFail={() => setFail3d(true)} />
          : <img key={`${shownMood}-${pulse}`} className="cp-still" src={`./brio/brio-${shownMood}.svg`} alt="" />}
        {!on3d && <span className={`cp-body mascot-btn ${gag ? `gag gag-${gag}` : ''}`}><span className="brio-body"><BrioOverlay gag={asleep ? '' : gag} outfit={outfit} /></span></span>}
        {asleep && !on3d && <span className="cp-zzz" aria-hidden="true"><i>z</i><i>z</i><i>Z</i></span>}
        <div
          className="cp-hit" data-hit role="button" tabIndex={0}
          aria-label={count ? `Brio : ${count} nouveauté(s)` : 'Brio'}
          title={bureau ? 'Clic : mes nouveautés · Glisser : me déplacer · Clic droit : menu' : 'Mes nouveautés'}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onContextMenu={context}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') clickBrio(); }}
        />
        {count > 0 && <span ref={badge} className={`cp-badge ${urgent ? 'urgent' : ''}`} aria-hidden="true">{count > 99 ? '99+' : count}</span>}
      </div>
    </div>
  );
}
