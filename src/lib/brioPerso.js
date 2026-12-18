/*
 * v2.5 : « Un Brio à toi », le même dans FACTORAMA et sur le bureau.
 *  - le niveau d'animation (Discret, Normal, Animé) et « Ne pas déranger quand je travaille » ;
 *  - un budget de paroles par jour (Normal : 3 fois, bonjour, midi 30, fin de journée) ;
 *  - son petit nom pour toi et son caractère (joueur, zen, taquin, sérieux) ;
 *  - son humeur qui suit la journée, ses manies (son tic, l'heure de son café), les accessoires gagnés avec les briefs livrés.
 * Pas d'intelligence artificielle : quelques règles et quelques chiffres gardés dans les préférences (quelques Ko).
 */
import { brioOutfit } from '../components/BrioLife.jsx';

export const LEVELS = {
  discret: { label: 'Discret', hint: 'Il respire et cligne des yeux. Il ne bouge que pour une notification. Aucune parole spontanée.', gap: 0, talk: 0 },
  normal: { label: 'Normal', hint: 'Un petit geste toutes les 10 minutes environ, pendant tes pauses. Il parle 3 fois par jour.', gap: 10 * 60e3, talk: 3 },
  anime: { label: 'Animé', hint: 'Un geste toutes les 3 minutes environ, plus de numéros (vol, musique, échecs).', gap: 3 * 60e3, talk: 8 },
};

export const CHARS = {
  joueur: {
    label: 'Joueur', likes: ['jump', 'dance', 'spin', 'walk'],
    hello: (n) => `Salut ${n} ! On fait une partie à midi ?`,
    lunch: (n) => `Midi 30 ! À table ${n}, et après on se fait un Pong ?`,
    end: (n) => `C’est l’heure, ${n} ! Pense à « Fin de journée ». Demain je prends ma revanche.`,
    lines: ['Je m’entraîne pour les JO du Pong.', 'Un petit tour et je reviens !', 'Tu as vu ce saut ? Note : 10/10.'],
  },
  zen: {
    label: 'Zen', likes: ['stretch', 'music', 'look', 'walk'],
    hello: (n) => `Bonjour ${n}. Respire, on a le temps.`,
    lunch: (n) => `Midi 30, ${n}. Pose la souris, mange tranquillement.`,
    end: (n) => `La journée est finie, ${n}. Pense à « Fin de journée », et repose-toi bien.`,
    lines: ['Une grande inspiration… et on continue.', 'Un pas après l’autre.', 'Tout va bien, tout est sous contrôle.'],
  },
  taquin: {
    label: 'Taquin (gentil)', likes: ['peek', 'wiggle', 'laser', 'coffee'],
    hello: (n) => `Tiens, ${n} ! Café d’abord, briefs ensuite ?`,
    lunch: (n) => `Midi 30 ! ${n}, ton estomac fait plus de bruit que moi.`,
    end: (n) => `Déjà l’heure, ${n} ! « Fin de journée », et file avant qu’on te donne un brief.`,
    lines: ['Je surveille tes calques. Si, si.', 'Encore un café ? Je compte, hein.', 'Pssst… ton brief te regarde.'],
  },
  pro: {
    label: 'Sérieux', likes: ['look', 'stretch', 'coffee', 'walk'],
    hello: (n) => `Bonjour ${n}. Je surveille tes briefs, tu peux te concentrer.`,
    lunch: (n) => `Midi 30, ${n}. Pause déjeuner, le chrono attend.`,
    end: (n) => `Fin de journée, ${n}. Pense à cliquer sur « Fin de journée » pour ton rapport.`,
    lines: ['Tout est à jour.', 'Rien d’urgent pour l’instant.', 'Je garde un œil sur les deadlines.'],
  },
};

/** Les tenues de Brio (v2.5, validées par Toky d'après ses images). Hommages « inspirés de », sans logo ni nom de marque. */
export const TENUES = [
  ['classique', 'Brio classique'], ['sombre', 'Seigneur sombre (sabre rouge)'], ['capitaine', 'Capitaine bouclier'], ['guerrier', 'Super guerrier doré'],
  ['ninja', 'Ninja du village'], ['sorcier', 'Apprenti sorcier'], ['compacteur', 'Petit compacteur'],
];

/** Les accessoires gagnés : un tous les 25 briefs livrés. */
export const UNLOCKS = [
  [25, 'lunettes', 'Lunettes de soleil'],
  [50, 'echarpe', 'Écharpe rouge Facto'],
  [75, 'fete', 'Chapeau de fête'],
  [100, 'drapeau', 'Drapeau malgache'],
  [125, 'bonnet', 'Bonnet rouge'],
];
export const unlocked = (delivered = 0) => UNLOCKS.filter(([n]) => delivered >= n);
export const nextUnlock = (delivered = 0) => UNLOCKS.find(([n]) => delivered < n) || null;

/** Les réglages de Brio, depuis les préférences de FACTORAMA (prefs) ou la réponse /api/compagnon (me). */
export function brioConf(src = {}, fromPrefs = true) {
  const g = (k, dk) => (fromPrefs ? src[k] : src[dk]);
  const level = g('brio_level', 'level');
  const char = g('brio_char', 'char');
  return {
    sounds: src.sounds !== false,
    gags: (fromPrefs ? src.brio_gags : src.gags) !== false,
    voice: g('brio_voice', 'voice') !== false,
    level: LEVELS[level] ? level : 'normal',
    dnd: g('brio_dnd', 'dnd') !== false,
    nick: String(g('brio_name', 'nick') || '').slice(0, 16),
    char: CHARS[char] ? char : 'joueur',
    acc: g('brio_acc', 'acc') || '',
    skin: g('brio_skin', 'skin') || 'classique',
    mem: g('brio_mem', 'mem') || {},
  };
}
export const nickOf = (conf, fullName) => conf.nick || (fullName || '').split(' ')[0] || 'toi';

/* ---------- Ne pas déranger : on regarde si la personne tape ou dessine ---------- */
let lastInput = Date.now();
let systemIdle = null; // secondes sans clavier ni souris sur tout l'ordinateur (donné par Brio du bureau)
if (typeof window !== 'undefined') ['keydown', 'pointerdown', 'pointermove', 'wheel'].forEach((e) => window.addEventListener(e, () => { lastInput = Date.now(); }, { passive: true, capture: true }));
export const setSystemIdle = (s) => { systemIdle = Number(s) || 0; };
export const idleSeconds = () => (systemIdle != null ? systemIdle : (Date.now() - lastInput) / 1000);
/** true : la personne travaille (clavier ou souris il y a moins de 30 s), Brio reste immobile et silencieux. */
export const working = (conf) => conf.dnd && idleSeconds() < 30;

/** Le délai avant son prochain petit geste spontané (null : jamais, niveau Discret). */
export function nextGap(conf) {
  const g = LEVELS[conf.level]?.gap; if (!g) return null;
  return g * (0.7 + Math.random() * 0.6);
}

/* ---------- Le budget de paroles de la journée ---------- */
const today = () => new Date().toISOString().slice(0, 10);
const talkKey = (uid) => `fz_brio_parle_${uid || 'x'}_${today()}`;
/** Peut-il parler de lui-même ? (Normal : 3 fois par jour ; Discret : jamais.) Les notifications ne comptent pas. */
export function mayTalk(uid, conf) {
  const max = LEVELS[conf.level]?.talk || 0;
  let n = 0; try { n = Number(localStorage.getItem(talkKey(uid))) || 0; } catch { /* rien */ }
  return n < max;
}
export function spendTalk(uid) { try { const k = talkKey(uid); localStorage.setItem(k, String((Number(localStorage.getItem(k)) || 0) + 1)); } catch { /* rien */ } }

/* ---------- Son humeur suit la journée ---------- */
export function dayMood(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60; const day = d.getDay();
  if (day === 1 && h < 10.5) return { gesture: 'yawn', eyes: 'sleepy', line: 'Lundi matin… on bâille ensemble ?' };
  if (day === 5 && h >= 15.5) return { gesture: 'dance', eyes: 'happy', line: 'Vendredi après-midi ! Le week-end approche.' };
  if (h < 9) return { gesture: 'yawn', eyes: 'sleepy', line: 'Tu es matinal ! Moi, je démarre doucement.' };
  if (h >= 16.5) return { gesture: 'stretch', eyes: 'round', line: 'Fin d’après-midi : on tient le bon bout.' };
  return null;
}

/* ---------- Ses manies ---------- */
/** Son tic : le geste sur lequel tu cliques le plus (3 fois au moins). */
export function tic(mem = {}) {
  const e = Object.entries(mem.tics || {}).sort((a, b) => b[1] - a[1])[0];
  return e && e[1] >= 3 ? e[0] : '';
}
/** L'heure de son café : celle de tes pauses du matin, si elle revient au moins 3 fois. */
export function coffeeTime(mem = {}) {
  const c = {}; (mem.cafe || []).forEach((x) => { c[x] = (c[x] || 0) + 1; });
  const e = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
  return e && e[1] >= 3 ? e[0] : '';
}
/** Mémorise un clic sur un geste (pour son tic). Renvoie la nouvelle mémoire. */
export function noteTic(mem = {}, g) {
  if (!g) return mem;
  return { ...mem, tics: { ...(mem.tics || {}), [g]: ((mem.tics || {})[g] || 0) + 1 } };
}
/** Mémorise une pause du matin (heure arrondie au quart d'heure), une seule par jour. */
export function noteBreak(mem = {}, d = new Date()) {
  if (mem.cafeDay === today()) return null;
  const m = Math.round((d.getHours() * 60 + d.getMinutes()) / 15) * 15;
  const hhmm = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return { ...mem, cafeDay: today(), cafe: [...(mem.cafe || []), hhmm].slice(-10) };
}
/** Une victoire aux échecs ou au Pong pour le carnet de souvenirs. */
export function noteWin(mem = {}, game) {
  const k = game === 'pong' ? 'pong' : 'chess';
  return { ...mem, [k]: (mem[k] || 0) + 1, [`${k}First`]: mem[`${k}First`] || new Date().toISOString() };
}

/* ---------- Son prochain geste spontané ---------- */
const POOL = {
  normal: ['walk', 'walk', 'coffee', 'stretch', 'look', 'wave', 'music', 'clean', 'peek', 'charge'],
  anime: ['walk', 'coffee', 'stretch', 'look', 'wave', 'music', 'clean', 'peek', 'charge', 'dance', 'laser', 'juggle', 'spin', 'jump', 'sneeze', 'dizzy', 'vacation', 'fly', 'fly', 'chess'],
};
export function pickIdle(conf) {
  const base = POOL[conf.level] || POOL.normal;
  const likes = CHARS[conf.char]?.likes || [];
  const t = tic(conf.mem);
  const bag = [...base, ...likes, ...likes, ...(t ? [t, t, t] : []), ...(conf.skin && conf.skin !== 'classique' ? ['geste', 'geste'] : [])];
  return bag[Math.floor(Math.random() * bag.length)];
}

/** La tenue du jour : l'accessoire choisi (s'il est gagné), sinon la saison et les fêtes. */
export function outfitFor(me, conf, delivered = 0) {
  const season = brioOutfit(me);
  if (season === 'fete') return season; // son anniversaire passe avant tout
  if (conf.acc === 'aucun') return '';
  if (conf.acc && unlocked(delivered).some(([, id]) => id === conf.acc)) return conf.acc;
  return season;
}
