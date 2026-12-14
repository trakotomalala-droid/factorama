import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useApp } from '../App.jsx';
import { BrioStill } from './Brio3D.jsx';
import { Icon } from './ui.jsx';

/*
 * La visite guidée de Brio : il montre les nouveautés, une bulle à la fois, en éclairant l'endroit dont il parle.
 * Elle s'ouvre seule une fois par personne (préférence « tour_v20 ») et se relance depuis Mon espace ou Ctrl + K.
 */
function stepsFor(role) {
  const home = { crea: 'board', admin: 'pilotage', trafic: 'trafic' }[role] || 'dash';
  const work = {
    crea: { view: 'board', target: '.cboard', title: 'Une carte = un projet', text: 'Chaque projet est une carte, avec sa couleur. Elle chauffe quand la deadline approche : orange à 48 h, rouge à 24 h. Les urgences passent devant, en grand. Cliquez sur une carte pour l’ouvrir.' },
    commercial: { view: 'dash', target: '.cboard', title: 'Vos projets en cartes', text: 'Vos projets sont des cartes que les créas ouvrent pour travailler. Vous préférez une liste ? Le bouton « Liste » en haut, avec des lignes colorées par catégorie. Ce qui est fini passe en gris, toujours consultable.' },
    trafic: { view: 'trafic', target: '.trafic-pending, .stats', title: 'Votre tour de contrôle', text: 'Les nouveaux projets arrivent ici. Le commercial propose un créa, vous décidez qui fait quoi en voyant la présence, la charge et les congés de chacun.' },
    admin: { view: 'trafic', target: '.stats', title: 'Le trafic, en direct', text: 'Qui travaille sur quoi, qui est libre, ce qui attend d’être attribué. Vous êtes aussi prévenu quand quelqu’un dépasse ses horaires.' },
  }[role] || null;
  return [
    { view: home, title: 'FACTORAMA 2.0 : place aux cartes !', text: 'Des cartes projet vivantes, un chrono par tâche, la livraison en un geste et un Brio plus malin. Je vous montre l’essentiel en 6 bulles.' },
    work,
    { target: '.dayclock, .side-foot', title: 'Le chrono de la journée', text: 'Il démarre tout seul à l’ouverture de l’app le matin. Le soir, « Fin de journée » arrête tout. Le chrono de chaque tâche, lui, vit dans la carte : il se met en pause quand vous la fermez et repart quand vous la rouvrez.' },
    { target: '.search-btn', title: 'Toujours la recherche éclair', text: 'Ctrl + K (ou /) depuis n’importe quel écran : un projet, un client, un collègue, une action.' },
    { target: '.mascot', title: 'Brio veille sur vous', text: 'Il pense à votre pause de midi, relance le chrono à 13 h 30, vous rappelle de boire ou de vous lever, et change de tenue avec les saisons. Quand rien ne se passe… regardez-le de temps en temps.' },
    { title: 'À vous de jouer', text: 'Touche ? pour tous les raccourcis. Cette visite se relance depuis « Mon espace » ou Ctrl + K. Bon travail !' },
  ].filter(Boolean);
}

export default function Tour({ onDone }) {
  const { me, go } = useApp();
  const steps = useRef(stepsFor(me.role)).current;
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const next = useRef();
  const step = steps[i];

  useEffect(() => { if (step.view) go(step.view); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { document.body.classList.add('touring'); return () => document.body.classList.remove('touring'); }, []);

  useLayoutEffect(() => {
    let raf; let tries = 0;
    const find = () => {
      const el = step.target && step.target.split(', ').map((s) => document.querySelector(s)).find(Boolean);
      if (!el && step.target && tries++ < 20) { raf = setTimeout(find, 60); return; }
      if (el) {
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        const r = el.getBoundingClientRect();
        const pad = 8;
        setRect({ top: Math.max(4, r.top - pad), left: Math.max(4, r.left - pad), width: Math.min(r.width + pad * 2, window.innerWidth - 8), height: Math.min(r.height + pad * 2, window.innerHeight - 8) });
      } else setRect(null);
    };
    find();
    const onResize = () => { tries = 0; find(); };
    window.addEventListener('resize', onResize);
    return () => { clearTimeout(raf); window.removeEventListener('resize', onResize); };
  }, [i, step.target]);

  useEffect(() => {
    next.current?.focus();
    const k = (e) => {
      if (e.key === 'Escape') onDone();
      else if (e.key === 'ArrowRight') setI((x) => Math.min(x + 1, steps.length - 1));
      else if (e.key === 'ArrowLeft') setI((x) => Math.max(x - 1, 0));
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [i, onDone, steps.length]);

  // La bulle se place à côté de la zone éclairée, sinon au centre.
  let pos = { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };
  if (rect) {
    const W = Math.min(360, window.innerWidth - 24);
    const right = rect.left + rect.width + 16;
    const below = rect.top + rect.height + 16;
    if (right + W < window.innerWidth) pos = { top: Math.min(Math.max(12, rect.top), window.innerHeight - 260), left: right };
    else if (rect.left - W - 16 > 0) pos = { top: Math.min(Math.max(12, rect.top), window.innerHeight - 260), left: rect.left - W - 16 };
    else if (below + 220 < window.innerHeight) pos = { top: below, left: Math.max(12, Math.min(rect.left, window.innerWidth - W - 12)) };
    else pos = { top: Math.max(12, rect.top - 240), left: Math.max(12, Math.min(rect.left, window.innerWidth - W - 12)) };
  }
  const last = i === steps.length - 1;
  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="Visite guidée">
      {rect ? <div className="tour-hole" style={rect} /> : <div className="tour-dim" />}
      <div className="tour-card" style={pos} key={i}>
        <BrioStill mood={last ? 'succes' : i === 0 ? 'accueil' : 'neutre'} width="74" height="68" />
        <div className="tour-body">
          <span className="tour-step">{i + 1} sur {steps.length}</span>
          <h3>{step.title}</h3>
          <p>{step.text}</p>
          <div className="tour-dots" aria-hidden="true">{steps.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</div>
          <div className="tour-nav">
            {!last && <button type="button" className="btn ghost sm" onClick={onDone}>Passer</button>}
            <span style={{ flex: 1 }} />
            {i > 0 && <button type="button" className="btn sm" onClick={() => setI(i - 1)}><Icon name="back" size={13} /> Retour</button>}
            <button ref={next} type="button" className="btn dark sm" onClick={() => (last ? onDone() : setI(i + 1))}>{last ? 'C’est parti !' : 'Suivant'}{!last && <Icon name="arrow" size={13} />}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
