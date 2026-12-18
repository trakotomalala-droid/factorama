/*
 * La voix et les bruitages de Brio (v2.4), entièrement synthétisés sur le poste (Web Audio) : aucun fichier son.
 * Sa signature, « bri-i-o ! », est toujours la même : on la reconnaît tout de suite, même dans un autre logiciel.
 * Chaque geste de Brio (événement « factorama:brio-geste ») joue son petit bruitage, si les sons sont permis.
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
export const setBrioSound = (on) => { enabled = !!on; };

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

/** La signature de Brio : « bri-i-o ! » (trois syllabes robotiques qui montent). */
export function signature(at = 0) {
  if (!enabled) return;
  try {
    note({ f: 620, f2: 1240, at, len: 0.09, type: 'square', vol: 0.045, fm: 0.6, fmRatio: 1.5, lp: 3200 });
    note({ f: 1180, f2: 980, at: at + 0.1, len: 0.07, type: 'square', vol: 0.04, fm: 0.4, lp: 3200 });
    note({ f: 880, f2: 1760, at: at + 0.19, len: 0.22, type: 'triangle', vol: 0.09, vib: 18, fm: 0.25, fmRatio: 3 });
    note({ f: 1760, at: at + 0.4, len: 0.12, type: 'sine', vol: 0.05 });
  } catch { /* son indisponible */ }
}
/** Il « parle » : un babil de petites syllabes, façon robot. */
export function babble(syllables = 6, at = 0) {
  if (!enabled) return;
  try {
    let t = at;
    for (let i = 0; i < syllables; i++) {
      const f = 520 + Math.random() * 900; const len = 0.05 + Math.random() * 0.08;
      note({ f, f2: f * (0.7 + Math.random() * 0.8), at: t, len, type: Math.random() < 0.5 ? 'square' : 'triangle', vol: 0.035, fm: 0.3 + Math.random() * 0.5, fmRatio: 1.5 + Math.random(), lp: 2600 });
      t += len + 0.02 + Math.random() * 0.05;
    }
  } catch { /* son indisponible */ }
}

const SFX = {
  wave: () => signature(),
  jump: () => { note({ f: 180, f2: 720, len: 0.32, type: 'sine', vol: 0.11, vib: 22 }); note({ f: 720, f2: 260, at: 0.72, len: 0.18, type: 'sine', vol: 0.07 }); },
  bounce: () => [0, 0.28].forEach((at, i) => note({ f: 300 - i * 60, f2: 620 - i * 120, at, len: 0.14, type: 'sine', vol: 0.08 })),
  spin: () => noise({ len: 0.8, from: 400, to: 4000, q: 3, vol: 0.06 }),
  wiggle: () => babble(3),
  look: () => [0, 0.5].forEach((at) => note({ f: 1300, f2: 1500, at, len: 0.05, type: 'sine', vol: 0.03 })),
  shake: () => note({ f: 220, f2: 140, len: 0.35, type: 'square', vol: 0.04, vib: 30, lp: 1200 }),
  surprise: () => note({ f: 400, f2: 1600, len: 0.18, type: 'sine', vol: 0.08 }),
  party: () => [523, 659, 784, 1047, 1319].forEach((f, i) => note({ f, at: i * 0.08, len: i === 4 ? 0.4 : 0.12, type: 'triangle', vol: 0.08, vib: i === 4 ? 10 : 0 })),
  dance: () => [784, 988, 784, 659, 784, 988, 1175].forEach((f, i) => note({ f, at: i * 0.26, len: 0.16, type: 'square', vol: 0.03, lp: 2400 })),
  music: () => { const mel = [659, 784, 880, 784, 659, 587, 659, 523]; mel.forEach((f, i) => { note({ f, at: i * 0.3, len: 0.25, type: 'triangle', vol: 0.06 }); note({ f: f / 2, at: i * 0.3, len: 0.2, type: 'sine', vol: 0.05 }); }); },
  fly: () => { noise({ len: 2.6, from: 300, to: 900, q: 0.7, vol: 0.05, type: 'lowpass' }); note({ f: 300, f2: 900, len: 0.6, type: 'sawtooth', vol: 0.02, lp: 900 }); },
  point: () => signature(),
  message: () => babble(4),
  blabla: () => babble(3 + Math.floor(Math.random() * 3)),
  talk: () => {},
  pew: () => { note({ f: 1900, f2: 160, len: 0.22, type: 'square', vol: 0.05, lp: 4000 }); note({ f: 2400, f2: 300, at: 0.02, len: 0.18, type: 'sawtooth', vol: 0.025 }); },
  laser: () => note({ f: 200, f2: 1200, len: 0.4, type: 'sawtooth', vol: 0.03, lp: 2000 }),
  charge0: () => note({ f: 523, len: 0.15, type: 'triangle', vol: 0.07 }),
  charge1: () => note({ f: 659, len: 0.15, type: 'triangle', vol: 0.07 }),
  charge2: () => note({ f: 784, len: 0.15, type: 'triangle', vol: 0.07 }),
  charge3: () => { note({ f: 1047, len: 0.35, type: 'triangle', vol: 0.09, vib: 12 }); note({ f: 1568, at: 0.08, len: 0.3, type: 'sine', vol: 0.05 }); },
  charge: () => { noise({ len: 0.25, from: 2000, to: 6000, q: 8, vol: 0.05 }); note({ f: 60, f2: 120, at: 0.05, len: 0.2, type: 'square', vol: 0.03, lp: 600 }); },
  panic: () => { for (let i = 0; i < 6; i++) note({ f: i % 2 ? 770 : 960, at: i * 0.42, len: 0.4, type: 'sawtooth', vol: 0.035, lp: 2200 }); },
  sursaut: () => { note({ f: 300, f2: 1400, len: 0.12, type: 'square', vol: 0.05, lp: 3000 }); babble(2, 0.15); },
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
  vacation: () => signature(),
  peek: () => note({ f: 600, f2: 1300, len: 0.2, type: 'sine', vol: 0.06 }),
  shiver: () => note({ f: 200, len: 1.2, type: 'square', vol: 0.025, vib: 25, lp: 700 }),
  read: () => noise({ len: 0.25, from: 1500, to: 3000, q: 2, vol: 0.03 }),
};
export function sfx(name) { if (!enabled || !SFX[name]) return; try { SFX[name](); } catch { /* son indisponible */ } }

// Chaque geste joue son bruitage.
if (typeof window !== 'undefined') window.addEventListener('factorama:brio-geste', (e) => sfx(e.detail?.name));
