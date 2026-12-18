/*
 * Planche de design Brio v2.5 : rien ici n'est branché à FACTORAMA.
 * Une scène 3D vivante (le vrai modèle de Brio), les tenues, les accessoires 3D, le vol bleu, la marche,
 * les voix à écouter, les réglages de calme, et la liste de choix à copier.
 */
import { animate, createTimeline, stagger } from 'animejs';
import { THREE, buildBrio, buildScene, makeRenderer } from '../src/brio3d/model.js';
import { cup, plug, plate, grip } from './skins.js';
import { SKINS } from './tenues.js';
import { VOICES, notifSound, playVoice } from './voix.js';

const $ = (s, r = document) => r.querySelector(s);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const lerp = (a, b, k) => a + (b - a) * k;

/* ---------------- La scène ---------------- */
const canvas = $('#stage');
const renderer = makeRenderer({ canvas, alpha: true, shadow: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
const scene = buildScene(renderer, { shadow: true });
const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 200);
const b = buildBrio();
scene.add(b.root);
b.root.rotation.y = -0.35;
const { bodyPivot, head, eyes, armL, armR, props, dots } = b.parts;
const base = { y: 0 };

function frame() {
  const w = canvas.clientWidth; const h = canvas.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  const wide = w / h < 1.1;
  camera.position.set(0, 3.6, wide ? 19 : 15.5); camera.lookAt(0, 2.5, 0); camera.updateProjectionMatrix();
}
new ResizeObserver(frame).observe(canvas); frame();

/* Réacteurs bleus (style « petit robot de console ») : trois cônes additifs qui vacillent + une lumière bleue au sol */
const jets = new THREE.Group(); jets.visible = false; bodyPivot.add(jets);
const jetParts = [];
{
  const add = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const x of [-0.5, 0.5]) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.16, 20), new THREE.MeshPhysicalMaterial({ color: 0x3a3d44, metalness: 0.8, roughness: 0.3 }));
    nozzle.position.set(x, -0.02, 0); jets.add(nozzle);
    const f = new THREE.Group(); f.position.set(x, -0.1, 0);
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.3, 20, 1, true).rotateX(Math.PI).translate(0, -0.65, 0), add(0x1E6BFF, 0.55));
    const mid = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.95, 16).rotateX(Math.PI).translate(0, -0.47, 0), add(0x58B8FF, 0.8));
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.5, 12).rotateX(Math.PI).translate(0, -0.25, 0), add(0xF2FBFF, 1));
    f.add(outer, mid, core); jets.add(f); jetParts.push(f);
  }
  const l = new THREE.PointLight(0x3D8BFF, 0, 6, 2); l.position.set(0, -0.6, 0.3); jets.add(l); jets.userData.light = l;
}
props.jet.visible = false; // les anciennes flammes orange disparaissent

/* Fumée au sol : des boules douces qui s'étalent en anneau puis s'effacent */
const smokeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.5, 'rgba(235,238,244,0.55)'); g.addColorStop(1, 'rgba(235,238,244,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const smoke = []; 
for (let i = 0; i < 90; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0, color: 0x8e97a6 })); s.visible = false; scene.add(s); smoke.push({ s, life: 0 }); }
let smokeRate = 0; let smokeAcc = 0;
function puff(x, z, strength = 1) {
  const p = smoke.find((q) => q.life <= 0); if (!p) return;
  const a = Math.random() * Math.PI * 2; const sp = (0.9 + Math.random() * 1.4) * strength;
  Object.assign(p, { life: 1, x, z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp * 0.7, vy: 0.15 + Math.random() * 0.35, size: 0.35 + Math.random() * 0.3 });
  p.s.position.set(x, 0.15, z); p.s.visible = true;
}

/* Notes de musique en volume */
const noteShape = (() => { const s = new THREE.Shape(); s.absellipse(0, 0, 0.16, 0.12, 0, Math.PI * 2); return s; })();
const notes = [];
for (let i = 0; i < 5; i++) {
  const g = new THREE.Group(); const m = new THREE.MeshPhysicalMaterial({ color: 0xE23A31, roughness: 0.3, clearcoat: 1, transparent: true });
  g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(noteShape, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 }), m));
  const st = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.06), m); st.position.set(0.14, 0.25, 0.03); g.add(st);
  const fl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.06), m); fl.position.set(0.22, 0.48, 0.03); fl.rotation.z = -0.5; g.add(fl);
  g.visible = false; scene.add(g); notes.push({ g, m, life: 0 });
}
/* Petites étincelles 3D (baguette, aura) */
const sparks = [];
for (let i = 0; i < 30; i++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; scene.add(m); sparks.push({ m, life: 0 }); }
function spark(pos, color = 0xfff1a8, spread = 1) { const p = sparks.find((q) => q.life <= 0); if (!p) return; p.m.material.color.set(color); p.m.position.copy(pos); p.v = new THREE.Vector3((Math.random() - 0.5) * 2 * spread, Math.random() * 2 * spread, (Math.random() - 0.5) * 2 * spread); p.life = 1; p.m.visible = true; }

/* ---------------- L'écran de points (le même que dans la v2.4) ---------------- */
let dotMode = 'idle';
const tints = { low: [1, 0.15, 0.12], idle: [1, 0.32, 0.3], charge: [0.2, 1, 0.5], music: [0.75, 0.35, 1], fly: [0.3, 0.7, 1], walk: [1, 0.32, 0.3], cafe: [1, 0.6, 0.25], eat: [1, 0.55, 0.3] };
function dotsFrame(t) {
  const [r, g, bl] = tints[dotMode] || tints.idle; Object.assign(dots.tint, { r, g, b: bl });
  for (const d of dots.list) {
    if (!d.inside) continue;
    let v = 0;
    if (dotMode === 'low' || dotMode === 'charge') { // une batterie en points : contour, embout, et le remplissage
      const inR = d.r >= 6 && d.r <= 10; const edge = inR && ((d.c === 4 || d.c === 12) || ((d.r === 6 || d.r === 10) && d.c >= 4 && d.c <= 12)); const tip = d.c === 13 && d.r >= 7 && d.r <= 9;
      const cell = d.r >= 7 && d.r <= 9 && d.c >= 5 && d.c <= 11; const n = Math.max(dotMode === 'low' ? 1 : 0, Math.round(chargeLevel * 7));
      v = edge || tip ? 0.55 : 0;
      if (cell && d.c - 5 < n) v = dotMode === 'low' ? (Math.sin(t * 7) > 0 ? 1.1 : 0.1) : 0.95 + 0.2 * Math.sin(t * 6 - d.c);
      if (!inR && !tip) v = dotMode === 'charge' ? 0.05 * Math.max(0, Math.sin(t * 3 - d.c * 0.6)) : 0;
    } else if (dotMode === 'idle') v = 0.08 * Math.sin(t * 1.6 - (d.r + d.c) * 0.35);
    else if (dotMode === 'music') { const col = Math.abs(Math.sin(t * 5 + d.c * 1.7)) * 9 + 4; v = 16 - d.r < col ? 0.55 : 0; }
    else if (dotMode === 'fly') { const dist = Math.hypot(d.c - 8, d.r - 8); v = 0.6 * Math.max(0, Math.sin(dist * 0.8 - t * 9)); }
    else if (dotMode === 'walk') v = ((d.c + Math.floor(t * 8)) % 6 === 0 ? 0.45 : 0) * (Math.abs(d.r - 8) < 5 ? 1 : 0.3);
    else if (dotMode === 'cafe' || dotMode === 'eat') v = 0.35 * Math.max(0, Math.sin(t * 3 + d.r * 0.6));
    d.w = lerp(d.w || 0, v, 0.25); d.v = d.w + (d.boost || 0);
  }
}
const ripple = () => { const rows = dots.list; rows.forEach((d) => { d.boost = d.boost || 0; }); animate(rows, { boost: [{ to: 0.9, duration: 160 }, { to: 0, duration: 520 }], delay: stagger(16, { grid: [dots.n, dots.n], from: 'center' }), ease: 'outQuad' }); };

/* ---------------- La boucle ---------------- */
const updaters = new Set();
const clock = new THREE.Clock();
let blinkAt = 2;
let chargeLevel = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, clock.getDelta()); const t = clock.elapsedTime;
  // respiration et clignement
  bodyPivot.scale.y = 1 + Math.sin(t * 2.2) * 0.008;
  if (t > blinkAt && b.eyeKind === 'round') { eyes.scale.y = 0.1; setTimeout(() => { eyes.scale.y = 1; }, 120); blinkAt = t + 2.5 + Math.random() * 3; }
  updaters.forEach((f) => f(t, dt)); b.extra?.tick?.(t, dt);
  // réacteurs
  if (jets.visible) { for (const f of jetParts) { const k = 0.85 + Math.random() * 0.35; f.scale.set(1 + (Math.random() - 0.5) * 0.12, k, 1 + (Math.random() - 0.5) * 0.12); } jets.userData.light.intensity = 9 + Math.random() * 3; }
  // fumée
  const gy = b.root.position.y; smokeAcc += smokeRate * dt * Math.max(0.2, 1.4 - gy / 3);
  while (smokeAcc > 1) { smokeAcc -= 1; puff(b.root.position.x + (Math.random() - 0.5) * 0.6, b.root.position.z + (Math.random() - 0.5) * 0.4, Math.max(0.4, 1.3 - gy / 4)); }
  for (const p of smoke) {
    if (p.life <= 0) continue; p.life -= dt * 0.55; p.x += p.vx * dt; p.z += p.vz * dt; p.vx *= 0.97; p.vz *= 0.97;
    p.s.position.set(p.x, 0.15 + (1 - p.life) * p.vy * 2, p.z); const sc = p.size * 1.4 + (1 - p.life) * 1.8; p.s.scale.set(sc, sc * 0.8, 1);
    p.s.material.opacity = Math.max(0, p.life) * 0.9; if (p.life <= 0) p.s.visible = false;
  }
  for (const n of notes) { if (n.life <= 0) continue; n.life -= dt * 0.45; n.g.position.y += dt * 0.9; n.g.position.x += Math.sin(t * 3 + n.ph) * dt * 0.5; n.g.rotation.y += dt * 1.5; n.m.opacity = Math.min(1, n.life * 2); if (n.life <= 0) n.g.visible = false; }
  for (const p of sparks) { if (p.life <= 0) continue; p.life -= dt * 1.2; p.m.position.addScaledVector(p.v, dt); p.v.y -= dt * 1.5; p.m.rotation.x += dt * 6; p.m.material.opacity = p.life; p.m.scale.setScalar(0.4 + p.life); if (p.life <= 0) p.m.visible = false; }
  dotsFrame(t); dots.update();
  renderer.render(scene, camera);
}
loop();

/* ---------------- Tenues ---------------- */
let undoSkin = () => {}; let skin = SKINS[0];
function wearSkin(s) { undoSkin(); b.extra = {}; undoSkin = s.build(b) || (() => {}); skin = s; if (b.extra.hand) b.extra.hand.userData.rest = b.extra.hand.rotation.clone(); }

/* ---------------- Les scènes (chacune s'arrête proprement) ---------------- */
let runId = 0; const temp = [];
const alive = (id) => id === runId;
function reset() {
  runId++; updaters.clear(); temp.splice(0).forEach((f) => f()); live.splice(0).forEach((x) => { try { x.cancel(); } catch { /* déjà fini */ } });
  armL.rotation.set(0, 0, armL.userData.rest); armR.rotation.set(0, 0, armR.userData.rest);
  head.rotation.set(0, 0, 0); bodyPivot.rotation.set(0, 0, 0); bodyPivot.position.set(0, 0, 0);
  b.root.position.set(0, 0, 0); b.root.rotation.set(0, -0.35, 0);
  { const ex = b.extra || {}; // remettre les accessoires de la tenue en place si un geste a été interrompu
    if (ex.saber) ex.saber.userData.blade.scale.set(1, 1, 1);
    if (ex.hand) { ex.hand.rotation.copy(ex.hand.userData.rest || (ex.hand.userData.rest = ex.hand.rotation.clone())); ex.hand.userData.twirl.rotation.set(0, 0, 0); }
    if (ex.shieldRest) { ex.shield.position.copy(ex.shieldRest.p); ex.shield.rotation.copy(ex.shieldRest.r); }
    if (ex.kunai) ex.kunai.rotation.set(0, 0, 0);
    if (ex.setPower) ex.setPower(0.45); }
  b.setEyes('round'); dotMode = 'idle'; jets.visible = false; jets.userData.light.intensity = 0; smokeRate = 0; chargeLevel = 0;
  for (const k of Object.keys(props)) props[k].visible = false;
  say('');
}
const live = [];
const tl = (o) => { const x = createTimeline({ defaults: { ease: 'inOutSine' }, ...o }); live.push(x); return x; };
const anim = (a, o) => { const x = animate(a, o); live.push(x); return x; };
const bubble = $('#bulle');
function say(text, voice = true) {
  if (!text) { bubble.classList.remove('on'); return; }
  bubble.textContent = text; bubble.classList.add('on');
  if (voice && voiceOn) playVoice(voiceId, 'parle');
}
function attach(parent, obj) { parent.add(obj); temp.push(() => parent.remove(obj)); return obj; }

const SCENES = {
  repos: { nom: 'Au repos', txt: 'Ce qu\'il fait 95 % du temps : il respire, cligne des yeux, son écran ondule doucement. Il ne dérange pas.', run: async () => {} },
  marche: {
    nom: 'Promenade', txt: 'Nouvelle animation de veille : il se dandine d\'un bord à l\'autre de son coin d\'écran, regarde autour de lui, puis revient à sa place.',
    run: async (id) => {
      dotMode = 'walk'; let dir = 1; let x = 0; let ph = 0; let pause = 0;
      updaters.add((t, dt) => {
        if (pause > 0) { pause -= dt; head.rotation.y = Math.sin(t * 2) * 0.5; bodyPivot.rotation.z = lerp(bodyPivot.rotation.z, 0, 0.2); bodyPivot.position.y = 0; return; }
        head.rotation.y = lerp(head.rotation.y, 0, 0.1);
        ph += dt * 9; x += dir * dt * 1.15;
        bodyPivot.rotation.z = Math.sin(ph) * 0.12; bodyPivot.position.y = Math.abs(Math.sin(ph)) * 0.16;
        armL.rotation.x = Math.sin(ph) * 0.6; armR.rotation.x = -Math.sin(ph) * 0.6;
        b.root.position.x = x; b.root.rotation.y = lerp(b.root.rotation.y, dir * 0.75, 0.08);
        if (Math.abs(x) > 2.6) { dir = -dir; pause = 1.4; x = Math.sign(x) * 2.6; }
      });
    },
  },
  vol: {
    nom: 'Vol aux réacteurs bleus', txt: 'Flammes bleues sous les pieds, lumière bleue au sol et fumée qui s\'étale en anneau au décollage et à l\'atterrissage.',
    run: async (id) => {
      while (alive(id)) {
        b.setEyes('big'); dotMode = 'fly'; jets.visible = true; smokeRate = 70; ripple();
        await tl().add(bodyPivot.position, { y: [0, -0.18], duration: 260 }).add(bodyPivot.position, { y: 0, duration: 200 }).then();
        if (!alive(id)) return;
        let hover = 0; updaters.add((t) => { hover = t; b.root.rotation.z = Math.sin(t * 1.7) * 0.05; });
        await tl().add(b.root.position, { y: 1.6, duration: 1300, ease: 'outBack(1.4)' }).add(armL.rotation, { z: -1.2, duration: 400 }, '<<').add(armR.rotation, { z: 1.2, duration: 400 }, '<<').then();
        smokeRate = 18; b.setEyes('happy');
        await tl().add(b.root.position, { x: 2.0, y: 1.9, duration: 1100 }).add(b.root.rotation, { y: 0.4, duration: 700 }, '<<').add(b.root.position, { x: -2.0, y: 1.5, duration: 1600 }).add(b.root.rotation, { y: -1.0, duration: 700 }, '<<').add(b.root.position, { x: 0, y: 1.2, duration: 1100 }).add(b.root.rotation, { y: -0.35, duration: 700 }, '<<').then();
        if (!alive(id)) return;
        smokeRate = 75;
        await tl().add(b.root.position, { y: 0, duration: 1100, ease: 'inOutQuad' }).add(armL.rotation, { z: armL.userData.rest, duration: 500 }, '<<').add(armR.rotation, { z: armR.userData.rest, duration: 500 }, '<<').then();
        for (let i = 0; i < 16; i++) puff((Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, 1.6);
        jets.visible = false; jets.userData.light.intensity = 0; smokeRate = 0; b.root.rotation.z = 0; b.setEyes('round'); dotMode = 'idle';
        await tl().add(bodyPivot.position, { y: [-0.15, 0], duration: 380, ease: 'outElastic(1, .5)' }).then();
        await wait(1600);
      }
    },
  },
  charge: {
    nom: 'Recharge (tout sur son écran)', txt: 'D\'abord « batterie faible » sur son écran (une barre rouge qui clignote, il fatigue). Puis la prise 3D sort de la multiprise et se branche dans son dos. Puis la batterie se remplit sur son écran, du rouge au vert.',
    run: async (id) => {
      const p = attach(b.root, plug()); const setT = p.userData.setT; const led = p.userData.led;
      eyes.visible = false; temp.push(() => { eyes.visible = true; });
      b.root.rotation.y = 0.55; // on voit son flanc gauche, où la prise se branche
      const back = new THREE.Vector3();
      while (alive(id)) {
        // 1. batterie faible
        setT(0); led.material.color.set(0x555555); chargeLevel = 0;
        eyes.visible = false; dotMode = 'low'; tints.low = [1, 0.18, 0.14];
        await tl().add(head.rotation, { x: 0.22, duration: 900, ease: 'outQuad' }).add(bodyPivot.position, { y: -0.06, duration: 900 }, '<<').add(armL.rotation, { z: -0.08, duration: 900 }, '<<').add(armR.rotation, { z: 0.08, duration: 900 }, '<<').then();
        await wait(1300); if (!alive(id)) return;
        // 2. la prise se branche
        await anim({ k: 0 }, { k: 1, duration: 1500, ease: 'inOutCubic', onUpdate: (a) => setT(a.targets[0].k) }).then(); if (!alive(id)) return;
        p.children.at(-1).getWorldPosition(back); for (let i = 0; i < 10; i++) spark(back, 0x9FE8FF, 0.5);
        led.material.color.set(0x2BD47D); ripple(); updaters.clear();
        await tl().add(bodyPivot.position, { y: [-0.06, 0.08, 0], duration: 380, ease: 'outBack' }).add(head.rotation, { x: 0, duration: 500 }, '<<').add(armL.rotation, { z: armL.userData.rest, duration: 500 }, '<<').add(armR.rotation, { z: armR.userData.rest, duration: 500 }, '<<').then();
        // 3. la batterie se remplit sur l'écran
        dotMode = 'charge';
        updaters.add(() => { tints.charge = chargeLevel < 0.3 ? [1, 0.25, 0.2] : chargeLevel < 0.6 ? [1, 0.65, 0.15] : [0.2, 1, 0.5]; });
        await anim({ v: 0.05 }, { v: 1, duration: 4200, ease: 'linear', onUpdate: (a) => { chargeLevel = a.targets[0].v; } }).then();
        if (!alive(id)) return;
        // 4. plein : content, la prise se débranche
        updaters.clear(); await wait(500); eyes.visible = true; b.setEyes('happy'); dotMode = 'idle'; ripple();
        await tl().add(bodyPivot.position, { y: [0, 0.4, 0], duration: 600, ease: 'outQuad' }).add(armR.rotation, { z: [armR.userData.rest, 2.4, armR.userData.rest], duration: 900 }, '<<').then();
        await wait(900);
        await anim({ k: 1 }, { k: 0, duration: 1100, ease: 'inOutCubic', onUpdate: (a) => setT(a.targets[0].k) }).then();
        await wait(1000);
      }
    },
  },
  cafe: {
    nom: 'Pause café', txt: 'Une tasse 3D rouge Facto, avec la vapeur. Il boit une gorgée, ferme les yeux de plaisir.',
    run: async (id) => {
      const c = cup(); c.scale.setScalar(1.15); c.position.set(0, -0.05, 0.36); const ch = attach(armR, new THREE.Group()); ch.position.set(0.2, -0.82, 0.02); ch.add(c);
      updaters.add((t) => { c.userData.steam.forEach((s, i) => { const k = (t * 0.6 + i / 3) % 1; s.position.y = 0.3 + k * 0.7; s.position.x = (i - 1) * 0.08 + Math.sin(t * 2 + i) * 0.05; s.material.opacity = 0.5 * (1 - k); s.scale.setScalar(0.6 + k); }); c.rotation.x = -armR.rotation.x; });
      while (alive(id)) {
        dotMode = 'cafe';
        await tl().add(armR.rotation, { x: -1.35, z: 0.55, duration: 900, ease: 'inOutQuad' }).then(); if (!alive(id)) return;
        b.setEyes('happy'); await tl().add(head.rotation, { x: -0.15, duration: 400 }).add(head.rotation, { x: 0, duration: 600, delay: 900 }).then();
        await tl().add(armR.rotation, { x: -0.5, z: 0.35, duration: 800 }).then(); b.setEyes('round');
        await wait(1800);
      }
    },
  },
  musique: {
    nom: 'Musique au casque', txt: 'Casque 3D, il hoche la tête en rythme, l\'écran devient un égaliseur et des notes en volume s\'envolent.',
    run: async (id) => {
      props.casque.visible = true; b.setEyes('closed'); dotMode = 'music'; let next = 0;
      updaters.add((t) => {
        head.rotation.x = Math.max(0, Math.sin(t * 7)) * 0.12; bodyPivot.rotation.z = Math.sin(t * 3.5) * 0.06;
        armL.rotation.z = armL.userData.rest - Math.max(0, Math.sin(t * 3.5)) * 0.4; armR.rotation.z = armR.userData.rest + Math.max(0, -Math.sin(t * 3.5)) * 0.4;
        if (t > next) { next = t + 0.9; const n = notes.find((q) => q.life <= 0); if (n) { n.life = 1; n.ph = Math.random() * 6; n.g.position.set(b.root.position.x + (Math.random() > 0.5 ? 1.4 : -1.4), 3.4, 0.2); n.g.visible = true; } }
      });
    },
  },
  repas: {
    nom: 'Midi 30 : bon appétit', txt: 'Une assiette 3D dans une main, la fourchette dans l\'autre. Il le dit une seule fois par jour.',
    run: async (id) => {
      // une petite table ronde en 3D devant lui, l'assiette dessus, la fourchette dans sa main
      const table = attach(b.root, new THREE.Group()); table.position.set(0.35, 0, 1.75);
      const wood = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, clearcoat: 1 });
      table.add(new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.1, 40), wood).translateY(1.0));
      table.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.0, 16), new THREE.MeshPhysicalMaterial({ color: 0xE23A31, roughness: 0.3, clearcoat: 1 })).translateY(0.5));
      table.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.06, 32), wood).translateY(0.03));
      table.traverse((m) => { m.castShadow = true; m.userData.skin = true; });
      const p = plate(); p.scale.setScalar(0.85); p.position.y = 1.1; table.add(p);
      const f = p.userData.fork; f.position.y = -0.3; f.traverse((m) => { m.userData.skin = true; }); const fh = grip(armR, 1, f, { up: 1.35, out: 0.15 }); temp.push(() => fh.removeFromArm());
      say('Midi 30 : bon appétit !');
      while (alive(id)) {
        dotMode = 'eat';
        await tl().add(armR.rotation, { x: -1.4, z: 0.45, duration: 600 }).then(); if (!alive(id)) return;
        b.setEyes('happy'); await tl().add(head.rotation, { z: [0, 0.08, -0.08, 0], duration: 700 }).then();
        await tl().add(armR.rotation, { x: -0.4, z: 0.4, duration: 500 }).then(); b.setEyes('round');
        await wait(900); say('');
      }
    },
  },
  geste: {
    nom: 'Geste de la tenue', txt: 'Chaque tenue a son geste signature (sabre, baguette, bouclier, chenilles, aura, ninja, fou rire).',
    run: async (id) => { while (alive(id)) { await skinGesture(id); await wait(1200); } },
  },
};

async function skinGesture(id) {
  const ex = b.extra || {};
  switch (skin.geste) {
    case 'sabre': {
      // allumage, deux pirouettes sabre tendu, moulinet, garde
      const blade = ex.saber.userData.blade; const hand = ex.hand; b.setEyes('angry');
      updaters.add(() => { blade.scale.x = blade.scale.z = 1 + (Math.random() - 0.5) * 0.15; });
      const T = hand.userData.twirl;
      await tl().add(blade.scale, { y: [0.05, 1], duration: 380, ease: 'outBack' }).add(hand.rotation, { x: Math.PI / 2, z: 0.1, duration: 300 }, '<<').add(armL.rotation, { z: -1.6, x: 0, duration: 450, ease: 'outBack' }, '<<').then(); if (!alive(id)) return;
      await tl().add(b.root.rotation, { y: [-0.35, -0.35 + Math.PI * 4], duration: 1500, ease: 'inOutQuad' }).add(bodyPivot.position, { y: [0, 0.45, 0, 0.3, 0], duration: 1500, ease: 'outQuad' }, '<<').then(); if (!alive(id)) return;
      await tl().add(T.rotation, { y: [0, Math.PI * 4], duration: 1300, ease: 'inOutSine' }).then(); T.rotation.y = 0; if (!alive(id)) return;
      await tl().add(armL.rotation, { z: -0.95, x: -0.75, duration: 420, ease: 'outBack' }).add(bodyPivot.rotation, { y: [0, 0.35], duration: 420 }, '<<').then();
      await wait(700);
      await tl().add(armL.rotation, { z: armL.userData.rest, x: 0, duration: 600 }).add(bodyPivot.rotation, { y: 0, duration: 600 }, '<<').add(hand.rotation, { x: hand.userData.rest.x, z: hand.userData.rest.z, duration: 600 }, '<<').then();
      b.setEyes('round');
      break;
    }
    case 'magie': {
      const tip = ex.wand.userData.tip; const wp = new THREE.Vector3(); b.setEyes('happy');
      await tl().add(armL.rotation, { z: -1.6, x: -0.5, duration: 450 }).then();
      for (let i = 0; i < 3 && alive(id); i++) { await tl().add(armL.rotation, { z: -1.2, duration: 180, ease: 'inQuad' }).add(armL.rotation, { z: -1.6, duration: 260 }).then(); tip.getWorldPosition(wp); for (let k = 0; k < 8; k++) spark(wp, k % 2 ? 0xfff1a8 : 0xffffff, 0.8); }
      await tl().add(armL.rotation, { z: armL.userData.rest, x: 0, duration: 500 }).then();
      break;
    }
    case 'bouclier': {
      // il ramène le bouclier devant lui (parade), le fait tourner, puis le remet en place
      const s = ex.shield; const rest = ex.shieldRest; b.setEyes('angry');
      await tl().add(armR.rotation, { x: -1.3, z: -0.05, duration: 500, ease: 'outBack' }).add(s.position, { x: 0.18, y: -1.12, z: 0.18, duration: 500 }, '<<').add(s.rotation, { x: Math.PI / 2, y: 0, duration: 500 }, '<<').add(bodyPivot.position, { y: [0, -0.12, 0], duration: 400 }, '<<').then(); if (!alive(id)) return;
      await tl().add(s.rotation, { z: [0, Math.PI * 2], duration: 900, ease: 'inOutQuad' }).then(); s.rotation.z = 0; if (!alive(id)) return;
      await wait(500);
      await tl().add(armR.rotation, { x: 0, z: armR.userData.rest, duration: 500 }).add(s.position, { x: rest.p.x, y: rest.p.y, z: rest.p.z, duration: 500 }, '<<').add(s.rotation, { x: rest.r.x, y: rest.r.y, duration: 500 }, '<<').then();
      break;
    }
    case 'chenilles': {
      head.rotation.z = 0.15; await tl().add(b.root.position, { x: 1.8, duration: 1200, ease: 'inOutQuad' }).add(head.rotation, { z: -0.15, duration: 400 }).add(b.root.position, { x: -1.4, duration: 1800, ease: 'inOutQuad' }).add(head.rotation, { z: 0.1, x: -0.12, duration: 400 }).add(b.root.position, { x: 0, duration: 900 }).add(head.rotation, { z: 0, x: 0, duration: 300 }).then();
      break;
    }
    case 'aura': {
      // il se concentre : l'aura s'embrase, des étincelles dorées montent, il tremble
      b.setEyes('angry'); const wp = new THREE.Vector3();
      updaters.add(() => { bodyPivot.position.x = (Math.random() - 0.5) * 0.05; if (Math.random() < 0.4) { wp.set(b.root.position.x + (Math.random() - 0.5) * 2.4, Math.random() * 1.0, (Math.random() - 0.5) * 1.5); spark(wp, 0xffd84a, 0.6); } });
      await tl().add(armL.rotation, { z: -0.6, x: -0.3, duration: 400 }).add(armR.rotation, { z: 0.6, x: -0.3, duration: 400 }, '<<').add(bodyPivot.position, { y: -0.15, duration: 400 }, '<<').add({ k: 0.45 }, { k: 1.2, duration: 600, onUpdate: (a) => ex.setPower(a.targets[0].k) }, '<<').then();
      await wait(2000); updaters.clear(); bodyPivot.position.set(0, 0, 0); b.setEyes('round');
      await tl().add(armL.rotation, { z: armL.userData.rest, x: 0, duration: 400 }).add(armR.rotation, { z: armR.userData.rest, x: 0, duration: 400 }, '<<').add({ k: 1.2 }, { k: 0.45, duration: 700, onUpdate: (a) => ex.setPower(a.targets[0].k) }, '<<').then();
      break;
    }
    case 'ninja': {
      b.setEyes('squint');
      await tl().add(bodyPivot.position, { y: -0.2, duration: 250 }).add(b.root.position, { x: 2.2, y: [0, 1.2, 0], duration: 420, ease: 'outQuad' }).add(b.root.rotation, { y: [-0.35, Math.PI * 2 - 0.35], duration: 420 }, '<<').add(bodyPivot.position, { y: 0, duration: 200 }).add(armL.rotation, { z: -1.9, x: -0.4, duration: 220 }).add(ex.kunai.rotation, { y: Math.PI * 4, duration: 600 }).add(b.root.position, { x: 0, y: [0, 1.0, 0], duration: 420 }).add(armL.rotation, { z: armL.userData.rest, x: 0, duration: 300 }).then();
      b.root.rotation.y = -0.35; ex.kunai.rotation.y = 0; b.setEyes('round');
      break;
    }
    case 'banane': {
      const irises = ex.goggles.children.filter((c) => c.geometry?.parameters?.radius === 0.13);
      updaters.add((t) => { irises.forEach((ir, i) => { ir.position.y = Math.sin(t * 9 + i) * 0.06; }); });
      await tl().add(bodyPivot.position, { y: [0, 0.35, 0, 0.25, 0, 0.15, 0], duration: 1300, ease: 'outQuad' }).add(bodyPivot.rotation, { z: [0, 0.1, -0.1, 0.08, 0], duration: 1300 }, '<<').add(armL.rotation, { z: -2.2, duration: 300 }, '<<').add(armR.rotation, { z: 2.2, duration: 300 }, '<<').add(armL.rotation, { z: armL.userData.rest, duration: 400 }).add(armR.rotation, { z: armR.userData.rest, duration: 400 }, '<<').then();
      break;
    }
    default: {
      b.setEyes('happy'); ripple();
      await tl().add(armR.rotation, { z: [armR.userData.rest, 2.4, 1.8, 2.4, armR.userData.rest], duration: 1400 }).then(); b.setEyes('round');
    }
  }
}

let sceneId = 'repos';
async function playScene(id) {
  reset(); sceneId = id; const my = runId;
  document.querySelectorAll('[data-scene]').forEach((x) => x.classList.toggle('on', x.dataset.scene === id));
  const s = SCENES[id]; $('#legende').innerHTML = `<b>${s.nom}.</b> ${s.txt}`;
  try { await s.run(my); } catch { /* scène interrompue */ }
}

/* ---------------- Vignettes des tenues (rendues une fois, même modèle) ---------------- */
function thumbs() {
  // une vignette de face pour les boutons, et une bande « face · 3/4 · dos » pour comparer avec l'image Gemini
  const W = 150, H = 175;
  const r = makeRenderer({ alpha: true, shadow: false }); r.setPixelRatio(2); r.setSize(W, H, false);
  const sc = buildScene(r, { shadow: false }); const bb = buildBrio(); sc.add(bb.root);
  const cam = new THREE.PerspectiveCamera(26, W / H, 0.1, 100); cam.position.set(0, 3.0, 14.5); cam.lookAt(0, 2.45, 0);
  const out = {}; const strips = {};
  for (const s of SKINS) {
    const u = s.build(bb) || (() => {});
    const strip = document.createElement('canvas'); strip.width = W * 2 * 3; strip.height = H * 2; const x = strip.getContext('2d');
    [-0.12, -0.75, Math.PI].forEach((a, i) => { bb.root.rotation.y = a; r.render(sc, cam); x.drawImage(r.domElement, i * W * 2, 0); if (i === 1) out[s.id] = r.domElement.toDataURL('image/png'); });
    strips[s.id] = strip.toDataURL('image/png'); u();
  }
  r.dispose(); thumbs.strips = strips; return out;
}

/* ---------------- L'interface ---------------- */
const choix = { skins: Object.fromEntries(SKINS.map((s) => [s.id, s.id === 'classique' ? 'oui' : ''])), voix: '', niveau: 'normal', muet: true, remarques: '' };
let voiceId = 'bulle'; let voiceOn = true;

function buildUI() {
  const pics = thumbs();
  const sk = $('#skins');
  sk.innerHTML = SKINS.map((s) => `
    <button class="skin" data-skin="${s.id}"><img alt="" src="${pics[s.id]}"><span>${s.nom}</span></button>`).join('');
  sk.addEventListener('click', (e) => { const btn = e.target.closest('[data-skin]'); if (!btn) return; selectSkin(btn.dataset.skin, true); });

  $('#scenes').innerHTML = Object.entries(SCENES).map(([k, s]) => `<button data-scene="${k}">${s.nom}</button>`).join('');
  $('#scenes').addEventListener('click', (e) => { const btn = e.target.closest('[data-scene]'); if (btn) playScene(btn.dataset.scene); });

  // galerie de validation des tenues
  $('#vote-skins').innerHTML = SKINS.map((s) => `
    <div class="vote${s.ref ? ' has-ref' : ''}" data-id="${s.id}">
      <div class="pair">${s.ref ? `<figure><img class="ref" alt="Image Gemini" src="./ref/${s.ref}.jpg"><figcaption>Ton image Gemini</figcaption></figure>` : ''}<figure><img class="mine" alt="" src="${thumbs.strips[s.id]}"><figcaption>Brio 3D : face · trois-quarts · dos</figcaption></figure></div>
      <div class="vote-txt"><b>${s.nom}</b><small>${s.desc}</small>
        <div class="seg">${['oui', 'à retoucher', 'non'].map((o) => `<button data-v="${o}" class="${choix.skins[s.id] === o ? 'on' : ''}">${o === 'oui' ? 'Je garde' : o === 'non' ? 'Non' : 'À retoucher'}</button>`).join('')}</div>
      </div>
    </div>`).join('');
  $('#vote-skins').addEventListener('click', (e) => {
    const v = e.target.closest('[data-v]'); const card = e.target.closest('.vote'); if (!v || !card) return;
    choix.skins[card.dataset.id] = v.dataset.v; card.querySelectorAll('[data-v]').forEach((x) => x.classList.toggle('on', x === v));
    if (v.dataset.v !== 'non') selectSkin(card.dataset.id, true);
    refresh();
  });

  // voix
  $('#voix').innerHTML = VOICES.map((v) => `
    <div class="voice" data-voice="${v.id}">
      <div class="voice-top"><b>${v.nom}</b><span class="pill">${v.tag}</span></div>
      <p>${v.desc}</p>
      <div class="voice-act"><button data-play="bonjour">▶ Bonjour</button><button data-play="parle">▶ Quand il parle</button><button class="pick" data-pick>Choisir</button></div>
    </div>`).join('');
  $('#voix').addEventListener('click', (e) => {
    const card = e.target.closest('[data-voice]'); if (!card) return;
    const pl = e.target.closest('[data-play]'); if (pl) { playVoice(card.dataset.voice, pl.dataset.play); card.classList.add('ping'); setTimeout(() => card.classList.remove('ping'), 400); }
    if (e.target.closest('[data-pick]')) { choix.voix = card.dataset.voice; voiceId = choix.voix; document.querySelectorAll('.voice').forEach((x) => x.classList.toggle('on', x === card)); refresh(); }
  });
  $('#notif').addEventListener('click', () => notifSound('soft'));
  $('#notif-urgent').addEventListener('click', () => notifSound('urgent'));

  // réglages
  $('#sw-voix').addEventListener('change', (e) => { voiceOn = e.target.checked; $('#etat-voix').textContent = voiceOn ? 'Brio parle (bonjour, midi 30, fin de journée)' : 'Brio est muet : il bouge, mais ne fait plus aucun bruit'; });
  document.querySelectorAll('[name=niveau]').forEach((r) => r.addEventListener('change', () => { choix.niveau = r.value; refresh(); }));
  $('#remarques').addEventListener('input', (e) => { choix.remarques = e.target.value; refresh(); });
  $('#copier').addEventListener('click', async () => {
    const txt = $('#resume').value; let ok = false;
    try { await navigator.clipboard.writeText(txt); ok = true; } catch { /* repli */ }
    if (!ok) { $('#resume').select(); try { ok = document.execCommand('copy'); } catch { ok = false; } }
    $('#copier').textContent = ok ? 'Copié ! Colle-le dans le fil' : 'Sélectionné : fais Cmd+C';
    setTimeout(() => { $('#copier').textContent = 'Copier mes choix'; }, 2600);
  });
  $('#perso-go').addEventListener('click', async () => {
    const nom = ($('#perso-nom').value || '').trim() || 'toi'; const car = $('#perso-car').value;
    const lignes = { joueur: `Salut ${nom} ! On fait une partie à midi ?`, zen: `Bonjour ${nom}. Respire, on a le temps.`, taquin: `Tiens, ${nom} ! Café d'abord, briefs ensuite ?`, pro: `Bonjour ${nom}. 3 briefs t'attendent.` };
    choix.perso = `${nom} · ${$('#perso-car').selectedOptions[0].text}`; refresh();
    canvas.scrollIntoView({ behavior: 'smooth', block: 'center' });
    reset(); const id = runId; say(lignes[car]); if (voiceOn) playVoice(voiceId, 'bonjour');
    if (car === 'joueur') { b.setEyes('star'); await tl().add(bodyPivot.position, { y: [0, 0.5, 0], duration: 600, ease: 'outQuad' }).add(armR.rotation, { z: [armR.userData.rest, 2.5, 1.9, 2.5, armR.userData.rest], duration: 1300 }, '<<').then(); }
    else if (car === 'zen') { b.setEyes('closed'); dotMode = 'music'; await tl().add(armL.rotation, { z: -1.2, duration: 1400 }).add(armR.rotation, { z: 1.2, duration: 1400 }, '<<').add(armL.rotation, { z: armL.userData.rest, duration: 1400 }).add(armR.rotation, { z: armR.userData.rest, duration: 1400 }, '<<').then(); }
    else if (car === 'taquin') { b.setEyes('wink'); await tl().add(head.rotation, { z: [0, 0.18, 0], duration: 900 }).add(armR.rotation, { z: [armR.userData.rest, 1.8, armR.userData.rest], x: [0, -0.8, 0], duration: 1000 }, '<<').then(); }
    else { b.setEyes('round'); ripple(); await tl().add(head.rotation, { x: [0, 0.2, 0], duration: 700 }).then(); }
    await wait(1500); if (alive(id)) { say(''); b.setEyes('round'); dotMode = 'idle'; }
  });
  document.querySelectorAll('.check input').forEach((c) => c.addEventListener('change', refresh));
  selectSkin('classique', false); playScene('marche'); refresh();
}

function selectSkin(id, scroll) {
  const s = SKINS.find((x) => x.id === id); if (!s) return;
  const sc = sceneId; reset(); wearSkin(s);
  document.querySelectorAll('[data-skin]').forEach((x) => x.classList.toggle('on', x.dataset.skin === id));
  $('#skin-nom').textContent = s.nom; $('#skin-desc').textContent = s.desc;
  playScene(s.geste && scroll ? 'geste' : sc === 'geste' && !s.geste ? 'repos' : sc);
  if (scroll && innerWidth < 900) canvas.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function refresh() {
  const lab = { oui: 'je garde', 'à retoucher': 'à retoucher', non: 'non', '': 'pas encore vu' };
  const v = VOICES.find((x) => x.id === choix.voix);
  const checks = [...document.querySelectorAll('.check input')].map((c) => `${c.checked ? '[OK]' : '[  ]'} ${c.dataset.label}`);
  $('#resume').value = [
    'Mes choix pour Brio v2.5 :',
    '',
    'Tenues :', ...SKINS.map((s) => `- ${s.nom} : ${lab[choix.skins[s.id]]}`),
    '',
    `Voix : ${v ? v.nom : 'pas encore choisie'}`,
    choix.perso ? `Essai de caractère : ${choix.perso}` : '',
    `Niveau d'animation par défaut : ${{ discret: 'Discret', normal: 'Normal', anime: 'Animé' }[choix.niveau]}`,
    '',
    'Le reste :', ...checks,
    '',
    choix.remarques ? `Remarques : ${choix.remarques}` : '',
  ].join('\n').trim();
  const n = Object.values(choix.skins).filter(Boolean).length;
  $('#compteur').textContent = `${n}/${SKINS.length} tenues vues · voix ${v ? 'choisie' : 'à choisir'}`;
}

buildUI();
window.__check = () => {
  const body = b.parts.body; const skull = head.children[0];
  scene.updateMatrixWorld(true);
  const inv1 = new THREE.Matrix4().copy(body.matrixWorld).invert(); const inv2 = new THREE.Matrix4().copy(skull.matrixWorld).invert();
  const sdf = (p, hx, hy, hz, r) => { const q = new THREE.Vector3(Math.abs(p.x) - hx + r, Math.abs(p.y) - hy + r, Math.abs(p.z) - hz + r); return new THREE.Vector3(Math.max(q.x, 0), Math.max(q.y, 0), Math.max(q.z, 0)).length() + Math.min(Math.max(q.x, q.y, q.z), 0) - r; };
  const out = {}; const v = new THREE.Vector3(); scene.updateMatrixWorld(true);
  scene.traverse((m) => {
    if (!m.isMesh || !m.visible || !m.userData.skin) return; let vis = true; m.traverseAncestors((a) => { if (!a.visible) vis = false; }); if (!vis) return;
    if (m.material?.blending === THREE.AdditiveBlending) return; // la lumière du sabre, l'aura
    const pos = m.geometry.attributes.position; let bad = 0; const step = Math.max(1, Math.floor(pos.count / 400));
    for (let i = 0; i < pos.count; i += step) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); const a = v.clone().applyMatrix4(inv1); const c = v.clone().applyMatrix4(inv2); if (sdf(a, 0.975, 0.875, 0.85, 0.5) < -0.04 || sdf(c, 1.175, 1.025, 1.0, 0.62) < -0.04) bad++; }
    if (bad) { let n = m; while (n.parent && !n.parent.isScene && n.parent !== bodyPivot && n.parent !== head && n.parent !== armR && n.parent !== armL && n.parent !== b.root) n = n.parent; const k = (n.parent === head ? 'tête/' : n.parent === bodyPivot ? 'corps/' : n.parent === armR ? 'brasD/' : n.parent === armL ? 'brasG/' : '') + (m.geometry.type); out[k] = (out[k] || 0) + bad; }
  });
  return out;
};

window.__b = b;
window.__play = (skinId, sc) => { const btn = document.querySelector(`[data-skin="${skinId}"]`); btn.click(); if (sc) document.querySelector(`[data-scene="${sc}"]`).click(); };
