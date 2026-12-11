// L'actu créa automatique : le serveur lit le flux public de Creapills (RSS) toutes les heures.
// Il rapatrie le titre, le résumé, le lien de l'article et l'image : rien n'est envoyé vers l'extérieur.
// Sans Internet, on garde simplement les derniers articles déjà lus ; publier à la main reste possible.
import { all, one, run, getSetting, setSetting } from './db.js';
import { uid } from './store.js';
import { saveImage, dropImage } from './social.js';

export const DEFAULT_FEED = 'https://creapills.com/feed/';
const UA = 'FACTORAMA/1.9 (lecteur RSS)'; // en-tete HTTP : caracteres simples uniquement
const KEEP = 30; // articles gardés en mémoire
const PER_RUN = 8; // nouveaux articles au maximum par lecture
const MAX_AGE = 30 * 864e5;

/* ---------- Téléchargement prudent (taille et temps limités) ---------- */
async function grab(url, { max, accept }) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: accept }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`le site a répondu ${r.status}`);
  if (Number(r.headers.get('content-length') || 0) > max) throw new Error('fichier trop lourd');
  const parts = []; let size = 0;
  for await (const chunk of r.body) {
    size += chunk.length;
    if (size > max) throw new Error('fichier trop lourd');
    parts.push(chunk);
  }
  return { buf: Buffer.concat(parts), type: (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(), url: r.url || url };
}

/* ---------- Lecture du XML sans bibliothèque ---------- */
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', ndash: '–', mdash: '—', laquo: '«', raquo: '»', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', ecirc: 'ê', ocirc: 'ô', icirc: 'î', ucirc: 'û' };
export function decode(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); try { return String.fromCodePoint(n); } catch { return ''; } }
      return NAMED[e.toLowerCase()] ?? m;
    });
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tag = (xml, name) => { const m = new RegExp(`<${esc(name)}(?:\\s[^>]*)?>([\\s\\S]*?)</${esc(name)}>`, 'i').exec(xml); return m ? m[1] : ''; };
const attrOf = (el, a) => { const m = new RegExp(`\\s${esc(a)}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(el); return m ? decode(m[1] ?? m[2]) : ''; };
const tags = (xml, name) => xml.match(new RegExp(`<${esc(name)}(?:\\s[^>]*)?/?>`, 'gi')) || [];
const text = (html) => decode(decode(html).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const cut = (s, n) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, '')}…`);
const absUrl = (u, base) => { try { const x = new URL(u, base); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
const IMG_EXT = /\.(jpe?g|png|webp|gif)(\?|#|$)/i;

/** Transforme un flux RSS 2.0 ou Atom en liste d'articles. */
export function parseFeed(xml, base) {
  const isAtom = /<feed[\s>]/i.test(xml) && !/<rss[\s>]/i.test(xml);
  const head = xml.split(/<(?:item|entry)[\s>]/i)[0];
  const site = cut(text(tag(head, 'title')).split(/\s+[-|–—:]\s+/)[0] || '', 40);
  const blocks = xml.match(isAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi) || [];
  return { site, items: blocks.map((b) => {
    let link = '';
    if (isAtom) {
      const links = tags(b, 'link');
      const alt = links.find((l) => !attrOf(l, 'rel') || attrOf(l, 'rel') === 'alternate') || links[0];
      link = alt ? attrOf(alt, 'href') : '';
    } else link = text(tag(b, 'link')) || (/isPermaLink\s*=\s*["']?true/i.test(b) ? text(tag(b, 'guid')) : '');
    link = absUrl(link, base);
    const html = decode(tag(b, 'content:encoded') || tag(b, 'content') || '');
    const summary = decode(tag(b, 'description') || tag(b, 'summary') || '');
    // L'image : pièce jointe, media:content / media:thumbnail, sinon la première image de l'article.
    const cands = [];
    for (const e of tags(b, 'enclosure')) if (/^image\//i.test(attrOf(e, 'type')) || IMG_EXT.test(attrOf(e, 'url'))) cands.push(attrOf(e, 'url'));
    for (const e of [...tags(b, 'media:content'), ...tags(b, 'media:thumbnail')]) if (!attrOf(e, 'medium') || attrOf(e, 'medium') === 'image') cands.push(attrOf(e, 'url'));
    for (const src of [html, summary]) { const m = /<img\b[^>]*?\s(?:data-src|src)\s*=\s*["']([^"']+)["']/i.exec(src); if (m) cands.push(decode(m[1])); }
    const dateRaw = text(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date'));
    const date = Date.parse(dateRaw);
    return {
      guid: cut(text(tag(b, 'guid') || tag(b, 'id')) || link, 400),
      title: cut(text(tag(b, 'title')), 140),
      body: cut(text(summary || html).replace(/\s*(L’article|L'article|The post) .+? (est apparu|appeared) .*$/i, ''), 280),
      url: link,
      image: cands.map((c) => absUrl(c, link || base)).find(Boolean) || '',
      date: Number.isFinite(date) ? Math.min(date, Date.now()) : Date.now(),
    };
  }).filter((i) => i.title && i.url && i.guid) };
}

/** Une adresse de site au lieu du flux ? On cherche le flux annoncé dans la page. */
const findFeedLink = (html, base) => {
  for (const l of tags(html, 'link')) if (/alternate/i.test(attrOf(l, 'rel')) && /application\/(rss|atom)\+xml/i.test(attrOf(l, 'type'))) return absUrl(attrOf(l, 'href'), base);
  return '';
};
const ogImage = (html, base) => {
  for (const m of tags(html, 'meta')) if (/^(og:image|twitter:image)$/i.test(attrOf(m, 'property') || attrOf(m, 'name'))) { const u = absUrl(attrOf(m, 'content'), base); if (u) return u; }
  return '';
};
const sniff = (b) => (b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b.slice(0, 3).toString() === 'GIF' ? 'image/gif' : b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP' ? 'image/webp' : '');

async function fetchImage(item) {
  let src = item.image;
  if (!src) { // pas d'image dans le flux : celle que l'article annonce pour les réseaux sociaux
    const page = await grab(item.url, { max: 1.5 * 1048576, accept: 'text/html' });
    src = ogImage(page.buf.toString('utf8'), page.url);
  }
  if (!src) return null;
  const img = await grab(src, { max: 6 * 1048576, accept: 'image/*' });
  const type = sniff(img.buf);
  return type ? saveImage(img.buf, type, 'actu') : null;
}

export async function readFeed(url) {
  let res = await grab(url, { max: 5 * 1048576, accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html' });
  let xml = res.buf.toString('utf8');
  if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(xml)) {
    const alt = findFeedLink(xml, res.url);
    if (!alt) throw new Error('aucun flux RSS trouvé à cette adresse');
    res = await grab(alt, { max: 5 * 1048576, accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' });
    xml = res.buf.toString('utf8');
  }
  return parseFeed(xml, res.url);
}

/* ---------- Le passage horaire ---------- */
let busy = false;
export function feedStatus() {
  return {
    on: getSetting('feed_on', '1') === '1', url: getSetting('feed_url', DEFAULT_FEED),
    ok_at: getSetting('feed_ok_at', ''), checked_at: getSetting('feed_checked_at', ''), error: getSetting('feed_error', ''),
    count: one('SELECT COUNT(*) AS n FROM posts WHERE guid IS NOT NULL AND hidden = 0').n,
  };
}
/** Lit le flux si l'heure est passée (ou tout de suite si force). Renvoie le nombre d'articles ajoutés. */
export async function feedTick({ force = false } = {}) {
  if (busy) return { added: 0, busy: true };
  if (!force) {
    if (getSetting('feed_on', '1') !== '1') return { added: 0, skipped: true };
    const last = Date.parse(getSetting('feed_checked_at', ''));
    if (Number.isFinite(last) && Date.now() - last < 55 * 60e3) return { added: 0, skipped: true };
  }
  busy = true;
  setSetting('feed_checked_at', new Date().toISOString());
  try {
    const { site, items } = await readFeed(getSetting('feed_url', DEFAULT_FEED));
    const fresh = items.filter((i) => Date.now() - i.date < MAX_AGE && !one('SELECT 1 FROM posts WHERE guid = ?', i.guid))
      .sort((a, b) => b.date - a.date).slice(0, PER_RUN);
    for (const i of fresh) {
      let image = null;
      try { image = await fetchImage(i); } catch { /* pas grave : l'affiche aux couleurs de Facto prend le relais */ }
      if (one('SELECT 1 FROM posts WHERE guid = ?', i.guid)) { dropImage(image); continue; }
      run("INSERT INTO posts (id, kind, title, body, url, image_path, source, guid, created_at) VALUES (?, 'pub', ?, ?, ?, ?, ?, ?, ?)",
        uid(), i.title, i.body, i.url.slice(0, 500), image, site || new URL(i.url).hostname.replace(/^www\./, ''), i.guid, new Date(i.date).toISOString());
    }
    // On ne garde que les derniers articles (et leurs images).
    for (const old of all('SELECT id, image_path FROM posts WHERE guid IS NOT NULL AND pinned = 0 ORDER BY created_at DESC LIMIT -1 OFFSET ?', KEEP)) {
      dropImage(old.image_path); run('DELETE FROM posts WHERE id = ?', old.id);
    }
    // Démo : dès que le vrai flux répond, les exemples de démonstration laissent la place aux vrais articles.
    if (items.length) for (const d of all("SELECT id, image_path FROM posts WHERE guid LIKE 'demo-%'")) { dropImage(d.image_path); run('DELETE FROM posts WHERE id = ?', d.id); }
    setSetting('feed_ok_at', new Date().toISOString()); setSetting('feed_error', '');
    return { added: fresh.length };
  } catch (e) {
    const msg = e?.name === 'TimeoutError' ? 'le site ne répond pas' : /fetch failed|ENOTFOUND|EAI_AGAIN|ECONNREFUSED/i.test(`${e?.message} ${e?.cause?.code}`) ? 'pas d’accès à Internet depuis le serveur' : e?.message || 'erreur inconnue';
    setSetting('feed_error', msg.slice(0, 200));
    return { added: 0, error: msg };
  } finally { busy = false; }
}
