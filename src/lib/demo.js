// Mode démo : tout est stocké dans le navigateur (localStorage).
// Sert à essayer FACTORAMA sans rien installer. Les données ne sont pas partagées entre ordinateurs.

import { folderName } from './utils.js';

const KEY = 'factorama-demo-v1';
const SESSION = 'factorama-demo-session';
const listeners = new Set();

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));
const now = () => new Date().toISOString();
const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const ago = (n) => new Date(Date.now() - n * 864e5).toISOString();

function seed() {
  const P = {
    lina: { id: 'u-lina', full_name: 'Lina Rakoto', role: 'commercial', email: 'lina@facto.demo' },
    julien: { id: 'u-julien', full_name: 'Julien Petit', role: 'commercial', email: 'julien@facto.demo' },
    hugo: { id: 'u-hugo', full_name: 'Hugo Martin', role: 'crea', email: 'hugo@facto.demo' },
    sarah: { id: 'u-sarah', full_name: 'Sarah Kone', role: 'crea', email: 'sarah@facto.demo' },
    malik: { id: 'u-malik', full_name: 'Malik Tahiri', role: 'crea', email: 'malik@facto.demo' },
  };
  const clients = [
    { id: 'c1', name: 'Boulangerie Maison Rivière', contact: 'Claire Rivière', sector: 'Alimentation', charte_url: '' },
    { id: 'c2', name: 'Groupe Hôtelier Azur', contact: 'Marc Delmas', sector: 'Tourisme', charte_url: 'https://exemple.com/azur/charte.pdf' },
    { id: 'c3', name: 'Optique Lumière', contact: 'Sofia Benali', sector: 'Commerce', charte_url: '' },
    { id: 'c4', name: 'Ville de Saint-Clair', contact: 'Service communication', sector: 'Collectivité', charte_url: '\\\\NAS-FACTO\\Clients\\Saint-Clair\\Charte' },
    { id: 'c5', name: 'Garage Martin & Fils', contact: 'Paul Martin', sector: 'Automobile', charte_url: '' },
  ];
  const f = (folder, name, extra = {}) => ({ id: uid(), folder, name, size: 0, created_at: ago(2), ...extra });
  const sys = (body, d = 1) => ({ id: uid(), author_id: null, kind: 'system', body, created_at: ago(d) });
  const msg = (author_id, body, d = 1) => ({ id: uid(), author_id, kind: 'msg', body, created_at: ago(d) });
  const base = { ton: [], eviter: '', refs: '', charte_url: '', priority: 'normale', version: 1, folder_name: null, oral_requested_at: null, oral_ack_at: null, files: [], messages: [] };
  const briefs = [
    { ...base, id: 'b1042', number: 1042, project_name: 'Nouvelle collection solaires', client_id: 'c3', types: ['digital'], details: { digital: { supports: ['Instagram'], formats: [] } }, objectif: '', cible: 'Adultes 25-45 ans, centre-ville', message: '', ton: ['Premium'], deadline: null, status: 'brouillon', created_by: P.lina.id, assignees: [], created_at: ago(1) },
    { ...base, id: 'b1041', number: 1041, project_name: 'Galette des rois 2027', client_id: 'c1', types: ['digital', 'print'], details: { digital: { supports: ['Instagram', 'Facebook'], formats: ['1080×1080 (carré)', '1080×1920 (story)'], declinaisons: '3' }, print: { format: 'Affiche A3', fondPerdu: 'Oui', quantite: '2' } }, objectif: "Faire connaître les 3 galettes de l'année et pousser la précommande en boutique.", cible: 'Familles du quartier, clientèle fidèle 30-60 ans', message: 'Précommandez votre galette dès le 2 janvier, fèves artisanales offertes.', ton: ['Chaleureux'], eviter: 'Pas de couronne dorée clinquante, rester artisanal.', refs: 'Vitrine actuelle de la boutique (photos jointes)', priority: 'urgente', deadline: inDays(7), status: 'envoye', created_by: P.lina.id, assignees: [P.hugo.id], created_at: ago(1), files: [f('source', 'logo_maison_riviere.ai', { tag: 'pj' }), f('source', 'photos_galettes.zip', { tag: 'pj' })], messages: [sys('Brief envoyé par Lina Rakoto à Hugo Martin')] },
    { ...base, id: 'b1040', number: 1040, project_name: 'Offre Saint-Valentin', client_id: 'c2', types: ['digital', 'video'], details: { digital: { supports: ['Instagram', 'Site web'], formats: ['1080×1350 (portrait)', '1200×628 (lien)'], declinaisons: '2' }, video: { duree: '15 s', diffusion: ['Réseaux sociaux'], voix: 'Oui', soustitres: 'Oui' } }, objectif: 'Vendre le forfait « Nuit + dîner » pour le 14 février.', cible: 'Couples 28-50 ans, région', message: 'Une nuit à deux, face à la mer, dîner compris.', ton: ['Premium'], eviter: 'Éviter le rose bonbon et les cœurs partout.', refs: "Campagne été 2026 de l'hôtel", charte_url: 'https://exemple.com/azur/charte.pdf', deadline: inDays(16), status: 'en_cours', created_by: P.lina.id, assignees: [P.hugo.id], created_at: ago(6), folder_name: '', files: [f('montage', 'Valentin_post_v1.psd'), f('source', 'logo_azur.ai', { tag: 'pj' }), f('source', 'photos_suite.zip', { tag: 'pj' }), f('source', 'Brief_B-1040.txt')], messages: [sys('Projet démarré par Hugo Martin, dossier créé', 5), msg(P.hugo.id, "Le client a-t-il des photos du restaurant, ou je pars sur la banque d'images ?", 2), msg(P.lina.id, 'Il en envoie demain, je les dépose dans SOURCE.', 2)] },
    { ...base, id: 'b1039', number: 1039, project_name: "Spot fêtes de fin d'année", client_id: 'c3', types: ['radio'], details: { radio: { duree: '30 s', voix: 'Voix féminine', musique: 'Musique douce, ambiance de Noël', mentions: "Offre valable jusqu'au 31/12 dans la limite des stocks." } }, objectif: 'Faire venir en boutique pour les cartes cadeaux.', cible: 'Auditeurs radio locale, 30-60 ans', message: 'Offrez la vue : cartes cadeaux Optique Lumière.', ton: ['Chaleureux'], deadline: inDays(2), status: 'relecture', created_by: P.lina.id, assignees: [P.sarah.id], created_at: ago(8), folder_name: '', files: [f('jpeg', 'Spot_Lumiere_30s_V1.mp3'), f('jpeg', 'Script_Lumiere_V1.pdf'), f('montage', 'Spot_Lumiere.sesx'), f('source', 'Brief_B-1039.txt')], messages: [sys('V1 livrée par Sarah Kone : 2 fichiers', 1)] },
    { ...base, id: 'b1038', number: 1038, project_name: 'Marché de Noël', client_id: 'c4', types: ['print'], details: { print: { format: 'Affiche 4×3 m', fondPerdu: 'Oui', quantite: '1' } }, objectif: 'Annoncer le marché de Noël place de la Mairie.', cible: 'Habitants et communes voisines', message: 'Marché de Noël, du 12 au 14 décembre, place de la Mairie.', ton: ['Institutionnel', 'Chaleureux'], eviter: 'Respecter la charte de la ville, logo en bas à droite.', charte_url: '\\\\NAS-FACTO\\Clients\\Saint-Clair\\Charte', priority: 'urgente', deadline: inDays(1), status: 'envoye', created_by: P.julien.id, assignees: [P.hugo.id, P.malik.id], created_at: ago(2), files: [f('source', 'logo_ville.svg', { tag: 'pj' })], messages: [sys('Brief envoyé par Julien Petit à Hugo Martin, Malik Tahiri', 2)] },
    { ...base, id: 'b1037', number: 1037, project_name: 'Portes ouvertes atelier', client_id: 'c5', types: ['digital'], details: { digital: { supports: ['Facebook'], formats: ['1200×628 (lien)'], declinaisons: '1' } }, objectif: 'Faire venir aux portes ouvertes.', cible: 'Clients du garage', message: 'Portes ouvertes samedi, café offert.', ton: ['Dynamique'], deadline: inDays(-6), status: 'livre', version: 2, created_by: P.lina.id, assignees: [P.malik.id], created_at: ago(14), folder_name: '', files: [f('jpeg', 'PortesOuvertes_FB_V2.jpg'), f('montage', 'PortesOuvertes.psd'), f('source', 'Brief_B-1037.txt')], messages: [sys('Validé par Lina Rakoto', 7)] },
  ];
  briefs.forEach((b) => { if (b.folder_name === '') b.folder_name = folderName(b, clients.find((c) => c.id === b.client_id).name); });
  const notifications = [
    { id: uid(), user_id: P.hugo.id, brief_id: 'b1041', kind: 'new_brief', body: 'Lina Rakoto vous a envoyé « Galette des rois 2027 »', read: false, created_at: ago(1) },
    { id: uid(), user_id: P.lina.id, brief_id: 'b1039', kind: 'delivered', body: 'Sarah Kone a livré la V1 de « Spot fêtes de fin d\'année »', read: false, created_at: ago(1) },
  ];
  return { profiles: Object.values(P), clients, briefs, notifications, seq: 1042 };
}

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* stockage indisponible */ }
  const s = seed();
  write(s);
  return s;
}
function write(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
  listeners.forEach((cb) => cb());
}
function mutate(fn) { const s = read(); const r = fn(s); write(s); return r; }

window.addEventListener('storage', (e) => { if (e.key === KEY) listeners.forEach((cb) => cb()); });

export const demoApi = {
  mode: 'demo',
  async getSessionProfile() {
    const id = localStorage.getItem(SESSION);
    return read().profiles.find((p) => p.id === id) || null;
  },
  async demoLogin(id) { localStorage.setItem(SESSION, id); return this.getSessionProfile(); },
  async signIn(email) {
    const p = read().profiles.find((x) => x.email === email.trim().toLowerCase());
    if (!p) throw new Error('Compte démo inconnu. Choisissez une personne dans la liste.');
    localStorage.setItem(SESSION, p.id);
    return p;
  },
  async signUp({ email, full_name, role }) {
    const p = { id: uid(), email: email.trim().toLowerCase(), full_name, role };
    mutate((s) => s.profiles.push(p));
    localStorage.setItem(SESSION, p.id);
    return { profile: p };
  },
  async signOut() { localStorage.removeItem(SESSION); },
  onAuthChange() { return () => {}; },
  onChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },
  reset() { localStorage.removeItem(KEY); listeners.forEach((cb) => cb()); },

  async loadAll(me) {
    const s = read();
    return {
      profiles: s.profiles,
      clients: [...s.clients].sort((a, b) => a.name.localeCompare(b.name)),
      briefs: s.briefs,
      notifications: s.notifications.filter((n) => n.user_id === me?.id).sort((a, b) => b.created_at.localeCompare(a.created_at)),
    };
  },
  async createClient(c) {
    const client = { id: uid(), name: c.name, contact: c.contact || '', sector: c.sector || '', charte_url: c.charte_url || '', created_at: now() };
    mutate((s) => s.clients.push(client));
    return client;
  },
  async saveBrief(fields, assignees, id) {
    return mutate((s) => {
      let b = id && s.briefs.find((x) => x.id === id);
      if (!b) {
        s.seq += 1;
        b = { id: 'b' + s.seq, number: s.seq, files: [], messages: [], version: 1, created_at: now() };
        s.briefs.unshift(b);
      }
      Object.assign(b, fields, { assignees: [...assignees], updated_at: now() });
      return b.id;
    });
  },
  async updateBrief(id, patch) {
    mutate((s) => Object.assign(s.briefs.find((b) => b.id === id), patch, { updated_at: now() }));
  },
  async addMessage(briefId, authorId, body, kind = 'msg') {
    mutate((s) => s.briefs.find((b) => b.id === briefId).messages.push({ id: uid(), author_id: authorId, body, kind, created_at: now() }));
  },
  async addFile(briefId, folder, file, tag = null, uploaderId = null) {
    // En démo on ne garde que le nom : le fichier lui-même n'est pas stocké.
    mutate((s) => s.briefs.find((b) => b.id === briefId).files.push({ id: uid(), folder, tag, name: file.name, size: file.size || 0, uploaded_by: uploaderId, created_at: now() }));
  },
  async addLink(briefId, folder, name, url, uploaderId = null) {
    mutate((s) => s.briefs.find((b) => b.id === briefId).files.push({ id: uid(), folder, name, url, size: 0, uploaded_by: uploaderId, created_at: now() }));
  },
  async removeFile(briefId, fileId) {
    mutate((s) => { const b = s.briefs.find((x) => x.id === briefId); b.files = b.files.filter((f) => f.id !== fileId); });
  },
  async fileUrl(file) { return file.url || null; },
  async notify(userIds, briefId, kind, body) {
    mutate((s) => userIds.filter(Boolean).forEach((user_id) => s.notifications.push({ id: uid(), user_id, brief_id: briefId, kind, body, read: false, created_at: now() })));
  },
  async markRead(ids) {
    mutate((s) => s.notifications.forEach((n) => { if (ids.includes(n.id)) n.read = true; }));
  },
};
