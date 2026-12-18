/*
 * La voix et les bruitages de Brio, entièrement synthétisés sur le poste (Web Audio) : aucun fichier son.
 * v2.5 : voix « Bulle » (deux petits bloups), plus de mélodie « bri-i-o ». L'interrupteur « Voix de Brio »
 * (setBrioVoice) coupe sa voix et ses bruitages SANS couper les sons des notifications de travail (browser.js, ding).
 * Chaque geste de Brio (événement « factorama:brio-geste ») joue son petit bruitage, si sa voix est permise.
 */
let ctx = null;
let enabled = true;
let master = null;
const ac = () => {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 6;
    master.connect(comp); comp.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
};
/** sounds : les sons sont permis · voice : la voix de Brio est allumée. Brio ne fait du bruit que si les deux le sont. */
export const setBrioVoice = (sounds, voice = true) => { enabled = sounds !== false && voice !== false; };
export const setBrioSound = (on) => setBrioVoice(on, true);
export const brioVoiceOn = () => enabled;

/** Une note : fréquence de départ et d'arrivée, forme, volume, vibrato, modulation (son « robot »). */
function note({ f = 880, f2 = null, at = 0, len = 0.12, type = 'triangle', vol = 0.08, vib = 0, fm = 0, fmRatio = 2, lp = 0 }) {
  const a = ac(); const t = a.currentTime + at;
  const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + len);
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  let out = g;
  if (lp) { const fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; g.connect(fl); out = fl; }
  o.connect(g); out.connect(master);
  if (vib) { const l = a.createOscillator(); l.frequency.value = vib; const lg = a.createGain(); lg.gain.value = f * 0.04; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + len + 0.02); }
  if (fm) { const m = a.createOscillator(); m.frequency.setValueAtTime(f * fmRatio, t); if (f2) m.frequency.exponentialRampToValueAtTime(Math.max(20, f2 * fmRatio), t + len); const mg = a.createGain(); mg.gain.value = f * fm; m.connect(mg); mg.connect(o.frequency); m.start(t); m.stop(t + len + 0.02); }
  o.start(t); o.stop(t + len + 0.03);
}
/** Un souffle (bruit filtré) : vent, éternuement, réacteurs. */
function noise({ at = 0, len = 0.3, from = 800, to = 3000, q = 2, vol = 0.08, type = 'bandpass' }) {
  const a = ac(); const t = a.currentTime + at;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * len), a.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource(); src.buffer = buf;
  const fl = a.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(from, t); fl.frequency.exponentialRampToValueAtTime(to, t + len);
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + len * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(fl); fl.connect(g); g.connect(master); src.start(t); src.stop(t + len + 0.02);
}

/** Une petite bulle d'eau qui remonte : la voix « Bulle » de Brio (v2.5, choisie par l'équipe). Aucune mélodie chantée. */
function bloup({ f = 300, f2 = 820, at = 0, len = 0.16, vol = 0.16 }) {
  const a = ac(); const t = a.currentTime + at;
  const o = a.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + len * 0.8);
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + len + 0.05);
}
/** Son bonjour : deux bloups qui montent. */
export function hello(at = 0) {
  if (!enabled) return;
  try { bloup({ at }); bloup({ f: 600, f2: 1300, at: at + 0.2, len: 0.12, vol: 0.07 }); } catch { /* son indisponible */ }
}
/** Quand il parle : de petits bloups feutrés. */
export function babble(syllables = 0, at = 0) {
  if (!enabled) return;
  try {
    const n = syllables || 4 + Math.floor(Math.random() * 3); let t = at;
    for (let i = 0; i < n; i++) { const f = 260 + Math.random() * 160; bloup({ f, f2: f * (1.4 + Math.random() * 0.5), at: t, len: 0.09, vol: 0.08 }); t += 0.08 + Math.random() * 0.05; }
  } catch { /* son indisponible */ }
}
/** Ancien nom gardé pour compatibilité : c'est maintenant le bonjour « Bulle ». */
export const signature = hello;

const SFX = {
  wave: () => hello(),
  jump: () => { note({ f: 180, f2: 720, len: 0.32, type: 'sine', vol: 0.11, vib: 22 }); note({ f: 720, f2: 260, at: 0.72, len: 0.18, type: 'sine', vol: 0.07 }); },
  bounce: () => [0, 0.28].forEach((at, i) => note({ f: 300 - i * 60, f2: 620 - i * 120, at, len: 0.14, type: 'sine', vol: 0.08 })),
  spin: () => noise({ len: 0.8, from: 400, to: 4000, q: 3, vol: 0.06 }),
  wiggle: () => babble(2),
  look: () => [0, 0.5].forEach((at) => note({ f: 1300, f2: 1500, at, len: 0.05, type: 'sine', vol: 0.03 })),
  shake: () => note({ f: 220, f2: 140, len: 0.35, type: 'square', vol: 0.04, vib: 30, lp: 1200 }),
  surprise: () => note({ f: 400, f2: 1600, len: 0.18, type: 'sine', vol: 0.08 }),
  party: () => [523, 659, 784, 1047, 1319].forEach((f, i) => note({ f, at: i * 0.08, len: i === 4 ? 0.4 : 0.12, type: 'triangle', vol: 0.08, vib: i === 4 ? 10 : 0 })),
  dance: () => [784, 988, 784, 659, 784, 988, 1175].forEach((f, i) => note({ f, at: i * 0.26, len: 0.16, type: 'square', vol: 0.03, lp: 2400 })),
  music: () => { const mel = [659, 784, 880, 784, 659, 587, 659, 523]; mel.forEach((f, i) => { note({ f, at: i * 0.3, len: 0.25, type: 'triangle', vol: 0.06 }); note({ f: f / 2, at: i * 0.3, len: 0.2, type: 'sine', vol: 0.05 }); }); },
  fly: () => { noise({ len: 2.6, from: 300, to: 900, q: 0.7, vol: 0.05, type: 'lowpass' }); note({ f: 300, f2: 900, len: 0.6, type: 'sawtooth', vol: 0.02, lp: 900 }); },
  point: () => note({ f: 900, f2: 1200, len: 0.08, type: 'sine', vol: 0.04 }),
  message: () => bloup({ f: 420, f2: 900, len: 0.1, vol: 0.07 }),
  blabla: () => babble(3),
  talk: () => {},
  walk: () => {},
  plug: () => { noise({ len: 0.08, from: 3000, to: 5000, q: 6, vol: 0.05 }); note({ f: 180, f2: 120, len: 0.08, type: 'square', vol: 0.03, lp: 800 }); },
  lowbat: () => [0, 0.35].forEach((at) => note({ f: 520, f2: 380, at, len: 0.18, type: 'sine', vol: 0.04 })),
  pew: () => { note({ f: 1900, f2: 160, len: 0.22, type: 'square', vol: 0.05, lp: 4000 }); note({ f: 2400, f2: 300, at: 0.02, len: 0.18, type: 'sawtooth', vol: 0.025 }); },
  laser: () => note({ f: 200, f2: 1200, len: 0.4, type: 'sawtooth', vol: 0.03, lp: 2000 }),
  charge0: () => note({ f: 523, len: 0.15, type: 'triangle', vol: 0.07 }),
  charge1: () => note({ f: 659, len: 0.15, type: 'triangle', vol: 0.07 }),
  charge2: () => note({ f: 784, len: 0.15, type: 'triangle', vol: 0.07 }),
  charge3: () => { note({ f: 1047, len: 0.35, type: 'triangle', vol: 0.09, vib: 12 }); note({ f: 1568, at: 0.08, len: 0.3, type: 'sine', vol: 0.05 }); },
  charge: () => { noise({ len: 0.25, from: 2000, to: 6000, q: 8, vol: 0.05 }); note({ f: 60, f2: 120, at: 0.05, len: 0.2, type: 'square', vol: 0.03, lp: 600 }); },
  panic: () => { for (let i = 0; i < 6; i++) note({ f: i % 2 ? 770 : 960, at: i * 0.42, len: 0.4, type: 'sawtooth', vol: 0.035, lp: 2200 }); },
  sursaut: () => { bloup({ f: 300, f2: 1200, len: 0.12, vol: 0.1 }); },
  doze: () => { for (let i = 0; i < 2; i++) noise({ at: i * 1.4, len: 1.1, from: 180, to: 420, q: 4, vol: 0.05 }); },
  miam: () => [0, 0.09].forEach((at) => note({ f: 260, f2: 200, at, len: 0.07, type: 'square', vol: 0.04, lp: 900 })),
  eat: () => {},
  atchoum: () => { noise({ len: 0.35, from: 3000, to: 900, q: 1, vol: 0.12 }); note({ f: 700, f2: 300, len: 0.3, type: 'triangle', vol: 0.06 }); },
  sneeze: () => [0, 0.4, 0.8].forEach((at, i) => note({ f: 500 + i * 120, f2: 700 + i * 150, at, len: 0.25, type: 'sine', vol: 0.03 })),
  stretch: () => note({ f: 300, f2: 700, len: 0.8, type: 'triangle', vol: 0.05, vib: 6 }),
  yawn: () => note({ f: 520, f2: 260, len: 1.1, type: 'triangle', vol: 0.05, vib: 5 }),
  think: () => [0, 0.5, 1.0].forEach((at) => note({ f: 330, f2: 360, at, len: 0.3, type: 'sine', vol: 0.04 })),
  search: () => [0, 0.15].forEach((at) => note({ f: 1400, at, len: 0.06, type: 'sine', vol: 0.04 })),
  wriggle: () => { for (let i = 0; i < 5; i++) note({ f: 900 + Math.random() * 700, f2: 1500 + Math.random() * 600, at: i * 0.16, len: 0.08, type: 'square', vol: 0.025, lp: 3000 }); },
  drink: () => { for (let i = 0; i < 4; i++) note({ f: 300 + i * 40, f2: 500, at: i * 0.18, len: 0.1, type: 'sine', vol: 0.05 }); noise({ at: 1.9, len: 0.4, from: 4000, to: 800, q: 6, vol: 0.06 }); },
  dizzy: () => note({ f: 900, f2: 300, len: 1.2, type: 'sine', vol: 0.04, vib: 7 }),
  coffee: () => noise({ len: 0.6, from: 600, to: 1200, q: 3, vol: 0.03 }),
  juggle: () => [0, 0.24, 0.48, 0.72].forEach((at) => note({ f: 700, f2: 900, at, len: 0.06, type: 'sine', vol: 0.03 })),
  clean: () => [0, 0.2, 0.4, 0.6].forEach((at) => noise({ at, len: 0.15, from: 2500, to: 5000, q: 5, vol: 0.03 })),
  vacation: () => hello(),
  peek: () => note({ f: 600, f2: 1300, len: 0.2, type: 'sine', vol: 0.06 }),
  shiver: () => note({ f: 200, len: 1.2, type: 'square', vol: 0.025, vib: 25, lp: 700 }),
  read: () => noise({ len: 0.25, from: 1500, to: 3000, q: 2, vol: 0.03 }),
};
export function sfx(name) { if (!enabled || !SFX[name]) return; try { SFX[name](); } catch { /* son indisponible */ } }

// Chaque geste joue son bruitage.
if (typeof window !== 'undefined') window.addEventListener('factorama:brio-geste', (e) => sfx(e.detail?.name));
