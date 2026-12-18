/*
 * Quatre voix possibles pour Brio, toutes fabriquées par le navigateur (aucun fichier).
 * Règle : aucune mélodie « chantée » (pas de tierce qui descend puis remonte, rien qui ressemble à une moquerie).
 * Une seule hauteur, ou un seul glissé, ou un intervalle large et neutre.
 */
let ctx = null; let master = null;
const ac = () => {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 5;
    master.connect(comp); comp.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
};
function note({ f = 600, f2 = null, at = 0, len = 0.15, type = 'sine', vol = 0.1, lp = 0, trem = 0, attack = 0.01, curve = 'exp' }) {
  const a = ac(); const t = a.currentTime + at;
  const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) (curve === 'exp' ? o.frequency.exponentialRampToValueAtTime(f2, t + len * 0.8) : o.frequency.linearRampToValueAtTime(f2, t + len * 0.8));
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  let out = o;
  if (lp) { const fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(lp, t); fl.Q.value = 6; if (lp > 0 && f2) fl.frequency.exponentialRampToValueAtTime(lp * 2.2, t + len * 0.5); o.connect(fl); out = fl; }
  if (trem) { const lfo = a.createOscillator(); const lg = a.createGain(); lfo.frequency.value = trem; lg.gain.value = vol * 0.6; lfo.connect(lg).connect(g.gain); lfo.start(t); lfo.stop(t + len + 0.05); }
  out.connect(g).connect(master); o.start(t); o.stop(t + len + 0.05);
}
function bell(f, at = 0, vol = 0.07, len = 0.9) {
  note({ f, at, len, type: 'sine', vol, attack: 0.004 });
  note({ f: f * 2.76, at, len: len * 0.4, type: 'sine', vol: vol * 0.35, attack: 0.002 });
  note({ f: f * 5.4, at, len: len * 0.15, type: 'sine', vol: vol * 0.15, attack: 0.002 });
}
const rnd = (a, b) => a + Math.random() * (b - a);

export const VOICES = [
  {
    id: 'bulle', nom: 'Bulle', tag: 'doux', desc: 'Une petite bulle d\'eau qui remonte : « bloup ». Très douce, presque un sourire. Quand il parle : de petits bloups feutrés.',
    bonjour: () => { note({ f: 300, f2: 820, len: 0.16, vol: 0.16, attack: 0.006 }); note({ f: 600, f2: 1300, at: 0.2, len: 0.12, vol: 0.07, attack: 0.006 }); },
    parle: () => { const n = 4 + Math.floor(Math.random() * 3); let at = 0; for (let i = 0; i < n; i++) { const f = rnd(260, 420); note({ f, f2: f * rnd(1.4, 1.9), at, len: 0.09, vol: 0.08, attack: 0.006 }); at += rnd(0.08, 0.13); } },
  },
  {
    id: 'cristal', nom: 'Cristal', tag: 'élégant', desc: 'Une clochette de verre qui monte d\'une quinte (do puis sol), et résonne. Clair, reconnaissable, jamais moqueur.',
    bonjour: () => { bell(1046.5, 0, 0.08); bell(1568, 0.13, 0.07, 1.2); },
    parle: () => { const pool = [1046.5, 1568, 2093]; let at = 0; for (let i = 0; i < 3; i++) { bell(pool[Math.floor(Math.random() * 3)], at, 0.035, 0.35); at += rnd(0.12, 0.2); } },
  },
  {
    id: 'ronron', nom: 'Ronron', tag: 'robot', desc: 'Un ronronnement de petit moteur qui s\'éveille, puis se pose. Grave et chaleureux, très « robot de dessin animé ».',
    bonjour: () => { note({ f: 95, f2: 150, len: 0.55, type: 'sawtooth', vol: 0.12, lp: 380, trem: 22, attack: 0.05 }); note({ f: 520, f2: 900, at: 0.45, len: 0.14, type: 'triangle', vol: 0.07 }); },
    parle: () => { let at = 0; for (let i = 0; i < 4; i++) { const f = rnd(110, 160); note({ f, f2: f * rnd(1.2, 1.6), at, len: 0.13, type: 'sawtooth', vol: 0.09, lp: rnd(500, 900), trem: 30, attack: 0.02 }); at += rnd(0.12, 0.17); } },
  },
  {
    id: 'bip', nom: 'Bip discret', tag: 'le plus calme', desc: 'Deux bips identiques, courts et feutrés. Le plus neutre, idéal pour un open space : on l\'entend sans être dérangé.',
    bonjour: () => { note({ f: 1180, len: 0.07, type: 'triangle', vol: 0.07, lp: 2600 }); note({ f: 1180, at: 0.12, len: 0.07, type: 'triangle', vol: 0.07, lp: 2600 }); },
    parle: () => { note({ f: 1180, len: 0.06, type: 'triangle', vol: 0.05, lp: 2600 }); },
  },
];
export function playVoice(id, kind = 'bonjour') { try { const v = VOICES.find((x) => x.id === id) || VOICES[0]; v[kind](); } catch { /* son indisponible */ } }

/* Les sons des notifications de travail : ils ne changent pas, et l'interrupteur « Voix de Brio » ne les coupe pas. */
export function notifSound(kind = 'soft') {
  try {
    const seq = { soft: [{ f: 740 }, { f: 988, at: 0.11 }], urgent: [{ f: 880 }, { f: 1175, at: 0.11 }, { f: 1480, at: 0.22, len: 0.3 }] }[kind];
    for (const n of seq) note({ len: 0.2, vol: 0.12, attack: 0.015, ...n });
  } catch { /* son indisponible */ }
}
