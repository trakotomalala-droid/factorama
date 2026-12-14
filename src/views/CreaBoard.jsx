import { useState } from 'react';
import { useApp } from '../App.jsx';
import { TYPES } from '../lib/constants.js';
import { cardState } from '../lib/cards.js';
import { Agenda } from '../components/Planning.jsx';
import { CardBoard } from '../components/Cards.jsx';
import { FilterChips, Icon } from '../components/ui.jsx';

/**
 * Mon tableau (créa) : une carte par projet.
 * Les urgences pas encore démarrées restent en grand tout en haut, les projets finis passent en gris en bas.
 */
export default function CreaBoard() {
  const { me, data } = useApp();
  const [type, setType] = useState('');
  let mine = data.briefs.filter((b) => b.assignees.includes(me.id) && b.status !== 'brouillon');
  const typesUsed = Object.keys(TYPES).filter((k) => mine.some((b) => b.types.includes(k)));
  if (type) mine = mine.filter((b) => b.types.includes(type));
  const todo = mine.filter((b) => b.status === 'envoye').length;
  const urgent = mine.filter((b) => cardState(b, data.settings.hours) === 'urgent').length;
  const modifs = mine.reduce((n, b) => n + (b.tasks || []).filter((t) => !t.done_at && t.rev > 0 && (!t.assignee_id || t.assignee_id === me.id)).length, 0);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Mon tableau</h1>
          <p className="sub">
            {urgent ? `${urgent} urgence${urgent > 1 ? 's' : ''} à démarrer tout de suite. ` : ''}
            {todo ? `${todo} projet${todo > 1 ? 's' : ''} à démarrer` : 'Aucun nouveau projet'}{modifs ? `, ${modifs} modif${modifs > 1 ? 's' : ''} demandée${modifs > 1 ? 's' : ''}` : ''}. Cliquez sur une carte pour l’ouvrir : le chrono, le dossier de livraison et le chat sont dedans.
          </p>
        </div>
        {typesUsed.length > 1 && <FilterChips label="Filtrer par type" value={type} onChange={setType} options={[['', 'Tout'], ...typesUsed.map((k) => [k, TYPES[k].short])]} />}
      </div>
      <div className="board-split">
        <div className="board-main"><CardBoard list={mine} emptyText="Aucun projet pour l’instant. Profitez-en pour un café !" /></div>
        <aside className="card side-plan" aria-label="Mon planning">
          <div className="side-plan-h"><h2><Icon name="calendar" size={17} /> Mon planning</h2><small>Briefs oraux, tâches et deadlines, 3 semaines</small></div>
          <div className="side-plan-body"><Agenda userId={me.id} limit={16} /></div>
        </aside>
      </div>
    </div>
  );
}
