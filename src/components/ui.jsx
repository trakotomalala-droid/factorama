import { useState } from 'react';
import { STATUS, TYPES } from '../lib/constants.js';
import { dueInfo, initials } from '../lib/utils.js';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' };
const paths = {
  home: <><rect x="3" y="3" width="7" height="8" rx="2" /><rect x="14" y="3" width="7" height="5" rx="2" /><rect x="14" y="12" width="7" height="9" rx="2" /><rect x="3" y="15" width="7" height="6" rx="2" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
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
  palette: <><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.5 0-1.2-1-1.5-1-2.5s.7-1.5 1.7-1.5H17a4 4 0 0 0 4-4c0-4.7-4-8.5-9-8.5z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10" cy="7" r="1" /><circle cx="15" cy="7.5" r="1" /></>,
};
export function Icon({ name, size = 18 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" {...P} aria-hidden="true">{paths[name]}</svg>;
}
export const TYPE_ICON = { digital: 'phone', print: 'print', video: 'video', radio: 'mic' };

export function Avatar({ person, small }) {
  const crea = person?.role === 'crea';
  return <span className={`avatar ${small ? 'sm' : ''} ${crea ? 'crea' : ''}`} title={person?.full_name}>{initials(person?.full_name)}</span>;
}
export function Avatars({ people }) {
  return <span className="avatars">{people.map((p) => <Avatar key={p?.id} person={p} small />)}</span>;
}
export function StatusPill({ status, role }) {
  const s = STATUS[status];
  return <span className={`pill t-${s.tone}`}>{role === 'crea' ? s.crea : s.com}</span>;
}
export function Due({ date, done }) {
  if (done) return <span className="due ok">Terminé</span>;
  const d = dueInfo(date);
  return <span className={`due ${d.tone}`}>{d.label}</span>;
}
export function TypeTags({ types }) {
  return <span className="tags">{types.map((t) => <span key={t} className="tag">{TYPES[t]?.short}</span>)}</span>;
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
export function DropZone({ label = 'Ajouter des fichiers', onFiles, small }) {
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
      <input type="file" multiple onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />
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
