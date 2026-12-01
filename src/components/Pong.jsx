// Pong : contre Brio, ou contre un collègue du bureau (en direct, tout reste sur le serveur local).
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { ding } from '../lib/browser.js';
import { Avatar, Btn, Icon } from './ui.jsx';

const W = 800, H = 480, PW = 12, PH = 90, BALL = 12, WIN = 5, MARGIN = 26;
const first = (n) => (n || '').split(' ')[0];
/** Lance Pong depuis n'importe où : play({ mode: 'solo' }) ou play({ mode: 'invite', to }) ou play({ mode: 'join', id }). */
export const play = (detail) => window.dispatchEvent(new CustomEvent('factorama:play', { detail }));

function freshBall(dir = Math.random() < 0.5 ? -1 : 1) {
  const a = (Math.random() * 0.8 - 0.4);
  return { x: W / 2, y: H / 2, vx: Math.cos(a) * 360 * dir, vy: Math.sin(a) * 360, wait: 0.8 };
}

function Game({ mode, gameId, opponent, onClose }) {
  const { me, prefs } = useApp();
  const canvas = useRef(null);
  const sound = (k) => { if (prefs.sounds !== false) ding(k); };
  // mode : solo (contre Brio), host (je suis à gauche, je fais tourner la partie), guest (je suis à droite)
  const s = useRef({ ball: freshBall(), pl: H / 2, pr: H / 2, sl: 0, sr: 0, over: false, target: H / 2, keys: {}, remote: H / 2 });
  const [phase, setPhase] = useState(mode === 'host' ? 'waiting' : 'count');
  const [count, setCount] = useState(3);
  const [score, setScore] = useState([0, 0]);
  const [msg, setMsg] = useState('');
  const mine = mode === 'guest' ? 'pr' : 'pl';
  const leftName = mode === 'guest' ? first(opponent?.full_name) : 'Vous';
  const rightName = mode === 'solo' ? 'Brio' : mode === 'guest' ? 'Vous' : first(opponent?.full_name);

  // Messages de l'autre joueur
  useEffect(() => {
    if (mode === 'solo') return undefined;
    const on = (e) => {
      const d = e.detail; if (d.id !== gameId) return;
      const st = s.current;
      if (d.type === 'accepted') { setPhase('count'); setCount(3); }
      else if (d.type === 'declined') { setPhase('end'); setMsg(`${first(opponent?.full_name)} ne peut pas jouer maintenant.`); }
      else if (d.type === 'left') { setPhase('end'); setMsg(`${first(opponent?.full_name)} a quitté la partie.`); }
      else if (d.type === 'state') {
        if (mode === 'host') { if (typeof d.pr === 'number') st.remote = d.pr; }
        else {
          if (d.reset) { setPhase('count'); setCount(3); st.over = false; }
          if (d.b) { st.ball.x = d.b[0]; st.ball.y = d.b[1]; }
          if (typeof d.pl === 'number') st.pl = d.pl;
          if (typeof d.sl === 'number' && (d.sl !== st.sl || d.sr !== st.sr)) { st.sl = d.sl; st.sr = d.sr; setScore([d.sl, d.sr]); }
          if (d.snd) sound(d.snd);
          if (d.over && !st.over) { st.over = true; setPhase('end'); setMsg(d.sr > d.sl ? 'Vous avez gagné ! 🏆' : `${first(opponent?.full_name)} gagne cette fois.`); sound(d.sr > d.sl ? 'win' : 'lose'); }
          if (d.go) setPhase('play');
        }
      }
    };
    window.addEventListener('factorama:pong', on);
    return () => window.removeEventListener('factorama:pong', on);
  }, [mode, gameId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Quitter proprement
  useEffect(() => () => { if (mode !== 'solo' && gameId) api.pongLeave(gameId).catch(() => {}); }, [mode, gameId]);

  // Compte à rebours
  useEffect(() => {
    if (phase !== 'count') return undefined;
    if (count <= 0) { setPhase('play'); if (mode === 'host') api.pongState(gameId, { go: 1 }).catch(() => {}); return undefined; }
    sound('pong');
    const t = setTimeout(() => setCount((c) => c - 1), 650);
    return () => clearTimeout(t);
  }, [phase, count]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clavier et souris
  useEffect(() => {
    const st = s.current;
    const kd = (e) => { if (['ArrowUp', 'ArrowDown', 'w', 's', 'z'].includes(e.key)) { st.keys[e.key] = true; e.preventDefault(); } if (e.key === 'Escape') onClose(); };
    const ku = (e) => { st.keys[e.key] = false; };
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
  }, [onClose]);
  const pointer = (e) => {
    const r = canvas.current.getBoundingClientRect();
    const y = ((e.touches ? e.touches[0].clientY : e.clientY) - r.top) * (H / r.height);
    s.current.target = Math.max(PH / 2, Math.min(H - PH / 2, y));
    s.current.keys = {};
  };

  // Boucle de jeu
  useEffect(() => {
    let raf; let last = performance.now(); let sent = 0; let lastSent = '';
    const st = s.current;
    const ctx = canvas.current.getContext('2d');
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      // Ma raquette
      const k = st.keys;
      if (k.ArrowUp || k.w || k.z) st.target = Math.max(PH / 2, st[mine] - 520 * dt);
      if (k.ArrowDown || k.s) st.target = Math.min(H - PH / 2, st[mine] + 520 * dt);
      st[mine] += (st.target - st[mine]) * Math.min(1, dt * 18);
      let snd = null;
      const running = phase === 'play' && !st.over;
      if (mode !== 'guest' && running) {
        const b = st.ball;
        // Raquette d'en face : Brio, ou le collègue
        if (mode === 'solo') {
          const aim = b.vx > 0 ? b.y + Math.sin(now / 300) * 18 : H / 2;
          const speed = 300 + Math.min(st.sl, 4) * 25;
          st.pr += Math.max(-speed * dt, Math.min(speed * dt, aim - st.pr));
        } else st.pr += (st.remote - st.pr) * Math.min(1, dt * 20);
        if (b.wait > 0) b.wait -= dt;
        else {
          b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.y < BALL / 2 && b.vy < 0) { b.y = BALL / 2; b.vy *= -1; snd = 'wall'; }
          if (b.y > H - BALL / 2 && b.vy > 0) { b.y = H - BALL / 2; b.vy *= -1; snd = 'wall'; }
          const hit = (py, side) => {
            const off = (b.y - py) / (PH / 2);
            if (Math.abs(off) > 1.15) return false;
            const sp = Math.min(900, Math.hypot(b.vx, b.vy) * 1.06);
            const ang = off * 0.95;
            b.vx = Math.cos(ang) * sp * side; b.vy = Math.sin(ang) * sp;
            snd = 'pong'; return true;
          };
          if (b.vx < 0 && b.x - BALL / 2 <= MARGIN + PW && b.x > MARGIN) { if (hit(st.pl, 1)) b.x = MARGIN + PW + BALL / 2; }
          if (b.vx > 0 && b.x + BALL / 2 >= W - MARGIN - PW && b.x < W - MARGIN) { if (hit(st.pr, -1)) b.x = W - MARGIN - PW - BALL / 2; }
          if (b.x < -BALL || b.x > W + BALL) {
            if (b.x < 0) st.sr += 1; else st.sl += 1;
            setScore([st.sl, st.sr]); snd = 'score';
            st.ball = freshBall(b.x < 0 ? -1 : 1);
            if (st.sl >= WIN || st.sr >= WIN) {
              st.over = true; setPhase('end');
              const iWin = st.sl > st.sr;
              setMsg(iWin ? (mode === 'solo' ? 'Vous avez battu Brio ! 🏆' : 'Vous avez gagné ! 🏆') : (mode === 'solo' ? 'Brio gagne… il va être insupportable. 🤖' : `${first(opponent?.full_name)} gagne cette fois.`));
              snd = iWin ? 'win' : 'lose';
            }
          }
        }
      }
      if (snd) sound(snd);
      // Échanges réseau (environ 20 fois par seconde)
      if (mode !== 'solo' && (phase === 'play' || phase === 'count' || (phase === 'end' && st.over && !st.sentOver)) && now - sent > 50) {
        if (phase === 'end') st.sentOver = true;
        const payload = mode === 'host'
          ? { b: [Math.round(st.ball.x), Math.round(st.ball.y)], pl: Math.round(st.pl), sl: st.sl, sr: st.sr, over: st.over ? 1 : 0, snd: snd || undefined }
          : { pr: Math.round(st.pr) };
        const key = JSON.stringify(payload);
        if (key !== lastSent || mode === 'host') { api.pongState(gameId, payload).catch(() => {}); lastSent = key; sent = now; }
      }
      // Dessin
      ctx.fillStyle = '#1C1A1D'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.setLineDash([10, 14]); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = '600 64px Poppins, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.14)';
      ctx.fillText(String(st.sl), W / 2 - 80, 84); ctx.fillText(String(st.sr), W / 2 + 80, 84);
      const paddle = (x, y, c) => { ctx.fillStyle = c; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y - PH / 2, PW, PH, 6); else ctx.rect(x, y - PH / 2, PW, PH); ctx.fill(); };
      paddle(MARGIN, st.pl, mine === 'pl' ? '#E9473F' : '#F4EFEE');
      paddle(W - MARGIN - PW, st.pr, mine === 'pr' ? '#E9473F' : '#F4EFEE');
      if (phase !== 'waiting') {
        ctx.fillStyle = '#fff'; ctx.save(); ctx.translate(st.ball.x, st.ball.y); ctx.rotate(Math.PI / 4);
        ctx.fillRect(-BALL / 2, -BALL / 2, BALL, BALL); ctx.restore(); // la balle est un petit losange, comme le logo Facto
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase, mode, gameId]); // eslint-disable-line react-hooks/exhaustive-deps

  const again = () => {
    const st = s.current;
    st.sl = 0; st.sr = 0; st.over = false; st.sentOver = false; st.ball = freshBall(); setScore([0, 0]); setMsg(''); setCount(3); setPhase('count');
    if (mode === 'host') api.pongState(gameId, { reset: 1, sl: 0, sr: 0 }).catch(() => {});
  };

  return (
    <div className="pong-wrap" role="dialog" aria-label="Pong">
      <div className="pong-card">
        <div className="pong-head">
          <span className="row" style={{ gap: 8 }}>{mode === 'guest' ? <Avatar person={opponent} small /> : <Avatar person={me} small />}<b>{leftName}</b></span>
          <span className="pong-score num">{score[0]} <i>·</i> {score[1]}</span>
          <span className="row" style={{ gap: 8 }}><b>{rightName}</b>{mode === 'solo' ? <img src="./brio/brio-accueil.svg" alt="" width="34" height="31" /> : mode === 'guest' ? <Avatar person={me} small /> : <Avatar person={opponent} small />}</span>
        </div>
        <div className="pong-stage">
          <canvas ref={canvas} width={W} height={H} onMouseMove={pointer} onTouchMove={(e) => { e.preventDefault(); pointer(e); }} onTouchStart={pointer} aria-label="Terrain de Pong" />
          {phase === 'waiting' && <div className="pong-over"><img src="./brio/brio-attente.svg" alt="" width="120" height="110" /><b>En attente de {first(opponent?.full_name)}…</b><span className="small">Une invitation lui a été envoyée.</span></div>}
          {phase === 'count' && <div className="pong-over count" key={count}><b>{count || 'Go !'}</b></div>}
          {phase === 'end' && (
            <div className="pong-over">
              <img src={`./brio/brio-${/gagné|battu/.test(msg) ? 'succes' : 'erreur'}.svg`} alt="" width="130" height="118" />
              <b>{msg}</b>
              <span className="row" style={{ gap: 8 }}>
                {(mode === 'solo' || (mode === 'host' && !/quitté|ne peut pas/.test(msg))) && <Btn kind="pink" onClick={again}>Rejouer</Btn>}
                <Btn onClick={onClose}>Fermer</Btn>
              </span>
            </div>
          )}
        </div>
        <div className="spread small muted pong-foot">
          <span>Souris, doigt ou flèches ↑ ↓ pour bouger votre raquette (en rouge). Premier à {WIN} points.</span>
          <button type="button" className="btn ghost sm" onClick={onClose}><Icon name="x" size={14} /> Quitter (Échap)</button>
        </div>
      </div>
    </div>
  );
}

/** Reçoit les invitations, et ouvre les parties demandées depuis Brio ou une notification. */
export default function PongHub() {
  const { me, people, toast } = useApp();
  const [game, setGame] = useState(null);
  const [invite, setInvite] = useState(null);
  const gameRef = useRef(null); gameRef.current = game;

  useEffect(() => {
    const onPong = (e) => { const d = e.detail; if (d.type === 'invite' && !gameRef.current) setInvite({ id: d.id, from: d.from }); };
    const join = async (id, from) => {
      try {
        const r = await api.pongAnswer(id, true);
        setInvite(null); setGame({ mode: 'guest', id, opponent: people(r.host || from) });
      } catch (err) { setInvite(null); toast(err.message); }
    };
    const onPlay = async (e) => {
      const d = e.detail || {};
      if (d.mode === 'solo') setGame({ mode: 'solo' });
      else if (d.mode === 'invite') {
        try { const r = await api.pongInvite(d.to); setGame({ mode: 'host', id: r.id, opponent: people(d.to) }); } catch (err) { toast(err.message); }
      } else if (d.mode === 'join') join(d.id);
    };
    window.addEventListener('factorama:pong', onPong);
    window.addEventListener('factorama:play', onPlay);
    window.__pongJoin = join;
    return () => { window.removeEventListener('factorama:pong', onPong); window.removeEventListener('factorama:play', onPlay); };
  }, [people, toast]);

  const decline = () => { api.pongAnswer(invite.id, false).catch(() => {}); setInvite(null); };
  const from = invite && people(invite.from);
  return (
    <>
      {invite && (
        <div className="pong-invite" role="alertdialog" aria-label="Invitation au Pong">
          <img src="./brio/brio-notification.svg" alt="" width="64" height="58" />
          <div className="stack" style={{ gap: 6 }}>
            <b>{first(from?.full_name) || 'Un collègue'} vous défie au Pong ! 🏓</b>
            <span className="row" style={{ gap: 6 }}><Btn small kind="pink" onClick={() => window.__pongJoin(invite.id, invite.from)}>Jouer</Btn><Btn small kind="ghost" onClick={decline}>Pas maintenant</Btn></span>
          </div>
        </div>
      )}
      {game && <Game key={game.id || 'solo'} mode={game.mode} gameId={game.id} opponent={game.opponent} onClose={() => setGame(null)} me={me} />}
    </>
  );
}
