// Règles du chat : quels canaux je vois, et combien de messages non lus.
import { CHANNELS } from './constants.js';

export const isMyChannel = (ch, meId) => (ch.startsWith('dm:') ? ch.split(':').includes(meId) : !ch.startsWith('brief:'));

export function unreadCounts(data, me) {
  const out = {};
  const base = me.created_at || '';
  for (const m of data.messages) {
    if (m.author_id === me.id || m.kind === 'system' || !isMyChannel(m.channel, me.id)) continue;
    const since = data.reads[m.channel] || base;
    if (m.created_at > since) out[m.channel] = (out[m.channel] || 0) + 1;
  }
  return out;
}
export const totalUnread = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);
export const channelLabel = (ch, people, meId) => {
  if (ch.startsWith('dm:')) return people(ch.split(':').slice(1).find((x) => x !== meId))?.full_name || 'Message privé';
  if (ch.startsWith('brief:')) return `Brief B-${ch.slice(6)}`;
  return '#' + (CHANNELS.find((c) => c.id === ch)?.name || ch);
};
