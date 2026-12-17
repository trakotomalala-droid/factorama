import { useEffect, useRef, useState } from 'react';
import { PRESENCE, STATUS, TYPES, BRIEF_KINDS } from '../lib/constants.js';
import { BrioStill } from './Brio3D.jsx';
import { dueInfo, initials } from '../lib/utils.js';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' };
const paths = {
  megaphone: <><path d="M3 10v4a1 1 0 0 0 1 1h3l6 4V5L7 9H4a1 1 0 0 0-1 1z" /><path d="M17 8a5 5 0 0 1 0 8M7 15l1.5 5" /></>,
  poll: <><path d="M5 20V11M12 20V4M19 20v-6" /><path d="M3 20h18" /></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  home: <><rect x="3" y="3" width="7" height="8" rx="2" /><rect x="14" y="3" width="7" height="5" rx="2" /><rect x="14" y="12" width="7" height="9" rx="2" /><rect x="3" y="15" width="7" height="6" rx="2" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  gift: <><rect x="3" y="8" width="18" height="5" rx="1.5" /><path d="M5 13v7h14v-7M12 8v12M12 8S10.5 3.5 8 4.2 7.5 8 12 8zm0 0s1.5-4.5 4-3.8S16.5 8 12 8z" /></>,
  pin: <path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v8" />,
  cake: <><path d="M4 21h16v-7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2zM4 16c2 1.5 4 1.5 6 0s4-1.5 6 0 3 1 4 .5M12 12V8" /><path d="M12 4.5c.8.8.8 2 0 2.6-.8-.6-.8-1.8 0-2.6z" /></>,
  medal: <><circle cx="12" cy="15" r="5.5" /><path d="M8.5 10.5 6 3h4l2 4 2-4h4l-2.5 7.5M12 12.5l.9 1.8 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2-1.4-1.4 2-.3z" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></>,
  board: <><rect x="3" y="3" width="5" height="18" rx="1.5" /><rect x="10" y="3" width="5" height="12" rx="1.5" /><rect x="17" y="3" width="4" height="8" rx="1.5" /></>,
  folder: <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.6l2 2.2h8.4A1.5 1.5 0 0 1 21 8.7v9.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" />,
  bell: <><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  mail: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9M17 6l2 2M15 8l2 2" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  mic: <><rect x="9" y="2.5" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v4" /></>,
  phone: <><rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></>,
  print: <><path d="M7 8V3h10v5" /><rect x="3" y="8" width="18" height="9" rx="2" /><path d="M7 14h10v7H7z" /></>,
  video: <><rect x="2.5" y="5.5" width="14" height="13" rx="2" /><path d="m16.5 10 5-3v10l-5-3" /></>,
  link: <><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" /><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" /></>,
  upload: <><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" /></>,
  chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
  logout: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l-5-5 5-5M5 12h11" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  team: <><circle cx="8" cy="9" r="3" /><circle cx="16" cy="9" r="3" /><path d="M2.5 19a5.5 5.5 0 0 1 11 0M10.5 19a5.5 5.5 0 0 1 11 0" /></>,
  gauge: <><path d="M3.5 17a9 9 0 1 1 17 0" /><path d="m12 14 4-5" /><circle cx="12" cy="14" r="1.3" /></>,
  list: <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />,
  spark: <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" />,
  box: <><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z" /><path d="M3 7.5 12 12l9-4.5M12 12v9" /></>,
  camera: <><path d="M4 7h3l2-2.5h6L17 7h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.5" /></>,
  pen: <path d="M4 20l4-1L19 8a2.1 2.1 0 0 0-3-3L5 16zM14 7l3 3" />,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
  flag: <path d="M5 21V4M5 4h11l-2 4 2 4H5" />,
  play: <path d="M7 5v14l11-7z" />,
  stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
  smile: <><circle cx="12" cy="12" r="9" /><path d="M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01" /></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-9 9" /></>,
  send: <path d="M4 12 20 4l-6 16-3-7z" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
  download: <><path d="M12 4v12M7 11l5 5 5-5" /><path d="M4 18v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1" /></>,
  edit: <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  star: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  duplicate: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M4 16V6a2 2 0 0 1 2-2h10M14 11v6M11 14h6" /></>,
  hash: <path d="M5 9h15M4 15h15M10 3 8 21M16 3l-2 18" />,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z" /></>,
  bolt: <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z" />,
  target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" /></>,
  compass: <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></>,
  sliders: <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4" />,
  pause: <path d="M8 5v14M16 5v14" />,
  history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
  finish: <><path d="M5 21V4M5 4h13l-2.5 4L18 12H5" /><path d="m9 8 1.5 1.5L13 7" /></>,
  file: <><path d="M6 3h8l5 5v13H6z" /><path d="M14 3v5h5M9 13h7M9 17h7" /></>,
  bolt2: <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z" />,
  'chevron-up': <path d="M6 15l6-6 6 6" />,
  'chevron-down': <path d="M6 9l6 6 6-6" />,
  doc: <><path d="M7 3h7l4 4v14H7z" /><path d="M10 11h5M10 15h5" /></>,
  refresh: <><path d="M20 11a8 8 0 0 0-14.6-4.5L4 8" /><path d="M4 3v5h5M4 13a8 8 0 0 0 14.6 4.5L20 16" /><path d="M20 21v-5h-5" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  palette: <><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.5 0-1.2-1-1.5-1-2.5s.7-1.5 1.7-1.5H17a4 4 0 0 0 4-4c0-4.7-4-8.5-9-8.5z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10" cy="7" r="1" /><circle cx="15" cy="7.5" r="1" /></>,
};
export function Icon({ name, size = 18 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" {...P} aria-hidden="true">{paths[name]}</svg>;
}
export const TYPE_ICON = Object.fromEntries(Object.entries(TYPES).map(([k, t]) => [k, t.icon]));

export function Avatar({ person, small, big, presence }) {
  const crea = person?.role === 'crea';
  const style = person?.avatar_color ? { background: person.avatar_color, color: '#fff' } : undefined;
  return (
    <span className={`avatar ${small ? 'sm' : ''} ${big ? 'lg' : ''} ${crea ? 'crea' : ''}`} title={person?.full_name} style={style}>
      {person?.avatar_path ? <img src={`/api/avatars/${person.avatar_path}`} alt="" /> : initials(person?.full_name)}
      {presence && <i className={`pdot p-${PRESENCE[presence]?.tone || 'neutral'}`} aria-hidden="true" />}
    </span>
  );
}
export function PresencePill({ presence, note }) {
  const p = PRESENCE[presence] || PRESENCE.travail;
  return <span className={`pill t-${p.tone === 'neutral' ? 'neutral' : p.tone}`} title={note || undefined}>{p.label}{note ? ` · ${note}` : ''}</span>;
}
/** Fenêtre modale simple (Échap pour fermer). */
export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <>
      <div className="scrim" role="presentation" style={{ zIndex: 60 }} onClick={onClose} />
      <div className={`card modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="spread"><h2>{title}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer"><Icon name="x" size={16} /></button></div>
        {children}
      </div>
    </>
  );
}
/** Écran vide : Brio explique et propose la bonne action. `small` pour l'intérieur d'une colonne. */
export function Empty({ mood = 'neutre', children, small }) {
  return <div className={`empty ${small ? 'small-empty' : ''}`}><BrioStill mood={mood} width={small ? 72 : 110} height={small ? 66 : 100} />{children}</div>;
}

/** Filtres en pastilles (un seul choix) : plus rapide qu'une liste déroulante. */
export function FilterChips({ options, value, onChange, label }) {
  return (
    <div className="fchips" role="group" aria-label={label}>
      {options.map(([v, l]) => <button key={v || 'all'} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}

/** Un nombre qui défile jusqu'à sa valeur (désactivé si l'ordinateur demande moins d'animations). */
export function NumberTicker({ value }) {
  const n = typeof value === 'number' ? value : null;
  const [shown, setShown] = useState(n ?? value);
  const from = useRef(0);
  useEffect(() => {
    if (n === null) { setShown(value); return undefined; }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || from.current === n) { setShown(n); from.current = n; return undefined; }
    const start = from.current; const t0 = performance.now(); let raf;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / 700);
      setShown(Math.round(start + (n - start) * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(step); else from.current = n;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [n, value]);
  return <>{shown}</>;
}

/** Petite courbe de tendance (7 points), dessinée à la taille de sa boîte. */
export function Sparkline({ values, label }) {
  if (!values?.length) return null;
  const max = Math.max(...values); const min = Math.min(...values);
  const pts = values.map((v, i) => `${((i / (values.length - 1 || 1)) * 100).toFixed(1)},${(27 - ((v - min) / (max - min || 1)) * 22).toFixed(1)}`).join(' ');
  return (
    <svg className="spark" viewBox="0 0 100 30" preserveAspectRatio="none" role="img" aria-label={label}>
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Lignes grises animées pendant un chargement. */
export function Skeleton({ lines = 3 }) {
  return <div className="skel" aria-hidden="true">{Array.from({ length: lines }, (_, i) => <i key={i} style={{ width: `${[92, 70, 84, 56, 76][i % 5]}%` }} />)}</div>;
}
export function Avatars({ people }) {
  return <span className="avatars">{people.map((p) => <Avatar key={p?.id} person={p} small />)}</span>;
}
export function StatusPill({ status, role }) {
  const s = STATUS[status] || STATUS.brouillon;
  return <span className={`pill t-${s.tone}`}>{role === 'crea' ? s.crea : s.com}</span>;
}
export function Due({ date, done }) {
  if (done) return <span className="due ok">Terminé</span>;
  const d = dueInfo(date);
  return <span className={`due ${d.tone}`}>{d.label}</span>;
}
export function TypeTags({ types, kind }) {
  const k = kind && kind !== 'tactique' && kind !== 'sur_mesure' ? BRIEF_KINDS[kind] : null;
  return <span className="tags">{k && <span className={`tag kind-tag k-${kind}`}><Icon name={k.icon} size={11} /> {k.short}</span>}{(types || []).map((t) => <span key={t} className="tag">{TYPES[t]?.short}</span>)}</span>;
}
export function Btn({ kind = '', arrow, small, children, ...rest }) {
  return (
    <button type="button" className={`btn ${kind} ${small ? 'sm' : ''} ${arrow ? 'arrow' : ''}`} {...rest}>
      {children}
      {arrow && <span className="circle"><Icon name="arrow" size={small ? 13 : 15} /></span>}
    </button>
  );
}
export function Field({ label, required, hint, full, children, htmlFor }) {
  return (
    <div className={`field ${full ? 'full' : ''}`}>
      {label && (htmlFor ? <label htmlFor={htmlFor}>{label}{required && <span className="req">*</span>}</label>
        : <span className="label">{label}{required && <span className="req">*</span>}</span>)}
      {children}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}
export function Chips({ options, value = [], onChange, single }) {
  const toggle = (o) => onChange(single ? (value === o ? '' : o) : value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);
  return (
    <div className="chips" role="group">
      {options.map((o) => (
        <button key={o} type="button" className="chip" aria-pressed={single ? value === o : value.includes(o)} onClick={() => toggle(o)}>{o}</button>
      ))}
    </div>
  );
}
export function DropZone({ label = 'Ajouter des fichiers', onFiles, small, accept }) {
  const [over, setOver] = useState(false);
  return (
    <label
      className={`drop ${over ? 'over' : ''}`}
      style={small ? { padding: '7px 12px', fontSize: 12.5 } : undefined}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]); }}
    >
      <Icon name="upload" size={16} /> {label}
      <input type="file" multiple={!accept} accept={accept} onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />
    </label>
  );
}
export function Confetti() {
  const colors = ['#E9473F', '#1C1A1D', '#FFB3A9', '#C2362F', '#ffffff'];
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 46 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animationDelay: `${(i % 9) * 0.06}s`, transform: `rotate(${i * 23}deg)` }} />
      ))}
    </div>
  );
}
