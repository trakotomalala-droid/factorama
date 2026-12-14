import { useEffect, useMemo, useRef, useState } from 'react';
import { NAV, useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { STATUS } from '../lib/constants.js';
import { dmChannel, dossierLabel, searchText } from '../lib/utils.js';
import { BrioStill } from './Brio3D.jsx';
import { Icon } from './ui.jsx';

/*
 * Recherche éclair (Ctrl + K ou /) : un brief, un client, un collègue, une page ou une action,
 * de n'importe quel écran. Inspiré du « Command menu » des catalogues comme 21st.dev, réécrit
 * dans le style de FACTORAMA, sans aucune bibliothèque ni accès Internet.
 */
const isTyping = (e) => {
  const t = e.target;
  return t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
};

/** Les raccourcis clavier, affichés dans l'aide (touche ?). */
export const SHORTCUTS = [
  ['Ctrl + K', 'Recherche éclair (briefs, clients, pages, actions)'],
  ['/', 'Recherche éclair aussi'],
  ['N', 'Nouveau brief (commerciaux et direction)'],
  ['T', 'Mon tableau, mes briefs ou le trafic'],
  ['M', 'Messages'],
  ['C', 'Lancer ou mettre en pause le chrono'],
  ['?', 'Afficher cette aide'],
  ['Échap', 'Fermer une fiche, une fenêtre ou ce menu'],
];

export default function CommandPalette() {
  const { me, data, go, open, run, toggleNotifs, clientName, startTour } = useApp();
  const [show, setShow] = useState(false);
  const [help, setHelp] = useState(false);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef();
  const list = useRef();
  const prevFocus = useRef(null);

  const nav = NAV[me.role];
  const canBrief = nav.some((x) => x[0] === 'new');
  const running = data.time.find((t) => t.user_id === me.id && t.started_at && !t.ended_at);

  const toggleTimer = () => {
    if (running) return run(() => api.stopTimer(), 'Chrono en pause, temps enregistré');
    const last = [...data.time].filter((t) => t.user_id === me.id && t.brief_id).sort((a, b) => (b.started_at || b.day || '').localeCompare(a.started_at || a.day || ''))[0];
    const b = last && data.briefs.find((x) => x.id === last.brief_id && !['termine', 'livre', 'brouillon'].includes(x.status));
    return run(() => api.startTimer({ brief_id: b?.id ?? null, activity: last?.activity || (me.role === 'commercial' ? 'Gestion de projet' : 'Création graphique') }), b ? `Chrono repris sur « ${b.project_name} »` : 'Chrono lancé');
  };

  // Raccourcis globaux (un seul écouteur, qui lit toujours l'état à jour).
  const keys = useRef();
  keys.current = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setShow((s) => !s); return; }
    if (show || e.ctrlKey || e.metaKey || e.altKey || isTyping(e) || document.querySelector('.modal, .drawer, .brio-face-wrap, .tour')) return;
    const k = e.key.toLowerCase();
    if (e.key === '/') { e.preventDefault(); setShow(true); }
    else if (e.key === '?') { e.preventDefault(); setHelp(true); }
    else if (k === 'n' && canBrief) { e.preventDefault(); go('new'); }
    else if (k === 't') { e.preventDefault(); go(me.role === 'crea' ? 'board' : me.role === 'admin' ? 'pilotage' : me.role === 'trafic' ? 'trafic' : 'dash'); }
    else if (k === 'm') { e.preventDefault(); go('chat'); }
    else if (k === 'c') { e.preventDefault(); toggleTimer(); }
  };
  useEffect(() => {
    const onKey = (e) => keys.current(e);
    const onOpen = () => setShow(true);
    const onHelp = () => setHelp(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('factorama:search', onOpen);
    window.addEventListener('factorama:shortcuts', onHelp);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('factorama:search', onOpen); window.removeEventListener('factorama:shortcuts', onHelp); };
  }, []);

  useEffect(() => {
    if (show) { prevFocus.current = document.activeElement; setQ(''); setSel(0); setTimeout(() => input.current?.focus(), 0); }
    else if (prevFocus.current?.focus) prevFocus.current.focus({ preventScroll: true });
  }, [show]);

  const items = useMemo(() => {
    if (!show) return [];
    const all = [];
    if (canBrief) all.push({ group: 'Actions', icon: 'plus', tone: 'coral', title: 'Nouveau brief', sub: 'Speed, tactique, stratégique, campagne…', key: 'N', run: () => go('new') });
    all.push({ group: 'Actions', icon: running ? 'pause' : 'play', tone: 'green', title: running ? 'Mettre le chrono en pause' : 'Lancer le chrono', sub: running ? 'Le temps part dans votre rapport du jour' : 'Reprend le dernier projet chronométré', key: 'C', run: toggleTimer });
    all.push({ group: 'Actions', icon: 'bell', tone: 'slate', title: 'Voir mes notifications', sub: '', run: toggleNotifs });
    all.push({ group: 'Actions', icon: 'star', tone: 'violet', title: 'Revoir la visite guidée de Brio', sub: 'Les nouveautés en 5 étapes', run: () => startTour() });
    all.push({ group: 'Actions', icon: 'compass', tone: 'slate', title: 'Raccourcis clavier', sub: 'Toutes les touches magiques', key: '?', run: () => setHelp(true) });
    for (const [v, label, icon, color] of nav) if (v !== 'new') all.push({ group: 'Pages', icon, tone: color, title: label, sub: '', run: () => go(v) });
    all.push({ group: 'Pages', icon: 'user', tone: 'slate', title: 'Mon espace', sub: 'Photo, thème, sons, Brio', run: () => go('me') });
    const briefs = [...data.briefs].sort((a, b) => (b.updated_at || b.created_at || '').localeCompare(a.updated_at || a.created_at || ''));
    for (const b of briefs) all.push({ group: 'Briefs', icon: 'file', tone: 'blue', title: b.project_name, sub: `${clientName(b.client_id)} · ${dossierLabel(b)} · ${STATUS[b.status]?.[me.role === 'crea' ? 'crea' : 'com'] || ''}`, extra: `B-${b.number} ${b.dossier_ref || ''} ${(b.tags || []).join(' ')}`, run: () => open(b.id) });
    if (me.role !== 'crea') for (const c of data.clients) all.push({ group: 'Clients', icon: 'users', tone: 'amber', title: c.name, sub: 'Carnet clients', run: () => go('clients') });
    for (const u of data.users.filter((x) => x.active && x.id !== me.id)) all.push({ group: 'Équipe', icon: 'chat', tone: 'teal', title: u.full_name, sub: `Écrire à ${u.full_name.split(' ')[0]}`, run: () => go('chat', { channel: dmChannel(me.id, u.id) }) });
    const qs = searchText(q.trim());
    if (!qs) {
      // Sans recherche : les actions, les 5 briefs les plus récents, puis les pages.
      const recent = all.filter((x) => x.group === 'Briefs').slice(0, 5).map((x) => ({ ...x, group: 'Briefs récents' }));
      return [...all.filter((x) => x.group === 'Actions'), ...recent, ...all.filter((x) => x.group === 'Pages')];
    }
    const words = qs.split(/\s+/);
    return all.filter((x) => { const t = searchText(`${x.title} ${x.sub} ${x.extra || ''} ${x.group}`); return words.every((w) => t.includes(w)); }).slice(0, 30);
  }, [show, q, data, me, running]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [sel]);

  const choose = (it) => { setShow(false); it.run(); };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); setShow(false); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
    else if (e.key === 'Enter' && items[sel]) { e.preventDefault(); choose(items[sel]); }
  };

  return (
    <>
      {show && (
        <>
          <div className="scrim cmdk-scrim" role="presentation" onClick={() => setShow(false)} />
          <div className="cmdk" role="dialog" aria-modal="true" aria-label="Recherche éclair">
            <div className="cmdk-input">
              <Icon name="search" size={18} />
              <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} onKeyDown={onKey} placeholder="Un brief, un client, un collègue, une action…" aria-label="Rechercher" role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-activedescendant={items[sel] ? `cmdk-${sel}` : undefined} />
              <kbd>Échap</kbd>
            </div>
            <ul className="cmdk-list" id="cmdk-list" role="listbox" ref={list}>
              {items.map((it, i) => (
                <li key={`${it.group}-${it.title}-${i}`} role="presentation">
                  {(i === 0 || items[i - 1].group !== it.group) && <span className="cmdk-group">{it.group}</span>}
                  <button type="button" id={`cmdk-${i}`} role="option" aria-selected={i === sel} className="cmdk-item" onMouseMove={() => setSel(i)} onClick={() => choose(it)}>
                    <span className={`cmdk-ic c-${it.tone}`}><Icon name={it.icon} size={15} /></span>
                    <span className="cmdk-txt"><b>{it.title}</b>{it.sub && <span>{it.sub}</span>}</span>
                    {it.key && <kbd>{it.key}</kbd>}
                  </button>
                </li>
              ))}
              {!items.length && <li className="cmdk-empty"><BrioStill mood="attente" width="64" height="58" /><span>Rien trouvé pour « {q} ». Essayez un nom de client ou un numéro de dossier.</span></li>}
            </ul>
            <div className="cmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> choisir</span><span><kbd>Entrée</kbd> ouvrir</span><span><kbd>?</kbd> tous les raccourcis</span></div>
          </div>
        </>
      )}
      {help && <ShortcutsHelp onClose={() => setHelp(false)} />}
    </>
  );
}

function ShortcutsHelp({ onClose }) {
  const btn = useRef();
  useEffect(() => {
    btn.current?.focus();
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <>
      <div className="scrim" role="presentation" style={{ zIndex: 60 }} onClick={onClose} />
      <div className="card modal" role="dialog" aria-modal="true" aria-label="Raccourcis clavier">
        <div className="spread"><h2>Raccourcis clavier</h2><button ref={btn} type="button" className="icon-btn" onClick={onClose} aria-label="Fermer"><Icon name="x" size={16} /></button></div>
        <p className="small muted">Ils marchent partout, sauf quand vous êtes en train d’écrire dans un champ.</p>
        <ul className="shortcuts">{SHORTCUTS.map(([k, l]) => <li key={k}><kbd>{k}</kbd><span>{l}</span></li>)}</ul>
      </div>
    </>
  );
}
