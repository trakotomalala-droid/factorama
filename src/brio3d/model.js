/*
 * Brio en vraie 3D (three.js). Le modèle est construit ici, en volume : tête et corps blancs brillants,
 * écran en losange cerclé de rouge, oreilles, losange sur la poitrine, bras en palettes.
 * Les accessoires (bonnet, lunettes, casque…) sont des enfants de la tête : ils suivent tous ses mouvements.
 * Unités : Brio mesure environ 4,1 de haut, pieds en y = 0.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export { THREE };
export const RED = 0xE23A31;

const envTex = new WeakMap();
/** Une lumière d'ambiance de studio, partagée (reflets sur le plastique). */
export function studioEnv(renderer) {
  // Une texture par moteur : partagée entre deux moteurs, elle était vide dans le second et Brio virait au rouge foncé.
  let t = envTex.get(renderer);
  if (!t) { const p = new THREE.PMREMGenerator(renderer); t = p.fromScene(new RoomEnvironment(), 0.04).texture; p.dispose(); envTex.set(renderer, t); }
  return t;
}

/** Un carré aux coins arrondis tourné de 45° : la forme de l'écran. r = part arrondie (0 à 0,5). */
export function diamond(size, r, sy = 1) {
  const s = new THREE.Shape(); const h = size / 2;
  const pts = [[0, h * sy], [h, 0], [0, -h * sy], [-h, 0]];
  for (let i = 0; i < 4; i++) {
    const p = pts[i]; const n = pts[(i + 1) % 4]; const pv = pts[(i + 3) % 4];
    const a = [p[0] + (pv[0] - p[0]) * r, p[1] + (pv[1] - p[1]) * r];
    const b = [p[0] + (n[0] - p[0]) * r, p[1] + (n[1] - p[1]) * r];
    if (i === 0) s.moveTo(a[0], a[1]); else s.lineTo(a[0], a[1]);
    s.quadraticCurveTo(p[0], p[1], b[0], b[1]);
  }
  s.closePath();
  return s;
}

/** Place un objet et le renvoie. */
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

const haloTexture = (() => {
  let t = null;
  return () => {
    if (t) return t;
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(160,220,255,.85)'); r.addColorStop(1, 'rgba(160,220,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); t = new THREE.CanvasTexture(c); return t;
  };
})();

/**
 * Construit Brio. options.square : écran parfaitement carré (pour le grand écran où s'affichent les menus).
 * Renvoie { root, parts, setEyes, setOutfit, setProp }.
 */
export function buildBrio({ square = false } = {}) {
  const white = new THREE.MeshPhysicalMaterial({ color: 0xffffff, emissive: 0x3a383c, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.3 }); // blanc éclatant, ombres douces
  const red = new THREE.MeshPhysicalMaterial({ color: RED, emissive: 0x3a0a08, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.2 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.08, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xE6F7FF });
  const dark = new THREE.MeshPhysicalMaterial({ color: 0x1C1A1D, roughness: 0.4, clearcoat: 0.6 });
  const sy = square ? 1 : 0.9;

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group(); root.add(bodyPivot);

  const bodyGeo = new RoundedBoxGeometry(1.95, 1.75, 1.7, 6, 0.5);
  { const p = bodyGeo.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (0.5 - (p.getY(i) + 0.875) / 1.75) * 0.08; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } bodyGeo.computeVertexNormals(); }
  const body = new THREE.Mesh(bodyGeo, white); body.position.y = 0.875; body.castShadow = true; bodyPivot.add(body);
  const badge = new THREE.Mesh(new THREE.ExtrudeGeometry(diamond(0.42, 0.28), { depth: 0.06, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 }), red);
  badge.position.set(0, 1.18, 0.86); bodyPivot.add(badge);

  const neck = new THREE.Group(); neck.position.y = 1.75; bodyPivot.add(neck); // l'écharpe se noue ici
  const head = new THREE.Group(); head.position.y = 2.75; bodyPivot.add(head);
  const skull = new THREE.Mesh(new RoundedBoxGeometry(2.35, 2.05, 2.0, 6, 0.62), white); skull.castShadow = true; head.add(skull);
  const face = new THREE.Group(); face.position.z = 1.0; head.add(face);
  const screen = new THREE.Mesh(new THREE.ExtrudeGeometry(diamond(2.12, 0.3, sy), { depth: 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 }), glass);
  screen.position.z = -0.02; face.add(screen);
  const rimShape = diamond(2.46, 0.3, sy); rimShape.holes.push(diamond(2.1, 0.3, sy));
  face.add(new THREE.Mesh(new THREE.ExtrudeGeometry(rimShape, { depth: 0.06, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 5, curveSegments: 20 }), red));
  for (const x of [-1.2, 1.2]) { const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.2, 6, 20).scale(0.6, 1, 1), red); ear.position.set(x, 0.05, 0); ear.scale.set(1, 1, 1.1); head.add(ear); }

  // v2.4 : l'écran vivant, une grille de points lumineux derrière les yeux (animée par anime.js dans stage.js)
  const dots = (() => {
    const step = 0.125; const n = 17; const half = (n - 1) / 2; const list = [];
    const geo = new THREE.CircleGeometry(0.03, 10);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const mesh = new THREE.InstancedMesh(geo, mat, n * n); mesh.position.z = 0.05; mesh.frustumCulled = false;
    const tmp = new THREE.Object3D(); const col = new THREE.Color();
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const x = (c - half) * step; const y = (half - r) * step * sy;
      const inside = Math.abs(x) / 1.0 + Math.abs(y) / (1.0 * sy) < 0.9;
      list.push({ x, y, inside, v: 0, base: inside ? 0.12 : 0, i: r * n + c, r, c });
    }
    const tint = { r: 1, g: 0.32, b: 0.3 }; // rouge Facto par défaut
    const update = () => {
      for (const d of list) {
        const k = d.inside ? Math.max(0, Math.min(1.4, d.base + d.v)) : 0;
        tmp.position.set(d.x, d.y, 0); tmp.scale.setScalar(k ? 0.35 + k * 0.9 : 0.0001); tmp.updateMatrix();
        mesh.setMatrixAt(d.i, tmp.matrix);
        col.setRGB(tint.r * k, tint.g * k, tint.b * k); mesh.setColorAt(d.i, col);
      }
      mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    update();
    return { mesh, list, n, tint, update };
  })();
  face.add(dots.mesh);

  // Les yeux : plusieurs formes, une seule visible
  const eyes = new THREE.Group(); eyes.position.set(0, 0.1, 0.12); face.add(eyes);
  const eyeKinds = {};
  const pair = (geo, gap = 0.32) => { const g = new THREE.Group(); for (const x of [-gap, gap]) { const m = new THREE.Mesh(geo, glow); m.position.x = x; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), transparent: true, depthWrite: false, opacity: 0.65 })); s.scale.set(0.7, 0.7, 1); m.add(s); g.add(m); } return g; };
  const arc = (up) => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.17, 0, 0), new THREE.Vector3(0, up ? 0.22 : -0.22, 0), new THREE.Vector3(0.17, 0, 0)), 16, 0.045, 8, false);
  eyeKinds.round = pair(new THREE.SphereGeometry(0.12, 20, 14).scale(0.8, 1.3, 0.3));
  eyeKinds.happy = pair(arc(true));
  eyeKinds.sad = pair(arc(false));
  eyeKinds.closed = pair(new THREE.CapsuleGeometry(0.035, 0.24, 4, 8).rotateZ(Math.PI / 2));
  eyeKinds.sleepy = pair(new THREE.CapsuleGeometry(0.05, 0.2, 4, 8).rotateZ(Math.PI / 2));
  { const x = new THREE.Group(); const bar = new THREE.CapsuleGeometry(0.04, 0.26, 4, 8); for (const gx of [-0.32, 0.32]) for (const a of [0.78, -0.78]) { const m = new THREE.Mesh(bar, glow); m.position.x = gx; m.rotation.z = a; x.add(m); } eyeKinds.x = x; }
  { const st = new THREE.Shape(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 0.07 : 0.19; const a = (i / 8) * Math.PI * 2 + Math.PI / 2; if (i) st.lineTo(Math.cos(a) * r, Math.sin(a) * r); else st.moveTo(Math.cos(a) * r, Math.sin(a) * r); } eyeKinds.star = pair(new THREE.ShapeGeometry(st)); }
  { const pts = []; for (let i = 0; i <= 60; i++) { const a = i * 0.32; const r = 0.012 + i * 0.0032; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); } eyeKinds.spiral = pair(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.022, 6, false)); }
  { const g = new THREE.Group(); [-0.3, 0, 0.3].forEach((x, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), glow); m.position.x = x; m.userData.i = i; g.add(m); }); eyeKinds.dots = g; }
  // v2.4 : de nouvelles expressions
  { const h = new THREE.Shape(); h.moveTo(0, -0.17); h.bezierCurveTo(-0.05, -0.1, -0.2, -0.02, -0.2, 0.07); h.bezierCurveTo(-0.2, 0.16, -0.08, 0.2, 0, 0.11); h.bezierCurveTo(0.08, 0.2, 0.2, 0.16, 0.2, 0.07); h.bezierCurveTo(0.2, -0.02, 0.05, -0.1, 0, -0.17);
    const m = new THREE.MeshBasicMaterial({ color: 0xFF6B7A }); const g = new THREE.Group();
    for (const x of [-0.32, 0.32]) { const e = new THREE.Mesh(new THREE.ShapeGeometry(h), m); e.position.x = x; g.add(e); } eyeKinds.heart = g; }
  { const g = new THREE.Group(); const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14).scale(0.8, 1.3, 0.3), glow); l.position.x = -0.32; g.add(l);
    const r = new THREE.Mesh(arc(true), glow); r.position.x = 0.32; g.add(r); eyeKinds.wink = g; }
  { const g = new THREE.Group(); const bar = new THREE.CapsuleGeometry(0.045, 0.26, 4, 8).rotateZ(Math.PI / 2);
    for (const [x, a] of [[-0.32, -0.35], [0.32, 0.35]]) { const m = new THREE.Mesh(bar, glow); m.position.set(x, 0.02, 0); m.rotation.z = a; g.add(m); } eyeKinds.angry = g; }
  eyeKinds.big = pair(new THREE.SphereGeometry(0.2, 24, 16).scale(0.85, 1.15, 0.3), 0.36);
  { // un seul gros œil, façon lunette de mineur
    const g = new THREE.Group(); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.07, 12, 40), new THREE.MeshPhysicalMaterial({ color: 0xBFC5CC, metalness: 0.9, roughness: 0.25 })); g.add(ring);
    const w = new THREE.Mesh(new THREE.CircleGeometry(0.29, 32), new THREE.MeshBasicMaterial({ color: 0xF4FAFF })); w.position.z = -0.01; g.add(w);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.13, 24), new THREE.MeshBasicMaterial({ color: 0x6B4A2B })); iris.position.z = 0.005; g.add(iris);
    const pup = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), new THREE.MeshBasicMaterial({ color: 0x050505 })); pup.position.z = 0.01; g.add(pup);
    g.userData.iris = [iris, pup]; eyeKinds.cyclope = g; }
  { const g = new THREE.Group(); const m = (geo) => new THREE.Mesh(geo, glow);
    for (const [x, a] of [[-0.32, 1], [0.32, -1]]) { const e = m(new THREE.CapsuleGeometry(0.04, 0.2, 4, 8)); e.position.set(x, 0, 0); const k = new THREE.Group(); const t1 = m(new THREE.CapsuleGeometry(0.04, 0.17, 4, 8)); t1.rotation.z = a * 1.0; t1.position.set(0, 0.05, 0); const t2 = m(new THREE.CapsuleGeometry(0.04, 0.17, 4, 8)); t2.rotation.z = -a * 1.0; t2.position.set(0, -0.05, 0); k.add(t1, t2); k.position.x = x; g.add(k); }
    eyeKinds.squint = g; } // >  <
  { // la loupe (recherche)
    const g = new THREE.Group(); const lens = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.055, 12, 40), glow); g.add(lens);
    const glassM = new THREE.Mesh(new THREE.CircleGeometry(0.23, 32), new THREE.MeshBasicMaterial({ color: 0x9FDDFF, transparent: true, opacity: 0.25 })); g.add(glassM);
    const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.28, 4, 8), glow); handle.position.set(0.3, -0.3, 0); handle.rotation.z = Math.PI / 4; g.add(handle);
    const shine = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.14, 0.04, 0.01), new THREE.Vector3(-0.12, 0.14, 0.01), new THREE.Vector3(-0.02, 0.16, 0.01)), 10, 0.022, 6, false), glow); g.add(shine);
    g.position.set(-0.05, 0.05, 0); eyeKinds.loupe = g; }
  { // la batterie (recharge) : 4 barres qui se remplissent
    const g = new THREE.Group(); const frame = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 4, 4).scale(3.2, 1.7, 1), glow); frame.rotation.z = Math.PI / 4; g.add(frame);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.02), glow); tip.position.x = 0.5; g.add(tip);
    const bars = []; for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.02), new THREE.MeshBasicMaterial({ color: 0x2BD47D })); b.position.x = -0.3 + i * 0.2; b.visible = false; g.add(b); bars.push(b); }
    g.userData.bars = bars; g.scale.setScalar(0.85); eyeKinds.battery = g; }
  for (const [k, g] of Object.entries(eyeKinds)) { g.visible = k === 'round'; g.name = k; eyes.add(g); }
  let eyeKind = 'round';
  const setEyes = (k) => { if (!eyeKinds[k]) k = 'round'; eyeKind = k; for (const [n, g] of Object.entries(eyeKinds)) g.visible = n === k; };

  // Les bras en palettes
  const arm = (side) => {
    const pivot = new THREE.Group(); pivot.position.set(side * 0.93, 1.4, 0.1);
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 18).scale(0.42, 1, 0.34), white);
    m.position.set(side * 0.18, -0.48, 0); m.castShadow = true; pivot.add(m);
    pivot.rotation.z = side * 0.32; pivot.userData.rest = side * 0.32; bodyPivot.add(pivot);
    return pivot;
  };
  const armL = arm(-1); const armR = arm(1);

  /* ---------- Les tenues ---------- */
  const fur = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 1, sheen: 1, sheenRoughness: 0.4 });
  const outfits = {};
  { // bonnet de Noël
    const hat = new THREE.Group(); hat.position.set(0.05, 0.92, 0); hat.rotation.z = -0.12;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.7, 40, 10, true), new THREE.MeshPhysicalMaterial({ color: 0xD7262E, roughness: 0.75, sheen: 1, sheenColor: 0xff8080, side: THREE.DoubleSide }));
    const p = cone.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + 0.85) / 1.7; p.setX(i, p.getX(i) + t * t * 1.1); p.setY(i, p.getY(i) - t * t * 0.75); } cone.geometry.computeVertexNormals();
    cone.position.y = 0.8; cone.castShadow = true; hat.add(cone);
    hat.add(at(new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.2, 16, 48).rotateX(Math.PI / 2), fur), 0, 0.02, 0));
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.25, 20, 14), fur); pom.position.set(1.12, 0.92, 0); hat.add(pom);
    outfits.bonnet = hat;
  }
  { // chapeau de fête (anniversaire)
    const g = new THREE.Group(); g.position.set(0.35, 1.0, 0); g.rotation.z = -0.25;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.2, 32), new THREE.MeshPhysicalMaterial({ color: RED, roughness: 0.4, clearcoat: 0.6 })); cone.position.y = 0.6; g.add(cone);
    for (const [y, r] of [[0.35, 0.39], [0.75, 0.22]]) g.add(at(new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 8, 32).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xFFD166 })), 0, y, 0));
    g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshStandardMaterial({ color: 0xFFD166 })), 0, 1.22, 0));
    outfits.fete = g;
  }
  { // lunettes de soleil, posées sur l'écran
    const g = new THREE.Group(); g.position.set(0, 0.12, 1.25);
    const lens = new THREE.MeshPhysicalMaterial({ color: 0x0a0a0a, roughness: 0.05, metalness: 0.5, clearcoat: 1 });
    for (const x of [-0.34, 0.34]) { const l = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.34, 0.06, 3, 0.12), lens); l.position.x = x; g.add(l); const f = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 8, 24).scale(1.3, 0.85, 1), red); f.position.set(x, 0, 0.03); g.add(f); }
    g.add(at(new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.12, 4, 8).rotateZ(Math.PI / 2), red), 0, 0.05, 0.03));
    outfits.lunettes = g;
  }
  { // drapeau malgache, piqué sur le côté de la tête
    const g = new THREE.Group(); g.position.set(0.95, 0.9, 0); g.rotation.z = -0.25;
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 8), new THREE.MeshStandardMaterial({ color: 0x777777 })), 0, 0.65, 0));
    const tex = (() => { const c = document.createElement('canvas'); c.width = 60; c.height = 40; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 20, 40); x.fillStyle = '#FC3D32'; x.fillRect(20, 0, 40, 20); x.fillStyle = '#007E3A'; x.fillRect(20, 20, 40, 20); return new THREE.CanvasTexture(c); })();
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.5, 8, 1), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide }));
    flag.position.set(0.39, 1.05, 0); g.add(flag); g.userData.flag = flag;
    outfits.drapeau = g;
  }
  { // écharpe (sur le corps, au cou)
    const g = new THREE.Group();
    const wool = new THREE.MeshPhysicalMaterial({ color: RED, roughness: 0.85, sheen: 1, sheenColor: 0xff9a90 });
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.17, 12, 48).rotateX(Math.PI / 2).scale(1, 1, 0.88), wool));
    const tail = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.75, 0.12, 3, 0.05), wool); tail.position.set(0.45, -0.35, 0.86); tail.rotation.z = 0.15; g.add(tail);
    outfits.echarpe = g;
  }
  for (const [k, o] of Object.entries(outfits)) { o.visible = false; (k === 'echarpe' ? neck : head).add(o); }
  let outfit = '';
  const setOutfit = (k) => { outfit = k || ''; for (const [n, o] of Object.entries(outfits)) o.visible = n === outfit; };

  /* ---------- Accessoires des numéros ---------- */
  const props = {};
  { // casque audio
    const g = new THREE.Group();
    g.add(at(new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.08, 10, 40, Math.PI), dark), 0, 0.05, 0));
    for (const x of [-1.27, 1.27]) { const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.18, 6, 16).scale(0.7, 1, 1), red); c.position.set(x, 0.05, 0); g.add(c); }
    props.casque = g; head.add(g);
  }
  { // éclair (court-circuit)
    const bolt = new THREE.Shape(); bolt.moveTo(0, 0.4); bolt.lineTo(-0.18, -0.02); bolt.lineTo(0, -0.02); bolt.lineTo(-0.1, -0.4); bolt.lineTo(0.2, 0.06); bolt.lineTo(0.02, 0.06); bolt.lineTo(0.12, 0.4); bolt.closePath();
    const g = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ color: 0xFFD000 });
    for (const [x, y, s] of [[-1.3, 1.0, 1], [1.35, 0.6, 0.8]]) { const b = new THREE.Mesh(new THREE.ShapeGeometry(bolt), m); b.position.set(x, y, 0.6); b.scale.setScalar(s); g.add(b); }
    props.eclair = g; head.add(g);
  }
  { // réacteurs sous les pieds, pour voler
    const g = new THREE.Group(); const flame = new THREE.MeshBasicMaterial({ color: 0xFFB020, transparent: true, opacity: 0.9 }); const core = new THREE.MeshBasicMaterial({ color: 0xFFF3C4 });
    for (const x of [-0.5, 0.5]) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 16).rotateX(Math.PI), flame); f.position.set(x, -0.45, 0); g.add(f);
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.5, 12).rotateX(Math.PI), core); c.position.set(x, -0.25, 0); g.add(c);
    }
    props.jet = g; bodyPivot.add(g);
  }
  { // gyrophare d'urgence, qui sort du haut de la tête
    const g = new THREE.Group(); g.position.y = 1.0;
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.18, 24), dark), 0, 0.09, 0));
    const domeM = new THREE.MeshPhysicalMaterial({ color: 0xff2a1f, emissive: 0xff1a10, emissiveIntensity: 1.2, transparent: true, opacity: 0.85, roughness: 0.1, clearcoat: 1 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), domeM); dome.position.y = 0.18; g.add(dome);
    const beam = new THREE.Group(); beam.position.y = 0.32;
    const beamM = new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    for (const r of [0, Math.PI]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.6, 20, 1, true).rotateZ(Math.PI / 2).translate(0.8, 0, 0), beamM); c.rotation.y = r; beam.add(c); }
    g.add(beam); g.userData.beam = beam; g.userData.dome = domeM;
    props.gyro = g; head.add(g);
  }
  { // les lasers des yeux
    const g = new THREE.Group(); g.position.set(0, 0.1, 1.1);
    const m = new THREE.MeshBasicMaterial({ color: 0xff2030, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const core = new THREE.MeshBasicMaterial({ color: 0xffe0e0, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const x of [-0.32, 0.32]) {
      const beam = new THREE.Group(); beam.position.x = x;
      beam.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 12, 10).rotateX(Math.PI / 2).translate(0, 0, 6), m));
      beam.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 12, 8).rotateX(Math.PI / 2).translate(0, 0, 6), core));
      g.add(beam);
    }
    g.rotation.set(-0.35, 0.9, 0); props.laser = g; head.add(g);
  }
  for (const o of Object.values(props)) o.visible = false;
  const setProp = (k, on) => { if (props[k]) props[k].visible = !!on; };

  return {
    root, setEyes, setOutfit, setProp,
    get eyeKind() { return eyeKind; }, get outfit() { return outfit; },
    parts: { bodyPivot, body, head, face, eyes, eyeKinds, armL, armR, outfits, props, neck, dots },
  };
}

/** Une scène complète prête à filmer Brio (lumières, ombre au sol). */
export function buildScene(renderer, { shadow = true } = {}) {
  const scene = new THREE.Scene();
  scene.environment = studioEnv(renderer);
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(3, 6, 5);
  if (shadow) { key.castShadow = true; key.shadow.mapSize.set(512, 512); key.shadow.radius = 6; Object.assign(key.shadow.camera, { left: -4, right: 4, top: 5, bottom: -3 }); }
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd1cc, 1.1); rim.position.set(-4, 3, -4); scene.add(rim);
  scene.add(new THREE.AmbientLight(0xffffff, 0.5));
  const fill = new THREE.DirectionalLight(0xffffff, 0.9); fill.position.set(-1.5, 3, 8); scene.add(fill); // lumière de face : le blanc reste blanc
  if (shadow) { const g = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.16 })); g.receiveShadow = true; scene.add(g); }
  return scene;
}

export function makeRenderer({ alpha = true, shadow = true, canvas } = {}) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha, canvas, powerPreference: 'low-power', preserveDrawingBuffer: false });
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.25;
  if (shadow) { r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; }
  return r;
}

/** Est-ce que la 3D peut tourner ici ? */
export function webglOk() {
  try { const c = document.createElement('canvas'); return !!(window.WebGL2RenderingContext && c.getContext('webgl2')); } catch { return false; }
}
