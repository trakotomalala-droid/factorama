// Référentiels de FACTORAMA. Pour ajouter un type de demande, un format ou un modèle,
// c'est ici que ça se passe : le formulaire, la fiche brief et les rapports s'adaptent seuls.
// (Fichier partagé avec le serveur : pas d'API du navigateur ici.)

/* ---------- Bibliothèque de formats (dimensions prêtes à l'emploi) ---------- */
export const FORMATS = {
  digital: [
    ['Post carré', '1080×1080 px'], ['Post portrait', '1080×1350 px'], ['Story / Reel', '1080×1920 px'],
    ['Carrousel (par slide)', '1080×1350 px'], ['Couverture Facebook', '1640×624 px'], ['Bannière LinkedIn', '1584×396 px'],
    ['Post LinkedIn', '1200×1200 px'], ['Miniature YouTube', '1280×720 px'], ['Lien partagé', '1200×628 px'],
    ['Pavé display', '300×250 px'], ['Bannière leaderboard', '728×90 px'], ['Skyscraper', '160×600 px'],
    ['Bannière mobile', '320×50 px'], ['Grand angle', '300×600 px'], ['Slider site web', '1920×800 px'],
    ['Visuel WhatsApp', '1080×1080 px'], ['Écran TV / dynamique', '1920×1080 px'],
  ],
  print: [
    ['Flyer A6', '105×148 mm'], ['Flyer A5', '148×210 mm'], ['Affiche A4', '210×297 mm'], ['Affiche A3', '297×420 mm'],
    ['Affiche A2', '420×594 mm'], ['Affiche A1', '594×841 mm'], ['Affiche 40×60', '400×600 mm'], ['Affiche 120×176 (abribus)', '1200×1760 mm'],
    ['Panneau 4×3 m', '4000×3000 mm'], ['Kakemono / roll-up', '850×2000 mm'], ['Carte de visite', '85×55 mm'],
    ['Dépliant 3 volets', 'A4 plié en 3'], ['Brochure / catalogue', 'A4 ou A5, nb de pages à préciser'], ['Bâche', 'dimensions à préciser'],
    ['Encart presse', 'dimensions du journal'], ['Stop-rayon / PLV', 'dimensions à préciser'], ['Carte de vœux', '210×100 mm'],
  ],
  video: [
    ['Spot 6 s (bumper)', '16:9'], ['Spot 15 s', '16:9'], ['Spot 30 s', '16:9'], ['Spot 60 s', '16:9'],
    ['Reel / TikTok', '9:16 · 1080×1920'], ['Vidéo carrée', '1:1 · 1080×1080'], ['Vidéo portrait', '4:5 · 1080×1350'], ['Film institutionnel', '16:9 · 2 à 5 min'],
  ],
  motion: [
    ['Motion post', '1080×1080'], ['Motion story', '1080×1920'], ['Logo animé', '16:9'], ['GIF animé', 'dimensions à préciser'], ['Habillage écran', '1920×1080'],
  ],
  radio: [['Spot 15 s', 'audio'], ['Spot 20 s', 'audio'], ['Spot 30 s', 'audio'], ['Spot 45 s', 'audio'], ['Jingle', 'audio'], ['Annonce magasin', 'audio']],
  identite: [['Logo', 'vectoriel'], ['Charte graphique', 'PDF'], ['Papeterie', 'carte, en-tête, enveloppe'], ['Signature e-mail', '600 px'], ['Avatar réseaux', '400×400 px']],
  packaging: [['Étiquette', 'dimensions à préciser'], ['Boîte / étui', 'gabarit fournisseur'], ['Sac / sachet', 'gabarit fournisseur'], ['Sticker', 'dimensions à préciser']],
  photo: [['Packshot produit', 'fond blanc'], ['Photo d’ambiance', 'paysage et portrait'], ['Portrait équipe', 'portrait'], ['Retouche photo', 'selon fichiers fournis']],
  redaction: [['Accroche / slogan', 'texte'], ['Texte de post', 'texte'], ['Article / communiqué', 'texte'], ['Script vidéo', 'texte'], ['Script radio', 'texte']],
  web: [['Newsletter', '600 px de large'], ['Landing page', 'desktop + mobile'], ['Maquette site', 'desktop + mobile'], ['Bannière site', '1920×600 px']],
  evenementiel: [['Stand', 'plan à fournir'], ['Arche / totem', 'dimensions à préciser'], ['Badge / invitation', 'A6'], ['Écran de scène', '16:9'], ['Goodies', 'à préciser']],
};

/* ---------- Types de demande ---------- */
export const TYPES = {
  digital: {
    label: 'Visuel digital', short: 'Digital', icon: 'phone', hint: 'Réseaux sociaux, web, bannières',
    fields: [
      { key: 'supports', label: 'Supports', kind: 'chips', required: true, options: ['Facebook', 'Instagram', 'LinkedIn', 'TikTok', 'YouTube', 'WhatsApp', 'Site web', 'Display / bannières', 'Écran dynamique'] },
      { key: 'declinaisons', label: 'Nombre de déclinaisons', kind: 'number', placeholder: 'Ex. 3' },
      { key: 'animation', label: 'Version animée ?', kind: 'select', options: ['Non', 'Oui, légère (GIF)', 'Oui, motion complet'] },
      { key: 'textes', label: 'Textes fournis', kind: 'select', options: ['Oui, définitifs', 'Oui, à adapter', 'Non, à rédiger'] },
    ],
  },
  print: {
    label: 'Visuel print', short: 'Print', icon: 'print', hint: 'Affiches, flyers, kakemonos, presse',
    fields: [
      { key: 'impression', label: 'Impression', kind: 'select', required: true, options: ['Quadri (CMJN)', 'Pantone / tons directs', 'Noir et blanc', 'À définir'] },
      { key: 'fondPerdu', label: 'Fond perdu', kind: 'select', options: ['Oui, 3 mm', 'Oui, 5 mm', 'Non', 'Selon l’imprimeur'] },
      { key: 'recto', label: 'Recto / verso', kind: 'select', options: ['Recto', 'Recto-verso'] },
      { key: 'finition', label: 'Finitions', kind: 'chips', options: ['Pelliculage mat', 'Pelliculage brillant', 'Vernis sélectif', 'Dorure', 'Découpe', 'Aucune'] },
      { key: 'fichier', label: 'Fichier attendu', kind: 'select', options: ['PDF HD imprimeur', 'PDF + fichiers ouverts', 'JPEG HD'] },
    ],
  },
  video: {
    label: 'Vidéo / script vidéo', short: 'Vidéo', icon: 'video', hint: 'Spot TV, réseaux, YouTube',
    fields: [
      { key: 'livrable', label: 'Ce qu’on attend', kind: 'select', required: true, options: ['Script seulement', 'Script + storyboard', 'Montage à partir de rushs fournis', 'Production complète'] },
      { key: 'duree', label: 'Durée', kind: 'select', required: true, options: ['6 s', '10 s', '15 s', '20 s', '30 s', '45 s', '60 s', '90 s et plus'] },
      { key: 'diffusion', label: 'Diffusion', kind: 'chips', options: ['TV', 'Facebook', 'Instagram', 'TikTok', 'YouTube', 'Cinéma', 'Écran en magasin', 'Événement'] },
      { key: 'voix', label: 'Voix off', kind: 'select', options: ['Oui, féminine', 'Oui, masculine', 'Oui, duo', 'Non'] },
      { key: 'soustitres', label: 'Sous-titres', kind: 'select', options: ['Oui', 'Non', 'Oui, plusieurs langues'] },
      { key: 'musique', label: 'Musique', kind: 'text', placeholder: 'Ambiance, référence, libre de droits…' },
    ],
  },
  motion: {
    label: 'Motion design', short: 'Motion', icon: 'spark', hint: 'Animation, logo animé, GIF',
    fields: [
      { key: 'duree', label: 'Durée', kind: 'select', required: true, options: ['3 s', '6 s', '10 s', '15 s', '30 s', 'Plus de 30 s'] },
      { key: 'style', label: 'Style', kind: 'chips', options: ['Typographique', 'Illustration', '2D', '3D', 'Photo animée', 'Infographie'] },
      { key: 'son', label: 'Son', kind: 'select', options: ['Musique', 'Voix off', 'Sound design', 'Sans son'] },
    ],
  },
  radio: {
    label: 'Script radio', short: 'Radio', icon: 'mic', hint: 'Spot audio, jingle, annonce',
    fields: [
      { key: 'duree', label: 'Durée', kind: 'select', required: true, options: ['10 s', '15 s', '20 s', '30 s', '45 s', '60 s'] },
      { key: 'voix', label: 'Voix', kind: 'select', options: ['Voix féminine', 'Voix masculine', 'Duo', 'Dialogue / saynète', 'Pas de préférence'] },
      { key: 'musique', label: 'Musique', kind: 'text', placeholder: 'Ambiance souhaitée' },
      { key: 'stations', label: 'Stations', kind: 'text', placeholder: 'Ex. RNA, Viva, radios locales…' },
      { key: 'mentions', label: 'Mentions légales à lire', kind: 'textarea', placeholder: 'Ex. offre valable jusqu’au…' },
    ],
  },
  identite: {
    label: 'Identité visuelle', short: 'Identité', icon: 'palette', hint: 'Logo, charte, papeterie',
    fields: [
      { key: 'nature', label: 'Nature', kind: 'select', required: true, options: ['Création de logo', 'Refonte de logo', 'Charte graphique complète', 'Déclinaison papeterie'] },
      { key: 'pistes', label: 'Nombre de pistes', kind: 'select', options: ['1', '2', '3', '4 et plus'] },
      { key: 'valeurs', label: 'Valeurs à exprimer', kind: 'text', placeholder: 'Ex. confiance, proximité, modernité' },
    ],
  },
  packaging: {
    label: 'Packaging / étiquette', short: 'Packaging', icon: 'box', hint: 'Étiquettes, boîtes, sacs',
    fields: [
      { key: 'gabarit', label: 'Gabarit fournisseur', kind: 'select', required: true, options: ['Fourni', 'À demander', 'À créer'] },
      { key: 'mentions', label: 'Mentions obligatoires', kind: 'textarea', placeholder: 'Composition, poids, code-barres, logos…' },
      { key: 'refs', label: 'Nombre de références', kind: 'number', placeholder: 'Ex. 4 parfums' },
    ],
  },
  photo: {
    label: 'Photo / retouche', short: 'Photo', icon: 'camera', hint: 'Shooting, packshot, retouche',
    fields: [
      { key: 'nature', label: 'Nature', kind: 'select', required: true, options: ['Shooting produit', 'Shooting ambiance', 'Portraits', 'Retouche seulement', 'Banque d’images'] },
      { key: 'lieu', label: 'Lieu', kind: 'text', placeholder: 'Studio Facto, chez le client…' },
      { key: 'nombre', label: 'Nombre de photos', kind: 'number', placeholder: 'Ex. 12' },
    ],
  },
  redaction: {
    label: 'Rédaction / concept', short: 'Rédaction', icon: 'pen', hint: 'Accroches, textes, concept créatif',
    fields: [
      { key: 'nature', label: 'Nature', kind: 'chips', required: true, options: ['Accroche / slogan', 'Concept de campagne', 'Textes de posts', 'Article', 'Communiqué', 'Naming'] },
      { key: 'longueur', label: 'Longueur', kind: 'text', placeholder: 'Ex. 3 accroches, 150 mots' },
    ],
  },
  web: {
    label: 'Web / newsletter', short: 'Web', icon: 'globe', hint: 'Newsletter, landing page, site',
    fields: [
      { key: 'nature', label: 'Nature', kind: 'select', required: true, options: ['Newsletter', 'Landing page', 'Maquette de site', 'Bannières site', 'Mise à jour de site'] },
      { key: 'outil', label: 'Outil / plateforme', kind: 'text', placeholder: 'Ex. Mailchimp, WordPress…' },
      { key: 'responsive', label: 'Versions', kind: 'chips', options: ['Ordinateur', 'Mobile', 'Tablette'] },
    ],
  },
  evenementiel: {
    label: 'Événementiel / PLV', short: 'Événement', icon: 'flag', hint: 'Stand, salon, PLV, goodies',
    fields: [
      { key: 'evenement', label: 'Événement', kind: 'text', required: true, placeholder: 'Nom, lieu, date' },
      { key: 'elements', label: 'Éléments', kind: 'chips', options: ['Stand', 'Kakemonos', 'Arche', 'Totem', 'Invitations', 'Badges', 'Écran de scène', 'Goodies', 'Tenues'] },
      { key: 'plan', label: 'Plan / cotes', kind: 'select', options: ['Fourni', 'À demander', 'Pas nécessaire'] },
    ],
  },
};

/* ---------- Préréglages ---------- */
export const OBJECTIFS = ['Notoriété', 'Lancement produit', 'Promotion / soldes', 'Trafic en magasin', 'Ventes en ligne', 'Recrutement',
  'Événement', 'Image de marque', 'Information / sensibilisation', 'Fidélisation', 'Engagement réseaux', 'Génération de contacts'];
export const CIBLES = ['Grand public', 'Familles', 'Jeunes 15-25 ans', 'Actifs 25-45 ans', 'Seniors', 'Femmes', 'Hommes', 'Étudiants',
  'Professionnels (B2B)', 'Décideurs / dirigeants', 'Clients existants', 'Zone urbaine', 'Zone rurale', 'Diaspora'];
export const TONS = ['Institutionnel', 'Chaleureux', 'Dynamique', 'Humoristique', 'Premium', 'Jeune', 'Émotionnel', 'Pédagogique',
  'Engagé', 'Festif', 'Rassurant', 'Minimaliste', 'Audacieux', 'Local / authentique'];
export const CANAUX = ['Facebook', 'Instagram', 'LinkedIn', 'TikTok', 'YouTube', 'WhatsApp', 'Site web', 'E-mailing', 'Affichage urbain',
  'Presse', 'Radio', 'TV', 'Point de vente', 'Événement', 'SMS'];
export const LANGUES = ['Français', 'Malagasy', 'Anglais', 'Bilingue FR / MG', 'Bilingue FR / EN'];
export const CTAS = ['Appelez-nous', 'Rendez-vous en magasin', 'Commandez maintenant', 'Découvrez l’offre', 'Inscrivez-vous', 'En savoir plus',
  'Contactez-nous sur WhatsApp', 'Suivez-nous'];
export const CHECKLIST = ['Logo à jour', 'Mentions légales', 'Coordonnées / adresse', 'Prix et conditions', 'Dates de validité',
  'QR code', 'Réseaux sociaux du client', 'Photos produits fournies', 'Textes validés par le client'];

/* ---------- Modèles de brief prêts à l'emploi ---------- */
const del = (type, label, qty = 1, note = '') => {
  const f = FORMATS[type].find((x) => x[0] === label);
  return { type, format: label, dims: f ? f[1] : '', qty, note };
};
export const BUILTIN_TEMPLATES = [
  { id: 'tpl-social', name: 'Pack réseaux sociaux', description: 'Post, story et carrousel pour Facebook et Instagram',
    data: { types: ['digital'], details: { digital: { supports: ['Facebook', 'Instagram'], textes: 'Oui, à adapter' } }, objectifs: ['Engagement réseaux'], canaux: ['Facebook', 'Instagram'], ton: ['Dynamique'],
      deliverables: [del('digital', 'Post carré', 2), del('digital', 'Story / Reel', 2), del('digital', 'Carrousel (par slide)', 5)] } },
  { id: 'tpl-promo', name: 'Campagne promo 360°', description: 'Affiche, flyer, posts, bannière et spot radio pour une promotion',
    data: { types: ['print', 'digital', 'radio'], details: { print: { impression: 'Quadri (CMJN)', fondPerdu: 'Oui, 3 mm' }, digital: { supports: ['Facebook', 'Instagram', 'WhatsApp'] }, radio: { duree: '30 s', voix: 'Voix féminine' } },
      objectifs: ['Promotion / soldes', 'Trafic en magasin'], canaux: ['Facebook', 'Instagram', 'Affichage urbain', 'Radio', 'Point de vente'], ton: ['Dynamique', 'Festif'],
      checklist: ['Prix et conditions', 'Dates de validité', 'Mentions légales', 'Coordonnées / adresse'],
      deliverables: [del('print', 'Affiche A3'), del('print', 'Flyer A5'), del('digital', 'Post carré', 3), del('digital', 'Story / Reel', 2), del('radio', 'Spot 30 s')] } },
  { id: 'tpl-event', name: 'Événement / salon', description: 'Invitation, kakemono, posts d’annonce et écran de scène',
    data: { types: ['evenementiel', 'print', 'digital'], details: { evenementiel: { elements: ['Kakemonos', 'Invitations', 'Écran de scène'] }, print: { impression: 'Quadri (CMJN)' }, digital: { supports: ['Facebook', 'Instagram', 'LinkedIn'] } },
      objectifs: ['Événement', 'Notoriété'], canaux: ['Facebook', 'LinkedIn', 'Événement'], ton: ['Festif', 'Premium'],
      deliverables: [del('print', 'Kakemono / roll-up', 2), del('evenementiel', 'Badge / invitation'), del('digital', 'Post carré', 2), del('evenementiel', 'Écran de scène')] } },
  { id: 'tpl-spot-radio', name: 'Spot radio 30 s', description: 'Script radio prêt à enregistrer',
    data: { types: ['radio'], details: { radio: { duree: '30 s', voix: 'Pas de préférence' } }, objectifs: ['Trafic en magasin'], canaux: ['Radio'], langues: ['Malagasy'],
      deliverables: [del('radio', 'Spot 30 s')] } },
  { id: 'tpl-video-social', name: 'Vidéo réseaux sociaux', description: 'Script et montage d’un reel de 15 à 30 s',
    data: { types: ['video'], details: { video: { livrable: 'Script + storyboard', duree: '30 s', diffusion: ['Facebook', 'Instagram', 'TikTok'], soustitres: 'Oui' } }, objectifs: ['Notoriété', 'Engagement réseaux'], canaux: ['Facebook', 'Instagram', 'TikTok'], ton: ['Dynamique', 'Jeune'],
      deliverables: [del('video', 'Reel / TikTok'), del('video', 'Vidéo carrée')] } },
  { id: 'tpl-spot-tv', name: 'Spot TV', description: 'Script, storyboard et déclinaisons 30 s et 15 s',
    data: { types: ['video'], details: { video: { livrable: 'Production complète', duree: '30 s', diffusion: ['TV', 'YouTube'], voix: 'Oui, masculine' } }, objectifs: ['Notoriété', 'Lancement produit'], canaux: ['TV', 'YouTube'],
      deliverables: [del('video', 'Spot 30 s'), del('video', 'Spot 15 s')] } },
  { id: 'tpl-logo', name: 'Logo et identité', description: 'Création de logo avec 3 pistes et mini-charte',
    data: { types: ['identite'], details: { identite: { nature: 'Création de logo', pistes: '3' } }, objectifs: ['Image de marque'], ton: ['Minimaliste'],
      deliverables: [del('identite', 'Logo'), del('identite', 'Charte graphique'), del('identite', 'Avatar réseaux')] } },
  { id: 'tpl-newsletter', name: 'Newsletter', description: 'E-mail d’information ou de promotion',
    data: { types: ['web'], details: { web: { nature: 'Newsletter', responsive: ['Ordinateur', 'Mobile'] } }, objectifs: ['Fidélisation'], canaux: ['E-mailing'],
      deliverables: [del('web', 'Newsletter')] } },
  { id: 'tpl-recrutement', name: 'Annonce de recrutement', description: 'Post LinkedIn et Facebook pour une offre d’emploi',
    data: { types: ['digital'], details: { digital: { supports: ['LinkedIn', 'Facebook'], textes: 'Oui, définitifs' } }, objectifs: ['Recrutement'], cibles: ['Actifs 25-45 ans', 'Étudiants'], canaux: ['LinkedIn', 'Facebook'], ton: ['Institutionnel', 'Chaleureux'],
      deliverables: [del('digital', 'Post LinkedIn'), del('digital', 'Post carré')] } },
  { id: 'tpl-packaging', name: 'Étiquette produit', description: 'Étiquette avec mentions obligatoires, plusieurs références',
    data: { types: ['packaging'], details: { packaging: { gabarit: 'À demander' } }, objectifs: ['Lancement produit'], checklist: ['Logo à jour', 'Mentions légales'],
      deliverables: [del('packaging', 'Étiquette')] } },
  { id: 'tpl-voeux', name: 'Carte de vœux', description: 'Carte imprimée et version e-mail / réseaux',
    data: { types: ['print', 'digital'], details: { print: { impression: 'Quadri (CMJN)', finition: ['Dorure'] }, digital: { supports: ['Facebook', 'LinkedIn', 'WhatsApp'] } }, objectifs: ['Image de marque', 'Fidélisation'], ton: ['Chaleureux', 'Premium'],
      deliverables: [del('print', 'Carte de vœux'), del('digital', 'Post carré'), del('web', 'Newsletter')] } },
  { id: 'tpl-display', name: 'Kit bannières display', description: 'Les 5 formats publicitaires web standards',
    data: { types: ['digital'], details: { digital: { supports: ['Display / bannières'], animation: 'Oui, légère (GIF)' } }, objectifs: ['Trafic en magasin', 'Ventes en ligne'], canaux: ['Site web'],
      deliverables: ['Pavé display', 'Bannière leaderboard', 'Skyscraper', 'Bannière mobile', 'Grand angle'].map((f) => del('digital', f)) } },
];

/* ---------- Statuts, dossiers, rôles ---------- */
export const STATUS = {
  brouillon: { com: 'Brouillon', crea: 'Brouillon', tone: 'neutral' },
  envoye: { com: 'Envoyé', crea: 'À démarrer', tone: 'info' },
  en_cours: { com: 'En cours', crea: 'En cours', tone: 'accent' },
  relecture: { com: 'À valider', crea: 'En relecture', tone: 'warn' },
  livre: { com: 'Validé', crea: 'Livré', tone: 'good' },
  termine: { com: 'Terminé', crea: 'Terminé', tone: 'done' },
};
export const STATUS_ORDER = ['brouillon', 'envoye', 'en_cours', 'relecture', 'livre', 'termine'];

/* ---------- Sortes de brief (choisies au tout début) ---------- */
export const BRIEF_KINDS = {
  speed: { label: 'Speed brief', icon: 'bolt', hint: 'Une seule page, 2 minutes. Retouche, petit visuel, déclinaison.', short: 'Speed' },
  tactique: { label: 'Brief tactique', icon: 'target', hint: 'Une opération ponctuelle : promo, événement, lancement produit.', short: 'Tactique' },
  strategique: { label: 'Brief stratégique', icon: 'compass', hint: 'Marque ou repositionnement : enjeu, insight, promesse, indicateurs.', short: 'Stratégique' },
  campagne: { label: 'Campagne', icon: 'layers', hint: 'Plusieurs supports d’un coup : TV, radio, KV, digital, event, goodies…', short: 'Campagne' },
  sur_mesure: { label: 'Brief sur mesure', icon: 'sliders', hint: 'Vous choisissez les rubriques. Idéal pour créer votre propre modèle.', short: 'Sur mesure' },
};

/** Lieux proposés pour le brief oral (obligatoire). */
export const ORAL_PLACES = ['Bureau des créas', 'Salle de réunion', 'Terrasse', 'Visio / téléphone'];

/** Speed brief : la nature des petites demandes (plusieurs choix possibles), rangées par famille. */
export const SPEED_GROUPS = [
  ['Image', ['Retouche image', 'Détourage', 'Changement de prix / promo', 'Changement de date / texte sur visuel', 'Mockup / présentation client']],
  ['Formats', ['Déclinaison de format', 'Redimensionnement', 'Adaptation réseaux sociaux', 'Export pour impression (BAT, PDF HD)', 'Export web (JPEG, PNG, WebP)']],
  ['Petites créations', ['Petit visuel', 'Post réseaux sociaux', 'Story / Reel', 'Bannière web', 'Flyer / affichette', 'Carte de visite', 'Signature e-mail', 'Invitation / carte de vœux']],
  ['Texte', ['Correction de texte', 'Traduction (FR / MG / EN)', 'Accroche rapide', 'Légende de post']],
  ['Vidéo et son', ['Montage rapide', 'Sous-titrage vidéo', 'Animation simple (GIF)', 'Ajout de logo / musique', 'Coupe d’un spot (version courte)']],
  ['Fichiers', ['Mise à jour d’un fichier', 'Mise à jour du logo ou de la charte', 'Récupérer / ranger des sources']],
];
export const SPEED_NATURES = [...SPEED_GROUPS.flatMap(([, o]) => o), 'Autre'];
/** Anciennes fiches : une seule nature (texte) ; désormais une liste. */
export const speedNatures = (speed) => (Array.isArray(speed?.nature) ? speed.nature : speed?.nature ? [speed.nature] : []);
/** La nature, lisible : « Retouche image, Story / Reel » (avec la précision de « Autre »). */
export const speedLabel = (speed) => speedNatures(speed).map((n) => (n === 'Autre' && speed?.autre?.trim() ? speed.autre.trim() : n)).join(', ');

/** Brief stratégique : les questions de fond. */
export const STRATEGY_FIELDS = [
  { key: 'enjeu', label: 'Problématique / enjeu', required: true, placeholder: 'Ex. la marque est perçue comme chère par les jeunes actifs' },
  { key: 'insight', label: 'Insight consommateur', placeholder: 'Ce que vit ou pense la cible, en une phrase' },
  { key: 'positionnement', label: 'Positionnement', placeholder: 'Ex. le premium accessible du quotidien' },
  { key: 'promesse', label: 'Promesse / bénéfice', placeholder: 'Ce que la cible y gagne' },
  { key: 'preuves', label: 'Preuves (reason why)', placeholder: 'Pourquoi on peut le croire' },
  { key: 'kpi', label: 'Indicateurs de réussite', required: true, placeholder: 'Ex. +20 % de visites en magasin, 50 000 vues' },
  { key: 'calendrier', label: 'Calendrier de diffusion', placeholder: 'Ex. teasing 1er déc., lancement 8 déc., relance 20 déc.' },
];

/** Campagne : les pièces possibles (chacune devient une tâche avec son créa et sa date). */
export const CAMPAIGN_MEDIA = [
  { key: 'tv', label: 'Spot TV', icon: 'video', type: 'video' },
  { key: 'radio', label: 'Spot radio', icon: 'mic', type: 'radio' },
  { key: 'kv', label: 'KV (visuel clé)', icon: 'star', type: 'print' },
  { key: 'affichage', label: 'Affichage / print', icon: 'print', type: 'print' },
  { key: 'digital', label: 'Digital & réseaux', icon: 'phone', type: 'digital' },
  { key: 'video_web', label: 'Vidéo web / reels', icon: 'video', type: 'video' },
  { key: 'event', label: 'Événementiel', icon: 'flag', type: 'evenementiel' },
  { key: 'goodies', label: 'Goodies & maquettes', icon: 'box', type: 'packaging' },
  { key: 'plv', label: 'PLV / stand', icon: 'box', type: 'evenementiel' },
  { key: 'web', label: 'Site / landing', icon: 'globe', type: 'web' },
  { key: 'redaction', label: 'Textes / slogans', icon: 'pen', type: 'redaction' },
  { key: 'autre', label: 'Autre pièce', icon: 'plus', type: 'digital' },
];

/** Brief sur mesure : les rubriques que l'on peut cocher. */
export const CUSTOM_SECTIONS = [
  { key: 'types', label: 'Type de demande et livrables', hint: 'Formats, dimensions, quantités' },
  { key: 'details', label: 'Détails techniques', hint: 'Supports, impression, durée…' },
  { key: 'objectif', label: 'Objectif et cible', hint: 'Pourquoi et pour qui' },
  { key: 'message', label: 'Message, ton et canaux', hint: 'Ce qu’il faut dire et où' },
  { key: 'strategie', label: 'Stratégie', hint: 'Enjeu, insight, promesse, indicateurs' },
  { key: 'contexte', label: 'Contexte et références', hint: 'Historique, concurrents, inspirations' },
  { key: 'charte', label: 'Charte et fichiers du client', hint: 'Logo, charte, photos, textes' },
  { key: 'mentions', label: 'Mentions et points de contrôle', hint: 'Mentions légales, à éviter, checklist' },
];

/** Origine d'une tâche dans la timeline d'un projet. */
export const TASK_ORIGIN = {
  brief: { label: 'Brief', tone: 'neutral' },
  ajout: { label: 'Ajout', tone: 'info' },
  client: { label: 'Demande client', tone: 'accent' },
  retour: { label: 'Retour client', tone: 'warn' },
};

export const FOLDERS = [
  { key: 'jpeg', name: 'JPEG', hint: 'les rendus finaux livrés' },
  { key: 'montage', name: 'MONTAGE', hint: 'fichiers de travail .psd .ai .indd .prproj' },
  { key: 'source', name: 'SOURCE', hint: 'logos, photos, textes, charte, brief' },
];

export const ROLE_LABEL = { commercial: 'Commercial(e)', crea: 'Créa', admin: 'Direction', trafic: 'Responsable trafic' };
/** Libellés plus parlants dans le formulaire de compte. */
export const ROLE_CHOICES = [['crea', 'Créa'], ['commercial', 'Commercial(e)'], ['trafic', 'Responsable trafic (répartit le travail)'], ['admin', 'Direction (tous les droits)']];
/** Fonction dans la boucle d'un projet (obligatoires : Directeur, DC, commercial, trafic, un DA et le créa). */
export const DUTIES = { '': 'Aucune fonction particulière', directeur: 'Directeur / Directrice', dc: 'Directeur de création (DC)', da: 'Directeur artistique (DA)' };

/* ---------- Cartes projet (v2.0) ---------- */
/** Les 8 teintes que le commercial peut choisir pour une carte. [clé, nom, couleur 1, couleur 2] */
export const CARD_COLORS = [
  ['corail', 'Corail', '#F0625A', '#B8322B'],
  ['rose', 'Rose poudré', '#E9879E', '#B04A6C'],
  ['violet', 'Violet', '#8C6CF0', '#4B32B5'],
  ['nuit', 'Bleu nuit', '#3D5BD9', '#16226E'],
  ['turquoise', 'Turquoise', '#2BB5B0', '#127170'],
  ['sauge', 'Vert sauge', '#5DAA7C', '#2B6847'],
  ['moutarde', 'Jaune moutarde', '#E7A93A', '#A8661A'],
  ['ardoise', 'Gris ardoise', '#6B7A90', '#363F52'],
];
/** Couleur par défaut d'une carte : celle de sa catégorie (la sorte de brief). */
export const KIND_COLOR = { speed: 'turquoise', tactique: 'violet', strategique: 'nuit', campagne: 'corail', sur_mesure: 'moutarde' };
export const cardColor = (b) => CARD_COLORS.find((c) => c[0] === (b?.color || KIND_COLOR[b?.kind] || 'violet')) || CARD_COLORS[2];
/** Horaires de l'agence (modifiables dans Comptes et réglages). */
export const WORK_HOURS = { start: '08:30', lunch: '12:30', back: '13:30', end: '17:30' };
export const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const POST_KIND = {
  news: { label: 'Actu de l’agence', icon: 'spark' },
  pub: { label: 'Actu créa', icon: 'video' },
  event: { label: 'Événement', icon: 'calendar' },
  communique: { label: 'Communiqué', icon: 'megaphone' },
  poll: { label: 'Sondage', icon: 'poll' },
  bravo: { label: 'Bravo !', icon: 'medal' },
  santa: { label: 'Secret Santa', icon: 'gift' },
};
export const BADGE_IDEAS = [['🦄', 'Licorne créative'], ['🔥', 'En feu'], ['🧯', 'Pompier de l’urgence'], ['🎨', 'Œil de lynx'], ['🤝', 'Super collègue'], ['🍰', 'Roi / reine du goûter'], ['🐢', 'Zen absolu'], ['🎤', 'Pitch de légende']];

/* ---------- Présence et absences ---------- */
export const PRESENCE = {
  travail: { label: 'Au travail', tone: 'good' },
  teletravail: { label: 'En télétravail', tone: 'good' },
  reunion: { label: 'En réunion', tone: 'info' },
  pause: { label: 'En pause', tone: 'warn' },
  absent: { label: 'Absent(e)', tone: 'neutral' },
  conge: { label: 'En congé', tone: 'crit' },
  tournage: { label: 'En tournage', tone: 'info' },
  autre: { label: 'Autre', tone: 'neutral' },
};
export const LEAVE_KINDS = { conge: 'Congé', rtt: 'Récupération', maladie: 'Maladie', formation: 'Formation', deplacement: 'Déplacement', autre: 'Autre' };

/* ---------- Temps passé ---------- */
export const ACTIVITIES = ['Création graphique', 'Déclinaisons', 'Retouches', 'Montage vidéo', 'Motion design', 'Rédaction / script',
  'Exécution / prépresse', 'Tournage', 'Recherche / inspiration', 'Brief / réunion client', 'Réunion interne', 'Gestion de projet', 'Prospection', 'Administratif', 'Autre'];

/* ---------- Chat ---------- */
export const CHANNELS = [
  { id: 'general', name: 'général', hint: 'Toute l’équipe Facto' },
  { id: 'crea', name: 'studio-créa', hint: 'Entre créas' },
  { id: 'commerciaux', name: 'commerciaux', hint: 'Entre commerciaux' },
];
export const EMOJIS = {
  Fréquents: ['👍', '❤️', '😂', '🔥', '👏', '🙏', '✅', '🎉', '😍', '🤩', '😅', '🤔', '👀', '💯', '🚀', '☕'],
  Visages: ['😀', '😁', '😄', '😊', '🙂', '😉', '😎', '🥳', '😇', '🤗', '🤭', '😏', '😴', '🥱', '😬', '😮', '😱', '😤', '😢', '😭', '🤯', '🥲', '🙃', '🤫'],
  Gestes: ['👌', '✌️', '🤞', '🤝', '👊', '💪', '🙌', '👋', '🫶', '☝️', '👇', '👉'],
  Travail: ['🎨', '🖌️', '✏️', '📐', '📸', '🎬', '🎙️', '🖨️', '💻', '📁', '📅', '⏰', '📌', '💡', '🧠', '📣'],
  Fête: ['🎂', '🍰', '🍕', '🍻', '🥂', '🎁', '🎈', '⭐', '🌟', '✨', '🏆', '🥇'],
};
export const REACTIONS = ['👍', '❤️', '😂', '🔥', '🎉', '👀', '✅'];
export const BRIO_MOODS = ['succes', 'accueil', 'attente', 'notification', 'brief-oral', 'erreur', 'neutre'];
export const BRIO_LABEL = { succes: 'Bravo !', accueil: 'Coucou', attente: 'Patience', notification: 'Psst !', 'brief-oral': 'Brief oral ?', erreur: 'Oups', neutre: 'Brio' };

export const AVATAR_COLORS = ['#E9473F', '#1C1A1D', '#C2362F', '#F28C28', '#2A936A', '#5E61CF', '#0E7490', '#9D4EDD', '#D6336C', '#8A6F5A'];
