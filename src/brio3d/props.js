/*
 * v2.5 : les accessoires de Brio en volume (validés sur la planche) et ses effets 3D.
 *  - tasse de café rouge Facto avec vapeur, multiprise et prise qui se branche sur son flanc, table avec assiette et fourchette ;
 *  - réacteurs bleus sous les pieds, avec lumière bleue et fumée au sol ;
 *  - notes de musique en volume, petites étincelles.
 * Tout est créé une seule fois, caché, et montré seulement pendant le geste (rien ne tourne pour rien).
 */
import { THREE, RED } from './model.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
export const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.6, ...o });
const mark = (g) => { g.traverse((m) => { m.userData.skin = true; if (m.isMesh) m.castShadow = true; }); return g; };

/** La « main » : le bout de la palette. side = 1 (bras droit) ou -1 (bras gauche). L'objet tenu pointe vers l'avant et vers l'extérieur. */
export function grip(arm, side, obj, { up = 0.9, out = 0.3 } = {}) {
  const twirl = new THREE.Group(); twirl.position.set(side * 0.2, -0.86, 0.02); arm.add(twirl);
  const h = new THREE.Group(); h.rotation.set(up, 0, -side * out, 'ZXY');
  h.add(obj); twirl.add(h); h.userData.twirl = twirl; h.removeFromArm = () => arm.remove(twirl); return h;
}

export function cup() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.5, 32, 1, true), phys(RED, { side: THREE.DoubleSide })));
  g.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.22, 32).rotateX(-Math.PI / 2), phys(RED)), 0, -0.25, 0));
  g.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.26, 32).rotateX(-Math.PI / 2), phys(0x4a2a18, { roughness: 0.2 })), 0, 0.18, 0));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 10, 24, Math.PI * 1.3), phys(RED)); handle.position.set(0.3, 0, 0); handle.rotation.z = -Math.PI * 0.65; g.add(handle);
  const d = new THREE.Mesh(new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(); s.moveTo(0, 0.09); s.lineTo(0.07, 0); s.lineTo(0, -0.09); s.lineTo(-0.07, 0); return s; })(), { depth: 0.01, bevelEnabled: false }), phys(0xffffff)); d.position.set(0, 0, 0.27); g.add(d);
  const steam = []; for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false })); s.position.set((i - 1) * 0.08, 0.35, 0); g.add(s); steam.push(s); }
  g.userData.steam = steam;
  return mark(g);
}

/** Une multiprise au sol ; setT(k) fait avancer la prise jusqu'au flanc de Brio (0 = posée, 1 = branchée). */
export function plug() {
  const g = new THREE.Group();
  // posée près de lui, un peu en arrière, pour rester dans son coin d'écran
  const S = new THREE.Vector3(-1.75, 0.13, -1.05);
  const strip = new THREE.Group(); strip.position.copy(S); strip.rotation.y = 0.35; strip.scale.setScalar(0.85);
  strip.add(new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.26, 0.5, 3, 0.1), phys(0xf4f4f4)));
  for (let i = 0; i < 3; i++) { const x = -0.4 + i * 0.4; strip.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 24), phys(0xe2e2e2)), x, 0.14, 0)); for (const dx of [-0.05, 0.05]) strip.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 8), phys(0x222222)), x + dx, 0.15, 0)); }
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: 0x555555 })); led.position.set(0.55, 0.06, 0.25); strip.add(led);
  g.add(strip); g.userData.led = led;
  const cable = new THREE.Mesh(new THREE.BufferGeometry(), phys(0x2a2a2a, { roughness: 0.6 })); g.add(cable);
  const head = new THREE.Group();
  head.add(new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.24, 0.34, 2, 0.06), phys(0x2a2a2a)));
  for (const x of [-0.06, 0.06]) head.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8).rotateX(Math.PI / 2), phys(0xC7CCD2, { metalness: 0.9 })), x, 0, 0.22));
  g.add(head); g.userData.head = head;
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 24).rotateX(Math.PI / 2), phys(0xdcdcdc)); socket.rotation.y = Math.PI / 2; socket.position.set(-0.99, 0.45, -0.42); g.add(socket);
  const from = new THREE.Vector3(-1.7, 0.12, 0.05); const to = new THREE.Vector3(-1.22, 0.45, -0.42); const ctrl = new THREE.Vector3(-2.1, 1.3, -0.2);
  const setT = (k) => {
    const u = 1 - k;
    const p = from.clone().multiplyScalar(u * u).add(ctrl.clone().multiplyScalar(2 * u * k)).add(to.clone().multiplyScalar(k * k));
    head.position.copy(p);
    const dir = new THREE.Vector3().subVectors(to, p).normalize();
    head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), k > 0.8 || dir.lengthSq() === 0 ? new THREE.Vector3(1, 0, 0) : dir);
    const tail = p.clone().add(new THREE.Vector3(0, 0, -0.2).applyQuaternion(head.quaternion));
    const a0 = S.clone().add(new THREE.Vector3(0.45, 0.12, 0.25)); const a1 = S.clone().add(new THREE.Vector3(0.35, -0.08, 0.7));
    const curve = new THREE.CatmullRomCurve3([a0, a1, new THREE.Vector3((a1.x + tail.x) / 2 - 0.15, 0.05, (a1.z + tail.z) / 2 + 0.15), new THREE.Vector3(tail.x, Math.max(0.05, tail.y - 0.25), tail.z - 0.05), tail]);
    cable.geometry.dispose(); cable.geometry = new THREE.TubeGeometry(curve, 48, 0.05, 8, false);
  };
  setT(0); g.userData.setT = setT;
  return mark(g);
}

/** Une petite table ronde blanche et rouge, l'assiette dessus ; la fourchette est rendue à part (dans sa main). */
export function table() {
  const g = new THREE.Group();
  const white = phys(0xffffff, { roughness: 0.3, clearcoat: 1 });
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.1, 40), white), 0, 1.0, 0));
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.0, 16), phys(RED, { roughness: 0.3, clearcoat: 1 })), 0, 0.5, 0));
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.06, 32), white), 0, 0.03, 0));
  const plate = new THREE.Group(); plate.scale.setScalar(0.85); plate.position.y = 1.1; g.add(plate);
  plate.add(new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.6, 0.08, 40), phys(0xffffff)));
  plate.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 32), phys(0xF2B544, { roughness: 0.8 })), 0, 0.07, 0));
  [[0.15, 0.13, 0x5DBB63], [-0.15, 0.14, RED], [0, 0.15, 0xffffff]].forEach(([x, y, c]) => plate.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), phys(c, { roughness: 0.7 })), x, y, x * -0.5)));
  const fork = new THREE.Group(); const steel = phys(0xC7CCD2, { metalness: 0.9 });
  fork.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, 0.02), steel), 0, 0, 0));
  for (const x of [-0.05, 0, 0.05]) fork.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.18, 0.015), steel), x, 0.38, 0));
  g.userData.fork = mark(fork);
  return mark(g);
}

/** Les effets : réacteurs bleus, fumée au sol, notes de musique, étincelles. tick(t, dt) à chaque image. */
export function createEffects(scene, b) {
  const { bodyPivot } = b.parts;
  // Réacteurs bleus : trois cônes lumineux qui vacillent sous chaque pied, et une lumière bleue au sol.
  const jets = new THREE.Group(); jets.visible = false; bodyPivot.add(jets);
  const flames = [];
  const glow = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const x of [-0.5, 0.5]) {
    jets.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.16, 20), phys(0x3a3d44, { metalness: 0.8, roughness: 0.3 })), x, -0.02, 0));
    const f = new THREE.Group(); f.position.set(x, -0.1, 0);
    f.add(new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.3, 20, 1, true).rotateX(Math.PI).translate(0, -0.65, 0), glow(0x1E6BFF, 0.55)));
    f.add(new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.95, 16).rotateX(Math.PI).translate(0, -0.47, 0), glow(0x58B8FF, 0.8)));
    f.add(new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.5, 12).rotateX(Math.PI).translate(0, -0.25, 0), glow(0xF2FBFF, 1)));
    jets.add(f); flames.push(f);
  }
  const light = new THREE.PointLight(0x3D8BFF, 0, 6, 2); light.position.set(0, -0.6, 0.3); jets.add(light);

  // Fumée au sol : des boules douces qui s'étalent en anneau puis s'effacent.
  const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.5, 'rgba(235,238,244,0.55)'); g.addColorStop(1, 'rgba(235,238,244,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const smoke = [];
  for (let i = 0; i < 60; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, color: 0x8e97a6 })); s.visible = false; scene.add(s); smoke.push({ s, life: 0 }); }
  let smokeRate = 0; let acc = 0;
  const puff = (x, z, strength = 1) => {
    const p = smoke.find((q) => q.life <= 0); if (!p) return;
    const a = Math.random() * Math.PI * 2; const sp = (0.9 + Math.random() * 1.4) * strength;
    Object.assign(p, { life: 1, x, z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp * 0.7, vy: 0.15 + Math.random() * 0.35, size: 0.35 + Math.random() * 0.3 });
    p.s.position.set(x, 0.15, z); p.s.visible = true;
  };

  // Notes de musique en volume, rouge Facto.
  const noteShape = new THREE.Shape(); noteShape.absellipse(0, 0, 0.16, 0.12, 0, Math.PI * 2);
  const notes = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group(); const m = new THREE.MeshPhysicalMaterial({ color: RED, roughness: 0.3, clearcoat: 1, transparent: true });
    g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(noteShape, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 }), m));
    g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.06), m), 0.14, 0.25, 0.03));
    const fl = at(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.06), m), 0.22, 0.48, 0.03); fl.rotation.z = -0.5; g.add(fl);
    g.visible = false; scene.add(g); notes.push({ g, m, life: 0 });
  }
  // Étincelles (prise branchée…).
  const sparks = [];
  for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), glow(0xfff1a8, 1)); m.visible = false; scene.add(m); sparks.push({ m, life: 0 }); }

  let live = 0; // > 0 : des effets sont en cours (la boucle dessine à pleine vitesse)
  const fx = {
    jets(on) { jets.visible = on; light.intensity = on ? 10 : 0; smokeRate = on ? 70 : 0; },
    set smokeRate(v) { smokeRate = v; },
    landing() { for (let i = 0; i < 14; i++) puff(b.root.position.x + (Math.random() - 0.5) * 0.4, b.root.position.z + (Math.random() - 0.5) * 0.4, 1.6); },
    note() { const n = notes.find((q) => q.life <= 0); if (!n) return; n.life = 1; n.ph = Math.random() * 6; n.g.position.set(b.root.position.x + (Math.random() > 0.5 ? 1.3 : -1.3), 3.3, 0.2); n.g.visible = true; },
    spark(pos, color = 0x9FE8FF, n = 8) { for (let i = 0; i < n; i++) { const p = sparks.find((q) => q.life <= 0); if (!p) return; p.m.material.color.set(color); p.m.position.copy(pos); p.v = new THREE.Vector3((Math.random() - 0.5), Math.random(), (Math.random() - 0.5)); p.life = 1; p.m.visible = true; } },
    get busy() { return live > 0 || jets.visible; },
    tick(t, dt) {
      live = 0;
      if (jets.visible) { for (const f of flames) { const k = 0.85 + Math.random() * 0.35; f.scale.set(1 + (Math.random() - 0.5) * 0.12, k, 1 + (Math.random() - 0.5) * 0.12); } light.intensity = 9 + Math.random() * 3; }
      const gy = b.root.position.y + bodyPivot.position.y; acc += smokeRate * dt * Math.max(0.2, 1.4 - gy / 3);
      while (acc > 1) { acc -= 1; puff(b.root.position.x + (Math.random() - 0.5) * 0.6, b.root.position.z + (Math.random() - 0.5) * 0.4, Math.max(0.4, 1.3 - gy / 4)); }
      for (const p of smoke) {
        if (p.life <= 0) continue; live += 1; p.life -= dt * 0.55; p.x += p.vx * dt; p.z += p.vz * dt; p.vx *= 0.97; p.vz *= 0.97;
        p.s.position.set(p.x, 0.15 + (1 - p.life) * p.vy * 2, p.z); const sc = p.size * 1.4 + (1 - p.life) * 1.8; p.s.scale.set(sc, sc * 0.8, 1);
        p.s.material.opacity = Math.max(0, p.life) * 0.9; if (p.life <= 0) p.s.visible = false;
      }
      for (const n of notes) { if (n.life <= 0) continue; live += 1; n.life -= dt * 0.45; n.g.position.y += dt * 0.9; n.g.position.x += Math.sin(t * 3 + n.ph) * dt * 0.5; n.g.rotation.y += dt * 1.5; n.m.opacity = Math.min(1, n.life * 2); if (n.life <= 0) n.g.visible = false; }
      for (const p of sparks) { if (p.life <= 0) continue; live += 1; p.life -= dt * 1.2; p.m.position.addScaledVector(p.v, dt); p.v.y -= dt * 1.5; p.m.material.opacity = p.life; p.m.scale.setScalar(0.4 + p.life); if (p.life <= 0) p.m.visible = false; }
    },
  };
  b.parts.props.jet.visible = false; // les anciennes flammes orange ne servent plus
  return fx;
}
