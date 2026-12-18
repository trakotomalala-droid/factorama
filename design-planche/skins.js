/*
 * Planche v2.5 : les tenues (skins) de Brio, construites en volume sur le même modèle.
 * Ce sont des hommages « inspirés de » : silhouettes et couleurs reconnaissables, sans logo ni nom de marque.
 */
import { THREE, RED } from '../src/brio3d/model.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
export const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.6, ...o });
export const glowMat = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
/** Recolore le blanc de Brio (corps, tête, bras) et rend une fonction pour revenir au blanc. */
export function paint(b, color, extra = {}) {
  const done = [];
  b.root.traverse((m) => {
    if (!m.isMesh || !m.material?.color || m.userData.skin) return;
    if (m.material.color.getHex() === 0xffffff && m.material.emissive?.getHex() === 0x3a383c) {
      const old = m.material; m.material = old.clone(); m.material.color.set(color); m.material.emissive.set(extra.emissive ?? 0x000000); if (extra.roughness != null) m.material.roughness = extra.roughness;
      done.push(() => { m.material = old; });
    }
  });
  return () => done.forEach((f) => f());
}
/** La « main » : le bout de la palette. side = 1 (bras droit) ou -1 (bras gauche). L'objet tenu pointe vers l'avant et vers l'extérieur. */
export function grip(arm, side, obj, { up = 0.9, out = 0.3 } = {}) {
  const twirl = new THREE.Group(); twirl.position.set(side * 0.2, -0.86, 0.02); arm.add(twirl); // tourne autour de l'axe du bras (moulinets)
  const h = new THREE.Group(); h.rotation.set(up, 0, -side * out, 'ZXY');
  h.add(obj); twirl.add(h); h.userData.hand = true; h.userData.twirl = twirl; h.removeFromArm = () => arm.remove(twirl); return h;
}
export const mark = (g) => { g.traverse((m) => { m.userData.skin = true; if (m.isMesh) m.castShadow = true; }); return g; };

/** Un sabre laser : poignée + lame lumineuse (le geste « garde » le fait vibrer). */
export function saber(color = 0xff2a2a) {
  const g = new THREE.Group();
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.55, 16), phys(0x2b2b2e, { metalness: 0.8, roughness: 0.3 })), 0, 0, 0));
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 16), phys(0x888888, { metalness: 0.9 })), 0, 0.2, 0));
  const blade = new THREE.Group(); blade.position.y = 0.25;
  blade.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.6, 12), new THREE.MeshBasicMaterial({ color: 0xffffff })), 0, 1.3, 0));
  blade.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 2.7, 16), glowMat(color)), 0, 1.3, 0));
  blade.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.8, 16), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false })), 0, 1.3, 0));
  const light = new THREE.PointLight(color, 6, 6, 2); light.position.y = 1.3; blade.add(light);
  g.add(blade); g.userData.blade = blade;
  return g;
}

export const SKINS = [
  { id: 'classique', nom: 'Brio classique', desc: 'Le Brio validé, blanc éclatant et rouge Facto.', build: () => () => {} },
  {
    id: 'sombre', nom: 'Seigneur sombre', desc: 'Casque noir laqué, cape, respiration grave et sabre laser rouge.', geste: 'sabre',
    build: (b) => {
      const { head, bodyPivot, armR } = b.parts; const undo = paint(b, 0x18181b, { roughness: 0.18 });
      const black = phys(0x0c0c0f, { roughness: 0.12, clearcoat: 1, metalness: 0.3 });
      const helm = new THREE.Group();
      // casque : un dôme et une jupe qui encadrent la tête par le haut, les côtés et l'arrière ; l'avant reste ouvert (l'écran se voit en entier)
      const gap = 0.95; const back = { s: Math.PI / 2 + gap, l: Math.PI * 2 - gap * 2 };
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.36, 48, 24, back.s, back.l, 0, Math.PI / 2), black); dome.scale.set(1, 0.62, 1); dome.position.y = 0.62; helm.add(dome);
      const crest = new THREE.Mesh(new THREE.SphereGeometry(1.36, 48, 12, Math.PI / 2 - gap, gap * 2, 0, 0.55), black); crest.scale.set(1, 0.62, 1); crest.position.y = 0.62; helm.add(crest);
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.62, 1.25, 48, 1, true, 1.05, Math.PI * 2 - 2.1), black); skirt.position.y = 0.0; helm.add(skirt);
      helm.traverse((m) => { if (m.isMesh) m.material.side = THREE.DoubleSide; });
      head.add(mark(helm));
      // la cape tombe dans le dos, des épaules au sol
      const cape = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.5, 1.85, 40, 6, true, Math.PI * 0.6, Math.PI * 0.8), phys(0x0a0a0a, { roughness: 0.9, clearcoat: 0, side: THREE.DoubleSide }));
      cape.position.set(0, 0.95, -0.12); bodyPivot.add(mark(cape));
      const panel = new THREE.Group(); panel.position.set(0, 1.05, 0.88);
      panel.add(new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.42, 0.08, 2, 0.04), phys(0x333338, { metalness: 0.6 })));
      [[0xff3030, -0.18], [0x30a0ff, 0], [0x40ff70, 0.18]].forEach(([c, x]) => panel.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.04), new THREE.MeshBasicMaterial({ color: c })), x, 0.06, 0.05)));
      bodyPivot.add(mark(panel));
      const s = saber(0xff2020); s.position.y = 0.05; const h = grip(armR, 1, mark(s), { up: 0.3, out: 0.5 });
      b.extra = { saber: s, hand: h };
      return () => { undo(); head.remove(helm); bodyPivot.remove(cape); bodyPivot.remove(panel); h.removeFromArm(); };
    },
  },
  {
    id: 'sorcier', nom: 'Apprenti sorcier', desc: 'Lunettes rondes, écharpe rouge et or, baguette magique et éclair sur le front.', geste: 'magie',
    build: (b) => {
      const { head, neck, armR } = b.parts; const parts = [];
      const glasses = new THREE.Group(); glasses.position.set(0, 0.12, 1.22);
      const frame = phys(0x1a1a1a, { metalness: 0.4 });
      for (const x of [-0.36, 0.36]) glasses.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.035, 10, 36), frame), x, 0, 0));
      glasses.add(at(new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.14, 4, 8).rotateZ(Math.PI / 2), frame), 0, 0.04, 0));
      head.add(mark(glasses)); parts.push([head, glasses]);
      const bolt = new THREE.Shape(); bolt.moveTo(0, 0.2); bolt.lineTo(-0.1, 0); bolt.lineTo(0.02, 0); bolt.lineTo(-0.06, -0.2); bolt.lineTo(0.1, 0.04); bolt.lineTo(-0.01, 0.04); bolt.lineTo(0.06, 0.2);
      const scar = new THREE.Mesh(new THREE.ShapeGeometry(bolt), new THREE.MeshBasicMaterial({ color: 0xC0392B })); scar.position.set(-0.6, 0.75, 1.0); scar.rotation.z = 0.2; head.add(mark(scar)); parts.push([head, scar]);
      const sc = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.19, 12, 48).rotateX(Math.PI / 2).scale(1, 1, 0.88), phys(0x7A1C1C, { roughness: 0.9, clearcoat: 0 })); sc.add(ring);
      for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.16, 0.13, 2, 0.04), phys(i % 2 ? 0xE0A526 : 0x7A1C1C, { roughness: 0.9, clearcoat: 0 })); t.position.set(0.45, -0.25 - i * 0.16, 0.99); sc.add(t); }
      neck.add(mark(sc)); parts.push([neck, sc]);
      const wand = new THREE.Group(); wand.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.1, 10), phys(0x5a3a22, { roughness: 0.7 })), 0, 0.4, 0));
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), glowMat(0xfff3b0)); tip.position.y = 0.97; wand.add(tip); wand.userData.tip = tip;
      wand.position.y = -0.25; const wh = grip(armR, 1, mark(wand), { up: 1.25, out: 0.45 }); parts.push([armR, wh.userData.twirl]);
      b.extra = { wand, hand: wh };
      return () => parts.forEach(([p, o]) => p.remove(o));
    },
  },
  {
    id: 'capitaine', nom: 'Capitaine bouclier', desc: 'Casque bleu à étoile, ailettes, et le bouclier rond rouge, blanc et bleu au bras.', geste: 'bouclier',
    build: (b) => {
      const { head, armL, bodyPivot } = b.parts; const parts = [];
      const blue = phys(0x1F3E8C, { roughness: 0.3 });
      const helm = new THREE.Mesh(new THREE.SphereGeometry(1.3, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.42), blue); helm.scale.set(1, 0.8, 1); helm.position.y = 0.55; head.add(mark(helm)); parts.push([head, helm]);
      for (const x of [-1, 1]) { const w = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 3), phys(0xffffff)); w.position.set(x * 1.42, 0.55, 0.1); w.rotation.z = -x * 0.9; head.add(mark(w)); parts.push([head, w]); }
      const star = (r1, r2) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? r2 : r1; const a = (i / 10) * Math.PI * 2 + Math.PI / 2; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return s; };
      const st = new THREE.Mesh(new THREE.ExtrudeGeometry(star(0.22, 0.09), { depth: 0.04, bevelEnabled: false }), phys(0xffffff)); st.position.set(0, 1.25, 0.55); st.rotation.x = -0.6; head.add(mark(st)); parts.push([head, st]);
      const shield = new THREE.Group();
      [[1.0, 0xC8202C], [0.8, 0xffffff], [0.6, 0xC8202C], [0.42, 0x1F3E8C]].forEach(([r, c], i) => shield.add(at(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.08, 48).rotateX(Math.PI / 2), phys(c, { metalness: 0.5, roughness: 0.25 })), 0, 0, i * 0.03)));
      const s2 = new THREE.Mesh(new THREE.ExtrudeGeometry(star(0.34, 0.14), { depth: 0.04, bevelEnabled: false }), phys(0xffffff, { metalness: 0.4 })); s2.position.z = 0.12; shield.add(s2);
      shield.scale.setScalar(0.78); shield.position.set(-0.5, -0.52, 0.05); shield.rotation.y = -Math.PI / 2; armL.add(mark(shield)); parts.push([armL, shield]);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.07, 1.05, 0.35, 40, 1, true), phys(0x1F3E8C, { side: THREE.DoubleSide })); band.position.y = 0.55; bodyPivot.add(mark(band)); parts.push([bodyPivot, band]);
      b.extra = { shield };
      return () => parts.forEach(([p, o]) => p.remove(o));
    },
  },
  {
    id: 'compacteur', nom: 'Petit compacteur', desc: 'Brio en robot ramasseur : carrosserie jaune rouillée, chenilles et yeux jumelles.', geste: 'chenilles',
    build: (b) => {
      const { head, bodyPivot, eyes } = b.parts; const parts = []; const undo = paint(b, 0xC9952F, { roughness: 0.75 });
      const tracks = new THREE.Group();
      for (const x of [-1.05, 1.05]) {
        const t = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.75, 1.9, 4, 0.3), phys(0x3a3530, { roughness: 0.9, clearcoat: 0 })); t.position.set(x, 0.3, 0); tracks.add(t);
        for (let i = 0; i < 7; i++) tracks.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.1), phys(0x1e1b18, { clearcoat: 0 })), x, 0.69, -0.8 + i * 0.27));
        for (const z of [-0.6, 0, 0.6]) tracks.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.52, 16).rotateZ(Math.PI / 2), phys(0x777068, { metalness: 0.6 })), x, 0.3, z));
      }
      bodyPivot.add(mark(tracks)); parts.push([bodyPivot, tracks]);
      const bino = new THREE.Group(); bino.position.set(0, 0.25, 1.15);
      for (const x of [-0.36, 0.36]) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.55, 24).rotateX(Math.PI / 2), phys(0x6b6660, { metalness: 0.7, roughness: 0.4 })); c.position.x = x; bino.add(c);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), phys(0x0b0b0e, { roughness: 0.05, clearcoat: 1 })); lens.position.set(x, 0, 0.28); bino.add(lens);
        const glint = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), new THREE.MeshBasicMaterial({ color: 0xbfe6ff })); glint.position.set(x - 0.06, 0.07, 0.29); bino.add(glint);
      }
      head.add(mark(bino)); parts.push([head, bino]); eyes.visible = false;
      b.extra = { bino };
      return () => { undo(); parts.forEach(([p, o]) => p.remove(o)); eyes.visible = true; };
    },
  },
  {
    id: 'guerrier', nom: 'Super guerrier', desc: 'Cheveux dorés en pointes, kimono orange à ceinture bleue, aura dorée quand il se concentre.', geste: 'aura',
    build: (b) => {
      const { head, bodyPivot } = b.parts; const parts = [];
      const hair = new THREE.Group(); hair.position.y = 0.85;
      const gold = phys(0xFFD23F, { emissive: 0x6b4a00, roughness: 0.25 });
      [[0, 0.7, 0, 0], [-0.55, 0.5, 0.1, 0.5], [0.55, 0.5, 0.1, -0.5], [-0.3, 0.6, -0.4, 0.3], [0.3, 0.6, -0.4, -0.3], [0, 0.55, -0.6, 0], [-0.8, 0.25, -0.2, 0.9], [0.8, 0.25, -0.2, -0.9]].forEach(([x, y, z, r]) => {
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.2, 6), gold); c.position.set(x, y, z); c.rotation.z = r; c.rotation.x = -z * 0.6; hair.add(c);
      });
      hair.add(at(new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), gold), 0, -0.05, -0.05));
      head.add(mark(hair)); parts.push([head, hair]);
      const gi = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.02, 1.2, 40, 1, true), phys(0xF07A1A, { roughness: 0.8, clearcoat: 0, side: THREE.DoubleSide })); gi.position.y = 0.75; bodyPivot.add(mark(gi)); parts.push([bodyPivot, gi]);
      const belt = new THREE.Mesh(new THREE.TorusGeometry(1.03, 0.08, 8, 40).rotateX(Math.PI / 2), phys(0x1E46C8, { roughness: 0.8 })); belt.position.y = 0.55; bodyPivot.add(mark(belt)); parts.push([bodyPivot, belt]);
      const aura = new THREE.Group(); aura.visible = false;
      for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(2.4 + i * 0.25, 24, 16), new THREE.MeshBasicMaterial({ color: 0xFFD84A, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide })); m.scale.set(0.9, 1.25, 0.9); m.position.y = 2.1; aura.add(m); }
      b.root.add(aura); parts.push([b.root, aura]);
      b.extra = { aura };
      return () => parts.forEach(([p, o]) => p.remove(o));
    },
  },
  {
    id: 'ninja', nom: 'Ninja du village', desc: 'Bandeau frontal en métal (gravé du losange Facto), foulard orange et kunaï.', geste: 'ninja',
    build: (b) => {
      const { head, neck, armR } = b.parts; const parts = [];
      const band = new THREE.Group(); band.position.y = 0.72;
      band.add(new THREE.Mesh(new THREE.CylinderGeometry(1.31, 1.31, 0.32, 40, 1, true), phys(0x1E2A4A, { roughness: 0.9, clearcoat: 0, side: THREE.DoubleSide })));
      const plate = new THREE.Mesh(new RoundedBoxGeometry(1.0, 0.36, 0.08, 2, 0.05), phys(0xB9C0C8, { metalness: 0.85, roughness: 0.25 })); plate.position.z = 1.3; band.add(plate);
      const sym = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 4, 4), phys(0x55595f, { metalness: 0.9 })); sym.position.z = 1.35; band.add(sym);
      for (const [x, r] of [[-0.25, 0.4], [0.2, 0.2]]) { const tail = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.75, 0.04, 2, 0.02), phys(0x1E2A4A, { roughness: 0.9 })); tail.position.set(x, -0.35, -1.33); tail.rotation.z = r; band.add(tail); }
      head.add(mark(band)); parts.push([head, band]);
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.17, 12, 48).rotateX(Math.PI / 2).scale(1, 1, 0.88), phys(0xF07A1A, { roughness: 0.9, clearcoat: 0 })); neck.add(mark(scarf)); parts.push([neck, scarf]);
      const kunai = new THREE.Group(); kunai.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.55, 4), phys(0x9aa1a8, { metalness: 0.9, roughness: 0.2 })), 0, 0.5, 0));
      kunai.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.35, 8), phys(0x222222)), 0, 0.08, 0)); kunai.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 6, 16), phys(0x9aa1a8, { metalness: 0.9 })), 0, -0.14, 0));
      const kh = grip(armR, 1, mark(kunai), { up: 1.1, out: 0.45 }); parts.push([armR, kh.userData.twirl]);
      b.extra = { kunai, hand: kh };
      return () => parts.forEach(([p, o]) => p.remove(o));
    },
  },
  {
    id: 'jaune', nom: 'Petit jaune', desc: 'Brio tout jaune en salopette bleue, grosses lunettes de chantier et rire de bêtise.', geste: 'banane',
    build: (b) => {
      const { head, bodyPivot, eyes } = b.parts; const parts = []; const undo = paint(b, 0xFFD43B, { roughness: 0.3 });
      const goggles = new THREE.Group(); goggles.position.set(0, 0.12, 1.12);
      const metal = phys(0xC7CCD2, { metalness: 0.95, roughness: 0.2 });
      for (const x of [-0.42, 0.42]) {
        goggles.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.09, 14, 40), metal), x, 0, 0));
        goggles.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.3, 32), new THREE.MeshBasicMaterial({ color: 0xF6FAFF })), x, 0, -0.02));
        const iris = new THREE.Mesh(new THREE.CircleGeometry(0.13, 24), new THREE.MeshBasicMaterial({ color: 0x6B4A2B })); iris.position.set(x, 0, -0.01); goggles.add(iris);
        goggles.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), new THREE.MeshBasicMaterial({ color: 0x050505 })), x, 0, 0));
      }
      const strap = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, 0.18, 40, 1, true, 0.85, Math.PI * 2 - 1.7), phys(0x1a1a1a, { roughness: 0.9, side: THREE.DoubleSide })); strap.position.set(0, 0, -1.12); goggles.add(strap);
      head.add(mark(goggles)); parts.push([head, goggles]); eyes.visible = false;
      const denim = phys(0x2F5DA8, { roughness: 0.85, clearcoat: 0 });
      const pants = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.02, 0.95, 40, 1, true), denim); pants.position.y = 0.47; bodyPivot.add(mark(pants)); parts.push([bodyPivot, pants]);
      const bib = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.6, 0.08, 2, 0.06), denim); bib.position.set(0, 1.15, 0.88); bodyPivot.add(mark(bib)); parts.push([bodyPivot, bib]);
      for (const x of [-0.38, 0.38]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.7, 0.06), denim); s.position.set(x, 1.4, 0.82); s.rotation.x = -0.2; bodyPivot.add(mark(s)); parts.push([bodyPivot, s]); }
      const pocket = new THREE.Mesh(new THREE.CircleGeometry(0.12, 20), phys(0x1c1c1c)); pocket.position.set(0, 1.15, 0.93); bodyPivot.add(mark(pocket)); parts.push([bodyPivot, pocket]);
      b.extra = { goggles };
      return () => { undo(); parts.forEach(([p, o]) => p.remove(o)); eyes.visible = true; };
    },
  },
];

/* ---------- Les accessoires en 3D (même univers que Brio) ---------- */
export function cup() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.5, 32, 1, true), phys(RED, { side: THREE.DoubleSide })); g.add(body);
  g.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.22, 32).rotateX(-Math.PI / 2), phys(RED)), 0, -0.25, 0));
  g.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.26, 32).rotateX(-Math.PI / 2), phys(0x4a2a18, { roughness: 0.2 })), 0, 0.18, 0));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 10, 24, Math.PI * 1.3), phys(RED)); handle.position.set(0.3, 0, 0); handle.rotation.z = -Math.PI * 0.65; g.add(handle);
  const d = new THREE.Mesh(new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(); s.moveTo(0, 0.09); s.lineTo(0.07, 0); s.lineTo(0, -0.09); s.lineTo(-0.07, 0); return s; })(), { depth: 0.01, bevelEnabled: false }), phys(0xffffff)); d.position.set(0, 0, 0.27); g.add(d);
  const steam = []; for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false })); s.position.set((i - 1) * 0.08, 0.35, 0); g.add(s); steam.push(s); }
  g.userData.steam = steam;
  return mark(g);
}
export function plug() {
  // une multiprise posée au sol ; setT(k) fait avancer la prise jusqu'au dos de Brio (0 = posée près de la multiprise, 1 = branchée)
  const g = new THREE.Group();
  const strip = new THREE.Group(); strip.position.set(-2.4, 0.13, -0.3); strip.rotation.y = 0.5;
  strip.add(new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.26, 0.5, 3, 0.1), phys(0xf4f4f4)));
  for (let i = 0; i < 3; i++) { const x = -0.4 + i * 0.4; strip.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 24), phys(0xe2e2e2)), x, 0.14, 0)); for (const dx of [-0.05, 0.05]) strip.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 8), phys(0x222222)), x + dx, 0.15, 0)); }
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: 0x555555 })); led.position.set(0.55, 0.06, 0.25); strip.add(led);
  g.add(strip); g.userData.led = led;
  const cableMat = phys(0x2a2a2a, { roughness: 0.6 });
  const cable = new THREE.Mesh(new THREE.BufferGeometry(), cableMat); g.add(cable);
  const plugHead = new THREE.Group();
  plugHead.add(new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.24, 0.34, 2, 0.06), phys(0x2a2a2a)));
  for (const x of [-0.06, 0.06]) plugHead.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8).rotateX(Math.PI / 2), phys(0xC7CCD2, { metalness: 0.9 })), x, 0, 0.22));
  g.add(plugHead);
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 24).rotateX(Math.PI / 2), phys(0xdcdcdc)); socket.rotation.y = Math.PI / 2; socket.position.set(-0.99, 0.45, -0.42); g.add(socket); // la prise sur son flanc gauche, derrière le bras
  const from = new THREE.Vector3(-1.85, 0.12, 0.55); const to = new THREE.Vector3(-1.22, 0.45, -0.42);
  const setT = (k) => {
    const ctrl = new THREE.Vector3(-2.3, 1.3, 0.1); const u = 1 - k;
    const p = from.clone().multiplyScalar(u * u).add(ctrl.clone().multiplyScalar(2 * u * k)).add(to.clone().multiplyScalar(k * k)); // en arc, par l'arrière
    plugHead.position.copy(p);
    // elle se tourne vers le dos de Brio (axe +z de la prise = les broches) quand elle arrive
    const dir = k < 1 ? new THREE.Vector3().subVectors(to, p).normalize() : new THREE.Vector3(1, 0, 0);
    if (dir.lengthSq() > 0) plugHead.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), k > 0.8 ? new THREE.Vector3(1, 0, 0) : dir);
    const tail = p.clone().add(new THREE.Vector3(0, 0, -0.2).applyQuaternion(plugHead.quaternion));
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-2.15, 0.3, -0.2), new THREE.Vector3(-1.9, 0.05, 0.1), new THREE.Vector3(Math.min(-1.5, (-1.9 + tail.x) / 2), 0.05, (0.1 + tail.z) / 2), new THREE.Vector3(tail.x, Math.max(0.05, tail.y - 0.25), tail.z - 0.05), tail]);
    cable.geometry.dispose(); cable.geometry = new THREE.TubeGeometry(curve, 60, 0.05, 8, false);
  };
  setT(0); g.userData.setT = setT;
  return mark(g);
}
export function plate() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.6, 0.08, 40), phys(0xffffff)));
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 32), phys(0xF2B544, { roughness: 0.8 })), 0, 0.07, 0));
  [[0.15, 0.13, 0x5DBB63], [-0.15, 0.14, RED], [0, 0.15, 0xffffff]].forEach(([x, y, c]) => g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), phys(c, { roughness: 0.7 })), x, y, x * -0.5)));
  const fork = new THREE.Group(); fork.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, 0.02), phys(0xC7CCD2, { metalness: 0.9 })), 0, 0.3, 0));
  for (const x of [-0.05, 0, 0.05]) fork.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.18, 0.015), phys(0xC7CCD2, { metalness: 0.9 })), x, 0.68, 0));
  g.userData.fork = fork;
  return mark(g);
}
