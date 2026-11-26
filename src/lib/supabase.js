// Mode partagé : comptes, base de données et fichiers sur Supabase (offre gratuite).
// Voir docs/SUPABASE.md pour créer le projet et supabase/schema.sql pour les tables.
import { createClient } from '@supabase/supabase-js';

const BUCKET = 'projets';

export function makeSupabaseApi(url, key) {
  const sb = createClient(url, key);
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

  const normalize = (b) => ({
    ...b,
    assignees: (b.brief_assignees || []).map((a) => a.crea_id),
    files: (b.brief_files || []).sort((x, y) => x.created_at.localeCompare(y.created_at)),
    messages: (b.messages || []).sort((x, y) => x.created_at.localeCompare(y.created_at)),
    number: b.id,
  });

  return {
    mode: 'supabase',
    async getSessionProfile() {
      const { data } = await sb.auth.getSession();
      const user = data.session?.user;
      if (!user) return null;
      const { data: p } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
      return p ? { ...p, email: user.email } : { id: user.id, email: user.email, full_name: user.email, role: 'commercial' };
    },
    async signIn(email, password) {
      ok(await sb.auth.signInWithPassword({ email: email.trim(), password }));
      return this.getSessionProfile();
    },
    async signUp({ email, password, full_name, role }) {
      const data = ok(await sb.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name, role }, emailRedirectTo: window.location.href.split('#')[0] },
      }));
      return { needsConfirmation: !data.session };
    },
    async resetPassword(email) {
      ok(await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.href.split('#')[0] }));
    },
    async signOut() { await sb.auth.signOut(); },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange(() => cb());
      return () => data.subscription.unsubscribe();
    },
    onChange(cb) {
      let t;
      const fire = () => { clearTimeout(t); t = setTimeout(cb, 250); };
      const ch = sb.channel('factorama-live');
      ['briefs', 'brief_assignees', 'brief_files', 'messages', 'notifications', 'clients', 'profiles']
        .forEach((table) => ch.on('postgres_changes', { event: '*', schema: 'public', table }, fire));
      ch.subscribe();
      // Filet de sécurité si le temps réel est coupé.
      const poll = setInterval(cb, 60000);
      return () => { sb.removeChannel(ch); clearInterval(poll); };
    },

    async loadAll(me) {
      const [profiles, clients, briefs, notifications] = await Promise.all([
        sb.from('profiles').select('*').order('full_name').then(ok),
        sb.from('clients').select('*').order('name').then(ok),
        sb.from('briefs').select('*, brief_assignees(crea_id), brief_files(*), messages(*)').order('created_at', { ascending: false }).then(ok),
        sb.from('notifications').select('*').eq('user_id', me.id).order('created_at', { ascending: false }).limit(60).then(ok),
      ]);
      return { profiles, clients, briefs: briefs.map(normalize), notifications };
    },
    async createClient(c) {
      return ok(await sb.from('clients').insert({ name: c.name, contact: c.contact || '', sector: c.sector || '', charte_url: c.charte_url || '' }).select().single());
    },
    async saveBrief(fields, assignees, id) {
      const row = { ...fields };
      delete row.assignees; delete row.files; delete row.messages; delete row.number; delete row.id;
      let briefId = id;
      if (id) ok(await sb.from('briefs').update(row).eq('id', id));
      else briefId = ok(await sb.from('briefs').insert(row).select('id').single()).id;
      ok(await sb.from('brief_assignees').delete().eq('brief_id', briefId));
      if (assignees.length) ok(await sb.from('brief_assignees').insert(assignees.map((crea_id) => ({ brief_id: briefId, crea_id }))));
      return briefId;
    },
    async updateBrief(id, patch) { ok(await sb.from('briefs').update(patch).eq('id', id)); },
    async addMessage(briefId, authorId, body, kind = 'msg') {
      ok(await sb.from('messages').insert({ brief_id: briefId, author_id: authorId, body, kind }));
    },
    async addFile(briefId, folder, file, tag = null) {
      const safe = file.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_');
      const path = `${briefId}/${folder}/${Date.now()}-${safe}`;
      ok(await sb.storage.from(BUCKET).upload(path, file, { upsert: false, contentType: file.type || undefined }));
      ok(await sb.from('brief_files').insert({ brief_id: briefId, folder, tag, name: file.name, path, size: file.size }));
    },
    async addLink(briefId, folder, name, url) {
      ok(await sb.from('brief_files').insert({ brief_id: briefId, folder, name, url, size: 0 }));
    },
    async removeFile(briefId, fileId) {
      const f = ok(await sb.from('brief_files').select('*').eq('id', fileId).single());
      if (f.path) await sb.storage.from(BUCKET).remove([f.path]);
      ok(await sb.from('brief_files').delete().eq('id', fileId));
    },
    async fileUrl(file) {
      if (file.url) return file.url;
      if (!file.path) return null;
      const data = ok(await sb.storage.from(BUCKET).createSignedUrl(file.path, 3600, { download: file.name }));
      return data.signedUrl;
    },
    async notify(userIds, briefId, kind, body) {
      const rows = [...new Set(userIds.filter(Boolean))].map((user_id) => ({ user_id, brief_id: briefId, kind, body }));
      if (rows.length) ok(await sb.from('notifications').insert(rows));
    },
    async markRead(ids) {
      if (ids.length) ok(await sb.from('notifications').update({ read: true }).in('id', ids));
    },
    async setRole(userId, role) { ok(await sb.from('profiles').update({ role }).eq('id', userId)); },
  };
}
