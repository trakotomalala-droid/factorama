// La tête de Brio en grand : menus et jeux s'affichent sur l'écran noir en losange de son visage.
import { useEffect, useRef, useState } from 'react';
import { BrioFaceCanvas, useBrio3D } from './Brio3D.jsx';

/*
 * Repères mesurés sur public/brio/brio-tete.webp (391 × 330, à l'échelle 2) :
 * centre de l'écran à 48,2 % / 48,9 %, diagonales ≈ 64 % de la largeur, légère inclinaison (3D).
 */
export const SCREEN_TILT = 46; // degrés : 45 + l'inclinaison de la tête

/** Les 9 cases d'une grille 3 × 3 tournée de 45° : ordre de lecture, de haut en bas, comme sur la maquette. */
export const DIAMOND = [
  [1, 1], // haut
  [2, 1], [1, 2], // 2e rangée : gauche, droite
  [3, 1], [2, 2], [1, 3], // milieu : gauche (œil), centre, droite (œil)
  [3, 2], [2, 3], // 4e rangée
  [3, 3], // bas
];
// Position à l'écran (x vers la droite, y vers le bas) de chaque case, pour les flèches du clavier.
const VIS = DIAMOND.map(([r, c]) => [c - r, c + r]);
const DIRS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
export function nextTile(i, key, ok = () => true) {
  const d = DIRS[key]; if (!d) return i;
  let best = i; let score = Infinity;
  VIS.forEach(([x, y], j) => {
    const dx = x - VIS[i][0]; const dy = y - VIS[i][1];
    const along = dx * d[0] + dy * d[1];
    if (j === i || along <= 0 || !ok(j)) return;
    const s = along + Math.abs(dx * d[1] - dy * d[0]) * (d[1] ? 0.8 : 1.5); // haut/bas : rangée voisine ; gauche/droite : même rangée
    if (s < score) { score = s; best = j; }
  });
  return best;
}

/** Les yeux de Brio, qui brillent derrière les tuiles (et clignent). */
export function BrioEyes({ kind = 'happy' }) {
  return (
    <span className={`brio-eyes ${kind}`} aria-hidden="true">
      <svg viewBox="-50 -20 100 40">
        {kind === 'happy'
          ? <><path d="M-37 4 Q-30 -8 -23 4" /><path d="M23 4 Q30 -8 37 4" /></>
          : <><ellipse cx="-30" cy="0" rx="5" ry="8" /><ellipse cx="30" cy="0" rx="5" ry="8" /></>}
      </svg>
    </span>
  );
}

/**
 * La tête agrandie. children : ce qui s'affiche DANS l'écran en losange (grille de tuiles, jeu…).
 * text : un petit texte bien droit au centre de l'écran. caption : la légende et les boutons sous la tête.
 */
export function BrioHead({ label, children, text, textLow, caption, eyes, onClose }) {
  const box = useRef(null);
  const on3d = useBrio3D();
  const [fail, setFail] = useState(false);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    const prev = document.activeElement;
    box.current?.querySelector('button, canvas')?.focus({ preventScroll: true });
    return () => { window.removeEventListener('keydown', k); if (prev?.focus) prev.focus({ preventScroll: true }); };
  }, [onClose]);
  return (
    <div className="brio-face-wrap" role="dialog" aria-modal="true" aria-label={label} onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }}>
      <div ref={box} className="brio-face" onClick={(e) => e.stopPropagation()} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}>
        {on3d && !fail ? <BrioFaceCanvas onFail={() => setFail(true)} /> : <img className="brio-face-head" src="./brio/brio-tete.webp" alt="" draggable="false" />}
        <div className="brio-dscreen" style={{ '--tilt': `${SCREEN_TILT}deg` }}>
          {eyes && <span className="brio-eyes-layer"><BrioEyes kind={eyes} /></span>}
          {children}
        </div>
        {text && <div className={`brio-dtext ${textLow ? 'low' : ''}`} role="status">{text}</div>}
      </div>
      {caption && <div className="brio-face-caption" onClick={(e) => e.stopPropagation()}>{caption}</div>}
    </div>
  );
}

/** Une grille de tuiles en losange. items : [{ key, icon, label, onClick, hot, badge, title }] (9 au plus, null = case vide). */
export function DiamondGrid({ items, focus, setFocus }) {
  const refs = useRef([]);
  useEffect(() => { refs.current[focus]?.focus({ preventScroll: true }); }, [focus]);
  return (
    <div className="brio-dgrid">
      {items.slice(0, 9).map((it, i) => it && (
        <button
          key={it.key}
          ref={(el) => { refs.current[i] = el; }}
          type="button"
          className={`brio-dtile ${it.hot ? 'hot' : ''} ${focus === i ? 'on' : ''}`}
          style={{ gridRow: DIAMOND[i][0], gridColumn: DIAMOND[i][1] }}
          aria-label={it.title || it.label}
          onMouseEnter={() => setFocus(i)}
          onFocus={() => setFocus(i)}
          onKeyDown={(e) => { if (DIRS[e.key]) { e.preventDefault(); setFocus(nextTile(i, e.key, (j) => !!items[j])); } }}
          onClick={it.onClick}
        >
          <span className="in">{it.icon}<i>{it.label}</i>{it.badge ? <span className="dbadge">{it.badge}</span> : null}</span>
        </button>
      ))}
    </div>
  );
}
