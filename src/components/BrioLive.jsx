import { useEffect, useState } from 'react';

/*
 * Brio « vivant » : le SVG de la mascotte est inséré tel quel dans la page, et ses accessoires
 * (bonnet, chapeau de fête, lunettes, casque, yeux des numéros) sont glissés DANS ses calques.
 * Ils suivent donc exactement chaque mouvement : la tête qui penche, la respiration, les sauts.
 * Repères : coordonnées du SVG (viewBox -90 -40 1000 910), yeux en 340/226 et 462/226.
 */

const cache = new Map();
function loadSvg(mood) {
  if (!cache.has(mood)) {
    cache.set(mood, fetch(`./brio/brio-${mood}.svg`).then((r) => (r.ok ? r.text() : Promise.reject(new Error('svg'))))
      .then((t) => t.replace(/<metadata>[\s\S]*?<\/metadata>/, ''))
      .catch((e) => { cache.delete(mood); throw e; }));
  }
  return cache.get(mood);
}

const SHADOW = 'filter="url(#bx_sh)"';
const STYLE = `<style>
#b_root .bx-spin{transform-box:fill-box;transform-origin:center;animation:bx_spin 1s linear infinite}
#b_root .bx-late{opacity:0;animation:bx_late 5.2s steps(1) both}
#b_root .bx-look{animation:bx_look 1.9s ease-in-out infinite}
#b_root .bx-in{transform-box:fill-box;transform-origin:50% 100%;animation:bx_in .5s cubic-bezier(.3,1.5,.5,1) both}
@keyframes bx_spin{to{transform:rotate(360deg)}}
@keyframes bx_late{0%,55%{opacity:0}56%,100%{opacity:1}}
@keyframes bx_look{0%,100%{transform:translateX(-26px)}50%{transform:translateX(26px)}}
@keyframes bx_in{from{opacity:0;transform:translateY(-30px) scale(.8)}}
</style><defs><filter id="bx_sh" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#000" flood-opacity=".28"/></filter></defs>`;

/** Ce qui se porte sur la tête : bouge avec elle. */
function headWear(outfit, gag) {
  let s = '';
  if (gag !== 'vacation') {
    if (outfit === 'bonnet') s += `<g class="bx-in"><g transform="rotate(-7 420 -13)" ${SHADOW}><svg x="150" y="-200" width="540" height="371" viewBox="0 0 64 44" overflow="visible"><path d="M8 34C10 16 22 4 38 6c8 1 14 6 18 14-6-3-11-3-14 1 2 4 3 9 3 13z" fill="#D7262E"/><path d="M8 34C10 16 22 4 38 6" fill="none" stroke="#ff6b6b" stroke-width="2" opacity=".5"/><rect x="4" y="31" width="46" height="10" rx="5" fill="#fff"/><circle cx="57" cy="22" r="6" fill="#fff"/></svg></g></g>`;
    if (outfit === 'lunettes') s += `<g class="bx-in" ${SHADOW}><svg x="235" y="160" width="330" height="110" viewBox="0 0 60 20" overflow="visible"><rect x="3" y="3" width="22" height="14" rx="6" fill="#111" stroke="#E9473F" stroke-width="1.6"/><rect x="35" y="3" width="22" height="14" rx="6" fill="#111" stroke="#E9473F" stroke-width="1.6"/><path d="M25 8h10" stroke="#E9473F" stroke-width="2"/><path d="M7 6l6 0" stroke="#fff" stroke-width="1.4" opacity=".6"/></svg></g>`;
    if (outfit === 'fete') s += `<g class="bx-in"><g transform="rotate(12 420 -126)" ${SHADOW}><svg x="310" y="-258" width="220" height="264" viewBox="0 0 40 48" overflow="visible"><path d="M20 2L34 44H6z" fill="#E9473F"/><path d="M13 22l14 6M10 32l20 7" stroke="#FFD166" stroke-width="3"/><circle cx="20" cy="4" r="4" fill="#FFD166"/></svg></g></g>`;
    if (outfit === 'drapeau') s += `<g class="bx-in" ${SHADOW}><svg x="610" y="-149" width="200" height="200" viewBox="0 0 40 40" overflow="visible"><path d="M6 2v38" stroke="#555" stroke-width="2"/><rect x="7" y="3" width="10" height="18" fill="#fff"/><rect x="17" y="3" width="20" height="9" fill="#FC3D32"/><rect x="17" y="12" width="20" height="9" fill="#007E3A"/></svg></g>`;
  }
  const screen = '<rect x="266" y="160" width="270" height="132" rx="58" fill="#0b0b0e"/>';
  const spiral = (x) => `<g transform="translate(${x - 50} 176)"><g class="bx-spin"><path transform="scale(5)" d="M10 10m0 0a1 1 0 0 1 1 1 2 2 0 0 1-2 2 3 3 0 0 1-3-3 4 4 0 0 1 4-4 5 5 0 0 1 5 5 6 6 0 0 1-6 6" fill="none" stroke="#F2FBFF" stroke-width="1.8" stroke-linecap="round"/></g></g>`;
  if (gag === 'dizzy') s += screen + spiral(340) + spiral(462);
  if (gag === 'drink') s += `<g class="bx-late">${screen}${spiral(340)}${spiral(462)}</g>`;
  if (gag === 'yawn') s += `${screen}<rect x="310" y="217" width="60" height="18" rx="8" fill="#F2FBFF"/><rect x="432" y="217" width="60" height="18" rx="8" fill="#F2FBFF"/>`;
  if (gag === 'peek') s += `${screen}<g class="bx-look"><ellipse cx="340" cy="226" rx="20" ry="34" fill="#F2FBFF"/><ellipse cx="462" cy="226" rx="20" ry="34" fill="#F2FBFF"/></g>`;
  if (gag === 'music') s += `<g class="bx-in" ${SHADOW}><path d="M150 285 A260 290 0 0 1 670 285" fill="none" stroke="#1C1A1D" stroke-width="40" stroke-linecap="round"/><rect x="88" y="220" width="125" height="186" rx="60" fill="#E9473F"/><rect x="607" y="220" width="125" height="186" rx="60" fill="#E9473F"/></g>`;
  return s;
}

/** Ce qui se porte au cou : suit la respiration du corps. */
function neckWear(outfit, gag) {
  if (outfit !== 'echarpe' || gag === 'vacation') return '';
  return `<g class="bx-in" ${SHADOW}><svg x="140" y="351" width="540" height="270" viewBox="0 0 80 40" overflow="visible"><path d="M6 8c20 8 48 8 68 0l-2 12c-20 8-44 8-64 0z" fill="#E9473F"/><path d="M54 18l4 20h-10l-2-18z" fill="#C2362F"/><path d="M14 13v8M24 15v8M34 16v8M44 16v8M56 15v8M66 13v8" stroke="#fff" stroke-width="2.2" opacity=".55"/></svg></g>`;
}

export function dressSvg(svg, outfit = '', gag = '') {
  let s = svg.replace(/<defs>/, `${STYLE}<defs>`);
  const h = s.indexOf('<g class="head">');
  if (h < 0) return s;
  const neck = neckWear(outfit, gag);
  if (neck) s = s.slice(0, h) + neck + s.slice(h);
  const i = s.indexOf('<g class="head">');
  const end = s.indexOf('\n', i);
  const close = s.lastIndexOf('</g>', end);
  const wear = headWear(outfit, gag);
  if (wear && close > i) s = s.slice(0, close) + wear + s.slice(close);
  return s;
}

/** Brio avec ses accessoires intégrés. Tant que le dessin charge, l'image simple s'affiche. */
export default function BrioLive({ mood = 'neutre', outfit = '', gag = '', className = '', alt = 'Brio' }) {
  const [svg, setSvg] = useState(null);
  useEffect(() => {
    let alive = true;
    loadSvg(mood).then((t) => { if (alive) setSvg({ mood, t }); }).catch(() => {});
    return () => { alive = false; };
  }, [mood]);
  if (!svg || svg.mood !== mood) return <img className={className} src={`./brio/brio-${mood}.svg`} alt={alt} width="96" height="88" />;
  return <span className={`${className} brio-live`} role="img" aria-label={alt} dangerouslySetInnerHTML={{ __html: dressSvg(svg.t, outfit, gag) }} />;
}
