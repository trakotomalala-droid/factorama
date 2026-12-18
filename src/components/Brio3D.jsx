/*
 * Brio en 3D dans l'application. three.js et anime.js ne se chargent qu'au premier Brio affiché.
 * Si la 3D est coupée (Mon espace) ou si l'ordinateur ne sait pas l'afficher, on garde le dessin SVG.
 */
import { useEffect, useRef, useState } from 'react';

let enabled = true;
let mod = null;
const listeners = new Set();
/** Allume ou coupe la 3D pour tous les Brio (préférence « Brio en 3D »). */
export function setBrio3D(on) { if (enabled !== on) { enabled = on; listeners.forEach((f) => f()); } }

let glOk = null;
function webgl() {
  if (glOk === null) { try { const c = document.createElement('canvas'); glOk = !!(window.WebGL2RenderingContext && c.getContext('webgl2')); } catch { glOk = false; } }
  return glOk;
}
export function loadBrio3D() {
  if (!mod) mod = import('../brio3d/stage.js').catch((e) => { mod = null; throw e; });
  return mod;
}

/** true quand la 3D est allumée et possible. */
export function useBrio3D() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((n) => n + 1); listeners.add(f); return () => listeners.delete(f); }, []);
  return enabled && webgl();
}

/** La mascotte vivante. ctl reçoit la télécommande (setMood, play, setAsleep, setOutfit, poke). */
export function BrioLive3D({ mood, pulse, outfit, skin = 'classique', asleep, onFail, ctlRef, calm = false, className = '' }) {
  const cv = useRef(null);
  const live = useRef(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let off = false;
    loadBrio3D().then((m) => {
      if (off || !cv.current) return;
      try { live.current = m.createLive(cv.current, { calm }); if (ctlRef) ctlRef.current = live.current; setReady(true); } catch (e) { console.warn('Brio 3D', e); onFail?.(); }
    }).catch((e) => { console.warn('Brio 3D', e); onFail?.(); });
    return () => { off = true; live.current?.dispose(); live.current = null; if (ctlRef) ctlRef.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready) live.current?.setMood(mood); }, [mood, pulse, ready]);
  useEffect(() => { if (ready) live.current?.setSkin(skin); }, [skin, ready]);
  useEffect(() => { if (ready) live.current?.setOutfit(outfit); }, [outfit, skin, ready]);
  useEffect(() => { if (ready) live.current?.setAsleep(!!asleep); }, [asleep, ready]);
  return <canvas ref={cv} className={`brio3d-live ${className} ${ready ? 'on' : ''}`} aria-hidden="true" />;
}

/** La grande tête de face, derrière l'écran du grand écran. */
export function BrioFaceCanvas({ onFail }) {
  const cv = useRef(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let off = false; let face = null;
    loadBrio3D().then((m) => {
      if (off || !cv.current) return;
      try { face = m.createFace(cv.current); setReady(true); } catch (e) { console.warn('Brio 3D', e); onFail?.(); }
    }).catch((e) => { console.warn('Brio 3D', e); onFail?.(); });
    return () => { off = true; face?.dispose(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={cv} className={`brio-face-head brio3d-face ${ready ? 'on' : ''}`} aria-hidden="true" />;
}

/** Une image fixe de Brio en 3D (listes vides, visite guidée, Pong, fêtes…). Même usage qu'une balise img. */
export function BrioStill({ mood = 'neutre', width = 110, height, outfit = '', alt = '', className, style, ...rest }) {
  const on = useBrio3D();
  if (height == null) height = Math.round(Number(width) * 0.92);
  const [src, setSrc] = useState(null);
  useEffect(() => {
    if (!on) { setSrc(null); return undefined; }
    let off = false;
    loadBrio3D().then((m) => { if (!off) setSrc(m.snapshot(mood, { width: Number(width) || 110, height: Number(height) || Number(width) || 100, outfit })); }).catch(() => {});
    return () => { off = true; };
  }, [on, mood, width, height, outfit]);
  return (
    <img
      {...rest}
      src={src || `./brio/brio-${mood}.svg`}
      alt={alt}
      width={width}
      height={height}
      className={`${className || ''} ${src ? 'brio3d-still' : ''}`.trim()}
      style={style}
      draggable="false"
    />
  );
}
