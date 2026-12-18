/*
 * Les trois façons d'afficher Brio en 3D :
 *  - createLive(canvas) : la mascotte vivante (humeurs, gestes, numéros, il suit la souris des yeux) ;
 *  - createFace(canvas) : la grande tête de face du grand écran (menus, Pong), les reflets suivent la souris ;
 *  - snapshot(mood)     : une image fixe (PNG) pour toutes les autres petites apparitions de Brio.
 * Animations : anime.js (timelines). Rendu : three.js, à 30 images/s au plus, arrêté quand l'onglet est caché.
 */
import { animate, createTimeline } from 'animejs';
import { THREE, buildBrio, buildScene, makeRenderer } from './model.js';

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
  const { bodyPivot, body, head, eyes, eyeKinds, armL, armR, outfits, props } = b.parts;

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

  let busy = 0; let asleep = false; let disposed = false; let current = null;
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
    const id = Symbol('move'); current = id; busy += 1;
    try { await fn(); } catch { /* geste interrompu */ }
    busy -= 1;
    if (current === id && !disposed) { reset(); b.setProp('casque', false); b.setProp('eclair', false); b.setProp('jet', false); if (!asleep) b.setEyes(mood === 'attente' ? 'round' : MOOD_EYES[mood] || 'round'); }
  };
  const arms = (l, r, ms, ease = 'inOutSine') => [
    animate(armL.rotation, { z: l, duration: ms, ease }), animate(armR.rotation, { z: r, duration: ms, ease }),
  ];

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
  const t0 = performance.now(); let last = 0; let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (document.hidden) return;
    const t = (performance.now() - t0) / 1000;
    // Brio sur le bureau (calm) : au repos, 24 images par seconde suffisent et laissent la machine aux logiciels de création.
    if (calm && !busy && performance.now() - moved > 1600 && t - last < 1 / 24) return;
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
    if (props.jet.visible) props.jet.children.forEach((c, i) => { c.scale.y = 0.75 + Math.random() * 0.5; c.scale.x = c.scale.z = 0.9 + (i % 2) * 0.1 + Math.random() * 0.15; });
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
    setOutfit(o) {
      const was = b.outfit; if (was === (o || '')) return;
      b.setOutfit(o);
      const g = outfits[o]; if (g) { g.scale.setScalar(0.01); animate(g.scale, { x: 1, y: 1, z: 1, duration: 700, ease: 'outElastic(1, .55)' }); }
    },
    play(name, arg) { const k = IDLE[name] || name; if (M[k] && !asleep) run(() => M[k](arg)); },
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
  eyes.visible = false; // les yeux sont dessinés par la page, derrière les tuiles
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
