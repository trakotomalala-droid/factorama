import { useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { FOLDERS } from '../lib/constants.js';
import { Btn, DropZone, Icon } from './ui.jsx';

const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} Mo` : n > 0 ? `${Math.max(1, Math.round(n / 1024))} Ko` : '');

export function FileLink({ file }) {
  const { toast } = useApp();
  async function openFile() {
    const url = await api.fileUrl(file);
    if (url && /^https?:/i.test(url)) window.open(url, '_blank', 'noopener');
    else if (url) { navigator.clipboard?.writeText(url).catch(() => {}); toast('Chemin copié : ' + url); }
    else toast('En mode démo, seuls les noms de fichiers sont gardés.');
  }
  return <button type="button" className="open name" onClick={openFile} title="Ouvrir">{file.name}</button>;
}

function LinkForm({ onAdd, onCancel }) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  return (
    <div className="inline-box" style={{ padding: 12, gap: 8 }}>
      <input className="input" placeholder="Nom (ex. Montage complet)" aria-label="Nom du lien" value={name} onChange={(e) => setName(e.target.value)} />
      <input className="input" placeholder="Lien ou chemin serveur" aria-label="Lien" value={url} onChange={(e) => setUrl(e.target.value)} />
      <div className="row"><Btn kind="dark" small disabled={!url.trim()} onClick={() => onAdd(name.trim() || url.trim(), url.trim())}>Ajouter</Btn><Btn kind="ghost" small onClick={onCancel}>Annuler</Btn></div>
    </div>
  );
}

/** Le dossier projet : JPEG / MONTAGE / SOURCE, avec dépôt de fichiers ou de liens. */
export default function FolderTree({ brief, editable = [] }) {
  const { me, actions, run } = useApp();
  const [over, setOver] = useState(null);
  const [linkFor, setLinkFor] = useState(null);

  return (
    <div className="tree">
      <div className="tree-root"><Icon name="folder" size={16} /> {brief.folder_name || 'Dossier non créé'}/</div>
      {FOLDERS.map((f) => {
        const files = brief.files.filter((x) => x.folder === f.key);
        const canEdit = editable.includes(f.key);
        return (
          <div key={f.key} className={`folder ${over === f.key ? 'over' : ''}`}
            onDragOver={canEdit ? (e) => { e.preventDefault(); setOver(f.key); } : undefined}
            onDragLeave={canEdit ? () => setOver(null) : undefined}
            onDrop={canEdit ? (e) => { e.preventDefault(); setOver(null); const fs = [...e.dataTransfer.files]; if (fs.length) run(() => actions.addFiles(brief, f.key, fs), `${fs.length} fichier(s) déposé(s) dans ${f.name}`); } : undefined}>
            <div className="folder-head">
              <span className="folder-name"><Icon name="folder" size={17} />{f.name}<small>{f.hint}</small></span>
              {canEdit && (
                <span className="row" style={{ gap: 6 }}>
                  <DropZone small label="Déposer" onFiles={(fs) => run(() => actions.addFiles(brief, f.key, fs), `${fs.length} fichier(s) déposé(s) dans ${f.name}`)} />
                  <Btn small kind="ghost" onClick={() => setLinkFor(f.key)}><Icon name="link" size={14} /> Lien</Btn>
                </span>
              )}
            </div>
            {linkFor === f.key && <LinkForm onCancel={() => setLinkFor(null)} onAdd={(name, url) => { setLinkFor(null); run(() => actions.addLink(brief, f.key, name, url), 'Lien ajouté'); }} />}
            <div className="file-list">
              {files.map((file) => (
                <span key={file.id} className="file-item">
                  <Icon name={file.url ? 'link' : 'folder'} size={14} />
                  <FileLink file={file} />
                  <span className="faint small">{file.tag === 'charte' ? 'charte' : file.tag === 'pj' ? 'fourni par le client' : kb(file.size)}</span>
                  {canEdit && (file.uploaded_by === me.id || !file.uploaded_by) && (
                    <button type="button" className="x" aria-label={`Retirer ${file.name}`} onClick={() => run(() => actions.removeFile(brief, file.id), 'Fichier retiré')}><Icon name="x" size={14} /></button>
                  )}
                </span>
              ))}
              {!files.length && <span className="small faint">Vide{canEdit ? ' : glissez des fichiers ici' : ''}</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
