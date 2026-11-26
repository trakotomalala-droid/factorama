// Les gestes métier de FACTORAMA. Chaque geste met à jour le brief,
// laisse une trace dans le fil du brief et prévient les bonnes personnes.
import { api } from './api.js';
import { briefAsText, folderName } from './utils.js';

const firstName = (p) => p?.full_name || 'Quelqu’un';

export function makeActions({ me, people, clientName }) {
  const who = (id) => firstName(people(id));
  const names = (ids) => ids.map(who).join(', ');

  return {
    async saveBrief(draft, files, { send }) {
      const fields = {
        project_name: draft.project_name.trim(),
        client_id: draft.client_id || null,
        types: draft.types,
        details: draft.details,
        objectif: draft.objectif,
        cible: draft.cible,
        message: draft.message,
        ton: draft.ton,
        eviter: draft.eviter,
        refs: draft.refs,
        charte_url: draft.charte_url,
        deadline: draft.deadline || null,
        priority: draft.priority,
        status: send ? 'envoye' : 'brouillon',
      };
      if (!draft.id) fields.created_by = me.id;
      const id = await api.saveBrief(fields, draft.assignees, draft.id);
      for (const f of files.pj) await api.addFile(id, 'source', f, 'pj', me.id);
      for (const f of files.charte) await api.addFile(id, 'source', f, 'charte', me.id);
      if (send) {
        await api.addMessage(id, null, `Brief envoyé par ${who(me.id)} à ${names(draft.assignees)}`, 'system');
        await api.notify(draft.assignees, id, 'new_brief', `${who(me.id)} vous a envoyé « ${fields.project_name} »`);
      }
      return id;
    },

    /** Le créa démarre : statut En cours + création du dossier JPEG / MONTAGE / SOURCE. */
    async startProject(b) {
      const name = folderName(b, clientName(b.client_id));
      await api.updateBrief(b.id, { status: 'en_cours', folder_name: name });
      const txt = briefAsText(b, clientName(b.client_id), who);
      const file = new File([txt], `Brief_B-${b.number}.txt`, { type: 'text/plain' });
      await api.addFile(b.id, 'source', file, 'brief', me.id);
      await api.addMessage(b.id, null, `Projet démarré par ${who(me.id)}, dossier ${name} créé`, 'system');
      await api.notify([b.created_by], b.id, 'started', `${who(me.id)} a démarré « ${b.project_name} »`);
    },

    async deliver(b) {
      const n = b.files.filter((f) => f.folder === 'jpeg').length;
      await api.updateBrief(b.id, { status: 'relecture' });
      await api.addMessage(b.id, null, `V${b.version} livrée par ${who(me.id)} : ${n} fichier${n > 1 ? 's' : ''} dans JPEG`, 'system');
      await api.notify([b.created_by], b.id, 'delivered', `${who(me.id)} a livré la V${b.version} de « ${b.project_name} »`);
    },

    async validate(b) {
      await api.updateBrief(b.id, { status: 'livre' });
      await api.addMessage(b.id, null, `V${b.version} validée par ${who(me.id)}`, 'system');
      await api.notify(b.assignees, b.id, 'validated', `${who(me.id)} a validé « ${b.project_name} ». Bravo !`);
    },

    async retouche(b, text) {
      await api.updateBrief(b.id, { status: 'en_cours', version: b.version + 1 });
      await api.addMessage(b.id, me.id, `Retouche demandée pour la V${b.version + 1} : ${text}`, 'msg');
      await api.notify(b.assignees, b.id, 'retouche', `${who(me.id)} demande une retouche sur « ${b.project_name} »`);
    },

    /** Bouton « Brief oral » du créa : la commerciale est prévenue tout de suite. */
    async requestOral(b) {
      await api.updateBrief(b.id, { oral_requested_at: new Date().toISOString(), oral_ack_at: null, oral_requested_by: me.id });
      await api.addMessage(b.id, null, `${who(me.id)} demande un brief oral`, 'system');
      await api.notify([b.created_by], b.id, 'oral', `${who(me.id)} demande un brief oral sur « ${b.project_name} »`);
    },

    async ackOral(b) {
      await api.updateBrief(b.id, { oral_ack_at: new Date().toISOString() });
      await api.addMessage(b.id, null, `${who(me.id)} arrive pour le brief oral`, 'system');
      await api.notify([b.oral_requested_by || b.assignees[0]], b.id, 'oral_ack', `${who(me.id)} arrive pour le brief oral sur « ${b.project_name} »`);
    },

    async post(b, text) {
      await api.addMessage(b.id, me.id, text, 'msg');
      const others = me.id === b.created_by ? b.assignees : [b.created_by, ...b.assignees.filter((x) => x !== me.id)];
      await api.notify(others, b.id, 'message', `${who(me.id)} : ${text.slice(0, 80)}`);
    },

    async addFiles(b, folder, files) {
      for (const f of files) await api.addFile(b.id, folder, f, null, me.id);
    },
    async addLink(b, folder, name, url) { await api.addLink(b.id, folder, name, url, me.id); },
    async removeFile(b, fileId) { await api.removeFile(b.id, fileId); },
  };
}
