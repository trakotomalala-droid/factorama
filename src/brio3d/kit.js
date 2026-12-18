/* Les petits outils des tenues de Brio (v2.5) : matières, « main », sabre. */
import { THREE } from './model.js';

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

