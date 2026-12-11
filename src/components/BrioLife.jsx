import { useEffect, useRef } from 'react';
import { useApp } from '../App.jsx';
import { api } from '../lib/api.js';
import { WORK_HOURS } from '../lib/constants.js';
import { runningEntry, setIntent } from '../lib/cards.js';
import { todayISO } from '../lib/utils.js';

/*
 * Brio veille sur l'équipe : bon appétit à midi et demi (le chrono se met en pause et reprend à 13 h 30),
 * une pause après 3 h d'affilée, un verre d'eau quand il fait chaud, une astuce quand il fait frais,
 * l'heure de rentrer le soir. Chaque conseil ne vient qu'une fois (pas de harcèlement !).
 * Tout est calculé sur le poste : aucune donnée météo n'est demandée à Internet.
 */
const MOTIVATION = [
  'C’est reparti ! Le chrono a repris tout seul. On va faire de belles choses cet après-midi.',
  'Ventre plein, idées fraîches : à toi de jouer ! (Le chrono a repris.)',
  'Rebonjour ! Ton chrono a repris, ton café t’attend, ton génie aussi.',
  'La sieste digestive attendra : le chrono est relancé. Courage, champion !',
  'Après-midi en vue ! J’ai relancé ton chrono, tu n’as plus qu’à briller.',
  '13 h 30 : chrono relancé. Une idée par heure et la journée est gagnée !',
];
const LUNCH = ['Bon appétit ! J’ai mis ton chrono en pause, il reprend tout seul à {back}.', 'À table ! Ton chrono dort jusqu’à {back}. Mange bien, pas devant l’écran !', 'Bon appétit ! Le chrono fait la pause avec toi jusqu’à {back}.'];
const HOT = ['Il fait chaud : un grand verre d’eau ? Je viens de boire le mien… et j’ai grillé un circuit.', 'Chaleur en vue : hydrate-toi ! Un verre d’eau toutes les heures, et ton cerveau te dira merci.', 'Petit rappel de saison chaude : de l’eau, de l’ombre, et on garde la tête froide.'];
const COLD = ['Il fait frais ce matin : un thé bien chaud et une petite écharpe, comme moi ?', 'Matinée fraîche : bouge un peu les doigts avant d’attaquer la tablette graphique !', 'Brrr… Pense à fermer la fenêtre et à te faire un café chaud. Moi j’ai sorti l’écharpe.'];
const STAND = ['Ça fait 3 heures que tu enchaînes. Lève-toi deux minutes, étire-toi, fais circuler le sang !', '3 h d’affilée, respect ! Une petite marche jusqu’à la fenêtre et tu reviens plus fort.', 'Tes yeux ont besoin d’une pause : regarde au loin 20 secondes, puis lève-toi un peu.'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const hm = (d = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const fr = (t) => t.replace(':', ' h ');

/** Saison à Madagascar : chaude de novembre à mars, fraîche de juin à août. */
export function season(d = new Date()) {
  const m = d.getMonth() + 1;
  if (m >= 11 || m <= 3) return 'chaud';
  if (m >= 6 && m <= 8) return 'frais';
  return 'doux';
}

/** La tenue de Brio selon le jour : bonnet rouge pour les fêtes, écharpe l'hiver, lunettes de soleil les après-midi chauds. */
export function brioOutfit(me, d = new Date()) {
  const md = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (me?.birth_date && me.birth_date === md) return 'fete';
  if (md >= '12-01' || md <= '01-06') return 'bonnet';
  if (md === '06-26') return 'drapeau'; // fête de l'Indépendance
  if (season(d) === 'frais') return 'echarpe';
  if (season(d) === 'chaud' && d.getHours() >= 12 && d.getHours() < 16) return 'lunettes';
  return '';
}

export const brioSay = (text, mood = 'accueil', gag = '') => window.dispatchEvent(new CustomEvent('factorama:brio', { detail: { text, mood, gag } }));

export default function BrioLife() {
  const { me, data, prefs, reload } = useApp();
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    if (!me || prefs.brio === false || prefs.brio_tips === false) return undefined;
    const H = { ...WORK_HOURS, ...(dataRef.current.settings?.hours || {}) };
    const day = todayISO();
    const key = `fz_brio_${me.id}_${day}`;
    const done = () => { try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch { return {}; } };
    const mark = (k, v = Date.now()) => { try { localStorage.setItem(key, JSON.stringify({ ...done(), [k]: v })); } catch { /* sans importance */ } };
    const lunchKey = `fz_lunch_${me.id}`;

    const tick = async () => {
      if (document.hidden) return;
      const now = new Date(); const t = hm(now); const d = done();
      const data1 = dataRef.current;
      const run = runningEntry(data1, me);
      const weekend = [0, 6].includes(now.getDay());

      // Midi et demi : bon appétit, et le chrono se met en pause (il reprendra à 13 h 30).
      if (!d.lunch && t >= H.lunch && t < H.back) {
        mark('lunch');
        if (run && run.source !== 'tournage') {
          try { localStorage.setItem(lunchKey, JSON.stringify({ brief_id: run.brief_id, task_id: run.task_id, activity: run.activity, day })); } catch { /* sans importance */ }
          await api.stopTimer().catch(() => {});
          reload();
        }
        brioSay(pick(LUNCH).replace('{back}', fr(H.back)), 'accueil', 'eat');
        return;
      }
      // 13 h 30 : le chrono reprend tout seul, avec un petit mot pour se motiver.
      if (!d.back && t >= H.back && t < H.end) {
        mark('back');
        let saved = null; try { saved = JSON.parse(localStorage.getItem(lunchKey) || 'null'); } catch { /* rien */ }
        localStorage.removeItem(lunchKey);
        if (saved && saved.day === day && !runningEntry(dataRef.current, me)) {
          await api.startTimer({ brief_id: saved.brief_id || null, task_id: saved.task_id || undefined, activity: saved.activity }).catch(() => {});
          if (saved.task_id) setIntent(me.id, saved.task_id, true);
          reload();
          brioSay(pick(MOTIVATION), 'succes', 'dance');
        } else if (d.lunch) brioSay('Rebonjour ! Bon après-midi, on attaque ?', 'accueil');
        return;
      }
      // 3 heures d'affilée sans pause : on se lève.
      const today = data1.time.filter((e) => e.user_id === me.id && e.day === day && e.started_at).sort((a, b) => a.started_at.localeCompare(b.started_at));
      let streak = 0; let lastEnd = null;
      for (const e of today) {
        const s = Date.parse(e.started_at); const en = e.ended_at ? Date.parse(e.ended_at) : Date.now();
        streak = lastEnd && s - lastEnd < 15 * 60e3 ? streak + (en - s) : en - s;
        lastEnd = en;
      }
      if (run && streak >= 3 * 3600e3 && (!d.stand || Date.now() - d.stand > 3 * 3600e3)) { mark('stand'); brioSay(pick(STAND), 'attente', 'stretch'); return; }
      // Saison chaude : un verre d'eau toutes les deux heures environ, entre 11 h et 16 h.
      if (season(now) === 'chaud' && t >= '11:00' && t < '16:00' && (!d.water || Date.now() - d.water > 2 * 3600e3) && !weekend) { mark('water'); brioSay(pick(HOT), 'accueil', 'drink'); return; }
      // Matinée fraîche : une astuce contre le froid.
      if (season(now) === 'frais' && t >= H.start && t < '10:30' && !d.cold) { mark('cold'); brioSay(pick(COLD), 'accueil', 'shiver'); return; }
      // L'heure de rentrer.
      if (!d.end && t >= H.end && t < '23:00') { mark('end'); brioSay(`${fr(H.end)} : c’est l’heure ! Pense à « Fin de journée » en bas à gauche. Ton chrono de journée s’arrête et ton rapport est prêt.`, 'accueil', 'yawn'); return; }
      if (weekend && !d.weekend) { mark('weekend'); brioSay('Tu travailles le week-end ? Prends soin de toi : la direction est prévenue, et moi je te garde un café chaud.', 'attente'); }
    };
    const first = setTimeout(tick, 9000);
    const iv = setInterval(tick, 60000);
    return () => { clearTimeout(first); clearInterval(iv); };
  }, [me?.id, prefs.brio, prefs.brio_tips]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
