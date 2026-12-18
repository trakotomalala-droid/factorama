// Petits outils du navigateur (téléchargement, copie, son).
import { hello } from './brioSound.js';

export function download(filename, content, mime = 'text/csv;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([mime.startsWith('text/csv') ? '﻿' + content : content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* repli ci-dessous */ }
  // Sur un réseau local en http, le presse-papiers moderne peut être bloqué : on passe par une zone de texte.
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

let ctx;
const audio = () => { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
function tone(a, { f, f2, at = 0, len = 0.2, type = 'sine', vol = 0.12 }) {
  const o = a.createOscillator(); const g = a.createGain();
  const t = a.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + len + 0.03);
}
/**
 * Petits sons générés par le navigateur (aucun fichier, rien ne sort du bureau).
 * soft : notification · urgent : brief urgent ou oral (trois notes qui montent) · party : fête · send : message envoyé · brio : la voix de Brio
 * pong / wall / score / win / lose : le jeu de Pong.
 */
export function ding(kind = 'soft') {
  // La voix de Brio suit son propre interrupteur (Voix de Brio) : elle ne passe jamais par les sons de travail.
  if (kind === 'brio') { hello(); return; }
  try {
    const a = audio();
    const seq = {
      soft: [{ f: 740 }, { f: 988, at: 0.11 }],
      urgent: [{ f: 880 }, { f: 1175, at: 0.11 }, { f: 1480, at: 0.22, len: 0.3 }],
      party: [{ f: 523 }, { f: 659, at: 0.1 }, { f: 784, at: 0.2 }, { f: 1047, at: 0.3, len: 0.35 }],
      send: [{ f: 420, f2: 980, len: 0.13, vol: 0.09 }],
      pong: [{ f: 520, len: 0.06, type: 'square', vol: 0.05 }],
      wall: [{ f: 330, len: 0.05, type: 'square', vol: 0.04 }],
      score: [{ f: 660, f2: 330, len: 0.3, type: 'triangle', vol: 0.1 }],
      win: [{ f: 523 }, { f: 659, at: 0.12 }, { f: 784, at: 0.24 }, { f: 1047, at: 0.36, len: 0.5 }],
      lose: [{ f: 392, len: 0.25 }, { f: 330, at: 0.22, len: 0.25 }, { f: 262, at: 0.44, len: 0.45 }],
    }[kind] || [{ f: 740 }];
    for (const n of seq) tone(a, n);
  } catch { /* son indisponible : tant pis */ }
}
