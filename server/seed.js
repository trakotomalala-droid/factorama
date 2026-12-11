// Données de démonstration : une agence Facto fictive bien vivante, pour présenter FACTORAMA.
// Utilise un dossier séparé (data-demo) : les vraies données ne sont jamais touchées.
//   npm run demo           → repart d'une démo neuve (datée d'aujourd'hui), puis lance le serveur
//   npm run demo -- --keep → garde la démo existante (et ce qui a été fait pendant la présentation)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// La démo vit toujours dans data-demo : jamais dans les vraies données ni sur le NAS.
process.env.FACTORAMA_DATA = path.join(ROOT, 'data-demo');
process.env.FACTORAMA_PROJETS = path.join(ROOT, 'data-demo', 'projets');
// Port à part (8081) : la démo peut tourner pendant que le vrai FACTORAMA reste allumé sur 8080.
process.env.PORT ??= '8081';
const DATA = path.resolve(ROOT, process.env.FACTORAMA_DATA);
if (!process.argv.includes('--keep')) fs.rmSync(DATA, { recursive: true, force: true });
const fresh = !fs.existsSync(path.join(DATA, 'factorama.db'));

const { run, one, all, setSetting } = await import('./db.js');
const S = await import('./store.js');
const { localDay, uid, hashPassword } = S;

if (fresh) {
  const PW = hashPassword('demo1234');
  const now = new Date();
  const at = (daysAgo, h = 10, m = 0) => { const d = new Date(now); d.setDate(d.getDate() - daysAgo); d.setHours(h, m, 0, 0); return d.toISOString(); };
  const day = (daysAgo) => { const d = new Date(now); d.setDate(d.getDate() - daysAgo); return localDay(d); };

  const U = {};
  const users = [
    ['mika', 'Mika', 'admin', 'Directeur de création', '#1C1A1D', 'travail'],
    ['hanta', 'Hanta Rasoa', 'commercial', 'Chargée de clientèle', '#E9473F', 'reunion'],
    ['fanja', 'Fanja Andria', 'commercial', 'Commerciale', '#D6336C', 'travail'],
    ['rivo', 'Rivo Manana', 'crea', 'Graphiste senior', '#5E61CF', 'travail'],
    ['lalaina', 'Lalaina Tiana', 'crea', 'Graphiste', '#2A936A', 'pause'],
    ['andry', 'Andry Nirina', 'crea', 'Monteur et motion designer', '#F28C28', 'travail'],
  ];
  for (const [k, name, role, title, color, presence] of users) {
    U[k] = uid();
    run('INSERT INTO users (id, email, full_name, role, job_title, password_hash, avatar_color, presence, presence_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      U[k], `${k}@facto.demo`, name, role, title, PW, color, presence, at(0, 8, 30), at(60));
  }
  // Anniversaires : Rivo fête le sien aujourd'hui (Brio fait la fête à sa connexion), Andry n'a pas encore donné sa date.
  const md = (daysAhead) => { const d = new Date(now); d.setDate(d.getDate() + daysAhead); return localDay(d).slice(5); };
  for (const [k, n] of [['rivo', 0], ['hanta', 5], ['mika', 19], ['lalaina', 34], ['fanja', 140]]) run('UPDATE users SET birth_date = ? WHERE id = ?', md(n), U[k]);
  run("UPDATE users SET presence_note = 'retour 14 h' WHERE id = ?", U.lalaina);
  run("UPDATE users SET presence_note = 'chez Hôtel Lavaka' WHERE id = ?", U.hanta);
  const byId = Object.fromEntries(Object.entries(U).map(([k, v]) => [k, one('SELECT * FROM users WHERE id = ?', v)]));

  const C = {};
  for (const [k, name, sector, contact, charte] of [
    ['soa', 'Pâtisserie Soa', 'Alimentation', 'Mme Soa, 034 00 000 01', '\\\\SERVEUR-FACTO\\Clients\\Soa\\Charte'],
    ['vanille', 'Vanille Coast', 'Export agroalimentaire', 'M. Haja, direction marketing', ''],
    ['lavaka', 'Hôtel Lavaka', 'Hôtellerie', 'Service communication', '\\\\SERVEUR-FACTO\\Clients\\Lavaka\\Charte_2026.pdf'],
    ['avotra', 'Assurance Avotra', 'Assurance', 'Mme Voahangy', ''],
    ['tsena', 'Supermarché Tsena', 'Grande distribution', 'M. Tojo, responsable promo', '\\\\SERVEUR-FACTO\\Clients\\Tsena'],
    ['ambohi', 'Café Ambohi', 'Restauration', 'M. Faly', ''],
    ['mamy', 'Biscuiterie Mamy', 'Agroalimentaire', 'Mme Lova, cheffe de marque', '\\\\SERVEUR-FACTO\\Clients\\Mamy\\Charte'],
  ]) {
    C[k] = uid();
    run('INSERT INTO clients (id, name, sector, contact, charte_url, created_by, created_at) VALUES (?,?,?,?,?,?,?)', C[k], name, sector, contact, charte, U.hanta, at(58));
  }
  const contacts = {
    soa: [{ name: 'Mme Soa', role: 'Gérante', phone: '034 00 000 01', email: 'soa@patisserie-soa.mg' }],
    tsena: [{ name: 'M. Tojo', role: 'Responsable promo', phone: '034 00 000 12', email: 'tojo@tsena.mg' }, { name: 'Mme Nirina', role: 'Directrice marketing', phone: '032 00 000 13', email: 'nirina@tsena.mg' }],
    mamy: [{ name: 'Mme Lova', role: 'Cheffe de marque', phone: '033 00 000 21', email: 'lova@biscuiterie-mamy.mg' }, { name: 'M. Rado', role: 'Directeur commercial', phone: '034 00 000 22', email: '' }],
    lavaka: [{ name: 'Service communication', role: '', phone: '020 22 000 30', email: 'com@hotel-lavaka.mg' }],
  };
  for (const [k, list] of Object.entries(contacts)) run('UPDATE clients SET contacts = ?, contact = ?, phone = ?, email = ? WHERE id = ?', JSON.stringify(list), list[0].name, list[0].phone, list[0].email, C[k]);
  run("UPDATE clients SET address = 'Route des Hydrocarbures, Antananarivo', website = 'https://www.example.com' WHERE id = ?", C.tsena);

  const img = (n) => fs.readFileSync(path.join(ROOT, 'server', 'demo', `${n}.jpg`));
  // Un brief : création puis gestes métier successifs, chacun daté dans le passé.
  const pad = (n) => String(n).padStart(2, '0');
  const localAt = (d) => `${localDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  function brief({ name, client, by, to, created, deadline, prio = 'normale', data, steps = [], kind = 'tactique', ref = '', oral = null, oralIn = null, oralDone = null }) {
    let oralAt = null;
    if (oral) { const d = new Date(now); d.setDate(d.getDate() - oral[0]); d.setHours(oral[1], oral[2] || 0, 0, 0); oralAt = localAt(d); }
    if (oralIn !== null) { const d = new Date(now.getTime() + oralIn * 60000); d.setMinutes(Math.round(d.getMinutes() / 5) * 5, 0, 0); oralAt = localAt(d); }
    const r = run('INSERT INTO briefs (project_name, client_id, data, deadline, priority, status, created_by, created_at, updated_at, kind, dossier_ref, oral_at, oral_place, oral_reminded) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      name, C[client], JSON.stringify(data), deadline === null ? null : day(-deadline), prio, 'brouillon', U[by], at(created, 9, 15), at(created, 9, 15),
      kind, ref, oralAt, oralAt ? (oral?.[3] || 'Bureau des créas') : '', oralAt && oralIn === null ? 1 : 0);
    const id = Number(r.lastInsertRowid);
    for (const u of to) run('INSERT INTO brief_assignees (brief_id, user_id) VALUES (?, ?)', id, U[u]);
    S.logActivity(U[by], id, 'brief_cree', name);
    for (const [action, daysAgo, payload = {}] of steps) {
      const before = { a: one('SELECT MAX(id) AS m FROM activity').m, n: all('SELECT id FROM notifications').map((x) => x.id), msg: all('SELECT id FROM messages').map((x) => x.id), t: all('SELECT id FROM tasks').map((x) => x.id) };
      const t = at(daysAgo, 10 + (steps.indexOf(steps.find((x) => x[0] === action)) % 6), 10);
      const actor = ['start', 'deliver', 'oral_done'].includes(action) || payload.byCrea ? byId[payload.who || to[0]] : byId[by];
      if (action === 'jpeg') { S.storeFile(one('SELECT * FROM briefs WHERE id = ?', id), 'jpeg', `${name.replace(/\s+/g, '_')}_V${one('SELECT version FROM briefs WHERE id = ?', id).version}.jpg`, img(payload.img), U[to[0]]); continue; }
      if (action === 'say') { const mid = S.postMessage(`brief:${id}`, U[payload.who], payload.text); run('UPDATE messages SET created_at = ? WHERE id = ?', at(daysAgo, payload.h || 11, payload.m || 20), mid); continue; }
      if (action === 'tasks_done') {
        // Les n premières tâches sont faites par le créa concerné.
        for (const tk of all('SELECT * FROM tasks WHERE brief_id = ? AND done_at IS NULL ORDER BY position LIMIT ?', id, payload.n ?? 99)) {
          const who = tk.assignee_id || U[to[0]];
          run('UPDATE tasks SET done_at = ?, done_by = ? WHERE id = ?', t, who, tk.id);
          run('INSERT INTO activity (user_id, brief_id, action, detail, created_at) VALUES (?, ?, ?, ?, ?)', who, id, 'tache_terminee', tk.title, t);
        }
        continue;
      }
      S.briefAction(actor, id, action, payload);
      const col = { send: 'sent_at', start: 'started_at', deliver: 'delivered_at', validate: 'validated_at', oral_done: 'oral_done_at', finish: 'finished_at' }[action];
      if (col) run(`UPDATE briefs SET ${col} = ?, updated_at = ? WHERE id = ?`, t, t, id);
      run('UPDATE activity SET created_at = ? WHERE id > ? AND brief_id = ?', t, before.a || 0, id);
      for (const n of all('SELECT id FROM notifications')) if (!before.n.includes(n.id)) run('UPDATE notifications SET created_at = ?, read = ? WHERE id = ?', t, daysAgo > 0 ? 1 : 0, n.id);
      for (const m of all('SELECT id FROM messages')) if (!before.msg.includes(m.id)) run('UPDATE messages SET created_at = ? WHERE id = ?', t, m.id);
      for (const k of all('SELECT id FROM tasks WHERE brief_id = ?', id)) if (!before.t.includes(k.id)) run('UPDATE tasks SET created_at = ? WHERE id = ?', t, k.id);
    }
    run("UPDATE activity SET created_at = ? WHERE brief_id = ? AND action = 'brief_cree'", at(created, 9, 15), id);
    if (oralDone !== null) run('UPDATE briefs SET oral_done_at = ? WHERE id = ?', at(oralDone, oral?.[1] || 10, (oral?.[2] || 0) + 25), id);
    return id;
  }
  const D = (o) => ({ langues: ['Français'], ton: [], canaux: [], objectifs: [], cibles: [], checklist: [], tags: [], deliverables: [], details: {}, ...o });
  const del = (type, format, dims, qty = 1, note = '') => ({ type, format, dims, qty, note });

  // Terminés et validés le mois dernier et ce mois-ci (pour le rapport mensuel)
  brief({ name: 'Carte de vœux 2027', client: 'avotra', by: 'fanja', to: ['lalaina'], created: 40, deadline: -30, ref: '26-0131', oral: [39, 14, 0, 'Bureau des créas'], oralDone: 39,
    data: D({ types: ['print', 'digital'], objectifs: ['Image de marque'], cibles: ['Clients existants'], message: 'Merci pour votre confiance', ton: ['Chaleureux', 'Premium'], deliverables: [del('print', 'Carte de vœux', '210×100 mm'), del('digital', 'Post carré', '1080×1080 px')], details: { print: { impression: 'Quadri (CMJN)', finition: ['Dorure'] }, digital: { supports: ['Facebook', 'LinkedIn'] } } }),
    steps: [['send', 39], ['start', 38], ['jpeg', 36, { img: 'noel' }], ['tasks_done', 36], ['deliver', 35], ['validate', 33], ['finish', 32]] });
  brief({ name: 'Recrutement serveurs', client: 'ambohi', by: 'hanta', to: ['rivo'], created: 35, deadline: -27, ref: '26-0138', oral: [34, 9, 30, 'Terrasse'], oralDone: 34,
    data: D({ types: ['digital'], objectifs: ['Recrutement'], cibles: ['Jeunes 15-25 ans', 'Étudiants'], message: 'Rejoignez l’équipe Ambohi', ton: ['Jeune', 'Chaleureux'], canaux: ['Facebook'], deliverables: [del('digital', 'Post carré', '1080×1080 px'), del('digital', 'Story / Reel', '1080×1920 px')], details: { digital: { supports: ['Facebook', 'Instagram'] } } }),
    steps: [['send', 34], ['start', 33], ['jpeg', 31, { img: 'recrut' }], ['deliver', 30], ['retouche', 29, { text: 'Mettre l’adresse e-mail en plus gros' }], ['jpeg', 28, { img: 'recrut' }], ['tasks_done', 28], ['deliver', 28], ['validate', 26], ['finish', 26]] });
  brief({ name: 'Packshots Vanille Bourbon', client: 'vanille', by: 'fanja', to: ['rivo'], created: 24, deadline: -12, oral: [23, 11, 0, 'Salle de réunion'], oralDone: 23,
    data: D({ types: ['photo', 'digital'], objectifs: ['Ventes en ligne'], cibles: ['Professionnels (B2B)'], message: 'L’or noir de la Sava', ton: ['Premium', 'Local / authentique'], langues: ['Bilingue FR / EN'], deliverables: [del('photo', 'Packshot produit', 'fond blanc', 6), del('digital', 'Post carré', '1080×1080 px', 2)], details: { photo: { nature: 'Shooting produit', nombre: '6' }, digital: { supports: ['LinkedIn', 'Site web'] } } }),
    steps: [['send', 23], ['start', 22], ['jpeg', 15, { img: 'vanille' }], ['tasks_done', 15], ['deliver', 14], ['validate', 13]] });
  brief({ name: 'Week-end évasion', client: 'lavaka', by: 'hanta', to: ['lalaina', 'andry'], created: 20, deadline: -8, ref: '26-0147', oral: [19, 15, 0, 'Terrasse'], oralDone: 19,
    data: D({ types: ['digital', 'video'], objectifs: ['Promotion / soldes'], cibles: ['Actifs 25-45 ans', 'Diaspora'], message: 'Un week-end pour souffler, -20 %', ton: ['Premium', 'Émotionnel'], canaux: ['Facebook', 'Instagram'], deliverables: [del('digital', 'Post portrait', '1080×1350 px', 3), del('video', 'Reel / TikTok', '9:16 · 1080×1920')], details: { digital: { supports: ['Facebook', 'Instagram'] }, video: { livrable: 'Montage à partir de rushs fournis', duree: '30 s', soustitres: 'Oui' } } }),
    steps: [['send', 19], ['start', 18], ['task_add', 14, { title: 'Version anglaise du reel pour la diaspora', origin: 'client', detail: 'Sous-titres EN, même montage' }], ['jpeg', 11, { img: 'hotel' }], ['tasks_done', 10], ['deliver', 10], ['validate', 9], ['finish', 8]] });

  // En cours, à valider, envoyés
  const galette = brief({ name: 'Galette des rois 2027', client: 'soa', by: 'hanta', to: ['rivo'], created: 6, deadline: 4, prio: 'urgente', ref: '26-0153', oral: [5, 10, 30, 'Bureau des créas'], oralDone: 5,
    data: D({ types: ['print', 'digital'], template_name: 'Campagne promo 360°', objectifs: ['Promotion / soldes', 'Trafic en magasin'], objectif: 'Pousser la précommande en boutique avant l’Épiphanie', cibles: ['Familles'], cible: 'Quartier Analakely, 30-60 ans', message: 'La galette Soa, la fève de la fête', ton: ['Festif', 'Chaleureux'], canaux: ['Facebook', 'Instagram', 'Point de vente'], cta: 'Commandez maintenant', mentions: 'Offre valable du 2 au 12 janvier 2027', checklist: ['Prix et conditions', 'Dates de validité', 'Logo à jour'],
      deliverables: [del('print', 'Affiche A3', '297×420 mm'), del('print', 'Flyer A5', '148×210 mm'), del('digital', 'Post carré', '1080×1080 px', 3), del('digital', 'Story / Reel', '1080×1920 px', 2)], details: { print: { impression: 'Quadri (CMJN)', fondPerdu: 'Oui, 3 mm' }, digital: { supports: ['Facebook', 'Instagram'], declinaisons: '3' } } }),
    steps: [['send', 5], ['start', 4], ['say', 4, { who: 'rivo', text: 'Bien reçu ! On garde la fève dorée de l’an dernier ?', h: 11 }], ['say', 4, { who: 'hanta', text: 'Oui, et le nouveau logo Soa est dans SOURCE 👍', h: 11, m: 40 }], ['tasks_done', 2, { n: 2 }],
      ['task_add', 1, { title: 'Bannière site web 1920×600', origin: 'client', detail: 'Mme Soa la veut pour la page d’accueil, même visuel que l’affiche' }], ['jpeg', 1, { img: 'galette' }]] });
  brief({ name: 'Super promos de décembre', client: 'tsena', by: 'fanja', to: ['lalaina'], created: 8, deadline: 1, ref: '26-0150', oral: [7, 9, 0, 'Salle de réunion'], oralDone: 7,
    data: D({ types: ['print', 'digital', 'radio'], template_name: 'Campagne promo 360°', objectifs: ['Promotion / soldes'], cibles: ['Grand public', 'Familles'], message: 'Du 1er au 15 décembre, tout est moins cher', ton: ['Dynamique', 'Festif'], canaux: ['Affichage urbain', 'Radio', 'Facebook'], langues: ['Malagasy', 'Français'], cta: 'Rendez-vous en magasin',
      deliverables: [del('print', 'Affiche 40×60', '400×600 mm', 2), del('digital', 'Post carré', '1080×1080 px', 4), del('radio', 'Spot 30 s', 'audio')], details: { print: { impression: 'Quadri (CMJN)' }, digital: { supports: ['Facebook', 'WhatsApp'] }, radio: { duree: '30 s', voix: 'Duo' } } }),
    steps: [['send', 7], ['start', 7], ['jpeg', 2, { img: 'tsena' }], ['tasks_done', 1], ['deliver', 0]] });
  // Une campagne complète : chaque pièce a son créa et sa date
  const pieceDay = (n) => day(-n);
  brief({ name: 'Noël 2026 Biscuiterie Mamy', client: 'mamy', by: 'hanta', to: ['rivo'], created: 9, deadline: 18, kind: 'campagne', ref: '26-0149', oral: [8, 14, 0, 'Salle de réunion'], oralDone: 8,
    data: D({ campagne: { theme: 'Noël', periode: 'du 10 au 31 décembre' }, objectifs: ['Notoriété', 'Ventes en ligne'], cibles: ['Familles', 'Grand public'], message: 'Le Noël qui croustille', ton: ['Festif', 'Chaleureux', 'Émotionnel'], canaux: ['TV', 'Radio', 'Facebook', 'Instagram', 'Point de vente'], langues: ['Bilingue FR / MG'],
      strategie: { enjeu: 'Mamy est connue pour ses biscuits du goûter, pas encore comme cadeau de fêtes', promesse: 'La boîte de Noël Mamy, le cadeau qui se partage', kpi: '+30 % de ventes de coffrets en décembre', calendrier: 'Teasing 10 déc., TV et radio du 12 au 24, event le 20' },
      pieces: [
        { media: 'kv', title: 'KV de la campagne', detail: 'Boîte de Noël au centre, famille autour', assignee_id: U.rivo, deadline: pieceDay(2) },
        { media: 'tv', title: 'Spot TV 30 s', detail: 'Version 30 s + version 15 s', assignee_id: U.andry, deadline: pieceDay(8) },
        { media: 'radio', title: 'Spot radio 30 s', detail: 'Bilingue, deux voix', assignee_id: U.andry, deadline: pieceDay(6) },
        { media: 'digital', title: 'Posts et stories Noël', detail: '6 posts, 6 stories', assignee_id: U.lalaina, deadline: pieceDay(5) },
        { media: 'event', title: 'Stand dégustation Akoor Digue', detail: 'Arche + comptoir 2 m', assignee_id: U.rivo, deadline: pieceDay(9) },
        { media: 'goodies', title: 'Goodies et maquette de la boîte', detail: 'Tote bag, sticker, maquette 3D de la boîte', assignee_id: U.lalaina, deadline: pieceDay(11) },
      ] }),
    steps: [['send', 8], ['start', 7], ['tasks_done', 3, { n: 1 }], ['task_add', 2, { title: 'Version anglaise du KV pour l’aéroport', origin: 'client', detail: 'Format 120×176, demandé par Mme Lova', deadline: pieceDay(4) }], ['say', 2, { who: 'andry', text: 'Le script du spot TV est dans SOURCE, je tourne jeudi 🎬', h: 15 }]] });
  brief({ name: 'Lancement Café Ambohi Gold', client: 'ambohi', by: 'hanta', to: ['andry'], created: 3, deadline: 9, oral: [2, 10, 0, 'Terrasse'], oralDone: 2,
    data: D({ types: ['video', 'motion'], objectifs: ['Lancement produit', 'Notoriété'], cibles: ['Actifs 25-45 ans'], message: 'Le goût des hautes terres', ton: ['Premium', 'Émotionnel'], canaux: ['Facebook', 'Instagram', 'TikTok'], deliverables: [del('video', 'Reel / TikTok', '9:16 · 1080×1920'), del('motion', 'Logo animé', '16:9')], details: { video: { livrable: 'Script + storyboard', duree: '30 s' }, motion: { duree: '6 s', style: ['Typographique'] } } }),
    steps: [['send', 2], ['start', 1]] });
  brief({ name: 'Repositionnement Avotra 2027', client: 'avotra', by: 'fanja', to: ['rivo', 'lalaina'], created: 2, deadline: 14, kind: 'strategique', ref: '26-0156', oral: [-1, 9, 30, 'Salle de réunion'],
    data: D({ types: ['print', 'digital'], objectifs: ['Image de marque', 'Notoriété'], cibles: ['Actifs 25-45 ans', 'Familles'], message: 'Avotra, à vos côtés à chaque étape', ton: ['Rassurant', 'Chaleureux'], canaux: ['Facebook', 'LinkedIn', 'Affichage urbain'],
      strategie: { enjeu: 'Les jeunes familles voient l’assurance comme une contrainte chère et compliquée', insight: '« Je m’assurerai quand j’aurai vraiment quelque chose à protéger »', positionnement: 'L’assureur qui simplifie la vie des familles', promesse: 'Être couvert sans paperasse, dès le premier enfant', preuves: 'Souscription en 10 minutes, conseiller dédié, 40 ans d’expérience', kpi: '+25 % de devis en ligne au 1er trimestre', calendrier: 'Lancement le 15 janvier' },
      deliverables: [del('print', 'Affiche 120×176 (abribus)', '1200×1760 mm', 2), del('digital', 'Post carré', '1080×1080 px', 4), del('digital', 'Bannière LinkedIn', '1584×396 px')], details: { print: { impression: 'Quadri (CMJN)' }, digital: { supports: ['Facebook', 'LinkedIn'] } } }),
    steps: [['send', 1]] });
  // Speed brief : une retouche rapide, brief oral dans quelques minutes
  brief({ name: 'Retouche prix affiche Tsena', client: 'tsena', by: 'fanja', to: ['lalaina'], created: 0, deadline: 0, kind: 'speed', prio: 'urgente', oralIn: 22,
    data: D({ speed: { nature: 'Retouche image', description: 'Remplacer 12 900 Ar par 9 900 Ar sur l’affiche 40×60 et la story, garder tout le reste', format: 'Affiche 40×60 + story 1080×1920' }, refs: '\\\\SERVEUR-FACTO\\Projets\\2026-11_TSENA_SuperPromosDeDecembre\\JPEG' }),
    steps: [['send', 0]] });
  brief({ name: 'Spot radio fin d’année', client: 'tsena', by: 'fanja', to: ['andry'], created: 0, deadline: 6, oralIn: 150,
    data: D({ types: ['radio'], template_name: 'Spot radio 30 s', objectifs: ['Trafic en magasin'], cibles: ['Grand public'], message: 'Les fêtes moins chères chez Tsena', ton: ['Festif', 'Humoristique'], canaux: ['Radio'], langues: ['Malagasy'], deliverables: [del('radio', 'Spot 30 s', 'audio')], details: { radio: { duree: '30 s', voix: 'Dialogue / saynète', stations: 'RNA, radios locales' } } }),
    steps: [['send', 0]] });
  brief({ name: 'Brochure séminaires', client: 'lavaka', by: 'hanta', to: [], created: 0, deadline: 20,
    data: D({ types: ['print'], objectifs: ['Génération de contacts'], message: 'Vos séminaires au calme', deliverables: [del('print', 'Dépliant 3 volets', 'A4 plié en 3')] }) });

  /* ---------- v2.0 : cartes projet, boucle, responsable trafic, tournage ---------- */
  // La direction, la DC, la DA et la responsable trafic : la « boucle » obligatoire de chaque projet.
  for (const [k, name, role, title, color, duty] of [
    ['haja', 'Haja Rakoto', 'admin', 'Directeur général', '#0E7490', 'directeur'],
    ['nirina', 'Nirina Vola', 'trafic', 'Responsable trafic', '#9D4EDD', ''],
  ]) {
    U[k] = uid();
    run('INSERT INTO users (id, email, full_name, role, job_title, password_hash, avatar_color, presence, presence_at, created_at, duty, takes_briefs) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      U[k], `${k}@facto.demo`, name, role, title, PW, color, 'travail', at(0, 8, 20), at(60), duty, 0);
  }
  run("UPDATE users SET duty = 'dc' WHERE id = ?", U.mika);
  run("UPDATE users SET duty = 'da', job_title = 'Graphiste senior · DA' WHERE id = ?", U.rivo);
  const COLORS = ['corail', 'violet', 'turquoise', 'nuit', 'moutarde', 'rose', 'sauge'];
  all('SELECT id, data FROM briefs ORDER BY id').forEach((b, i) => {
    const d = JSON.parse(b.data);
    d.loop = [U.haja, U.mika, U.nirina, U.rivo];
    if (i % 3 === 1) d.color = COLORS[i % COLORS.length];
    run('UPDATE briefs SET data = ? WHERE id = ?', JSON.stringify(d), b.id);
  });
  // Projets finis : toutes leurs tâches sont validées.
  run("UPDATE tasks SET validated_at = done_at WHERE done_at IS NOT NULL AND brief_id IN (SELECT id FROM briefs WHERE status IN ('livre', 'termine'))");
  run("UPDATE tasks SET done_at = COALESCE(done_at, (SELECT validated_at FROM briefs WHERE id = tasks.brief_id)), validated_at = COALESCE(validated_at, (SELECT COALESCE(validated_at, finished_at) FROM briefs WHERE id = tasks.brief_id)) WHERE brief_id IN (SELECT id FROM briefs WHERE status IN ('livre', 'termine'))");
  // La galette : une tâche livrée en attente de validation, une modif demandée par la cliente, un dossier de livraison choisi.
  {
    const g = S.getBrief(galette);
    const [t1, t2, t3] = g.tasks;
    const dir = path.join(g.folder_name, 'JPEG', 'Affiches');
    fs.mkdirSync(path.join(process.env.FACTORAMA_PROJETS, dir), { recursive: true });
    fs.writeFileSync(path.join(process.env.FACTORAMA_PROJETS, dir, 'Galette_Affiche_A3_V1.jpg'), img('galette'));
    run('UPDATE tasks SET delivery_dir = ? WHERE id IN (?, ?)', dir, t1.id, t2.id);
    run("UPDATE tasks SET comment = 'Fève dorée gardée, nouveau logo Soa. Fichier HD dans Affiches.' WHERE id = ?", t1.id);
    run('UPDATE tasks SET done_at = NULL, rev = 1, modif_note = ? WHERE id = ?', 'Mme Soa veut le prix en plus gros et la date du 6 janvier bien visible', t2.id);
    S.taskEvent(t2, U.rivo, 'livree', 'Livrée · 1 fichier dans Affiches');
    S.taskEvent(t2, U.hanta, 'modif', 'Modif n°1 : Mme Soa veut le prix en plus gros et la date du 6 janvier bien visible');
    S.taskEvent(t1, U.rivo, 'livree', 'Livrée · 1 fichier dans Affiches · « Fève dorée gardée, nouveau logo Soa »');
    run("UPDATE task_events SET created_at = ? WHERE task_id = ? AND kind = 'livree'", at(2, 16, 5), t2.id);
    run("UPDATE task_events SET created_at = ? WHERE task_id = ? AND kind = 'modif'", at(1, 9, 40), t2.id);
    S.notify([U.rivo], galette, 'modif', 'Modif n°1 sur « ' + t2.title + ' » (Galette des rois 2027) : Mme Soa veut le prix en plus gros');
    if (t3) run('UPDATE tasks SET delivery_dir = ? WHERE id = ?', path.join(g.folder_name, 'JPEG'), t3.id);
  }
  // Café Ambohi Gold : un tournage demain, compté automatiquement même si Andry n'a pas l'application sur le terrain.
  {
    const cafe = one("SELECT id FROM briefs WHERE project_name LIKE 'Lancement%'").id;
    const tm = new Date(now); tm.setDate(tm.getDate() + 1);
    S.addTask(cafe, { title: 'Tournage du reel à la plantation', detail: 'Plantation d’Ambohimanga : lever du soleil, cueillette, torréfaction. Matériel : gimbal + drone.', kind: 'tournage', shoot_start: `${localDay(tm)}T07:00`, shoot_end: `${localDay(tm)}T15:00`, assignee_id: U.andry, origin: 'brief' }, U.hanta);
  }
  // À attribuer : le trafic confirme qui fait le spot radio (le commercial a seulement proposé Andry).
  {
    const sp = one("SELECT * FROM briefs WHERE project_name LIKE 'Spot radio%'");
    const d = JSON.parse(sp.data); d.proposed = [U.andry];
    run('UPDATE briefs SET data = ?, dispatch_at = NULL WHERE id = ?', JSON.stringify(d), sp.id);
    run('DELETE FROM brief_assignees WHERE brief_id = ?', sp.id);
    run("DELETE FROM notifications WHERE brief_id = ? AND kind = 'new_brief'", sp.id);
    S.notify([U.nirina], sp.id, 'dispatch', 'Nouveau brief à attribuer : « Spot radio fin d’année » (proposé : Andry Nirina)');
  }
  run('UPDATE briefs SET dispatch_at = COALESCE(dispatch_at, sent_at) WHERE status != ? AND id != (SELECT id FROM briefs WHERE project_name LIKE ?)', 'brouillon', 'Spot radio%');

  // Temps passés : 30 derniers jours ouvrés
  const acts = { crea: ['Création graphique', 'Déclinaisons', 'Retouches', 'Exécution / prépresse', 'Recherche / inspiration'], andry: ['Montage vidéo', 'Motion design', 'Rédaction / script'], commercial: ['Brief / réunion client', 'Gestion de projet', 'Prospection', 'Administratif'] };
  const allBriefs = all('SELECT b.id, b.created_at, COALESCE(b.finished_at, b.validated_at) AS validated_at, b.created_by, (SELECT group_concat(user_id) FROM brief_assignees a WHERE a.brief_id = b.id) AS who FROM briefs b');
  let seed = 7; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  for (const [k, u] of Object.entries(byId)) {
    if (u.role === 'admin') continue;
    for (let d = 30; d >= 0; d--) {
      const date = new Date(now); date.setDate(date.getDate() - d);
      if ([0, 6].includes(date.getDay())) continue;
      const iso = localDay(date);
      const mine = allBriefs.filter((b) => b.created_at.slice(0, 10) <= iso && (!b.validated_at || b.validated_at.slice(0, 10) >= iso) && (u.role === 'commercial' ? b.created_by === u.id : (b.who || '').includes(u.id)));
      let h = 8.5;
      const n = d === 0 ? 2 : 3 + Math.floor(rnd() * 2);
      for (let i = 0; i < n; i++) {
        const b = mine.length && rnd() < 0.85 ? mine[Math.floor(rnd() * mine.length)] : null;
        const list = k === 'andry' ? acts.andry : acts[u.role];
        const mins = 45 + Math.floor(rnd() * 8) * 15;
        const start = new Date(date); start.setHours(Math.floor(h), (h % 1) * 60, 0, 0);
        const end = new Date(start.getTime() + mins * 60000);
        if (d === 0 && end > now) break;
        run("INSERT INTO time_entries (id, user_id, brief_id, activity, note, day, started_at, ended_at, minutes, source, created_at) VALUES (?,?,?,?,?,?,?,?,?, 'chrono', ?)",
          uid(), u.id, b?.id || null, b ? list[Math.floor(rnd() * list.length)] : (u.role === 'commercial' ? 'Prospection' : 'Réunion interne'), '', iso, start.toISOString(), end.toISOString(), mins, start.toISOString());
        h += mins / 60 + (i === 1 ? 1 : 0.25);
      }
    }
  }
  // Chronos en cours en ce moment
  run("INSERT INTO time_entries (id, user_id, brief_id, activity, day, started_at, source) VALUES (?,?,?,?,?,?, 'chrono')", uid(), U.rivo, galette, 'Déclinaisons', localDay(now), new Date(now.getTime() - 52 * 60000).toISOString());
  run("INSERT INTO time_entries (id, user_id, brief_id, activity, day, started_at, source) VALUES (?,?,?,?,?,?, 'chrono')", uid(), U.andry, one("SELECT id FROM briefs WHERE project_name LIKE 'Lancement%'").id, 'Rédaction / script', localDay(now), new Date(now.getTime() - 25 * 60000).toISOString());

  // Temps par tâche (colonne « faites ») et chrono de Rivo sur sa tâche en cours.
  for (const t of all('SELECT t.*, b.created_at AS bc FROM tasks t JOIN briefs b ON b.id = t.brief_id WHERE t.done_at IS NOT NULL')) {
    const who = t.done_by || one('SELECT user_id FROM brief_assignees WHERE brief_id = ?', t.brief_id)?.user_id;
    if (!who) continue;
    const mins = 40 + Math.floor(rnd() * 10) * 15;
    const end = new Date(t.done_at); const start = new Date(end.getTime() - mins * 60000);
    run("INSERT INTO time_entries (id, user_id, brief_id, activity, note, day, started_at, ended_at, minutes, source, task_id) VALUES (?,?,?,?,?,?,?,?,?, 'chrono', ?)", uid(), who, t.brief_id, 'Création graphique', t.title, localDay(start), start.toISOString(), end.toISOString(), mins, t.id);
  }
  {
    const cur = one('SELECT id, title FROM tasks WHERE brief_id = ? AND done_at IS NULL ORDER BY rev DESC, position LIMIT 1', galette);
    run('UPDATE time_entries SET task_id = ?, note = ? WHERE user_id = ? AND brief_id = ? AND ended_at IS NULL', cur.id, cur.title, U.rivo, galette);
  }
  // Les journées : arrivée le matin (chrono de présence) ; Andry est resté tard hier, la direction a été prévenue.
  for (const [k, u] of Object.entries(U)) {
    for (let d = 10; d >= 0; d--) {
      const date = new Date(now); date.setDate(date.getDate() - d);
      if ([0, 6].includes(date.getDay())) continue;
      const first = new Date(date); first.setHours(8, 15 + Math.floor(rnd() * 25), 0, 0);
      const last = d === 0 ? now : new Date(date.setHours(17, 20 + Math.floor(rnd() * 25), 0, 0));
      if (d === 0 && first > now) continue;
      run('INSERT OR REPLACE INTO workdays (user_id, day, first_at, last_at, ended_at, alerts) VALUES (?,?,?,?,?,?)', u, localDay(first), first.toISOString(), last.toISOString(), d ? last.toISOString() : null, '');
    }
  }
  {
    const y = new Date(now); do { y.setDate(y.getDate() - 1); } while ([0, 6].includes(y.getDay()));
    const late = new Date(y); late.setHours(19, 10, 0, 0);
    run("UPDATE workdays SET last_at = ?, ended_at = ?, alerts = 'tard' WHERE user_id = ? AND day = ?", late.toISOString(), late.toISOString(), U.andry, localDay(y));
    const nid = uid();
    run("INSERT INTO notifications (id, user_id, brief_id, kind, body, link, read, created_at) VALUES (?, ?, NULL, 'overtime', ?, 'time', 0, ?)", nid, U.mika, 'Andry Nirina travaillait encore après 17 h 30 hier (jusqu’à 19 h 10).', new Date(y.setHours(17, 46, 0, 0)).toISOString());
  }

  // Chat d'équipe
  const say = (ch, who, body, daysAgo, h, m, gif = null) => { const id = S.postMessage(ch, U[who], body, 'msg', gif); run('UPDATE messages SET created_at = ? WHERE id = ?', at(daysAgo, h, m), id); return id; };
  say('general', 'mika', 'Bienvenue sur FACTORAMA tout le monde ! Ici on parle de tout, les briefs ont leur propre fil 🎉', 2, 9, 5);
  const m2 = say('general', 'rivo', '', 2, 9, 7, 'brio:succes');
  run('INSERT INTO reactions (message_id, user_id, emoji) VALUES (?,?,?), (?,?,?), (?,?,?)', m2, U.mika, '😂', m2, U.hanta, '❤️', m2, U.andry, '😂');
  say('general', 'hanta', 'Qui a pris le dernier mofo gasy ? 😅', 1, 15, 40);
  say('general', 'lalaina', 'Pas moi ! @Andry peut-être 👀', 1, 15, 42);
  say('general', 'andry', '🙈', 1, 15, 43);
  say('general', 'fanja', 'Réunion d’équipe demain 9 h, salle du fond ☕', 0, 8, 50);
  say('crea', 'rivo', 'Quelqu’un a la police Soa en OTF ? Elle est dans SOURCE de la galette sinon', 0, 9, 20);
  say('crea', 'lalaina', 'Je l’ai, je te la mets 👍', 0, 9, 24);
  say('commerciaux', 'hanta', 'Tsena relance pour le spot radio, @Fanja tu as la date de diffusion ?', 0, 10, 2);
  say(`dm:${[U.mika, U.rivo].sort().join(':')}`, 'mika', 'Top la V1 de la galette, on la montre à Hanta cet après-midi ?', 0, 10, 15);
  say(`dm:${[U.mika, U.rivo].sort().join(':')}`, 'rivo', 'Oui je finis les stories et je livre 🚀', 0, 10, 18);
  for (const u of Object.values(U)) for (const ch of ['general', 'crea', 'commerciaux']) run('INSERT INTO channel_reads (user_id, channel, last_read_at) VALUES (?,?,?)', u, ch, at(1, 16));

  // Absences
  run('INSERT INTO leaves (id, user_id, start_date, end_date, kind, note, created_by) VALUES (?,?,?,?,?,?,?)', uid(), U.lalaina, day(-7), day(-11), 'conge', 'Vacances à Sainte-Marie', U.lalaina);
  run('INSERT INTO leaves (id, user_id, start_date, end_date, kind, note, created_by) VALUES (?,?,?,?,?,?,?)', uid(), U.fanja, day(-2), day(-2), 'formation', 'Formation LinkedIn Ads', U.fanja);
  run('INSERT INTO leaves (id, user_id, start_date, end_date, kind, note, created_by) VALUES (?,?,?,?,?,?,?)', uid(), U.andry, day(-15), day(-19), 'conge', '', U.mika);

  // À la une
  const post = (kind, title, body, url, by, daysAgo, h, extra = {}) => run('INSERT INTO posts (id, kind, title, body, url, pinned, event_date, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    uid(), kind, title, body, url, extra.pinned ? 1 : 0, extra.date || null, U[by], at(daysAgo, h));
  post('news', 'Bienvenue sur FACTORAMA !', 'Briefs, projets, temps, messages : tout est ici, sur le serveur du bureau. Posez vos questions à Brio (en bas à droite).', '', 'mika', 3, 9, { pinned: true });
  post('news', 'On a gagné la campagne de Noël Biscuiterie Mamy 🎄', 'Six pièces, de la TV aux goodies. Bravo à toute l’équipe, on attaque !', '', 'hanta', 1, 11);
  post('event', 'Afterwork de fin d’année', 'Vendredi sur la terrasse, à partir de 18 h. Ramenez votre meilleure playlist.', '', 'fanja', 0, 9, { date: day(-4) });
  // L'actu créa : en vrai, le serveur les lit tout seul sur Creapills toutes les heures (exemples hors ligne pour la démo).
  const actu = (title, body, hoursAgo) => run("INSERT INTO posts (id, kind, title, body, url, source, guid, created_at) VALUES (?, 'pub', ?, ?, 'https://creapills.com/', 'Creapills', ?, ?)", uid(), title, body, `demo-${title}`, new Date(now.getTime() - hoursAgo * 3600e3).toISOString());
  actu('Une marque détourne ses emballages en calendrier de l’Avent géant', 'Chaque boîte devient une case à ouvrir en magasin : une idée simple qui transforme le packaging en rendez-vous quotidien avec les clients.', 3);
  actu('Ce panneau d’affichage change de message selon la météo', 'Pluie, soleil ou vent : l’affiche s’adapte en temps réel avec un ton plein d’humour.', 26);
  actu('Une campagne radio entièrement chantée par les clients', 'La marque a invité ses clients à enregistrer le jingle : 200 versions diffusées en un mois.', 50);
  run("INSERT INTO post_reactions (post_id, user_id, emoji) SELECT id, ?, ? FROM posts WHERE guid LIKE 'demo-Une marque%'", U.lalaina, '🔥');
  run("INSERT INTO post_reactions (post_id, user_id, emoji) SELECT id, ?, ? FROM posts WHERE guid LIKE 'demo-Une marque%'", U.andry, '😂');
  run("INSERT INTO post_reactions (post_id, user_id, emoji) SELECT id, ?, '🎉' FROM posts WHERE title LIKE 'On a gagné%'", U.mika);
  // Un badge décerné à la main ce mois-ci
  run('INSERT INTO badges (id, user_id, emoji, label, month, given_by) VALUES (?,?,?,?,?,?)', uid(), U.lalaina, '🧯', 'Pompière de l’urgence', localDay(now).slice(0, 7), U.mika);

  // Un modèle d'équipe
  run('INSERT INTO templates (id, name, description, data, created_by, shared) VALUES (?,?,?,?,?,1)', uid(), 'Promo mensuelle Tsena', 'Affiches 40×60, posts et spot radio, en malgache',
    JSON.stringify(D({ types: ['print', 'digital', 'radio'], objectifs: ['Promotion / soldes'], langues: ['Malagasy'], ton: ['Dynamique'], canaux: ['Affichage urbain', 'Radio', 'Facebook'], deliverables: [del('print', 'Affiche 40×60', '400×600 mm', 2), del('digital', 'Post carré', '1080×1080 px', 4), del('radio', 'Spot 30 s', 'audio')], details: { print: { impression: 'Quadri (CMJN)' }, radio: { duree: '30 s' } } })), U.fanja);

  setSetting('agency', 'Facto');
  // L'actu Creapills est active dès la démo : lecture au démarrage puis toutes les heures.
  setSetting('feed_on', '1'); setSetting('feed_url', 'https://creapills.com/feed/'); setSetting('feed_checked_at', ''); setSetting('feed_error', ''); setSetting('feed_ok_at', '');
  setSetting('last_daily_report', localDay(now)); // pas de rafale de notifications au démarrage de la démo
  setSetting('last_birthday_day', ''); // l'anniversaire du jour est annoncé dès le lancement
  console.log('\n  Démo FACTORAMA créée. Comptes (mot de passe : demo1234) :');
  for (const [k, , role] of users) console.log(`   - ${k}@facto.demo  (${role})`);
  console.log('   - haja@facto.demo  (direction, directeur)');
  console.log('   - nirina@facto.demo  (responsable trafic)');
}

await import('./start.js');
