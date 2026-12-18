/*
 * Les trois façons d'afficher Brio en 3D :
 *  - createLive(canvas) : la mascotte vivante (humeurs, gestes, numéros, il suit la souris des yeux) ;
 *  - createFace(canvas) : la grande tête de face du grand écran (menus, Pong), les reflets suivent la souris ;
 *  - snapshot(mood)     : une image fixe (PNG) pour toutes les autres petites apparitions de Brio.
 * Animations : anime.js (timelines). Rendu : three.js, à 30 images/s au plus, arrêté quand l'onglet est caché.
 */
import { animate, createTimeline, stagger } from 'animejs';
import { THREE, buildBrio, buildScene, makeRenderer } from './model.js';
import { createEffects, cup, grip, plug, table } from './props.js';
import { SKINS } from './tenues.js';

export const MOOD_EYES = { neutre: 'round', accueil: 'happy', succes: 'star', erreur: 'x', attente: 'sleepy', notification: 'round', 'brief-oral': 'happy' };
const DPR = () => Math.min(2, window.devicePixelRatio || 1);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const done = (tl) => new Promise((res) => { tl.then(() => res()); });

/** Une pose fixe par humeur (pour les images et le point de départ des gestes). */
function pose(b, mood) {
  const { armL, armR, head, bodyPivot } = b.parts;
  armL.rotation.set(0, 0, armL.userData.rest); armR.rotation.set(0, 0, armR.userData.rest);
  head.rotation.set(0, 0, 0); bodyPivot.rotation.set(0, 0, 0);
  b.setEyes(MOOD_EYES[mood] || 'round');
  if (mood === 'accueil') { armR.rotation.z = 2.3; head.rotation.z = -0.08; }
  if (mood === 'succes') { armL.rotation.z = -2.5; armR.rotation.z = 2.5; }
  if (mood === 'erreur') { head.rotation.z = 0.14; armL.rotation.z = -0.12; armR.rotation.z = 0.12; }
  if (mood === 'attente') { head.rotation.x = 0.12; head.rotation.z = 0.1; }
  if (mood === 'notification') { armR.rotation.z = 2.0; armR.rotation.x = -0.4; }
  if (mood === 'brief-oral') { armR.rotation.set(-1.1, 0, 1.0); head.rotation.z = -0.06; }
}

/* =========================================================================================
 * La mascotte vivante
 * ========================================================================================= */
export function createLive(canvas, { onReady, calm = false } = {}) {
  const renderer = makeRenderer({ canvas, alpha: true, shadow: true });
  renderer.setPixelRatio(DPR());
  const scene = buildScene(renderer, { shadow: true });
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 200);
  const b = buildBrio();
  scene.add(b.root);
  b.root.rotation.y = -0.3;
  const { bodyPivot, body, head, eyes, eyeKinds, armL, armR, outfits, props, dots } = b.parts;
  const E = createEffects(scene, b); // v2.5 : réacteurs bleus, fumée, notes, étincelles
  const temp = []; // accessoires posés le temps d'un geste (retirés à la fin, même si le geste est interrompu)
  const attach = (parent, obj) => { parent.add(obj); temp.push(() => parent.remove(obj)); return obj; };
  const ticks = new Set(); // petites animations image par image d'un geste (vapeur, marche…)
  let screen = null; // v2.5 : un dessin sur l'écran de points, image par image (batterie…)

  // Cadrage : Brio debout en bas du cadre, de la place au-dessus pour sauter.
  const frame = () => {
    const w = canvas.clientWidth || 200; const h = canvas.clientHeight || 200;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    const k = 3.9 / 98; // unités par pixel : Brio (≈ 3,9 de haut) occupe ≈ 98 px
    const visH = h * k; const d = visH / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const cy = -18 * k + visH / 2; // les pieds à 18 px du bas
    camera.position.set(0, cy + 0.9, d); camera.lookAt(0, cy, 0); camera.updateProjectionMatrix();
  };
  frame();
  const ro = new ResizeObserver(frame); ro.observe(canvas);

  // Il suit la souris des yeux (et un peu de la tête).
  const look = { x: 0, y: 0 }; const extra = { hx: 0, hy: 0, turn: 0 }; let moved = 0;
  const onMove = (e) => {
    moved = performance.now();
    const r = canvas.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height * 0.45;
    look.x = Math.max(-1, Math.min(1, (e.clientX - cx) / 500)); look.y = Math.max(-1, Math.min(1, (e.clientY - cy) / 400));
  };
  window.addEventListener('pointermove', onMove, { passive: true });

  // Un geste remplacé par un autre s'arrête net à sa prochaine pause (gen change) : deux gestes ne se battent jamais.
  let gen = 0;
  const STOP = new Error('geste interrompu');
  const wait = (ms) => { const g = gen; return new Promise((r, j) => setTimeout(() => (g === gen ? r() : j(STOP)), ms)); };
  const done = (tl) => { const g = gen; return new Promise((r, j) => { tl.then(() => (g === gen ? r() : j(STOP))); }); };
  let gname = ''; let busy = 0; let asleep = false; let disposed = false; let current = null;
  const reset = (ms = 450) => {
    animate(armL.rotation, { x: 0, y: 0, z: armL.userData.rest, duration: ms, ease: 'outElastic(1, .7)' });
    animate(armR.rotation, { x: 0, y: 0, z: armR.userData.rest, duration: ms, ease: 'outElastic(1, .7)' });
    animate(bodyPivot.rotation, { x: 0, z: 0, duration: ms, ease: 'outQuad' });
    animate(bodyPivot.position, { x: 0, y: 0, z: 0, duration: ms, ease: 'outQuad' });
    animate(bodyPivot.scale, { x: 1, y: 1, z: 1, duration: ms, ease: 'outElastic(1, .5)' });
    animate(head.position, { y: 2.75, duration: ms, ease: 'outQuad' });
    animate(head.rotation, { z: 0, duration: ms, ease: 'outQuad' });
    animate(extra, { hx: 0, hy: 0, duration: ms, ease: 'outQuad' });
    animate(b.root.position, { x: 0, z: 0, duration: ms, ease: 'outQuad' });
    animate(eyes.scale, { x: 1, y: 1, duration: ms });
  };
  const run = async (fn) => {
    if (busy) cleanup(); // un geste en remplace un autre : on range ses accessoires
    gen += 1;
    const id = Symbol('move'); current = id; busy += 1;
    try { await fn(); } catch { /* geste interrompu */ }
    busy -= 1;
    if (current === id && !disposed) { cleanup(); reset(); b.setProp('casque', false); b.setProp('eclair', false); b.setProp('jet', false); if (!asleep) b.setEyes(mood === 'attente' ? 'round' : MOOD_EYES[mood] || 'round'); }
  };
  function cleanup() {
    temp.splice(0).forEach((f) => { try { f(); } catch { /* rien */ } });
    ticks.clear(); screen = null; eyes.visible = true; E.jets(false); reset(300);
    const ex = b.extra || {}; // les pièces de la tenue reprennent leur place si un geste a été interrompu
    if (ex.saber) ex.saber.userData.blade.scale.set(1, 1, 1);
    if (ex.hand) { if (ex.hand.userData.rest) ex.hand.rotation.copy(ex.hand.userData.rest); ex.hand.userData.twirl.rotation.set(0, 0, 0); }
    if (ex.shieldRest) { ex.shield.position.copy(ex.shieldRest.p); ex.shield.rotation.copy(ex.shieldRest.r); }
    if (ex.kunai) ex.kunai.rotation.set(0, 0, 0);
    if (ex.setPower) ex.setPower(0.45);
    D.forEach((d) => { d.v = 0; });
  }
  const arms = (l, r, ms, ease = 'inOutSine') => [
    animate(armL.rotation, { z: l, duration: ms, ease }), animate(armR.rotation, { z: r, duration: ms, ease }),
  ];

  /* ---------- v2.4 : l'écran vivant (grille de points, à la manière d'anime.js) ---------- */
  const grid = [dots.n, dots.n];
  const D = dots.list;
  let fxCount = 0; // > 0 : un effet tourne, on dessine à pleine vitesse
  const fxDone = (a) => { fxCount += 1; const end = () => { fxCount = Math.max(0, fxCount - 1); }; a.then?.(end); return a; };
  const TINTS = { rouge: [1, 0.3, 0.28], bleu: [0.55, 0.85, 1], vert: [0.25, 1, 0.55], or: [1, 0.8, 0.3], rose: [1, 0.45, 0.65], blanc: [1, 1, 1] };
  const tint = (name) => { const t = TINTS[name] || TINTS.rouge; dots.tint.r = t[0]; dots.tint.g = t[1]; dots.tint.b = t[2]; };
  const FX = {
    /** Une onde qui part du centre (ou d'un point) : changement d'expression, notification. */
    ripple: (color = 'rouge', from = 'center', power = 1) => { tint(color); return fxDone(animate(D, { v: [0, power, 0], duration: 900, ease: 'outQuad', delay: stagger(26, { grid, from }) })); },
    /** Une vague de gauche à droite qui ondule : quand il parle. */
    talk: (ms = 2200) => { tint('blanc'); const loops = Math.max(1, Math.round(ms / 700)); return fxDone(animate(D, { v: [0, 0.55, 0], duration: 700, ease: 'inOutSine', loop: loops - 1, delay: stagger([0, 420], { grid, from: 'first', axis: 'x' }) })); },
    /** Une ligne de balayage qui monte et descend : recherche. */
    scan: () => { tint('bleu'); return fxDone(animate(D, { v: [0, 0.9, 0], duration: 600, ease: 'inOutSine', delay: stagger(55, { grid, from: 'first', axis: 'y' }) })); },
    /** Toute la grille clignote en rouge : alerte. */
    alarm: (times = 6) => { tint('rouge'); return fxDone(animate(D, { v: [0, 1.2, 0], duration: 420, loop: times - 1, ease: 'inOutQuad', delay: stagger(8, { grid, from: 'center' }) })); },
    /** Le remplissage du bas vers le haut : recharge. */
    fill: (ms = 3000) => { tint('vert'); return fxDone(animate(D, { v: [0, 0.8], duration: 500, ease: 'outQuad', delay: stagger(ms / dots.n, { grid, from: 'last', axis: 'y' }) })); },
    clear: (ms = 500) => fxDone(animate(D, { v: 0, duration: ms, ease: 'outQuad', delay: stagger(6, { grid, from: 'random' }) })),
    /** Un égaliseur qui bat la mesure : musique. */
    eq: (beats = 10) => { tint('rose'); const tl = createTimeline({ defaults: { ease: 'outQuad' } }); for (let i = 0; i < beats; i++) { const h = Array.from({ length: dots.n }, () => Math.random()); tl.add(D, { v: (d) => ((dots.n - 1 - d.r) / dots.n < h[d.c] ? 0.75 : 0), duration: 260 }); } tl.add(D, { v: 0, duration: 300 }); return fxDone(tl); },
    /** Des étincelles au hasard : quand il est content. */
    sparkle: (color = 'or') => { tint(color); const pick = D.filter((d) => d.inside && Math.random() < 0.28); return fxDone(animate(pick, { v: [0, 1.1, 0], duration: 700, delay: stagger(14, { from: 'random' }) })); },
    /** Un cœur dessiné en points. */
    heart: () => { tint('rose'); return fxDone(animate(D, { v: (d) => { const x = d.x / 0.75; const y = d.y / 0.75 - 0.1; return (x * x + y * y - 0.3) ** 3 - x * x * y * y * y < 0 ? 1 : 0; }, duration: 500, ease: 'outBack(2)', delay: stagger(10, { grid, from: 'center' }) })); },
  };
  // Les yeux ne changent plus d'un coup : ils s'écrasent et rebondissent, et l'écran fait une onde.
  const rawEyes = b.setEyes;
  b.setEyes = (k) => {
    if (k === b.eyeKind) return;
    rawEyes(k);
    if (disposed || asleep) return;
    animate(eyes.scale, { x: [1.35, 1], y: [0.15, 1], duration: 620, ease: 'outElastic(1, .45)' });
    if (k !== 'closed' && k !== 'sleepy') FX.ripple(k === 'heart' ? 'rose' : k === 'x' || k === 'angry' ? 'rouge' : k === 'star' ? 'or' : 'bleu', 'center', 0.7);
  };

  // Gestes tenus (recherche, tortillement pendant qu'on le déplace) : ils durent jusqu'à release().
  let held = null;
  const holding = (name) => held === name && !disposed;
  const emit = (name) => { try { window.dispatchEvent(new CustomEvent('factorama:brio-geste', { detail: { name } })); } catch { /* rien */ } };

  /* ---------- Les gestes ---------- */
  const M = {
    wave: () => done(createTimeline({ defaults: { ease: 'inOutSine' } })
      .add(armR.rotation, { z: 2.4, duration: 320, ease: 'outBack(2)' })
      .add(head.rotation, { z: -0.12, duration: 320 }, '<<')
      .add(armR.rotation, { z: [2.4, 1.85, 2.4, 1.85, 2.4], duration: 900 })),
    jump: () => done(createTimeline()
      .add(bodyPivot.scale, { y: 0.84, x: 1.08, z: 1.08, duration: 170, ease: 'outQuad' })
      .add(bodyPivot.scale, { y: 1.06, x: 0.96, z: 0.96, duration: 160 })
      .add(bodyPivot.position, { y: 1.5, duration: 360, ease: 'outCubic' }, '<<')
      .add(armL.rotation, { z: -2.4, duration: 300 }, '<<').add(armR.rotation, { z: 2.4, duration: 300 }, '<<')
      .add(b.root.rotation, { y: `+=${Math.PI * 2}`, duration: 720, ease: 'inOutCubic' }, '<<')
      .add(bodyPivot.position, { y: 0, duration: 380, ease: 'inQuad' })
      .add(bodyPivot.scale, { y: 0.88, x: 1.06, z: 1.06, duration: 120 })
      .add(bodyPivot.scale, { y: 1, x: 1, z: 1, duration: 550, ease: 'outElastic(1, .5)' })),
    spin: () => done(createTimeline()
      .add(bodyPivot.scale, { y: 0.9, duration: 150 })
      .add(b.root.rotation, { y: `+=${Math.PI * 2}`, duration: 950, ease: 'inOutBack(1.2)' })
      .add(bodyPivot.scale, { y: 1, duration: 400, ease: 'outElastic(1, .5)' }, '<<')),
    look: () => done(createTimeline({ defaults: { ease: 'inOutSine' } })
      .add(extra, { hy: -0.7, duration: 420 }).add(extra, { hy: -0.7, duration: 250 })
      .add(extra, { hy: 0.7, duration: 600 }).add(extra, { hy: 0.7, duration: 250 })
      .add(extra, { hy: 0, duration: 400 })),
    wiggle: () => done(createTimeline({ defaults: { ease: 'inOutSine', duration: 110 } })
      .add(bodyPivot.rotation, { z: 0.1 }).add(bodyPivot.rotation, { z: -0.1 }).add(bodyPivot.rotation, { z: 0.08 })
      .add(bodyPivot.rotation, { z: -0.08 }).add(bodyPivot.rotation, { z: 0, duration: 300, ease: 'outElastic(1, .5)' })),
    bounce: () => done(createTimeline()
      .add(bodyPivot.position, { y: 0.6, duration: 220, ease: 'outQuad' })
      .add(bodyPivot.position, { y: 0, duration: 260, ease: 'outBounce' })
      .add(bodyPivot.position, { y: 0.35, duration: 180, ease: 'outQuad' })
      .add(bodyPivot.position, { y: 0, duration: 240, ease: 'outBounce' })),
    shake: () => done(createTimeline({ defaults: { duration: 90, ease: 'inOutSine' } })
      .add(extra, { hy: 0.35 }).add(extra, { hy: -0.35 }).add(extra, { hy: 0.3 }).add(extra, { hy: -0.3 }).add(extra, { hy: 0, duration: 200 })
      .add(head.rotation, { z: 0.14, duration: 300 })),
    dance: () => { b.setEyes('happy'); const tl = createTimeline({ defaults: { ease: 'inOutSine', duration: 260 } }); for (let i = 0; i < 6; i++) { const s = i % 2 ? -1 : 1; tl.add(bodyPivot.rotation, { z: 0.12 * s }).add(armL.rotation, { z: s > 0 ? -2.1 : -0.6 }, '<<').add(armR.rotation, { z: s > 0 ? 0.6 : 2.1 }, '<<').add(bodyPivot.position, { y: [0, 0.25, 0] }, '<<').add(head.rotation, { z: -0.1 * s }, '<<'); } return done(tl); },
    music: async () => { b.setProp('casque', true); b.setEyes('closed'); const tl = createTimeline({ defaults: { ease: 'inOutSine', duration: 300 } }); for (let i = 0; i < 12; i++) tl.add(head.rotation, { z: i % 2 ? 0.12 : -0.12 }).add(bodyPivot.position, { y: [0, 0.12, 0] }, '<<'); return done(tl); },
    drink: async () => {
      await done(createTimeline().add(armR.rotation, { z: 0.9, x: -1.5, duration: 500, ease: 'outBack(1.5)' }).add(extra, { hx: -0.25, duration: 400 }, '<<'));
      b.setEyes('closed'); await wait(1600);
      b.setProp('eclair', true); b.setEyes('x');
      await done(createTimeline({ defaults: { duration: 60 } }).add(bodyPivot.position, { x: [0, 0.08, -0.08, 0.06, -0.06, 0.04, -0.04, 0] , duration: 600 }).add(eyes.scale, { x: [1, 1.3, 1], y: [1, 1.3, 1], duration: 600 }, '<<'));
      animate(armR.rotation, { z: armR.userData.rest, x: 0, duration: 400 });
      await wait(1500); b.setProp('eclair', false); b.setEyes('spiral'); await wait(900);
    },
    dizzy: async () => { b.setEyes('spiral'); const tl = createTimeline({ defaults: { ease: 'inOutSine', duration: 420 } }); for (let i = 0; i < 8; i++) tl.add(head.rotation, { z: i % 2 ? 0.18 : -0.18 }).add(bodyPivot.rotation, { z: i % 2 ? -0.07 : 0.07 }, '<<'); return done(tl); },
    vacation: async () => {
      // Il fait demi-tour et part au loin… puis revient.
      await done(createTimeline().add(b.root.rotation, { y: Math.PI, duration: 500, ease: 'inOutSine' }));
      const walk = createTimeline({ defaults: { ease: 'inOutSine', duration: 180 } }); for (let i = 0; i < 10; i++) walk.add(bodyPivot.rotation, { z: i % 2 ? 0.08 : -0.08 }).add(bodyPivot.position, { y: [0, 0.15, 0] }, '<<');
      await Promise.all([done(walk), done(createTimeline().add(b.root.position, { z: -60, x: 1.2, duration: 1800, ease: 'inQuad' }))]);
      await wait(1600);
      b.root.rotation.y = 0.2; b.setEyes('happy');
      const back = createTimeline({ defaults: { ease: 'inOutSine', duration: 180 } }); for (let i = 0; i < 8; i++) back.add(bodyPivot.rotation, { z: i % 2 ? 0.08 : -0.08 }).add(bodyPivot.position, { y: [0, 0.15, 0] }, '<<');
      await Promise.all([done(back), done(createTimeline().add(b.root.position, { z: 0, x: 0, duration: 1400, ease: 'outQuad' }))]);
      await M.wave();
    },
    charge: async () => {
      b.setEyes('dots');
      const dots = eyeKinds.dots.children;
      const tl = createTimeline({ loop: 4 }); dots.forEach((d, i) => tl.add(d.scale, { x: [1, 1.7, 1], y: [1, 1.7, 1], z: [1, 1.7, 1], duration: 380 }, i * 130));
      animate(bodyPivot.position, { x: [0, 0.03, -0.03, 0], duration: 160, loop: 18 });
      await done(tl); b.setEyes('star'); await M.jump();
    },
    clean: async () => {
      await done(createTimeline().add(armR.rotation, { z: 1.7, x: -1.25, duration: 400, ease: 'outBack(1.5)' }));
      b.setEyes('closed');
      const tl = createTimeline({ defaults: { duration: 200, ease: 'inOutSine' } }); for (let i = 0; i < 8; i++) tl.add(armR.rotation, { z: i % 2 ? 1.7 : 2.25 }).add(head.rotation, { z: i % 2 ? 0.05 : -0.05 }, '<<');
      await done(tl); b.setEyes('star'); await wait(900);
    },
    juggle: async () => { b.setEyes('happy'); const tl = createTimeline({ defaults: { duration: 240, ease: 'inOutQuad' } }); for (let i = 0; i < 9; i++) tl.add(armL.rotation, { z: i % 2 ? -0.5 : -1.7, x: -0.5 }).add(armR.rotation, { z: i % 2 ? 1.7 : 0.5, x: -0.5 }, '<<'); return done(tl); },
    yawn: async () => {
      b.setEyes('sleepy');
      await done(createTimeline({ defaults: { ease: 'inOutSine' } })
        .add(armL.rotation, { z: -2.8, duration: 900 }).add(armR.rotation, { z: 2.8, duration: 900 }, '<<')
        .add(extra, { hx: -0.35, duration: 900 }, '<<').add(bodyPivot.scale, { y: 1.06, x: 0.97, z: 0.97, duration: 900 }, '<<')
        .add(eyes.scale, { y: 0.4, duration: 600 })
        .add(bodyPivot.scale, { y: 1, x: 1, z: 1, duration: 500 }));
      b.setEyes('closed'); await wait(500); b.setEyes('round');
    },
    coffee: async () => {
      b.setEyes('happy');
      await done(createTimeline({ defaults: { ease: 'inOutSine' } })
        .add(armR.rotation, { z: 0.7, x: -1.3, duration: 450 })
        .add(extra, { hx: -0.2, duration: 400 })
        .add(extra, { hx: -0.2, duration: 1200 })
        .add(extra, { hx: 0, duration: 400 }).add(armR.rotation, { z: 0.5, x: -0.9, duration: 400 }, '<<'));
      b.setEyes('star'); await M.bounce();
    },
    read: async () => {
      await done(createTimeline({ defaults: { ease: 'inOutSine' } })
        .add(armL.rotation, { z: -0.6, x: -1.2, duration: 450 }).add(armR.rotation, { z: 0.6, x: -1.2, duration: 450 }, '<<')
        .add(extra, { hx: 0.3, duration: 450 }, '<<')
        .add(extra, { hy: -0.2, duration: 900 }).add(extra, { hy: 0.2, duration: 900 }).add(extra, { hy: -0.2, duration: 900 }).add(extra, { hy: 0, duration: 500 }));
    },
    peek: async () => {
      await done(createTimeline()
        .add(bodyPivot.scale, { y: 0.45, x: 1.15, z: 1.15, duration: 350, ease: 'inQuad' })
        .add(bodyPivot.position, { x: 0, duration: 600 }));
      b.setEyes('round');
      await done(createTimeline()
        .add(bodyPivot.scale, { y: 1.08, x: 0.95, z: 0.95, duration: 260, ease: 'outBack(3)' })
        .add(eyes.scale, { x: 1.4, y: 1.4, duration: 220, ease: 'outBack(3)' }, '<<')
        .add(extra, { hy: -0.6, duration: 500 }).add(extra, { hy: 0.6, duration: 700 }).add(extra, { hy: 0, duration: 400 })
        .add(bodyPivot.scale, { y: 1, x: 1, z: 1, duration: 500, ease: 'outElastic(1, .5)' }, '<<'));
    },
    shiver: async () => { b.setEyes('sad'); arms(-0.1, 0.1, 300); animate(bodyPivot.position, { x: [0, 0.05, -0.05, 0], duration: 120, loop: 28 }); await wait(3500); },
  };
  // Fête : tâche terminée, validation, livraison.
  M.party = async () => {
    b.setEyes('star');
    await done(createTimeline()
      .add(bodyPivot.scale, { y: 0.8, x: 1.1, z: 1.1, duration: 140, ease: 'outQuad' })
      .add(bodyPivot.position, { y: 2.2, duration: 380, ease: 'outCubic' })
      .add(bodyPivot.scale, { y: 1.08, x: 0.95, z: 0.95, duration: 160 }, '<<')
      .add(armL.rotation, { z: -2.7, duration: 260, ease: 'outBack(2)' }, '<<').add(armR.rotation, { z: 2.7, duration: 260, ease: 'outBack(2)' }, '<<')
      .add(bodyPivot.rotation, { x: -Math.PI * 2, duration: 640, ease: 'inOutCubic' }, '<<')
      .add(bodyPivot.position, { y: 0, duration: 360, ease: 'inQuad' })
      .add(bodyPivot.scale, { y: 0.86, x: 1.08, z: 1.08, duration: 110 })
      .add(bodyPivot.scale, { y: 1, x: 1, z: 1, duration: 520, ease: 'outElastic(1, .45)' }));
    bodyPivot.rotation.x = 0;
    await M.dance();
  };
  // En vol : réacteurs allumés, penché en avant, bras en arrière (le déplacement à l'écran est fait par la page).
  M.fly = async (ms = 3200) => {
    b.setProp('jet', true); b.setEyes('happy');
    animate(bodyPivot.position, { y: 0.6, duration: 300, ease: 'outQuad' });
    animate(bodyPivot.rotation, { x: 0.35, duration: 400, ease: 'outQuad' });
    arms(-0.9, 0.9, 300, 'outBack(2)');
    const wob = animate(bodyPivot.rotation, { z: [-0.12, 0.12], duration: 420, loop: true, alternate: true, ease: 'inOutSine' });
    await wait(ms);
    wob.pause(); b.setProp('jet', false);
    await done(createTimeline().add(bodyPivot.position, { y: 0, duration: 300, ease: 'inQuad' }).add(bodyPivot.rotation, { x: 0, z: 0, duration: 300 }, '<<')
      .add(bodyPivot.scale, { y: 0.88, x: 1.06, z: 1.06, duration: 110 }).add(bodyPivot.scale, { y: 1, x: 1, z: 1, duration: 480, ease: 'outElastic(1, .5)' }));
  };
  // Nouvelle tâche dispo : il montre la cloche du doigt et sautille.
  M.point = async () => {
    b.setEyes('round');
    await done(createTimeline()
      .add(armR.rotation, { z: 2.0, x: -0.5, duration: 260, ease: 'outBack(2)' })
      .add(extra, { hy: 0.5, hx: -0.15, duration: 260 }, '<<')
      .add(bodyPivot.position, { y: [0, 0.35, 0], duration: 360, ease: 'outQuad' })
      .add(bodyPivot.position, { y: [0, 0.35, 0], duration: 360, ease: 'outQuad' })
      .add(armR.rotation, { z: [2.0, 2.3, 2.0], duration: 500 }));
  };
  // Un message : il lit en penchant la tête, content.
  M.message = async () => { b.setEyes('happy'); await done(createTimeline().add(head.rotation, { z: [0, 0.2, -0.1, 0], duration: 800, ease: 'inOutSine' }).add(bodyPivot.position, { y: [0, 0.3, 0], duration: 380, ease: 'outQuad' }, '<<')); };
  M.surprise = () => done(createTimeline()
    .add(eyes.scale, { x: 1.5, y: 1.5, duration: 220, ease: 'outBack(3)' })
    .add(head.position, { y: 3.0, duration: 220, ease: 'outBack(3)' }, '<<')
    .add(head.position, { y: 2.75, duration: 600, ease: 'outElastic(1, .5)' })
    .add(eyes.scale, { x: 1, y: 1, duration: 400 }, '<<'));

  /* ---------- v2.4 : nouveaux gestes ---------- */
  // Il lévite, une loupe à l'écran, tant qu'on tape une recherche.
  M.search = async () => {
    b.setEyes('loupe');
    animate(bodyPivot.position, { y: 0.9, duration: 600, ease: 'outBack(1.6)' });
    arms(-1.1, 1.1, 500, 'outBack(2)');
    const float = animate(bodyPivot.position, { y: [0.9, 1.15], duration: 900, loop: true, alternate: true, ease: 'inOutSine' });
    const sway = animate(b.root.rotation, { z: [-0.06, 0.06], duration: 1300, loop: true, alternate: true, ease: 'inOutSine' });
    const look = animate(eyes.position, { x: [-0.12, 0.12], duration: 700, loop: true, alternate: true, ease: 'inOutSine' });
    temp.push(() => { [float, sway, look].forEach((a) => a.pause()); eyes.position.x = 0; b.root.rotation.z = 0; });
    while (holding('search')) { FX.scan(); await wait(1100); }
    float.pause(); sway.pause(); look.pause();
    animate(eyes.position, { x: 0, duration: 300 }); animate(b.root.rotation, { z: 0, duration: 400 });
    b.setEyes('star'); FX.sparkle('bleu');
    await done(createTimeline().add(bodyPivot.position, { y: 0, duration: 380, ease: 'inQuad' })
      .add(bodyPivot.scale, { y: 0.86, x: 1.08, z: 1.08, duration: 110 }).add(bodyPivot.scale, { y: 1, x: 1, z: 1, duration: 480, ease: 'outElastic(1, .5)' }));
  };
  // On le déplace : il se tortille, les bras en l'air, tant qu'on le tient.
  M.wriggle = async () => {
    b.setEyes('squint');
    const t1 = animate(bodyPivot.rotation, { z: [-0.22, 0.22], duration: 160, loop: true, alternate: true, ease: 'inOutSine' });
    const t2 = animate(armL.rotation, { z: [-2.6, -1.6], duration: 140, loop: true, alternate: true });
    const t3 = animate(armR.rotation, { z: [1.6, 2.6], duration: 150, loop: true, alternate: true });
    const t4 = animate(bodyPivot.scale, { y: [0.95, 1.08], x: [1.04, 0.96], duration: 180, loop: true, alternate: true });
    temp.push(() => [t1, t2, t3, t4].forEach((t) => t.pause()));
    let n = 0; while (holding('wriggle')) { if (n++ % 6 === 5) FX.ripple('rouge', 'random', 0.6); await wait(200); }
    [t1, t2, t3, t4].forEach((t) => t.pause());
    b.setEyes('spiral'); await M.wiggle(); await wait(500);
  };
  // Il somnole : la tête tombe… et il la remet en place d'un coup.
  M.doze = async () => {
    for (let i = 0; i < 3; i++) {
      b.setEyes('sleepy');
      await done(createTimeline().add(head.rotation, { x: 0.45, z: 0.1, duration: 1500 + i * 300, ease: 'inQuad' }).add(head.position, { y: 2.55, duration: 1500, ease: 'inQuad' }, '<<').add(armL.rotation, { z: -0.12, duration: 1500 }, '<<').add(armR.rotation, { z: 0.12, duration: 1500 }, '<<'));
      if (i === 2) { b.setEyes('closed'); await wait(1600); }
      emit('sursaut'); b.setEyes('big'); FX.ripple('blanc', 'center', 1);
      await done(createTimeline().add(head.rotation, { x: -0.15, z: 0, duration: 160, ease: 'outBack(3)' }).add(head.position, { y: 2.95, duration: 160, ease: 'outBack(3)' }, '<<')
        .add(head.rotation, { x: 0, duration: 500, ease: 'outElastic(1, .5)' }).add(head.position, { y: 2.75, duration: 500, ease: 'outElastic(1, .5)' }, '<<'));
      await M.shake(); await wait(700);
    }
  };
  // Panique : un brief urgent ! Le gyrophare sort de sa tête et tourne.
  M.panic = async (ms = 5200) => {
    const hat = b.outfit; if (hat && hat !== 'echarpe' && hat !== 'lunettes') b.setOutfit(''); // le gyrophare sort de la tête : on retire le chapeau
    b.setProp('gyro', true); b.setEyes('big');
    const g = props.gyro; g.scale.setScalar(0.01); g.position.y = 0.6;
    animate(g.scale, { x: 1, y: 1, z: 1, duration: 500, ease: 'outBack(2.5)' }); animate(g.position, { y: 1.0, duration: 500, ease: 'outBack(2)' });
    const spin = animate(g.userData.beam.rotation, { y: [0, Math.PI * 2], duration: 700, loop: true, ease: 'linear' });
    const glow = animate(g.userData.dome, { emissiveIntensity: [0.4, 2.2], duration: 350, loop: true, alternate: true });
    temp.push(() => { spin.pause(); glow.pause(); b.setProp('gyro', false); g.scale.setScalar(1); if (hat && !b.outfit) b.setOutfit(hat); });
    FX.alarm(Math.round(ms / 420));
    const hop = createTimeline({ defaults: { duration: 130, ease: 'inOutSine' } });
    for (let i = 0; i < Math.round(ms / 260); i++) hop.add(bodyPivot.position, { x: i % 2 ? 0.25 : -0.25, y: [0, 0.3, 0] }).add(armL.rotation, { z: i % 2 ? -2.7 : -1.8 }, '<<').add(armR.rotation, { z: i % 2 ? 1.8 : 2.7 }, '<<').add(head.rotation, { z: i % 2 ? 0.12 : -0.12 }, '<<');
    await done(hop);
    spin.pause(); glow.pause();
    await done(createTimeline().add(g.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 300, ease: 'inBack(2)' }));
    b.setProp('gyro', false); g.scale.setScalar(1); if (hat) b.setOutfit(hat);
  };
  // Des lasers pour se détendre : pew pew !
  M.laser = async () => {
    b.setEyes('angry');
    await done(createTimeline().add(bodyPivot.scale, { y: 0.9, x: 1.05, z: 1.05, duration: 250 }).add(extra, { hy: 0.5, hx: -0.15, duration: 300 }, '<<'));
    for (let i = 0; i < 4; i++) {
      const L = props.laser; L.rotation.set(-0.25 - Math.random() * 0.4, 0.5 + Math.random() * 0.8, 0);
      b.setProp('laser', true); L.scale.set(1, 1, 0.05); emit('pew'); FX.ripple('rouge', 'center', 1.2);
      await done(createTimeline().add(L.scale, { z: 1, duration: 120, ease: 'outQuad' }).add(bodyPivot.position, { z: -0.15, duration: 80 }, '<<').add(bodyPivot.position, { z: 0, duration: 200 }));
      await wait(140); b.setProp('laser', false); await wait(260);
    }
    b.setEyes('happy'); FX.sparkle('or'); await M.bounce();
  };
  // Il parle et fait des têtes : fier, marrant, bizarre…
  M.talk = async (faces = ['happy', 'wink', 'big', 'squint', 'cyclope', 'heart']) => {
    FX.talk(faces.length * 650);
    for (const f of faces) {
      b.setEyes(f); emit('blabla');
      if (f === 'cyclope') { const [iris, pup] = eyeKinds.cyclope.userData.iris; animate([iris.position, pup.position], { x: [-0.1, 0.1, 0], duration: 600, ease: 'inOutSine' }); }
      await done(createTimeline({ defaults: { ease: 'inOutSine' } }).add(head.rotation, { z: (Math.random() - 0.5) * 0.35, duration: 260 }).add(bodyPivot.position, { y: [0, 0.18, 0], duration: 300 }, '<<').add(armR.rotation, { z: 0.6 + Math.random() * 1.4, duration: 300 }, '<<').add(extra, { hy: 0, duration: 350 }));
    }
    b.setEyes('happy');
  };
  // Midi et demi : il mange (et il en met partout).
  M.eat = async () => {
    b.setEyes('happy');
    for (let i = 0; i < 4; i++) { emit('miam'); await done(createTimeline({ defaults: { ease: 'inOutSine' } }).add(armR.rotation, { z: 0.8, x: -1.4, duration: 260 }).add(extra, { hx: 0.1, duration: 200 }, '<<').add(armR.rotation, { z: 0.4, x: -0.6, duration: 260 }).add(bodyPivot.scale, { y: [1, 1.05, 1], duration: 300 }, '<<')); }
    b.setEyes('heart'); FX.heart(); await M.bounce(); await wait(800); FX.clear();
  };
  // Atchoum !
  M.sneeze = async () => {
    b.setEyes('squint');
    await done(createTimeline().add(extra, { hx: -0.3, duration: 400 }).add(extra, { hx: -0.4, duration: 300 }).add(bodyPivot.scale, { y: 1.06, duration: 600 }, '<<'));
    emit('atchoum'); FX.ripple('blanc', 'center', 1.3);
    await done(createTimeline().add(extra, { hx: 0.45, duration: 110, ease: 'outQuad' }).add(bodyPivot.position, { z: 0.3, y: 0.2, duration: 110 }, '<<').add(bodyPivot.scale, { y: 0.9, duration: 110 }, '<<')
      .add(extra, { hx: 0, duration: 500, ease: 'outElastic(1, .5)' }).add(bodyPivot.position, { z: 0, y: 0, duration: 500, ease: 'outElastic(1, .5)' }, '<<').add(bodyPivot.scale, { y: 1, duration: 500, ease: 'outElastic(1, .5)' }, '<<'));
    b.setEyes('spiral'); await wait(900);
  };
  // Il s'étire (pause après 3 h de travail).
  M.stretch = async () => {
    b.setEyes('closed');
    await done(createTimeline({ defaults: { ease: 'inOutSine' } }).add(armL.rotation, { z: -3.0, duration: 800 }).add(armR.rotation, { z: 3.0, duration: 800 }, '<<').add(bodyPivot.scale, { y: 1.12, x: 0.94, z: 0.94, duration: 800 }, '<<')
      .add(bodyPivot.rotation, { z: 0.2, duration: 700 }).add(bodyPivot.rotation, { z: -0.2, duration: 900 }).add(bodyPivot.rotation, { z: 0, duration: 600 })
      .add(bodyPivot.scale, { y: 1, x: 1, z: 1, duration: 500, ease: 'outElastic(1, .5)' }));
    b.setEyes('happy'); FX.sparkle('vert');
  };
  // Il réfléchit à un coup d'échecs, la main au menton.
  M.think = async () => {
    b.setEyes('cyclope');
    const [iris, pup] = eyeKinds.cyclope.userData.iris;
    await done(createTimeline({ defaults: { ease: 'inOutSine' } }).add(armR.rotation, { z: 1.2, x: -1.6, duration: 400 }).add(head.rotation, { z: 0.15, duration: 400 }, '<<')
      .add([iris.position, pup.position], { x: -0.1, y: 0.06, duration: 500 }).add([iris.position, pup.position], { x: 0.1, duration: 700 }).add([iris.position, pup.position], { x: 0, y: 0, duration: 400 }));
    b.setEyes('star'); FX.sparkle('or');
  };
  // La recharge, en mieux : une batterie qui se remplit à l'écran.
  M.charge = async () => {
    b.setEyes('battery');
    const bars = eyeKinds.battery.userData.bars; bars.forEach((x) => { x.visible = false; });
    FX.fill(3000);
    animate(bodyPivot.position, { x: [0, 0.03, -0.03, 0], duration: 160, loop: 18 });
    for (let i = 0; i < bars.length; i++) { await wait(750); bars[i].visible = true; emit(`charge${i}`); animate(bars[i].scale, { y: [0.2, 1], duration: 300, ease: 'outBack(2)' }); }
    await wait(400); FX.clear(); b.setEyes('star'); await M.jump();
  };
  // L'écran s'anime avec la musique (le casque est déjà dans « music »).
  { const dance = M.dance; M.dance = async () => { FX.eq(8); return dance(); }; }
  { const party = M.party; M.party = async () => { FX.sparkle('or'); return party(); }; }
  { const msg = M.message; M.message = async () => { FX.talk(900); return msg(); }; }

  /* ---------- v2.5 : les accessoires en 3D, le vol bleu, la promenade, la recharge sur l'écran ---------- */
  const lerp = (a, c, k) => a + (c - a) * k;
  // En vol : réacteurs bleus, lumière bleue et fumée au sol (le déplacement à l'écran est fait par la page).
  M.fly = async (ms = 3200) => {
    b.setEyes('big'); E.jets(true); screen = (d, t) => 0.6 * Math.max(0, Math.sin(Math.hypot(d.c - 8, d.r - 8) * 0.8 - t * 9)); tint('bleu');
    await done(createTimeline().add(bodyPivot.position, { y: [0, -0.18], duration: 220 }).add(bodyPivot.position, { y: 0.9, duration: 500, ease: 'outBack(1.4)' }));
    E.smokeRate = 18; b.setEyes('happy');
    animate(bodyPivot.rotation, { x: 0.3, duration: 400, ease: 'outQuad' });
    arms(-1.1, 1.1, 300, 'outBack(2)');
    const wob = animate(bodyPivot.rotation, { z: [-0.1, 0.1], duration: 460, loop: true, alternate: true, ease: 'inOutSine' });
    temp.push(() => wob.pause());
    await wait(Math.max(400, ms - 1100));
    wob.pause(); E.smokeRate = 75;
    await done(createTimeline().add(bodyPivot.position, { y: 0, duration: 550, ease: 'inOutQuad' }).add(bodyPivot.rotation, { x: 0, z: 0, duration: 400 }, '<<'));
    E.landing(); E.jets(false); screen = null; D.forEach((d) => { d.v = 0; });
    await done(createTimeline().add(bodyPivot.scale, { y: 0.88, x: 1.06, z: 1.06, duration: 110 }).add(bodyPivot.scale, { y: 1, x: 1, z: 1, duration: 480, ease: 'outElastic(1, .5)' }));
  };
  // Promenade : il se dandine d'un bord à l'autre de son coin, regarde autour de lui, puis revient à sa place.
  M.walk = async (ms = 9000) => {
    const g0 = gen; let dir = Math.random() < 0.5 ? -1 : 1; let x = 0; let ph = 0; let pause = 0; let homing = false; let end = false;
    tint('rouge'); screen = (d, t) => ((d.c + Math.floor(t * 8)) % 6 === 0 ? 0.45 : 0) * (Math.abs(d.r - 8) < 5 ? 1 : 0.3);
    const stop = performance.now() + ms;
    await new Promise((res) => {
      const f = (t, dt) => {
        if (!homing && performance.now() > stop) homing = true;
        if (pause > 0) { pause -= dt; extra.hy = Math.sin(t * 2) * 0.5; bodyPivot.rotation.z = lerp(bodyPivot.rotation.z, 0, 0.2); bodyPivot.position.y = 0; return; }
        extra.hy = lerp(extra.hy, 0, 0.1);
        if (homing) dir = x > 0 ? -1 : 1;
        ph += dt * 9; x += dir * dt * 1.0;
        bodyPivot.rotation.z = Math.sin(ph) * 0.12; bodyPivot.position.y = Math.abs(Math.sin(ph)) * 0.14;
        armL.rotation.x = Math.sin(ph) * 0.6; armR.rotation.x = -Math.sin(ph) * 0.6;
        b.root.position.x = x; b.root.rotation.y = lerp(b.root.rotation.y, dir * 0.75, 0.08);
        if (homing && Math.abs(x) < 0.05) { b.root.position.x = 0; if (!end) { end = true; ticks.delete(f); res(); } return; }
        if (!homing && Math.abs(x) > 1.9) { dir = -dir; pause = 1.2; x = Math.sign(x) * 1.9; }
      };
      ticks.add(f);
      temp.push(() => { if (!end) { end = true; res(); } });
    });
    if (g0 !== gen) return;
    screen = null; animate(b.root.rotation, { y: -0.3, duration: 400 });
  };
  // Recharge, tout sur son écran : batterie faible qui clignote, la prise 3D se branche sur son flanc, la batterie se remplit.
  M.charge = async () => {
    const p = attach(b.root, plug()); const { setT, led, head: plugHead } = p.userData;
    eyes.visible = false; let level = 0; let low = true;
    const battery = (d, t) => {
      const inR = d.r >= 6 && d.r <= 10; const edge = inR && ((d.c === 4 || d.c === 12) || ((d.r === 6 || d.r === 10) && d.c >= 4 && d.c <= 12)); const tip = d.c === 13 && d.r >= 7 && d.r <= 9;
      const cell = d.r >= 7 && d.r <= 9 && d.c >= 5 && d.c <= 11; const n = Math.max(low ? 1 : 0, Math.round(level * 7));
      let v = edge || tip ? 0.55 : 0;
      if (cell && d.c - 5 < n) v = low ? (Math.sin(t * 7) > 0 ? 1.1 : 0.1) : 0.95 + 0.2 * Math.sin(t * 6 - d.c);
      return v;
    };
    screen = battery; tint('rouge');
    animate(b.root.rotation, { y: 0.55, duration: 700, ease: 'inOutSine' }); // on voit son flanc gauche, où la prise se branche
    emit('lowbat');
    await done(createTimeline().add(extra, { hx: 0.22, duration: 900, ease: 'outQuad' }).add(bodyPivot.position, { y: -0.06, duration: 900 }, '<<').add(armL.rotation, { z: -0.08, duration: 900 }, '<<').add(armR.rotation, { z: 0.08, duration: 900 }, '<<'));
    await wait(1200);
    await done(animate({ k: 0 }, { k: 1, duration: 1500, ease: 'inOutCubic', onUpdate: (a) => setT(a.targets[0].k) }));
    const where = new THREE.Vector3(); plugHead.getWorldPosition(where); E.spark(where, 0x9FE8FF, 10); emit('plug');
    led.material.color.set(0x2BD47D); low = false;
    await done(createTimeline().add(bodyPivot.position, { y: [-0.06, 0.08, 0], duration: 380, ease: 'outBack' }).add(extra, { hx: 0, duration: 500 }, '<<').add(armL.rotation, { z: armL.userData.rest, duration: 500 }, '<<').add(armR.rotation, { z: armR.userData.rest, duration: 500 }, '<<'));
    for (let i = 0; i < 4; i++) {
      const to = (i + 1) / 4; tint(to < 0.4 ? 'rouge' : to < 0.7 ? 'or' : 'vert');
      await done(animate({ v: level }, { v: to, duration: 1000, ease: 'linear', onUpdate: (a) => { level = a.targets[0].v; } }));
      emit(`charge${i}`);
    }
    await wait(400); screen = null; D.forEach((d) => { d.v = 0; }); eyes.visible = true; b.setEyes('happy');
    await done(createTimeline().add(bodyPivot.position, { y: [0, 0.4, 0], duration: 600, ease: 'outQuad' }).add(armR.rotation, { z: [armR.userData.rest, 2.4, armR.userData.rest], duration: 900 }, '<<'));
    await done(animate({ k: 1 }, { k: 0, duration: 1000, ease: 'inOutCubic', onUpdate: (a) => setT(a.targets[0].k) }));
    await wait(300);
  };
  // Pause café : une tasse 3D rouge Facto qui fume, une gorgée, les yeux fermés de plaisir.
  const holdCup = () => {
    const c = cup(); c.scale.setScalar(1.15); c.position.set(0, -0.05, 0.36);
    const h = attach(armR, new THREE.Group()); h.position.set(0.2, -0.82, 0.02); h.add(c);
    ticks.add((t) => { c.userData.steam.forEach((st, i) => { const k = (t * 0.6 + i / 3) % 1; st.position.y = 0.3 + k * 0.7; st.position.x = (i - 1) * 0.08 + Math.sin(t * 2 + i) * 0.05; st.material.opacity = 0.5 * (1 - k); st.scale.setScalar(0.6 + k); }); c.rotation.x = -armR.rotation.x; });
    return c;
  };
  M.coffee = async () => {
    holdCup(); tint('or'); screen = (d, t) => 0.35 * Math.max(0, Math.sin(t * 3 + d.r * 0.6));
    for (let i = 0; i < 2; i++) {
      await done(createTimeline().add(armR.rotation, { x: -1.35, z: 0.55, duration: 900, ease: 'inOutQuad' }));
      b.setEyes('happy'); await done(createTimeline().add(extra, { hx: -0.15, duration: 400 }).add(extra, { hx: 0, duration: 600, delay: 900 }));
      await done(createTimeline().add(armR.rotation, { x: -0.5, z: 0.35, duration: 800 })); b.setEyes('round');
      await wait(900);
    }
  };
  // Un verre d'eau… dans la tasse : court-circuit !
  { const drink = M.drink; M.drink = async () => { holdCup(); return drink(); }; }
  // Midi et demi : une petite table devant lui, l'assiette dessus, la fourchette dans la main.
  M.eat = async () => {
    const t = attach(b.root, table()); t.position.set(0.35, 0, 1.75);
    const fork = t.userData.fork; fork.position.y = 0.05; const fh = grip(armR, 1, fork, { up: 1.35, out: 0.15 }); temp.push(() => fh.removeFromArm());
    t.scale.setScalar(0.01); await done(createTimeline().add(t.scale, { x: 1, y: 1, z: 1, duration: 500, ease: 'outBack(1.6)' }));
    tint('or'); screen = (d, tt) => 0.35 * Math.max(0, Math.sin(tt * 3 + d.r * 0.6));
    for (let i = 0; i < 3; i++) {
      emit('miam');
      await done(createTimeline().add(armR.rotation, { x: -1.4, z: 0.45, duration: 600 }));
      b.setEyes('happy'); await done(createTimeline().add(head.rotation, { z: [0, 0.08, -0.08, 0], duration: 700 }));
      await done(createTimeline().add(armR.rotation, { x: -0.4, z: 0.4, duration: 500 })); b.setEyes('round');
      await wait(500);
    }
    screen = null; b.setEyes('heart'); FX.heart(); await M.bounce(); await wait(700); FX.clear();
    await done(createTimeline().add(t.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 350, ease: 'inBack(1.6)' }));
  };
  // Musique au casque : il hoche la tête, l'écran devient un égaliseur et des notes en volume s'envolent.
  M.music = async (ms = 6000) => {
    b.setProp('casque', true); b.setEyes('closed'); tint('rose');
    screen = (d, t) => { const col = Math.abs(Math.sin(t * 5 + d.c * 1.7)) * 9 + 4; return 16 - d.r < col ? 0.55 : 0; };
    let next = 0;
    ticks.add((t) => {
      extra.hx = Math.max(0, Math.sin(t * 7)) * 0.12; bodyPivot.rotation.z = Math.sin(t * 3.5) * 0.06;
      armL.rotation.z = armL.userData.rest - Math.max(0, Math.sin(t * 3.5)) * 0.4; armR.rotation.z = armR.userData.rest + Math.max(0, -Math.sin(t * 3.5)) * 0.4;
      if (t > next) { next = t + 0.9; E.note(); }
    });
    await wait(ms);
  };

  /* ---------- v2.5 : les tenues (validées par Toky) et leur geste signature ---------- */
  let skin = SKINS[0]; let undoSkin = () => {};
  const wear = (id) => {
    const s = SKINS.find((x) => x.id === id) || SKINS[0]; if (s === skin) return;
    cleanup(); undoSkin(); b.extra = {}; undoSkin = s.build(b) || (() => {}); skin = s;
    if (b.extra.hand) b.extra.hand.userData.rest = b.extra.hand.rotation.clone();
    if (s.id !== 'classique') b.setOutfit(''); // une tenue remplace le bonnet ou les lunettes du jour
  };
  M.geste = async () => {
    const ex = b.extra || {};
    switch (skin.geste) {
      case 'sabre': {
        const blade = ex.saber.userData.blade; const hand = ex.hand; const T = hand.userData.twirl; b.setEyes('angry');
        ticks.add(() => { blade.scale.x = blade.scale.z = 1 + (Math.random() - 0.5) * 0.15; });
        await done(createTimeline().add(blade.scale, { y: [0.05, 1], duration: 380, ease: 'outBack' }).add(hand.rotation, { x: Math.PI / 2, z: 0.1, duration: 300 }, '<<').add(armL.rotation, { z: -1.6, x: 0, duration: 450, ease: 'outBack' }, '<<'));
        await done(createTimeline().add(b.root.rotation, { y: [-0.35, -0.35 + Math.PI * 4], duration: 1500, ease: 'inOutQuad' }).add(bodyPivot.position, { y: [0, 0.45, 0, 0.3, 0], duration: 1500, ease: 'outQuad' }, '<<'));
        await done(createTimeline().add(T.rotation, { y: [0, Math.PI * 4], duration: 1300, ease: 'inOutSine' })); T.rotation.y = 0;
        await done(createTimeline().add(armL.rotation, { z: -0.95, x: -0.75, duration: 420, ease: 'outBack' }).add(bodyPivot.rotation, { y: [0, 0.35], duration: 420 }, '<<'));
        await wait(700);
        await done(createTimeline().add(armL.rotation, { z: armL.userData.rest, x: 0, duration: 600 }).add(bodyPivot.rotation, { y: 0, duration: 600 }, '<<').add(hand.rotation, { x: hand.userData.rest.x, z: hand.userData.rest.z, duration: 600 }, '<<'));
        break;
      }
      case 'magie': {
        const tip = ex.wand.userData.tip; const wp = new THREE.Vector3(); b.setEyes('happy');
        await done(createTimeline().add(armL.rotation, { z: -1.6, x: -0.5, duration: 450 }));
        for (let i = 0; i < 3; i++) { await done(createTimeline().add(armL.rotation, { z: -1.2, duration: 180, ease: 'inQuad' }).add(armL.rotation, { z: -1.6, duration: 260 })); tip.getWorldPosition(wp); E.spark(wp, i % 2 ? 0xfff1a8 : 0xffffff, 8); FX.sparkle('or'); }
        break;
      }
      case 'bouclier': {
        const sh = ex.shield; b.setEyes('angry');
        await done(createTimeline().add(armR.rotation, { x: -1.3, z: -0.05, duration: 500, ease: 'outBack' }).add(sh.position, { x: 0.18, y: -1.12, z: 0.18, duration: 500 }, '<<').add(sh.rotation, { x: Math.PI / 2, y: 0, duration: 500 }, '<<').add(bodyPivot.position, { y: [0, -0.12, 0], duration: 400 }, '<<'));
        await done(createTimeline().add(sh.rotation, { z: [0, Math.PI * 2], duration: 900, ease: 'inOutQuad' })); sh.rotation.z = 0;
        await wait(500);
        break;
      }
      case 'chenilles': {
        await done(createTimeline().add(b.root.position, { x: 1.6, duration: 1200, ease: 'inOutQuad' }).add(head.rotation, { z: -0.15, duration: 400 }).add(b.root.position, { x: -1.4, duration: 1800, ease: 'inOutQuad' }).add(head.rotation, { z: 0.1, duration: 400 }).add(b.root.position, { x: 0, duration: 900 }).add(head.rotation, { z: 0, duration: 300 }));
        break;
      }
      case 'aura': {
        b.setEyes('angry'); const wp = new THREE.Vector3();
        ticks.add(() => { bodyPivot.position.x = (Math.random() - 0.5) * 0.05; if (Math.random() < 0.3) { wp.set(b.root.position.x + (Math.random() - 0.5) * 2.4, Math.random(), (Math.random() - 0.5) * 1.5); E.spark(wp, 0xffd84a, 1); } });
        await done(createTimeline().add(armL.rotation, { z: -0.6, x: -0.3, duration: 400 }).add(armR.rotation, { z: 0.6, x: -0.3, duration: 400 }, '<<').add(bodyPivot.position, { y: -0.15, duration: 400 }, '<<').add({ k: 0.45 }, { k: 1.2, duration: 600, onUpdate: (a) => ex.setPower(a.targets[0].k) }, '<<'));
        await wait(2000);
        break;
      }
      case 'ninja': {
        b.setEyes('squint');
        await done(createTimeline().add(bodyPivot.position, { y: -0.2, duration: 250 }).add(b.root.position, { x: 1.8, y: [0, 1.2, 0], duration: 420, ease: 'outQuad' }).add(b.root.rotation, { y: [-0.35, Math.PI * 2 - 0.35], duration: 420 }, '<<').add(bodyPivot.position, { y: 0, duration: 200 }).add(armL.rotation, { z: -1.9, x: -0.4, duration: 220 }).add(ex.kunai.rotation, { y: Math.PI * 4, duration: 600 }).add(b.root.position, { x: 0, y: [0, 1.0, 0], duration: 420 }));
        b.root.position.y = 0;
        break;
      }
      default: await M.wave();
    }
  };

  const IDLE = { 'idle-wave': 'wave', 'idle-jump': 'jump', 'idle-spin': 'spin', 'idle-look': 'look', 'idle-wiggle': 'wiggle' };
  const MOOD_MOVE = { accueil: 'wave', succes: 'jump', erreur: 'shake', notification: 'bounce', 'brief-oral': 'wave' };

  let mood = 'neutre';
  let blinkT;
  const blink = () => {
    if (!busy && !asleep && ['round', 'happy', 'star'].includes(b.eyeKind)) animate(eyes.scale, { y: [1, 0.08, 1], duration: 200, ease: 'inOutQuad' });
    blinkT = setTimeout(blink, 2400 + Math.random() * 3400);
  };
  blinkT = setTimeout(blink, 1800);

  // Entrée en scène : il tombe du ciel et rebondit.
  bodyPivot.position.y = 5;
  animate(bodyPivot.position, { y: 0, duration: 900, ease: 'outBounce', delay: 120 });

  /* ---------- La boucle de rendu ---------- */
  const t0 = performance.now(); let last = 0; let raf = 0; let prev = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (document.hidden) return;
    const t = (performance.now() - t0) / 1000;
    const dt = Math.min(0.05, Math.max(0, t - prev)); prev = t;
    // Brio sur le bureau (calm) : au repos, 24 images par seconde suffisent et laissent la machine aux logiciels de création.
    if (calm && !busy && !fxCount && !E.busy && performance.now() - moved > 1600 && t - last < 1 / 24) return;
    ticks.forEach((f) => f(t, dt)); E.tick(t, dt); b.extra?.tick?.(t, dt);
    if (screen) for (const d of D) if (d.inside) { const v = screen(d, t); d.v += (v - d.v) * 0.25; }
    dots.update();
    last = t;
    // Il suit la souris seulement pendant qu'elle bouge, puis regarde de nouveau devant lui.
    const follow = !asleep && !busy && performance.now() - moved < 1600;
    const lx = follow ? look.x : 0; const ly = follow ? look.y : 0;
    head.rotation.y += ((lx * 0.5 + extra.hy) - head.rotation.y) * 0.12;
    head.rotation.x += ((ly * 0.22 + extra.hx + (asleep ? 0.28 : 0)) - head.rotation.x) * 0.12;
    if (!busy) {
      b.root.rotation.y += ((-0.3 + lx * 0.25) - b.root.rotation.y) * 0.08;
      const br = asleep ? Math.sin(t * 1.3) * 0.025 : Math.sin(t * 1.8) * 0.012;
      body.scale.y = 1 + br; head.position.y = 2.75 + br * 1.2;
      armL.rotation.z = armL.userData.rest - Math.sin(t * 1.8) * 0.05; armR.rotation.z = armR.userData.rest + Math.sin(t * 1.8) * 0.05;
      if (!asleep) head.rotation.z = Math.sin(t * 1.1) * 0.035;
    }
    if (outfits.drapeau.visible) { const f = outfits.drapeau.userData.flag; f.rotation.y = Math.sin(t * 4) * 0.25; }
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);
  onReady?.();

  return {
    setMood(m, { react = true } = {}) {
      mood = m;
      if (m === 'attente' && asleep) return;
      if (!busy) b.setEyes(MOOD_EYES[m] || 'round');
      if (react && MOOD_MOVE[m] && !busy) run(M[MOOD_MOVE[m]]);
    },
    setAsleep(on) {
      if (on === asleep) return; asleep = on;
      if (on) { b.setEyes('closed'); animate(bodyPivot.scale, { y: 0.96, duration: 900 }); } else { b.setEyes('round'); animate(bodyPivot.scale, { y: 1, duration: 500, ease: 'outElastic(1, .5)' }); run(M.surprise); }
    },
    /** v2.5 : la tenue choisie dans Mon espace ('classique', 'sombre', 'capitaine', 'guerrier', 'ninja', 'sorcier', 'compacteur'). */
    setSkin(id) { try { wear(id || 'classique'); } catch (e) { console.warn('Tenue de Brio', e); } },
    get skin() { return skin.id; },
    setOutfit(o) {
      if (skin.id !== 'classique') o = '';
      const was = b.outfit; if (was === (o || '')) return;
      b.setOutfit(o);
      const g = outfits[o]; if (g) { g.scale.setScalar(0.01); animate(g.scale, { x: 1, y: 1, z: 1, duration: 700, ease: 'outElastic(1, .55)' }); }
    },
    play(name, arg) { const k = IDLE[name] || name; if (M[k] && !asleep) { emit(k); gname = k; run(() => M[k](arg)).then(() => { if (!busy) gname = ''; }); } },
    /** Le geste en cours (pour ses manies : le geste sur lequel on clique le plus). */
    get gesture() { return busy ? gname : ''; },
    /** Un geste qui dure tant qu'on ne le relâche pas (search, wriggle). */
    hold(name) { if (held === name || !M[name]) return; held = name; if (asleep) { asleep = false; b.setEyes('round'); } emit(name); run(() => M[name]()); },
    release(name) { if (!name || held === name) held = null; },
    fx(name, ...a) { FX[name]?.(...a); },
    get busy() { return busy > 0; },
    poke() { run(M.surprise); },
    dispose() {
      disposed = true; cancelAnimationFrame(raf); clearTimeout(blinkT); ro.disconnect(); window.removeEventListener('pointermove', onMove);
      scene.traverse((o) => { o.geometry?.dispose?.(); });
      renderer.dispose(); renderer.forceContextLoss?.();
    },
  };
}

/* =========================================================================================
 * La grande tête (grand écran, Pong) : vue de face, l'écran en losange parfaitement aligné
 * sur l'écran HTML posé par-dessus (BrioFace.jsx : centre 48,2 % / 48,9 %, côté 47,5 % de la largeur).
 * ========================================================================================= */
export function createFace(canvas, { tilt = 46, aspect = 391 / 330 } = {}) {
  const renderer = makeRenderer({ canvas, alpha: true, shadow: false });
  renderer.setPixelRatio(DPR());
  const scene = buildScene(renderer, { shadow: false });
  const b = buildBrio({ square: true });
  const { head, bodyPivot, eyes } = b.parts;
  bodyPivot.remove(head); scene.add(head); head.position.set(0, 0, 0);
  eyes.visible = false; b.parts.dots.mesh.visible = false; // les yeux sont dessinés par la page, derrière les tuiles
  head.rotation.z = THREE.MathUtils.degToRad(45 - tilt);
  // Le trou du cadre rouge fait 2,1 de diagonale : il doit couvrir 47,5 % × √2 de la largeur.
  const W = 2.1 / (0.475 * Math.SQRT2); const H = W / aspect;
  const cx = (0.5 - 0.482) * W; const cy = -(0.5 - 0.489) * H;
  const camera = new THREE.OrthographicCamera(cx - W / 2, cx + W / 2, cy + H / 2, cy - H / 2, 0.1, 50);
  camera.position.set(0, 0, 10); camera.lookAt(0, 0, 0);
  // Une lumière qui suit la souris : les reflets bougent sur le plastique.
  const spot = new THREE.PointLight(0xffffff, 18, 0, 1.6); spot.position.set(2, 2, 4); scene.add(spot);
  let raf = 0; const target = { x: 2, y: 2 };
  const draw = () => { raf = 0; spot.position.x += (target.x - spot.position.x) * 0.25; spot.position.y += (target.y - spot.position.y) * 0.25; renderer.render(scene, camera); if (Math.abs(target.x - spot.position.x) + Math.abs(target.y - spot.position.y) > 0.02) raf = requestAnimationFrame(draw); };
  const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
  const size = () => { renderer.setSize(canvas.clientWidth || 391, canvas.clientHeight || 330, false); kick(); };
  const ro = new ResizeObserver(size); ro.observe(canvas); size();
  const onMove = (e) => { const r = canvas.getBoundingClientRect(); target.x = ((e.clientX - r.left) / r.width - 0.5) * 7; target.y = -((e.clientY - r.top) / r.height - 0.5) * 6; kick(); };
  window.addEventListener('pointermove', onMove, { passive: true });
  return {
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('pointermove', onMove); renderer.dispose(); renderer.forceContextLoss?.(); },
  };
}

/* =========================================================================================
 * Images fixes : un seul moteur partagé, une image par humeur et par taille, gardée en mémoire.
 * ========================================================================================= */
let shot = null;
const shots = new Map();
export function snapshot(mood = 'neutre', { width = 110, height = 100, outfit = '' } = {}) {
  const key = `${mood}|${width}|${height}|${outfit}`;
  if (shots.has(key)) return shots.get(key);
  if (!shot) {
    const canvas = document.createElement('canvas');
    const renderer = makeRenderer({ canvas, alpha: true, shadow: true });
    const scene = buildScene(renderer, { shadow: true });
    const b = buildBrio(); scene.add(b.root);
    shot = { canvas, renderer, scene, b, camera: new THREE.PerspectiveCamera(24, 1, 0.1, 100) };
  }
  const { renderer, scene, b, camera, canvas } = shot;
  const s = Math.min(2, (window.devicePixelRatio || 1)) * 1.5;
  renderer.setPixelRatio(1); renderer.setSize(Math.round(width * s), Math.round(height * s), false);
  pose(b, mood); b.setOutfit(outfit); b.root.rotation.y = mood === 'erreur' ? 0.25 : -0.3;
  // Brio remplit l'image : ≈ 4,6 de haut avec la place des bras levés.
  camera.aspect = width / height;
  const visH = Math.max(4.8, 4.8 * (0.82 / (width / height)));
  const d = visH / (2 * Math.tan(THREE.MathUtils.degToRad(12)));
  camera.position.set(0, 2.3 + 0.8, d); camera.lookAt(0, 2.15, 0); camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const url = canvas.toDataURL('image/png');
  shots.set(key, url);
  return url;
}
