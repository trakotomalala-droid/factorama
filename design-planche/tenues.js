/*
 * Les tenues de Brio v2.5, reproduites en 3D d'après les images Gemini de Toky (planches face / 3/4 / dos).
 * Même Brio dessous (forme, écran, yeux) ; chaque tenue ajoute ses pièces et peut repeindre certaines parties.
 * build(b) habille Brio et rend une fonction qui le déshabille. b.extra garde les pièces animées par les gestes.
 */
import { THREE, RED } from '../src/brio3d/model.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { at, phys, glowMat, mark, saber, grip, SKINS as OLD } from './skins.js';

/* ---------- petits outils ---------- */
const W = 0xffffff;
function recolor(meshes, make) { // remplace le matériau de quelques pièces de Brio, rend l'annulation
  const undo = meshes.filter(Boolean).map((m) => { const old = m.material; m.material = make(old); return () => { m.material = old; }; });
  return () => undo.forEach((f) => f());
}
const whites = (b) => { const out = []; b.root.traverse((m) => { if (m.isMesh && !m.userData.skin && m.material?.color?.getHex() === W && m.material.emissive?.getHex() === 0x3a383c) out.push(m); }); return out; };
const badgeOf = (b) => b.parts.bodyPivot.children.find((m) => m.isMesh && m.geometry.type === 'ExtrudeGeometry');
const skull = (b) => b.parts.head.children[0];
function canvasTex(w, h, draw, repeat = [1, 1]) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 4; return t; }
const stripes = (cols, n, vertical = true) => canvasTex(256, 256, (x, w, h) => { const k = (vertical ? w : h) / n; for (let i = 0; i < n; i++) { x.fillStyle = cols[i % cols.length]; if (vertical) x.fillRect(i * k, 0, k + 1, h); else x.fillRect(0, i * k, w, k + 1); } });
const diamondShape = (s) => { const d = new THREE.Shape(); d.moveTo(0, s); d.lineTo(s, 0); d.lineTo(0, -s); d.lineTo(-s, 0); d.closePath(); return d; };
const starShape = (r1, r2) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? r2 : r1; const a = (i / 10) * Math.PI * 2 + Math.PI / 2; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); return s; };
/** Une bande de tissu autour du corps (cylindre ouvert), avec une ouverture devant de ±gap radians. */
const band = (rTop, rBot, y0, y1, mat, gap = 0) => { const g = new THREE.CylinderGeometry(rTop, rBot, y1 - y0, 56, 1, true, gap, Math.PI * 2 - gap * 2); const m = new THREE.Mesh(g, mat); m.position.y = (y0 + y1) / 2; return m; };
/**
 * Une bande de vêtement qui épouse le corps de Brio (section en « carré arrondi », comme lui) et non un cylindre.
 * from/to : angles couverts (0 = devant, π = dos). grow : épaisseur. flare : évasement vers le bas.
 */
function shell({ y0, y1, from = 0, to = Math.PI * 2, grow = 0.07, flare = 0, rows = 6, cols = 96 }) {
  const a = 0.975, c = 0.85, n = 3.4; const pos = []; const uv = []; const idx = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows; const y = y0 + (y1 - y0) * v; const k = 1 + (0.5 - y / 1.75) * 0.08; const g = grow + flare * (1 - v);
    for (let i = 0; i <= cols; i++) {
      const t = from + (to - from) * (i / cols); const st = Math.sin(t); const ct = Math.cos(t);
      const x = a * k * Math.sign(st) * Math.abs(st) ** (2 / n); const z = c * k * Math.sign(ct) * Math.abs(ct) ** (2 / n);
      const len = Math.hypot(x, z) || 1; pos.push(x + (x / len) * g, y, z + (z / len) * g); uv.push(i / cols, v);
    }
  }
  for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) { const A = r * (cols + 1) + i; const B = A + cols + 1; idx.push(A, B, A + 1, B, B + 1, A + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
/** Une calotte de casque qui descend en pointe au milieu du front (pour le seigneur sombre et le capitaine). */
function peakCap(R, sy, cy, half = 0.62, top = 0.6, depth = 0.78) {
  const g = new THREE.SphereGeometry(R, 40, 16, Math.PI / 2 - half, half * 2, top, depth); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const rho = Math.hypot(x, z); const th = Math.acos(Math.max(-1, Math.min(1, y / R))); const t = Math.min(1, Math.max(0, (th - top) / depth)); const a = Math.atan2(x, z) * (1 - t * 0.97); p.setX(i, Math.sin(a) * rho); p.setZ(i, Math.cos(a) * rho); p.setY(i, y * sy + cy); }
  g.computeVertexNormals(); return g;
}
/**
 * Découpe dans une pièce de casque l'ouverture du visage : le losange de l'écran (avec une marge),
 * sauf une pointe qui descend au milieu du front (ouverture « en cœur », comme sur les images).
 */
function cutFace(mesh, { peakY = 0.62, slope = 0.9, w = 1.37, h = 1.24 } = {}) {
  mesh.updateMatrix(); const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone(); g.applyMatrix4(mesh.matrix);
  const p = g.attributes.position; const keep = []; const uvs = g.attributes.uv; const keepUv = [];
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const open = cz > 0.2 && Math.abs(cx) / w + Math.abs(cy) / h < 1 && !(cy > peakY + Math.abs(cx) * slope);
    if (open) continue;
    for (let k = 0; k < 3; k++) { keep.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k)); if (uvs) keepUv.push(uvs.getX(i + k), uvs.getY(i + k)); }
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); if (uvs) out.setAttribute('uv', new THREE.Float32BufferAttribute(keepUv, 2)); out.computeVertexNormals();
  mesh.geometry = out; mesh.position.set(0, 0, 0); mesh.rotation.set(0, 0, 0); mesh.scale.set(1, 1, 1); return mesh;
}
/** Le rebord du casque autour de l'ouverture (cache la découpe). surfZ(x, y) donne la profondeur du casque. */
function faceLip(surfZ, yMin, mat, { peakY = 0.62, slope = 0.9, w = 1.37, h = 1.24, r = 0.06 } = {}) {
  const xi = (h - peakY) / (slope + h / w); const pts = [];
  const push = (x, y) => { if (y < yMin) return; const z = surfZ(x, y); if (z != null) pts.push(new THREE.Vector3(x, y, z)); };
  const N = 60;
  for (let i = N; i >= 0; i--) { const t = i / N; const x = -w + (w - xi) * (1 - t); push(x, h * (1 - Math.abs(x) / w)); } // bord gauche, vers le haut
  for (let i = 1; i <= N; i++) { const x = -xi + xi * (i / N); push(x, peakY + Math.abs(x) * slope); }
  for (let i = 1; i <= N; i++) { const x = xi * (i / N); push(x, peakY + x * slope); }
  for (let i = 1; i <= N; i++) { const x = xi + (w - xi) * (i / N); push(x, h * (1 - x / w)); }
  for (let i = 1; i <= N; i++) { const x = w - w * (i / N); push(x, -h * (1 - x / w)); } // bord bas (s'il y a du casque si bas)
  // on coupe la courbe en morceaux continus
  const groups = []; let cur = [];
  for (let i = 0; i < pts.length; i++) { if (cur.length && pts[i].distanceTo(cur[cur.length - 1]) > 0.2) { groups.push(cur); cur = []; } cur.push(pts[i]); }
  if (cur.length) groups.push(cur);
  const g = new THREE.Group(); for (const c of groups) if (c.length > 3) g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), c.length * 2, r, 10, false), mat));
  return g;
}
/** Écarte un peu les bras pour qu'ils sortent bien des vêtements ; rend l'annulation. */
function armsOut(b, z = 0.46) { const { armL, armR } = b.parts; const old = [armL.userData.rest, armR.userData.rest]; armL.userData.rest = -z; armR.userData.rest = z; armL.rotation.z = -z; armR.rotation.z = z; return () => { armL.userData.rest = old[0]; armR.userData.rest = old[1]; armL.rotation.z = old[0]; armR.rotation.z = old[1]; }; }
const ds = (o) => { o.traverse((m) => { if (m.isMesh) m.material.side = THREE.DoubleSide; }); return o; };
/** Une manche (coque autour du haut de la palette). */
// la palette du bras : ellipsoïde de rayons (0,21 ; 0,5 ; 0,17) centré en (côté × 0,18 ; −0,48 ; 0). Une manche la recouvre du haut jusqu'à « cover » radians.
const sleeve = (side, mat, { cover = 1.2, grow = 1.14 } = {}) => { const s = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 20, 0, Math.PI * 2, 0, cover), mat); s.scale.set(0.42 * grow, 1.0 + (grow - 1) * 0.3, 0.34 * grow); s.position.set(side * 0.18, -0.48, 0); return s; };
const cuff = (side, mat, y = -0.74, th = 0.2) => { const k = Math.sqrt(Math.max(0.05, 1 - ((y + 0.48) / 0.5) ** 2)); const c = new THREE.Mesh(new THREE.TorusGeometry(1, th, 10, 32).rotateX(Math.PI / 2), mat); c.scale.set(0.215 * k + 0.03, 0.3, 0.175 * k + 0.03); c.position.set(side * 0.18, y, 0); return c; };

/* ================================================================================================ */
const DS = THREE.DoubleSide;
export const SKINS = [
  { id: 'classique', nom: 'Brio classique', desc: 'Le Brio validé, blanc éclatant et rouge Facto.', build: () => () => {} },

  /* ---------- Seigneur sombre : casque noir à pointe et arête, cape dans le dos, plastron à boutons, sabre rouge ---------- */
  {
    id: 'sombre', nom: 'Seigneur sombre', ref: 'sombre', desc: 'Casque noir laqué à pointe et arête, cape noire dans le dos, plastron à boutons sous le losange, sabre laser rouge en main.', geste: 'sabre',
    build: (b) => {
      const { head, bodyPivot, armL } = b.parts; const parts = [];
      const black = phys(0x0a0a0c, { roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, metalness: 0.25, side: DS });
      const helm = new THREE.Group();
      const R = 1.42, sy = 0.74, cy = 0.5;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 256, 64, 0, Math.PI * 2, 0, Math.PI / 2), black); dome.scale.set(1, sy, 1.03); dome.position.y = cy; helm.add(cutFace(dome));
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(R, 1.64, 1.3, 256, 40, true), black); skirt.scale.z = 1.03; skirt.position.y = cy - 0.65;
      { const p = skirt.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 1 + (y < 0 ? (-y / 0.65) ** 2 * 0.04 : 0); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } }
      helm.add(cutFace(skirt));
      const vz = (x, y) => { let r; if (y >= cy) { const q = R * R - ((y - cy) / sy) ** 2; if (q <= 0) return null; r = Math.sqrt(q); } else { const t = (cy - y) / 1.3; if (t > 1) return null; r = (R + (1.64 - R) * t) * (1 + t * t * 0.04); } const q2 = r * r - x * x; return q2 > 0 ? Math.sqrt(q2) * 1.03 + 0.01 : null; };
      helm.add(faceLip(vz, cy - 1.28, black));
      const ridge = new THREE.Mesh(new THREE.TorusGeometry(R - 0.03, 0.07, 10, 64, Math.PI * 0.62).rotateZ(Math.PI * 0.5 - Math.PI * 0.12).rotateY(Math.PI / 2), black); ridge.scale.set(1, sy, 1.03); ridge.position.y = cy; helm.add(ridge);
      head.add(mark(helm)); parts.push([head, helm]);
      // cape : dans le dos, derrière les bras, évasée vers le bas pour qu'on la voie de face
      const cape = new THREE.Mesh(shell({ y0: 0.02, y1: 1.74, from: Math.PI * 0.55, to: Math.PI * 1.45, grow: 0.08, flare: 0.42, rows: 10 }), phys(0x0d0d10, { roughness: 0.6, clearcoat: 0.25, side: DS }));
      { const p = cape.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const a = Math.atan2(p.getX(i), p.getZ(i)); const k = 1 + Math.max(0, 1 - y / 1.2) * 0.05 * Math.sin(a * 10); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } cape.geometry.computeVertexNormals(); }
      bodyPivot.add(mark(cape)); parts.push([bodyPivot, cape]);
      const panel = new THREE.Group(); panel.position.set(0, 0.6, 0.9);
      panel.add(new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.54, 0.07, 3, 0.04), phys(0x161618, { roughness: 0.3 })));
      const lit = (c, w, h, x, y) => at(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03), new THREE.MeshBasicMaterial({ color: c })), x, y, 0.045);
      for (let i = 0; i < 3; i++) panel.add(lit(0xa0a0a6, 0.2, 0.05, -0.12, 0.16 - i * 0.085));
      panel.add(lit(0x2E7BFF, 0.08, 0.08, 0.12, 0.16)); panel.add(lit(0xFF2A2A, 0.08, 0.08, 0.12, 0.05));
      for (let i = 0; i < 4; i++) panel.add(lit(i === 3 ? 0xFF2A2A : 0xdedee2, 0.07, 0.13, -0.18 + i * 0.12, -0.15));
      bodyPivot.add(mark(panel)); parts.push([bodyPivot, panel]);
      const s = saber(0xff2020); s.position.y = 0.05;
      for (const y of [-0.12, -0.04, 0.04]) s.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.035, 16), phys(0x111111)), 0, y, 0));
      const h = grip(armL, -1, mark(s), { up: 0.3, out: 0.5 });
      b.extra = { saber: s, hand: h };
      return () => { parts.forEach(([p, o]) => p.remove(o)); h.removeFromArm(); };
    },
  },

  /* ---------- Capitaine : corps bleu, ceinture rayée, casque bleu à pointe, étoile et ailes, grand bouclier ---------- */
  {
    id: 'capitaine', nom: 'Capitaine bouclier', ref: 'capitaine', desc: 'Corps bleu, ceinture rayée rouge et blanc, casque bleu à étoile blanche et petites ailes, grand bouclier rond.', geste: 'bouclier',
    build: (b) => {
      const { head, armR, bodyPivot, body } = b.parts; const parts = [];
      const blue = (o = {}) => phys(0x163C86, { roughness: 0.3, clearcoat: 1, ...o });
      const undo = recolor([body], () => blue());
      const helm = new THREE.Group(); const R = 1.37, sy = 0.68, cy = 0.42;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 256, 64, 0, Math.PI * 2, 0, Math.PI / 2), blue({ side: DS })); dome.scale.set(1, sy, 1.03); dome.position.y = cy; helm.add(cutFace(dome, { peakY: 0.6 }));
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.02, 0.72, 256, 24, true), blue({ side: DS })); skirt.scale.z = 1.03; skirt.position.y = cy - 0.36; helm.add(cutFace(skirt, { peakY: 0.6 }));
      const cz = (x, y) => { let r; if (y >= cy) { const q = R * R - ((y - cy) / sy) ** 2; if (q <= 0) return null; r = Math.sqrt(q); } else { if (y < cy - 0.72) return null; r = R; } const q2 = r * r - x * x; return q2 > 0 ? Math.sqrt(q2) * 1.03 + 0.01 : null; };
      helm.add(faceLip(cz, cy - 0.7, blue(), { peakY: 0.6, r: 0.065 }));
      const st = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape(0.25, 0.1), { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015 }), phys(W)); st.position.set(0, 0.9, 1.2); st.rotation.x = -0.62; helm.add(st);
      for (const x of [-1, 1]) {
        const wing = new THREE.Group(); wing.position.set(x * 1.4, 0.5, -0.05); wing.rotation.set(0, 0, -x * 0.35);
        [0, 1, 2].forEach((i) => { const f = new THREE.Mesh(new THREE.SphereGeometry(0.46, 18, 12), phys(W)); f.scale.set(0.2, 1.0 - i * 0.16, 0.4); f.position.set(x * 0.04, 0.36 + i * 0.02, -0.05 - i * 0.24); f.rotation.x = 0.45 + i * 0.32; wing.add(f); });
        helm.add(wing);
        const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.14, 32).rotateZ(Math.PI / 2), phys(RED)); ear.position.set(x * 1.39, 0.02, 0.05); helm.add(ear);
      }
      head.add(mark(helm)); parts.push([head, helm]);
      const stripesTex = stripes(['#C3182A', '#ffffff'], 2); stripesTex.repeat.set(12, 1);
      const belt = new THREE.Mesh(shell({ y0: 0.42, y1: 0.76, grow: 0.035 }), phys(W, { map: stripesTex, roughness: 0.35, side: DS })); bodyPivot.add(mark(belt)); parts.push([bodyPivot, belt]);
      const buckle = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.12, 0.05, 2, 0.02), phys(0xC9CDD3, { metalness: 0.85, roughness: 0.25 })); buckle.position.set(0, 0.3, 0.9); bodyPivot.add(mark(buckle)); parts.push([bodyPivot, buckle]);
      const shield = new THREE.Group();
      const R2 = 2.4; const dish = (r, c, i) => { const th = Math.asin(r / R2); const m = new THREE.Mesh(new THREE.SphereGeometry(R2, 64, 12, 0, Math.PI * 2, 0, th), phys(c, { metalness: 0.3, roughness: 0.2, clearcoat: 1 })); m.rotation.x = Math.PI / 2; m.position.z = -R2 * Math.cos(Math.asin(1 / R2)); m.scale.setScalar(1 + i * 0.006); return m; };
      [[1.0, 0xC3182A], [0.8, W], [0.6, 0xC3182A], [0.42, 0x163C86]].forEach(([r, c], i) => shield.add(dish(r, c, i)));
      const s2 = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape(0.34, 0.14), { depth: 0.04, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012 }), phys(W, { metalness: 0.25 })); s2.position.z = 0.215; shield.add(s2);
      const back = new THREE.Mesh(new THREE.CircleGeometry(1.0, 48), phys(0xA8142A, { side: DS, metalness: 0.3 })); back.position.z = -0.005; back.rotation.y = Math.PI; shield.add(back);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.06), phys(0x555a60, { metalness: 0.7 })); strap.position.z = -0.06; shield.add(strap);
      shield.scale.setScalar(0.74); shield.position.set(0.42, -0.62, 0.42); shield.rotation.y = 0.55; armR.add(mark(shield)); parts.push([armR, shield]);
      b.extra = { shield, shieldRest: { p: shield.position.clone(), r: shield.rotation.clone() } };
      return () => { undo(); parts.forEach(([p, o]) => p.remove(o)); };
    },
  },

  /* ---------- Super guerrier : grande chevelure dorée en pointes, kimono orange, maillot bleu, ceinture nouée, aura ---------- */
  {
    id: 'guerrier', nom: 'Super guerrier', ref: 'guerrier', desc: 'Grande chevelure dorée en pointes, kimono orange sur maillot bleu, ceinture bleue nouée, bracelets bleus, aura de flammes dorées.', geste: 'aura',
    build: (b) => {
      const { head, bodyPivot, body, armL, armR } = b.parts; const parts = [];
      const orange = phys(0xB84300, { roughness: 0.5, clearcoat: 0.4 });
      const navy = phys(0x0E1E4A, { roughness: 0.5, clearcoat: 0.3 });
      const undo = recolor([body], () => orange);
      const badge = badgeOf(b); badge.visible = false;
      const vee = new THREE.Mesh(new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(); s.moveTo(-0.42, 0.02); s.lineTo(0.42, 0.02); s.lineTo(0, -0.5); s.closePath(); return s; })(), { depth: 0.03, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 }), navy);
      vee.position.set(0, 1.72, 0.85); vee.rotation.x = -0.2; bodyPivot.add(mark(vee)); parts.push([bodyPivot, vee]);
      for (const x of [-1, 1]) { const lap = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.78, 0.08, 2, 0.035), orange); lap.position.set(x * 0.24, 1.42, 0.9); lap.rotation.z = x * 0.68; lap.rotation.x = -0.12; bodyPivot.add(mark(lap)); parts.push([bodyPivot, lap]); }
      const nb = new THREE.Mesh(new THREE.ExtrudeGeometry(diamondShape(0.06), { depth: 0.03, bevelEnabled: false }), phys(RED)); nb.position.set(0, 1.62, 0.9); bodyPivot.add(mark(nb)); parts.push([bodyPivot, nb]);
      const belt = new THREE.Mesh(shell({ y0: 0.6, y1: 0.8, grow: 0.06 }), phys(0x1B3274, { roughness: 0.5, side: DS })); bodyPivot.add(mark(belt)); parts.push([bodyPivot, belt]);
      const knot = new THREE.Group(); knot.position.set(0, 0.7, 0.95);
      knot.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12).scale(1.4, 1, 0.7), navy));
      for (const x of [-1, 1]) { const t = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.52, 0.06, 2, 0.03), navy); t.position.set(x * 0.12, -0.27, 0.02); t.rotation.z = x * 0.2; knot.add(t); }
      bodyPivot.add(mark(knot)); parts.push([bodyPivot, knot]);
      for (const [arm, side] of [[armL, -1], [armR, 1]]) { const s = sleeve(side, navy, { cover: 1.0, grow: 1.18 }); arm.add(mark(s)); parts.push([arm, s]); const c = cuff(side, navy, -0.72); arm.add(mark(c)); parts.push([arm, c]); }
      // chevelure : une masse dorée faite de grosses mèches en pointes, sur le dessus, les côtés et l'arrière
      const gold = phys(0xE0A600, { emissive: 0x3a2000, emissiveIntensity: 0.25, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.04, metalness: 0.5 });
      const hair = new THREE.Group();
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1.3, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.55), gold); cap.scale.set(1.02, 0.6, 1.0); cap.position.set(0, 0.6, -0.06); hair.add(cap);
      const up = new THREE.Vector3(0, 1, 0);
      const clump = (base, dir, len, r) => { const g = new THREE.ConeGeometry(r, len, 16, 4); g.translate(0, len / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / len; p.setX(i, p.getX(i) * (1 + Math.sin(t * Math.PI) * 0.25)); p.setZ(i, p.getZ(i) * (1 + Math.sin(t * Math.PI) * 0.25) + t * t * len * 0.12); } g.computeVertexNormals(); const m = new THREE.Mesh(g, gold); m.position.copy(base); m.quaternion.setFromUnitVectors(up, dir.clone().normalize()); hair.add(m); };
      const N = 52; const center = new THREE.Vector3(0, 0.3, -0.1);
      for (let i = 0; i < N; i++) {
        const yy = 1 - (i + 0.5) / N * 1.7; const rr = Math.sqrt(Math.max(0, 1 - yy * yy)); const ph = i * 2.39996;
        const n = new THREE.Vector3(Math.sin(ph) * rr, yy, Math.cos(ph) * rr);
        const back = n.z < -0.15;
        if (!back && n.y < 0.1) continue; if (n.z > 0.3 && n.y < 0.72) continue; if (back && n.y < -0.62) continue; // jamais devant l'écran
        const base = center.clone().add(n.clone().multiply(new THREE.Vector3(1.12, 0.85, 1.06)));
        const dir = back && n.y < 0.3 ? n.clone().add(new THREE.Vector3(0, 0.45, -0.3)) : n.clone().add(new THREE.Vector3(0, 1.7, -0.15));
        const len = (back && n.y < 0.3 ? 0.7 : 0.85) + Math.max(0, n.y) * 0.5 + (i % 3) * 0.08; clump(base, dir, len, 0.46 + (i % 2) * 0.08);
      }
      clump(new THREE.Vector3(0, 1.0, -0.05), new THREE.Vector3(0, 1, -0.1), 1.45, 0.52); // la grande mèche du sommet
      // mèches du front, qui tombent sur le haut du cadre sans cacher les yeux
      [[-0.8, 0.5, 0.8], [-0.52, 0.6, 0.45], [-0.22, 0.62, 0.15], [0.1, 0.62, -0.1], [0.4, 0.6, -0.35], [0.7, 0.5, -0.7]].forEach(([x, len, rz]) => { const g = new THREE.ConeGeometry(0.24, len, 14, 3); g.translate(0, -len / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = -p.getY(i) / len; p.setZ(i, p.getZ(i) + t * t * 0.18); } g.computeVertexNormals(); const m = new THREE.Mesh(g, gold); m.position.set(x, 1.15, 1.0); m.rotation.set(0.32, 0, rz); hair.add(m); });
      head.add(mark(hair)); parts.push([head, hair]);
      // aura : flammes dorées surtout derrière et sur les côtés
      const flameTex = canvasTex(64, 128, (x, w, h) => { x.globalCompositeOperation = 'lighter'; for (const [dx, sc, al] of [[0, 1, 0.9], [-10, 0.7, 0.6], [10, 0.75, 0.6]]) { const g = x.createRadialGradient(w / 2 + dx, h * 0.78, 1, w / 2 + dx, h * 0.6, h * 0.5 * sc); g.addColorStop(0, `rgba(255,255,235,${al})`); g.addColorStop(0.3, `rgba(255,220,90,${al * 0.8})`); g.addColorStop(1, 'rgba(255,160,20,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(w / 2 + dx, h * (1 - sc)); x.bezierCurveTo(w * 0.95 + dx, h * 0.45, w * 0.8 + dx, h, w / 2 + dx, h); x.bezierCurveTo(w * 0.2 + dx, h, w * 0.05 + dx, h * 0.45, w / 2 + dx, h * (1 - sc)); x.fill(); } });
      const aura = new THREE.Group(); const flames = [];
      for (let i = 0; i < 18; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 })); const a = Math.PI * 0.32 + (i / 18) * Math.PI * 1.36; const r = 1.45 + (i % 3) * 0.15; s.position.set(Math.sin(a) * r, 0.3 + (i % 5) * 0.55, Math.cos(a) * r * 0.8 - 0.25); s.userData = { y: s.position.y, ph: Math.random() * 6 }; aura.add(s); flames.push(s); }
      b.root.add(aura); parts.push([b.root, aura]);
      let power = 0.75;
      b.extra = { aura, setPower: (k) => { power = k; }, tick: (t) => { flames.forEach((s) => { const k = (t * 1.5 + s.userData.ph) % 1; s.position.y = s.userData.y + k * 0.55; s.scale.set(0.5 + power * 0.45, (0.9 + power * 0.9) * (1 - k * 0.35), 1); s.material.opacity = Math.min(1, power) * (1 - k) * 0.85; }); } };
      return () => { undo(); badge.visible = true; parts.forEach(([p, o]) => p.remove(o)); };
    },
  },

  /* ---------- Ninja : bandeau à plaque noué derrière, veste ouverte orange et noire, kunaï ---------- */
  {
    id: 'ninja', nom: 'Ninja du village', ref: 'ninja', desc: 'Bandeau bleu marine à plaque gravée d\'un losange, noué derrière ; veste ouverte orange et noire à col montant ; kunaï en main.', geste: 'ninja',
    build: (b) => {
      const { head, bodyPivot, armL, armR } = b.parts; const parts = []; const unArms = armsOut(b);
      const navy = phys(0x232C55, { roughness: 0.75, clearcoat: 0.1, side: DS });
      const blackC = phys(0x161618, { roughness: 0.4, clearcoat: 0.6, side: DS });
      const orange = phys(0xB84505, { roughness: 0.45, clearcoat: 0.55, side: DS });
      const metal = phys(0xC3C9D0, { metalness: 0.9, roughness: 0.28 });
      const hb = new THREE.Group(); hb.position.y = 0.5;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.32, 64, 1, true), navy); ring.scale.set(1.24, 1, 1.25); hb.add(ring);
      const plate = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.3, 0.07, 3, 0.04), metal); plate.position.z = 1.27; hb.add(plate);
      const eng = new THREE.Mesh(new THREE.ShapeGeometry((() => { const o = diamondShape(0.1); o.holes.push(diamondShape(0.065)); return o; })()), phys(0x3a3f46, { metalness: 0.9 })); eng.position.z = 1.31; hb.add(eng);
      for (const [x, y] of [[-0.4, 0.08], [0.4, 0.08], [-0.4, -0.08], [0.4, -0.08]]) hb.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), metal), x, y, 1.31));
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10).scale(1.4, 1, 0.8), navy); knot.position.set(0, 0, -1.25); hb.add(knot);
      // les deux pans flottent vers le côté
      [[1.25, -0.45, 0.04], [1.05, -0.85, -0.08]].forEach(([len, rz, dy]) => { const g = new RoundedBoxGeometry(len, 0.15, 0.03, 8, 0.012); g.translate(len / 2, 0, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, p.getZ(i) + Math.sin(x * 5) * 0.08); p.setY(i, p.getY(i) - x * x * 0.08); } g.computeVertexNormals(); const t = new THREE.Mesh(g, navy); t.position.set(0.1, dy, -1.26); t.rotation.set(0, 0.62, rz); hb.add(t); });
      head.add(mark(hb)); parts.push([head, hb]);
      // veste ouverte qui épouse le corps : épaules noires, corps orange, bas noir, revers noirs, col montant
      const gap = 0.14; const T = Math.PI * 2 - gap;
      const jacket = new THREE.Group();
      jacket.add(new THREE.Mesh(shell({ y0: 1.2, y1: 1.76, from: gap, to: T, grow: 0.07 }), blackC));
      jacket.add(new THREE.Mesh(shell({ y0: 0.48, y1: 1.2, from: gap, to: T, grow: 0.075 }), orange));
      jacket.add(new THREE.Mesh(shell({ y0: 0.32, y1: 0.48, from: gap, to: T, grow: 0.08 }), blackC));
      const collar = new THREE.Mesh(shell({ y0: 1.6, y1: 1.76, from: gap, to: T, grow: 0.1 }), blackC); jacket.add(collar);
      for (const x of [-1, 1]) { const lap = new THREE.Mesh(new RoundedBoxGeometry(0.15, 1.42, 0.08, 2, 0.03), blackC); lap.position.set(x * 0.32, 1.04, 0.92); lap.rotation.y = x * 0.1; jacket.add(lap); }
      bodyPivot.add(mark(jacket)); parts.push([bodyPivot, jacket]);
      for (const [arm, side] of [[armL, -1], [armR, 1]]) {
        const s = sleeve(side, orange, { cover: 2.05 }); arm.add(mark(s)); parts.push([arm, s]);
        const sh = sleeve(side, blackC, { cover: 0.9, grow: 1.2 }); arm.add(mark(sh)); parts.push([arm, sh]);
        const c = cuff(side, blackC, -0.7, 0.3); arm.add(mark(c)); parts.push([arm, c]);
      }
      const kunai = new THREE.Group();
      kunai.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.66, 4), phys(0x7d848c, { metalness: 0.95, roughness: 0.22 })), 0, 0.56, 0));
      kunai.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), phys(0x3a2c22, { roughness: 0.8 })), 0, 0.03, 0));
      kunai.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.022, 8, 20), phys(0x7d848c, { metalness: 0.95 })), 0, -0.26, 0));
      const kh = grip(armL, -1, mark(kunai), { up: 0.4, out: 0.65 }); parts.push([armL, kh.userData.twirl]);
      b.extra = { kunai, hand: kh };
      return () => { unArms(); parts.forEach(([p, o]) => p.remove(o)); };
    },
  },

  /* ---------- Apprenti sorcier : lunettes rondes, éclair, écharpe tricotée, robe à capuche, baguette ---------- */
  {
    id: 'sorcier', nom: 'Apprenti sorcier', ref: 'sorcier', desc: 'Lunettes rondes, petit éclair sur le front, écharpe tricotée bordeaux et or, robe noire à capuche, baguette en bois.', geste: 'magie',
    build: (b) => {
      const { head, neck, bodyPivot, armL, armR } = b.parts; const parts = []; const unArms = armsOut(b, 0.44);
      const frame = phys(0x141414, { metalness: 0.5, roughness: 0.3 });
      const glasses = new THREE.Group(); glasses.position.set(0, 0.1, 1.2);
      for (const x of [-0.33, 0.33]) glasses.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.028, 10, 40), frame), x, 0, 0));
      glasses.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.022, 8, 16, Math.PI), frame), 0, 0.02, 0));
      for (const x of [-1, 1]) glasses.add(at(new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.25, 4, 6).rotateZ(Math.PI / 2), frame), x * 0.66, 0.03, -0.06));
      head.add(mark(glasses)); parts.push([head, glasses]);
      const bolt = new THREE.Shape(); bolt.moveTo(0.02, 0.16); bolt.lineTo(-0.07, -0.01); bolt.lineTo(0.02, -0.01); bolt.lineTo(-0.04, -0.16); bolt.lineTo(0.08, 0.03); bolt.lineTo(-0.01, 0.03); bolt.lineTo(0.06, 0.16); bolt.closePath();
      const scar = new THREE.Mesh(new THREE.ExtrudeGeometry(bolt, { depth: 0.015, bevelEnabled: false }), phys(0xE07A1E, { emissive: 0x401800 })); scar.position.set(-0.78, 0.78, 1.0); head.add(mark(scar)); parts.push([head, scar]);
      const knit = stripes(['#6A1222', '#D69A1C'], 2); knit.repeat.set(18, 1);
      const wool = phys(W, { map: knit, roughness: 0.95, clearcoat: 0, sheen: 0.6, sheenColor: 0xffd9a0 });
      const sc = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.2, 14, 64).rotateX(Math.PI / 2), wool); ring.scale.set(1.03, 1, 0.91); sc.add(ring);
      const knitV = stripes(['#6A1222', '#D69A1C'], 2, false); knitV.repeat.set(1, 4);
      const tail = new THREE.Mesh(new RoundedBoxGeometry(0.34, 1.0, 0.12, 3, 0.05), phys(W, { map: knitV, roughness: 0.95, clearcoat: 0 })); tail.position.set(-0.5, -0.55, 0.93); tail.rotation.z = -0.06; sc.add(tail);
      for (let i = 0; i < 6; i++) sc.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 5), phys(i % 2 ? 0xD69A1C : 0x6A1222, { clearcoat: 0 })), -0.62 + i * 0.048, -1.13, 0.94));
      neck.add(mark(sc)); parts.push([neck, sc]);
      const cloth = phys(0x19191c, { roughness: 0.55, clearcoat: 0.35, side: DS });
      const robe = new THREE.Group();
      robe.add(new THREE.Mesh(shell({ y0: 0.12, y1: 1.74, from: 0.62, to: Math.PI * 2 - 0.62, grow: 0.08, flare: 0.14, rows: 8 }), cloth));
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.75, 28, 14, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), cloth); hood.scale.set(1.25, 0.55, 0.42); hood.position.set(0, 1.68, -1.06); robe.add(hood);
      bodyPivot.add(mark(robe)); parts.push([bodyPivot, robe]);
      for (const [arm, side] of [[armL, -1], [armR, 1]]) { const t = sleeve(side, cloth, { cover: 2.15, grow: 1.32 }); arm.add(mark(t)); parts.push([arm, t]); }
      const wand = new THREE.Group();
      const wg = new THREE.CylinderGeometry(0.022, 0.045, 1.05, 10, 6); { const p = wg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 9) * 0.008); } wg.computeVertexNormals(); }
      wand.add(at(new THREE.Mesh(wg, phys(0x6B4426, { roughness: 0.75, clearcoat: 0.2 })), 0, 0.32, 0));
      for (const y of [-0.1, -0.02]) wand.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 6, 14).rotateX(Math.PI / 2), phys(0x553419)), 0, y, 0));
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), glowMat(0xfff0a8)); tip.position.y = 0.86; wand.add(tip); wand.userData.tip = tip;
      const wh = grip(armL, -1, mark(wand), { up: 0.6, out: 0.5 }); parts.push([armL, wh.userData.twirl]);
      b.extra = { wand, hand: wh };
      return () => { unArms(); parts.forEach(([p, o]) => p.remove(o)); };
    },
  },

  /* ---------- Petit compacteur : jaune moutarde patiné, chenilles, jumelles sur la tête ---------- */
  {
    id: 'compacteur', nom: 'Petit compacteur', ref: 'compacteur', desc: 'Carrosserie jaune moutarde patinée, monté sur deux grosses chenilles, jumelles articulées sur le dessus de la tête.', geste: 'chenilles',
    build: (b) => {
      const { head, bodyPivot } = b.parts; const parts = [];
      const patina = canvasTex(512, 512, (x, w, h) => {
        x.fillStyle = '#B07E12'; x.fillRect(0, 0, w, h);
        const rnd = (() => { let s = 11; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
        for (let i = 0; i < 60; i++) { const r = 10 + rnd() * 50; const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(120,70,20,${0.12 + rnd() * 0.16})`); g.addColorStop(1, 'rgba(150,95,30,0)'); x.save(); x.translate(rnd() * w, rnd() * h); x.fillStyle = g; x.fillRect(-r, -r, r * 2, r * 2); x.restore(); }
        for (let i = 0; i < 45; i++) { x.fillStyle = `rgba(${105 + rnd() * 30},${55 + rnd() * 20},${20},${0.25 + rnd() * 0.3})`; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 1 + rnd() * 5, 1 + rnd() * 3, rnd() * 3, 0, 7); x.fill(); }
        for (let i = 0; i < 30; i++) { x.strokeStyle = `rgba(125,60,20,${0.12 + rnd() * 0.18})`; x.lineWidth = 1 + rnd() * 1.5; const sx = rnd() * w; const sy = rnd() * h; x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + (rnd() - 0.5) * 4, sy + 15 + rnd() * 35); x.stroke(); }
        for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(215,215,205,${0.25 + rnd() * 0.3})`; x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 4, 1 + rnd() * 2); }
      });
      const yellow = phys(0xb8b8b8, { map: patina, roughness: 0.6, clearcoat: 0.2 });
      const undo = recolor(whites(b), () => yellow);
      const lifter = new THREE.Group(); lifter.position.y = 0.88; b.root.add(lifter); lifter.add(bodyPivot);
      const iron = phys(0x4b3b2d, { roughness: 0.65, metalness: 0.6, clearcoat: 0.1 });
      const rubber = phys(0x2a231d, { roughness: 0.85, metalness: 0.2, clearcoat: 0 });
      const tracks = new THREE.Group();
      for (const x of [-0.82, 0.82]) {
        const t = new THREE.Group(); t.position.x = x;
        // le profil de la chenille : un trapèze arrondi
        const prof = new THREE.Shape(); prof.moveTo(-0.95, 0.12); prof.quadraticCurveTo(-1.0, 0, -0.85, 0); prof.lineTo(0.85, 0); prof.quadraticCurveTo(1.0, 0, 0.95, 0.12); prof.lineTo(0.55, 0.78); prof.quadraticCurveTo(0.5, 0.85, 0.4, 0.85); prof.lineTo(-0.4, 0.85); prof.quadraticCurveTo(-0.5, 0.85, -0.55, 0.78); prof.closePath();
        const shellG = new THREE.ExtrudeGeometry(prof, { depth: 0.5, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, curveSegments: 6 }); shellG.translate(0, 0, -0.25); shellG.rotateY(Math.PI / 2);
        t.add(new THREE.Mesh(shellG, rubber));
        const path = (u) => { // les patins suivent le contour
          const pts = [[-0.9, 0.02], [0.9, 0.02], [0.97, 0.14], [0.56, 0.82], [-0.56, 0.82], [-0.97, 0.14]]; const seg = []; let L = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length]; const l = Math.hypot(c[0] - a[0], c[1] - a[1]); seg.push([a, c, l]); L += l; }
          let d = u * L; for (const [a, c, l] of seg) { if (d <= l) { const k = d / l; return [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k, Math.atan2(c[1] - a[1], c[0] - a[0])]; } d -= l; } return [0, 0, 0];
        };
        for (let i = 0; i < 26; i++) { const [z, y, ang] = path(i / 26); const pad = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.1), iron); pad.position.set(0, y, z); pad.rotation.x = -ang; t.add(pad); }
        for (const [z, y, r] of [[-0.62, 0.22, 0.2], [0.62, 0.22, 0.2], [0, 0.2, 0.16], [0, 0.6, 0.18]]) t.add(at(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.58, 18).rotateZ(Math.PI / 2), iron), 0, y, z));
        const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.6, 10).rotateZ(Math.PI / 2), iron); gear.position.set(0, 0.36, 0.7); t.add(gear);
        tracks.add(t);
      }
      tracks.add(at(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.4), iron), 0, 0.55, 0));
      b.root.add(mark(tracks)); parts.push([b.root, tracks]);
      const bino = new THREE.Group(); bino.position.set(0, 1.0, -0.15);
      bino.add(at(new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.06, 0.5, 2, 0.02), iron), 0, 0.02, -0.25));
      bino.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.08), iron), 0, 0.22, -0.05));
      const eyesG = new THREE.Group(); eyesG.position.set(0, 0.55, 0.05);
      for (const x of [-0.36, 0.36]) {
        const c = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.44, 0.5, 4, 0.16), iron); c.position.x = x; eyesG.add(c);
        eyesG.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.045, 8, 24), phys(0x6e5a48, { metalness: 0.7, roughness: 0.4 })), x, 0, 0.26));
        eyesG.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.15, 24), phys(0x0a0a0c, { roughness: 0.05, clearcoat: 1 })), x, 0, 0.255));
        eyesG.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.045, 12), new THREE.MeshBasicMaterial({ color: 0xbfe6ff })), x - 0.05, 0.05, 0.26));
      }
      bino.add(eyesG); head.add(mark(bino)); parts.push([head, bino]);
      b.extra = { bino: eyesG };
      return () => { undo(); b.root.add(bodyPivot); b.root.remove(lifter); parts.forEach(([p, o]) => p.remove(o)); };
    },
  },
  { ...OLD.find((s) => s.id === 'jaune'), nom: 'Petit jaune (en attente)', desc: 'Gemini a refusé ce costume. Proposition : le remplacer par un petit ouvrier de chantier. En attente de ta décision.' },
];
