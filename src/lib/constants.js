// Référentiels de FACTORAMA. Pour ajouter un type de demande ou un format,
// c'est ici que ça se passe : le formulaire et la fiche brief s'adaptent seuls.

export const TYPES = {
  digital: {
    label: 'Visuel digital',
    short: 'Digital',
    hint: 'Réseaux sociaux, web, bannières',
    fields: [
      { key: 'supports', label: 'Supports', kind: 'chips', options: ['Instagram', 'Facebook', 'LinkedIn', 'TikTok', 'Site web', 'Bannière display'] },
      { key: 'formats', label: 'Formats', kind: 'chips', required: true, options: ['1080×1080 (carré)', '1080×1350 (portrait)', '1080×1920 (story)', '1200×628 (lien)', '300×250 (pavé)', '728×90 (bannière)'] },
      { key: 'declinaisons', label: 'Nombre de déclinaisons', kind: 'number', placeholder: 'Ex. 3' },
      { key: 'autre', label: 'Autre format (préciser)', kind: 'text', placeholder: 'Ex. 1584×396 couverture LinkedIn' },
    ],
  },
  print: {
    label: 'Visuel print',
    short: 'Print',
    hint: 'Affiches, flyers, kakemonos',
    fields: [
      { key: 'format', label: 'Format', kind: 'select', required: true, options: ['Flyer A5', 'Affiche A4', 'Affiche A3', 'Affiche 40×60', 'Affiche 4×3 m', 'Kakemono 85×200', 'Carte de visite', 'Autre (préciser)'] },
      { key: 'fondPerdu', label: 'Fond perdu', kind: 'select', options: ['Oui', 'Non', 'Je ne sais pas'] },
      { key: 'quantite', label: 'Nombre de visuels', kind: 'number', placeholder: 'Ex. 2' },
      { key: 'autre', label: 'Précisions de format', kind: 'text', placeholder: 'Dimensions exactes, recto-verso…' },
    ],
  },
  video: {
    label: 'Script vidéo',
    short: 'Vidéo',
    hint: 'Spot TV, réseaux, YouTube',
    fields: [
      { key: 'duree', label: 'Durée', kind: 'select', required: true, options: ['6 s', '15 s', '30 s', '45 s', '60 s', '90 s et plus'] },
      { key: 'diffusion', label: 'Diffusion', kind: 'chips', options: ['TV', 'Réseaux sociaux', 'YouTube', 'Cinéma', 'Écran en magasin'] },
      { key: 'voix', label: 'Voix off', kind: 'select', options: ['Oui', 'Non'] },
      { key: 'soustitres', label: 'Sous-titres', kind: 'select', options: ['Oui', 'Non'] },
    ],
  },
  radio: {
    label: 'Script radio',
    short: 'Radio',
    hint: 'Spot audio, jingle',
    fields: [
      { key: 'duree', label: 'Durée', kind: 'select', required: true, options: ['15 s', '20 s', '30 s', '45 s'] },
      { key: 'voix', label: 'Voix', kind: 'select', options: ['Voix féminine', 'Voix masculine', 'Duo', 'Pas de préférence'] },
      { key: 'musique', label: 'Musique', kind: 'text', placeholder: 'Ambiance souhaitée' },
      { key: 'mentions', label: 'Mentions légales', kind: 'textarea', placeholder: "Ex. offre valable jusqu'au…" },
    ],
  },
};

export const TONS = ['Institutionnel', 'Chaleureux', 'Dynamique', 'Humoristique', 'Premium', 'Jeune'];

export const STATUS = {
  brouillon: { com: 'Brouillon', crea: 'Brouillon', tone: 'neutral' },
  envoye: { com: 'Envoyé', crea: 'À démarrer', tone: 'info' },
  en_cours: { com: 'En cours', crea: 'En cours', tone: 'accent' },
  relecture: { com: 'À valider', crea: 'En relecture', tone: 'warn' },
  livre: { com: 'Validé', crea: 'Livré', tone: 'good' },
};

export const FOLDERS = [
  { key: 'jpeg', name: 'JPEG', hint: 'les rendus finaux livrés' },
  { key: 'montage', name: 'MONTAGE', hint: 'fichiers de travail .psd .ai .indd .prproj' },
  { key: 'source', name: 'SOURCE', hint: 'logos, photos, textes, charte, brief' },
];

export const ROLE_LABEL = { commercial: 'Commercial(e)', crea: 'Créa', admin: 'Admin' };
