// Réglages du serveur. Modifiables par variables d'environnement ou par le fichier factorama.config.json
// placé à la racine du dossier FACTORAMA (voir docs/INSTALLATION.md).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let file = {};
try { file = JSON.parse(fs.readFileSync(path.join(ROOT, 'factorama.config.json'), 'utf8')); } catch { /* pas de fichier : valeurs par défaut */ }

const pick = (env, key, def) => process.env[env] ?? file[key] ?? def;
const dataDir = path.resolve(ROOT, pick('FACTORAMA_DATA', 'dataDir', 'data'));

export const config = {
  port: Number(pick('PORT', 'port', 8080)),
  host: pick('HOST', 'host', '0.0.0.0'),
  dataDir,
  // Dossier où sont créés les dossiers projet (JPEG / MONTAGE / SOURCE). Peut pointer vers le NAS.
  projectsDir: path.resolve(ROOT, pick('FACTORAMA_PROJETS', 'projectsDir', path.join(dataDir, 'projets'))),
  // Chemin des dossiers projet vu depuis les postes de l'équipe (ex. \\FACTORAMA\Projets), affiché pour « Copier le chemin ».
  projectsShare: pick('FACTORAMA_PARTAGE', 'projectsShare', ''),
  maxUploadMb: Number(pick('FACTORAMA_MAX_UPLOAD_MB', 'maxUploadMb', 2048)),
  sessionDays: Number(pick('FACTORAMA_SESSION_DAYS', 'sessionDays', 30)),
};
