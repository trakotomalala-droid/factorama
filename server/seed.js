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
  ]) {
    C[k] = uid();
    run('INSERT INTO clients (id, name, sector, contact, charte_url, created_by, created_at) VALUES (?,?,?,?,?,?,?)', C[k], name, sector, contact, charte, U.hanta, at(58));
  }

  const img = (n) => fs.readFileSync(path.join(ROOT, 'server', 'demo', `${n}.jpg`));
  // Un brief : création puis gestes métier successifs, chacun daté dans le passé.
  function brief({ name, client, by, to, created, deadline, prio = 'normale', data, steps = [] }) {
    const r = run('INSERT INTO briefs (project_name, client_id, data, deadline, priority, status, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
      name, C[client], JSON.stringify(data), deadline === null ? null : day(-deadline), prio, 'brouillon', U[by], at(created, 9, 15), at(created, 9, 15));
    const id = Number(r.lastInsertRowid);
    for (const u of to) run('INSERT INTO brief_assignees (brief_id, user_id) VALUES (?, ?)', id, U[u]);
    S.logActivity(U[by], id, 'brief_cree', name);
    for (const [action, daysAgo, payload = {}] of steps) {
      const before = { a: one('SELECT MAX(id) AS m FROM activity').m, n: all('SELECT id FROM notifications').map((x) => x.id), msg: all('SELECT id FROM messages').map((x) => x.id) };
      const actor = ['start', 'deliver', 'oral'].includes(action) ? byId[to[0]] : byId[by];
      if (action === 'jpeg') { S.storeFile(one('SELECT * FROM briefs WHERE id = ?', id), 'jpeg', `${name.replace(/\s+/g, '_')}_V${one('SELECT version FROM briefs WHERE id = ?', id).version}.jpg`, img(payload.img), U[to[0]]); continue; }
      if (action === 'say') { const mid = S.postMessage(`brief:${id}`, U[payload.who], payload.text); run('UPDATE messages SET created_at = ? WHERE id = ?', at(daysAgo, payload.h || 11, payload.m || 20), mid); continue; }
      S.briefAction(actor, id, action, payload);
      const t = at(daysAgo, 10 + (steps.indexOf(steps.find((s) => s[0] === action)) % 6), 10);
      const col = { send: 'sent_at', start: 'started_at', deliver: 'delivered_at', validate: 'validated_at', oral: 'oral_requested_at', oral_ack: 'oral_ack_at' }[action];
      if (col) run(`UPDATE briefs SET ${col} = ?, updated_at = ? WHERE id = ?`, t, t, id);
      run('UPDATE activity SET created_at = ? WHERE id > ? AND brief_id = ?', t, before.a || 0, id);
      for (const n of all('SELECT id FROM notifications')) if (!before.n.includes(n.id)) run('UPDATE notifications SET created_at = ?, read = ? WHERE id = ?', t, daysAgo > 0 ? 1 : 0, n.id);
      for (const m of all('SELECT id FROM messages')) if (!before.msg.includes(m.id)) run('UPDATE messages SET created_at = ? WHERE id = ?', t, m.id);
    }
    run("UPDATE activity SET created_at = ? WHERE brief_id = ? AND action = 'brief_cree'", at(created, 9, 15), id);
    return id;
  }
  const D = (o) => ({ langues: ['Français'], ton: [], canaux: [], objectifs: [], cibles: [], checklist: [], tags: [], deliverables: [], details: {}, ...o });
  const del = (type, format, dims, qty = 1, note = '') => ({ type, format, dims, qty, note });

  // Validés le mois dernier et ce mois-ci (pour le rapport mensuel)
  brief({ name: 'Carte de vœux 2027', client: 'avotra', by: 'fanja', to: ['lalaina'], created: 40, deadline: -30,
    data: D({ types: ['print', 'digital'], objectifs: ['Image de marque'], cibles: ['Clients existants'], message: 'Merci pour votre confiance', ton: ['Chaleureux', 'Premium'], deliverables: [del('print', 'Carte de vœux', '210×100 mm'), del('digital', 'Post carré', '1080×1080 px')], details: { print: { impression: 'Quadri (CMJN)', finition: ['Dorure'] }, digital: { supports: ['Facebook', 'LinkedIn'] } } }),
    steps: [['send', 39], ['start', 38], ['jpeg', 36, { img: 'noel' }], ['deliver', 35], ['validate', 33]] });
  brief({ name: 'Recrutement serveurs', client: 'ambohi', by: 'hanta', to: ['rivo'], created: 35, deadline: -27,
    data: D({ types: ['digital'], objectifs: ['Recrutement'], cibles: ['Jeunes 15-25 ans', 'Étudiants'], message: 'Rejoignez l’équipe Ambohi', ton: ['Jeune', 'Chaleureux'], canaux: ['Facebook'], deliverables: [del('digital', 'Post carré', '1080×1080 px'), del('digital', 'Story / Reel', '1080×1920 px')], details: { digital: { supports: ['Facebook', 'Instagram'] } } }),
    steps: [['send', 34], ['start', 33], ['jpeg', 31, { img: 'recrut' }], ['deliver', 30], ['retouche', 29, { text: 'Mettre l’adresse e-mail en plus gros' }], ['jpeg', 28, { img: 'recrut' }], ['deliver', 28], ['validate', 26]] });
  brief({ name: 'Packshots Vanille Bourbon', client: 'vanille', by: 'fanja', to: ['rivo'], created: 24, deadline: -12,
    data: D({ types: ['photo', 'digital'], objectifs: ['Ventes en ligne'], cibles: ['Professionnels (B2B)'], message: 'L’or noir de la Sava', ton: ['Premium', 'Local / authentique'], langues: ['Bilingue FR / EN'], deliverables: [del('photo', 'Packshot produit', 'fond blanc', 6), del('digital', 'Post carré', '1080×1080 px', 2)], details: { photo: { nature: 'Shooting produit', nombre: '6' }, digital: { supports: ['LinkedIn', 'Site web'] } } }),
    steps: [['send', 23], ['start', 22], ['jpeg', 15, { img: 'vanille' }], ['deliver', 14], ['validate', 13]] });
  brief({ name: 'Week-end évasion', client: 'lavaka', by: 'hanta', to: ['lalaina', 'andry'], created: 20, deadline: -8,
    data: D({ types: ['digital', 'video'], objectifs: ['Promotion / soldes'], cibles: ['Actifs 25-45 ans', 'Diaspora'], message: 'Un week-end pour souffler, -20 %', ton: ['Premium', 'Émotionnel'], canaux: ['Facebook', 'Instagram'], deliverables: [del('digital', 'Post portrait', '1080×1350 px', 3), del('video', 'Reel / TikTok', '9:16 · 1080×1920')], details: { digital: { supports: ['Facebook', 'Instagram'] }, video: { livrable: 'Montage à partir de rushs fournis', duree: '30 s', soustitres: 'Oui' } } }),
    steps: [['send', 19], ['start', 18], ['oral', 18], ['oral_ack', 18], ['jpeg', 11, { img: 'hotel' }], ['deliver', 10], ['validate', 9]] });

  // En cours, à valider, envoyés
  const galette = brief({ name: 'Galette des rois 2027', client: 'soa', by: 'hanta', to: ['rivo'], created: 6, deadline: 4, prio: 'urgente',
    data: D({ types: ['print', 'digital'], template_name: 'Campagne promo 360°', objectifs: ['Promotion / soldes', 'Trafic en magasin'], objectif: 'Pousser la précommande en boutique avant l’Épiphanie', cibles: ['Familles'], cible: 'Quartier Analakely, 30-60 ans', message: 'La galette Soa, la fève de la fête', ton: ['Festif', 'Chaleureux'], canaux: ['Facebook', 'Instagram', 'Point de vente'], cta: 'Commandez maintenant', mentions: 'Offre valable du 2 au 12 janvier 2027', checklist: ['Prix et conditions', 'Dates de validité', 'Logo à jour'],
      deliverables: [del('print', 'Affiche A3', '297×420 mm'), del('print', 'Flyer A5', '148×210 mm'), del('digital', 'Post carré', '1080×1080 px', 3), del('digital', 'Story / Reel', '1080×1920 px', 2)], details: { print: { impression: 'Quadri (CMJN)', fondPerdu: 'Oui, 3 mm' }, digital: { supports: ['Facebook', 'Instagram'], declinaisons: '3' } } }),
    steps: [['send', 5], ['start', 4], ['say', 4, { who: 'rivo', text: 'Bien reçu ! On garde la fève dorée de l’an dernier ?', h: 11 }], ['say', 4, { who: 'hanta', text: 'Oui, et le nouveau logo Soa est dans SOURCE 👍', h: 11, m: 40 }], ['jpeg', 1, { img: 'galette' }]] });
  brief({ name: 'Super promos de décembre', client: 'tsena', by: 'fanja', to: ['lalaina'], created: 8, deadline: 1,
    data: D({ types: ['print', 'digital', 'radio'], template_name: 'Campagne promo 360°', objectifs: ['Promotion / soldes'], cibles: ['Grand public', 'Familles'], message: 'Du 1er au 15 décembre, tout est moins cher', ton: ['Dynamique', 'Festif'], canaux: ['Affichage urbain', 'Radio', 'Facebook'], langues: ['Malagasy', 'Français'], cta: 'Rendez-vous en magasin',
      deliverables: [del('print', 'Affiche 40×60', '400×600 mm', 2), del('digital', 'Post carré', '1080×1080 px', 4), del('radio', 'Spot 30 s', 'audio')], details: { print: { impression: 'Quadri (CMJN)' }, digital: { supports: ['Facebook', 'WhatsApp'] }, radio: { duree: '30 s', voix: 'Duo' } } }),
    steps: [['send', 7], ['start', 7], ['jpeg', 2, { img: 'tsena' }], ['deliver', 0]] });
  brief({ name: 'Lancement Café Ambohi Gold', client: 'ambohi', by: 'hanta', to: ['andry'], created: 3, deadline: 9,
    data: D({ types: ['video', 'motion'], objectifs: ['Lancement produit', 'Notoriété'], cibles: ['Actifs 25-45 ans'], message: 'Le goût des hautes terres', ton: ['Premium', 'Émotionnel'], canaux: ['Facebook', 'Instagram', 'TikTok'], deliverables: [del('video', 'Reel / TikTok', '9:16 · 1080×1920'), del('motion', 'Logo animé', '16:9')], details: { video: { livrable: 'Script + storyboard', duree: '30 s' }, motion: { duree: '6 s', style: ['Typographique'] } } }),
    steps: [['send', 2], ['start', 1], ['oral', 0]] });
  brief({ name: 'Rapport annuel 2026', client: 'avotra', by: 'fanja', to: ['rivo', 'lalaina'], created: 2, deadline: 14,
    data: D({ types: ['print'], objectifs: ['Image de marque', 'Information / sensibilisation'], cibles: ['Professionnels (B2B)', 'Décideurs / dirigeants'], message: 'Une année aux côtés des familles', ton: ['Institutionnel', 'Rassurant'], deliverables: [del('print', 'Brochure / catalogue', 'A4, 24 pages')], details: { print: { impression: 'Quadri (CMJN)', finition: ['Pelliculage mat'], fichier: 'PDF HD imprimeur' } } }),
    steps: [['send', 1]] });
  brief({ name: 'Spot radio fin d’année', client: 'tsena', by: 'fanja', to: ['andry'], created: 0, deadline: 6,
    data: D({ types: ['radio'], template_name: 'Spot radio 30 s', objectifs: ['Trafic en magasin'], cibles: ['Grand public'], message: 'Les fêtes moins chères chez Tsena', ton: ['Festif', 'Humoristique'], canaux: ['Radio'], langues: ['Malagasy'], deliverables: [del('radio', 'Spot 30 s', 'audio')], details: { radio: { duree: '30 s', voix: 'Dialogue / saynète', stations: 'RNA, radios locales' } } }),
    steps: [['send', 0]] });
  brief({ name: 'Brochure séminaires', client: 'lavaka', by: 'hanta', to: [], created: 0, deadline: 20,
    data: D({ types: ['print'], objectifs: ['Génération de contacts'], message: 'Vos séminaires au calme', deliverables: [del('print', 'Dépliant 3 volets', 'A4 plié en 3')] }) });

  // Temps passés : 30 derniers jours ouvrés
  const acts = { crea: ['Création graphique', 'Déclinaisons', 'Retouches', 'Exécution / prépresse', 'Recherche / inspiration'], andry: ['Montage vidéo', 'Motion design', 'Rédaction / script'], commercial: ['Brief / réunion client', 'Gestion de projet', 'Prospection', 'Administratif'] };
  const allBriefs = all('SELECT b.id, b.created_at, b.validated_at, b.created_by, (SELECT group_concat(user_id) FROM brief_assignees a WHERE a.brief_id = b.id) AS who FROM briefs b');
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

  // Un modèle d'équipe
  run('INSERT INTO templates (id, name, description, data, created_by, shared) VALUES (?,?,?,?,?,1)', uid(), 'Promo mensuelle Tsena', 'Affiches 40×60, posts et spot radio, en malgache',
    JSON.stringify(D({ types: ['print', 'digital', 'radio'], objectifs: ['Promotion / soldes'], langues: ['Malagasy'], ton: ['Dynamique'], canaux: ['Affichage urbain', 'Radio', 'Facebook'], deliverables: [del('print', 'Affiche 40×60', '400×600 mm', 2), del('digital', 'Post carré', '1080×1080 px', 4), del('radio', 'Spot 30 s', 'audio')], details: { print: { impression: 'Quadri (CMJN)' }, radio: { duree: '30 s' } } })), U.fanja);

  setSetting('agency', 'Facto');
  setSetting('last_daily_report', localDay(now)); // pas de rafale de notifications au démarrage de la démo
  console.log('\n  Démo FACTORAMA créée. Comptes (mot de passe : demo1234) :');
  for (const [k, , role] of users) console.log(`   - ${k}@facto.demo  (${role})`);
}

await import('./start.js');
