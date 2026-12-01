import { useState } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { copyText } from '../lib/browser.js';
import { FOLDERS } from '../lib/constants.js';
import { Btn, DropZone, Icon } from './ui.jsx';

export const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} Mo` : n > 0 ? `${Math.max(1, Math.round(n / 1024))} Ko` : '');
export const isImage = (name) => /\.(png|jpe?g|gif|webp|svg)$/i.test(name || '');

export function FileLink({ file }) {
  const { toast } = useApp();
  async function openFile() {
    if (file.url) {
      if (/^https?:/i.test(file.url)) window.open(file.url, '_blank', 'noopener');
      else { await copyText(file.url); toast('Chemin copié : ' + file.url); }
      return;
    }
    const inline = isImage(file.name) || /\.(pdf|txt)$/i.test(file.name);
    window.open(api.fileUrl(file.id, inline), '_blank', 'noopener');
  }
  return <button type="button" className="open name" onClick={openFile} title={file.url ? 'Ouvrir le lien' : 'Ouvrir ou télécharger'}>{file.name}</button>;
}

/** Envoie des fichiers un par un vers le serveur (gros fichiers acceptés). */
export async function uploadAll(brief, folder, files, tag, toast) {
  let i = 0;
  for (const f of files) {
    i += 1;
    if (files.length > 1 || f.size > 20 * 1048576) toast(`Envoi ${i}/${files.length} : ${f.name} (${kb(f.size)})…`);
    await api.uploadFile(brief.id, folder, f, tag);
  }
}

function LinkForm({ onAdd, onCancel }) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  return (
    <div className="inline-box" style={{ padding: 12, gap: 8 }}>
      <input className="input" placeholder="Nom (ex. Montage complet)" aria-label="Nom du lien" value={name} onChange={(e) => setName(e.target.value)} />
      <input className="input" placeholder="Lien ou chemin serveur (\\SERVEUR\…)" aria-label="Lien" value={url} onChange={(e) => setUrl(e.target.value)} />
      <div className="row"><Btn kind="dark" small disabled={!url.trim()} onClick={() => onAdd(name.trim() || url.trim(), url.trim())}>Ajouter</Btn><Btn kind="ghost" small onClick={onCancel}>Annuler</Btn></div>
    </div>
  );
}

/** Le dossier projet sur le serveur : JPEG / MONTAGE / SOURCE, avec dépôt de fichiers ou de liens. */
export default function FolderTree({ brief, editable = [] }) {
  const { me, run, toast } = useApp();
  const [over, setOver] = useState(null);
  const [linkFor, setLinkFor] = useState(null);
  const send = (folder, fs, label) => run(() => uploadAll(brief, folder, fs, null, toast), `${fs.length} fichier${fs.length > 1 ? 's' : ''} déposé${fs.length > 1 ? 's' : ''} dans ${label}`);

  return (
    <div className="tree">
      <div className="tree-root"><Icon name="folder" size={16} /> {brief.folder_name || 'Dossier non créé'}/</div>
      {FOLDERS.map((f) => {
        const files = brief.files.filter((x) => x.folder === f.key);
        const canEdit = editable.includes(f.key);
        const thumbs = f.key === 'jpeg' ? files.filter((x) => x.has_file && isImage(x.name)) : [];
        return (
          <div key={f.key} className={`folder ${over === f.key ? 'over' : ''}`}
            onDragOver={canEdit ? (e) => { e.preventDefault(); setOver(f.key); } : undefined}
            onDragLeave={canEdit ? () => setOver(null) : undefined}
            onDrop={canEdit ? (e) => { e.preventDefault(); setOver(null); const fs = [...e.dataTransfer.files]; if (fs.length) send(f.key, fs, f.name); } : undefined}>
            <div className="folder-head">
              <span className="folder-name"><Icon name="folder" size={17} />{f.name}<small>{f.hint}</small></span>
              {canEdit && (
                <span className="row" style={{ gap: 6 }}>
                  <DropZone small label="Déposer" onFiles={(fs) => send(f.key, fs, f.name)} />
                  <Btn small kind="ghost" onClick={() => setLinkFor(f.key)}><Icon name="link" size={14} /> Lien</Btn>
                </span>
              )}
            </div>
            {linkFor === f.key && <LinkForm onCancel={() => setLinkFor(null)} onAdd={(name, url) => { setLinkFor(null); run(() => api.addLink(brief.id, f.key, name, url), 'Lien ajouté'); }} />}
            {thumbs.length > 0 && (
              <div className="thumbs">{thumbs.map((t) => <a key={t.id} href={api.fileUrl(t.id, true)} target="_blank" rel="noreferrer" title={t.name}><img src={api.fileUrl(t.id, true)} alt={t.name} /></a>)}</div>
            )}
            <div className="file-list">
              {files.map((file) => (
                <span key={file.id} className="file-item">
                  <Icon name={file.url ? 'link' : isImage(file.name) ? 'image' : 'folder'} size={14} />
                  <FileLink file={file} />
                  <span className="faint small">{file.tag === 'charte' ? 'charte' : file.tag === 'pj' ? 'fourni par le client' : file.tag === 'brief' ? 'brief' : kb(file.size)}{file.version > 1 ? ` · V${file.version}` : ''}</span>
                  {canEdit && (file.uploaded_by === me.id || me.role === 'admin') && (
                    <button type="button" className="x" aria-label={`Retirer ${file.name}`} onClick={() => run(() => api.removeFile(file.id), 'Fichier retiré (gardé dans la corbeille du serveur)')}><Icon name="x" size={14} /></button>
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
