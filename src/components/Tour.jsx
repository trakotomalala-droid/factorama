import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useApp } from '../App.jsx';
import { Icon } from './ui.jsx';

/*
 * La visite guidée de Brio : il montre les nouveautés, une bulle à la fois, en éclairant l'endroit dont il parle.
 * Elle s'ouvre seule une fois par personne (préférence « tour_v19 ») et se relance depuis Mon espace ou Ctrl + K.
 */
function stepsFor(role) {
  const home = role === 'crea' ? 'board' : role === 'admin' ? 'pilotage' : 'dash';
  const work = role === 'crea'
    ? { view: 'board', target: '.board', title: 'Glissez les cartes', text: 'Attrapez une carte et posez-la dans la colonne suivante : « À démarrer » vers « En cours » démarre le projet, « En cours » vers « En relecture » le livre. Le bouton sur la carte fait pareil.' }
    : role === 'admin'
      ? { view: 'pilotage', target: '.stats', title: 'Vos chiffres, en un coup d’œil', text: 'Les cartes s’animent à l’arrivée et montrent la tendance des 7 derniers jours. Un clic ouvre la liste qui va avec.' }
      : { view: 'dash', target: '.list', title: 'Un statut, une ligne', text: 'Chaque brief n’a plus qu’un statut. L’urgence et le brief oral sont de petites icônes : passez la souris dessus pour le détail.' };
  return [
    { view: home, title: 'FACTORAMA fait peau neuve !', text: 'Des cartes plus claires, une recherche éclair, du glisser-déposer… Je vous montre tout en 6 bulles. Ça prend une minute.' },
    { target: '.search-btn', title: 'La recherche éclair', text: 'Ctrl + K (ou la touche /) depuis n’importe quel écran : un brief, un client, un collègue, une action. Tapez quelques lettres, Entrée, c’est ouvert.' },
    work,
    { target: '.mascot', title: 'Mes nouvelles ne cachent plus rien', text: 'Quand quelque chose arrive, une petite alerte apparaît en bas puis s’en va toute seule. Cliquez sur moi pour voir toutes les nouveautés.' },
    { target: '.side-foot .timer, .side-foot', title: 'Le chrono, toujours à portée', text: 'Touche C pour lancer ou mettre en pause. Quand une fiche projet est ouverte, le chrono flotte en bas à gauche pour rester visible.' },
    { title: 'Et plein de raccourcis', text: 'Touche ? pour tous les raccourcis clavier. Vous pouvez revoir cette visite quand vous voulez depuis « Mon espace » ou la recherche éclair. Bon travail !' },
  ];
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
        <img src={`./brio/brio-${last ? 'succes' : i === 0 ? 'accueil' : 'neutre'}.svg`} alt="" width="74" height="68" />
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
