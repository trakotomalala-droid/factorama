// Client de l'API du serveur local FACTORAMA. Tout passe par le serveur du bureau, rien ne sort sur Internet.

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

async function request(method, url, body, { raw, type } = {}) {
  const headers = { 'x-factorama': '1' };
  let payload;
  if (raw) { payload = raw; headers['Content-Type'] = type || 'application/octet-stream'; }
  else if (body !== undefined) { payload = JSON.stringify(body); headers['Content-Type'] = 'application/json'; }
  let res;
  try {
    res = await fetch(url, { method, headers, body: payload, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, 'Le serveur FACTORAMA ne répond pas. Vérifiez qu’il est bien allumé.');
  }
  const isJson = (res.headers.get('content-type') || '').includes('json');
  const data = isJson ? await res.json() : await res.text();
  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/api/login') && !url.startsWith('/api/me/password')) onUnauthorized();
    throw new ApiError(res.status, (isJson && data.error) || 'Erreur du serveur');
  }
  return data;
}

const get = (u) => request('GET', u);
const post = (u, b) => request('POST', u, b ?? {});
const patch = (u, b) => request('PATCH', u, b);
const del = (u) => request('DELETE', u);
const upload = (u, file, type) => request('POST', u, undefined, { raw: file, type: type || file.type || 'application/octet-stream' });

export const api = {
  setupStatus: () => get('/api/setup'),
  setup: (b) => post('/api/setup', b),
  login: (email, password) => post('/api/login', { email, password }),
  logout: () => post('/api/logout'),
  bootstrap: () => get('/api/bootstrap'),
  compagnon: () => get('/api/compagnon'),
  brio: () => get('/api/brio'),

  updateMe: (b) => patch('/api/me', b),
  setPresence: (presence, note = '') => post('/api/me/presence', { presence, note }),
  changePassword: (current, next) => post('/api/me/password', { current, next }),
  uploadAvatar: (file) => upload('/api/me/avatar', file),

  createUser: (b) => post('/api/users', b),
  updateUser: (id, b) => patch(`/api/users/${id}`, b),
  resetPassword: (id, password) => post(`/api/users/${id}/password`, { password }),
  updateSettings: (b) => patch('/api/settings', b),
  refreshFeed: () => post('/api/feed/refresh', {}),

  createClient: (b) => post('/api/clients', b),
  updateClient: (id, b) => patch(`/api/clients/${id}`, b),
  uploadClientLogo: (id, file) => upload(`/api/clients/${id}/logo`, file),
  removeClientLogo: (id) => del(`/api/clients/${id}/logo`),
  imageUrl: (name) => `/api/images/${encodeURIComponent(name)}`,

  createPost: (b) => post('/api/posts', b),
  uploadPostImage: (id, file) => upload(`/api/posts/${id}/image`, file),
  updatePost: (id, b) => patch(`/api/posts/${id}`, b),
  deletePost: (id) => del(`/api/posts/${id}`),
  reactPost: (id, emoji) => post(`/api/posts/${id}/react`, { emoji }),
  votePost: (id, choices) => post(`/api/posts/${id}/vote`, { choices }),
  rsvpPost: (id, answer) => post(`/api/posts/${id}/rsvp`, { answer }),
  readPost: (id) => post(`/api/posts/${id}/read`),
  santaDraw: (b) => post('/api/santa', b),
  santaCancel: () => del('/api/santa'),
  giveBadge: (b) => post('/api/badges', b),
  removeBadge: (id) => del(`/api/badges/${id}`),

  createBrief: (b) => post('/api/briefs', b),
  updateBrief: (id, b) => patch(`/api/briefs/${id}`, b),
  deleteBrief: (id) => del(`/api/briefs/${id}`),
  briefAction: (id, action, payload = {}) => post(`/api/briefs/${id}/action`, { ...payload, action }),

  uploadFile: (briefId, folder, file, tag) => upload(`/api/briefs/${briefId}/files?folder=${folder}&name=${encodeURIComponent(file.name)}${tag ? `&tag=${tag}` : ''}`, file),
  addLink: (briefId, folder, name, url, tag) => post(`/api/briefs/${briefId}/links`, { folder, name, url, tag }),
  removeFile: (id) => del(`/api/files/${id}`),
  fileUrl: (id, inline) => `/api/files/${id}${inline ? '?inline=1' : ''}`,

  postMessage: (channel, body, gif) => post('/api/messages', { channel, body, gif }),
  react: (id, emoji) => post(`/api/messages/${id}/react`, { emoji }),
  markChannelRead: (channel) => post('/api/channels/read', { channel }),

  uploadGif: (file) => upload(`/api/gifs?name=${encodeURIComponent(file.name.replace(/\.[^.]+$/, ''))}`, file),
  deleteGif: (id) => del(`/api/gifs/${id}`),

  markNotifsRead: (ids) => post('/api/notifications/read', { ids }),
  markAllNotifsRead: () => post('/api/notifications/read', { all: true }),

  startTimer: (b) => post('/api/time/start', b),
  stopTimer: (b) => post('/api/time/stop', b || {}),
  /** Pause auto quand la page se ferme : la requête part même si l'onglet disparaît. */
  stopTimerBeacon: (taskId) => fetch('/api/time/stop', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'x-factorama': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ task_id: taskId }) }).catch(() => {}),
  endDay: () => post('/api/day/end'),
  resumeDay: () => post('/api/day/resume'),

  listDir: (p) => get(`/api/fs?path=${encodeURIComponent(p || '')}`),
  makeDir: (p, name) => post('/api/fs/mkdir', { path: p, name }),
  fsFileUrl: (p, inline) => `/api/fs/file?path=${encodeURIComponent(p)}${inline ? '&inline=1' : ''}`,
  taskFiles: (id) => get(`/api/tasks/${id}/files`),
  uploadTaskFile: (id, file) => upload(`/api/tasks/${id}/files?name=${encodeURIComponent(file.name)}`, file),
  taskEvents: (id) => get(`/api/tasks/${id}/events`),
  addTime: (b) => post('/api/time', b),
  updateTime: (id, b) => patch(`/api/time/${id}`, b),
  deleteTime: (id) => del(`/api/time/${id}`),

  addLeave: (b) => post('/api/leaves', b),
  deleteLeave: (id) => del(`/api/leaves/${id}`),

  pongOnline: () => get('/api/pong/online'),
  pongInvite: (to) => post('/api/pong/invite', { to }),
  pongAnswer: (id, accept) => post(`/api/pong/${id}/answer`, { accept }),
  pongState: (id, b) => post(`/api/pong/${id}/state`, b),
  pongLeave: (id) => post(`/api/pong/${id}/leave`),

  saveTemplate: (b) => post('/api/templates', b),
  deleteTemplate: (id) => del(`/api/templates/${id}`),

  /** Temps réel : rappelle `fn` à chaque changement côté serveur. */
  subscribe(fn) {
    let es; let closed = false;
    const open = () => {
      if (closed) return;
      es = new EventSource('/api/events');
      es.onmessage = () => fn();
      // Événements en direct (Pong…) : relayés à qui écoute, sans recharger les données.
      es.addEventListener('pong', (e) => { try { window.dispatchEvent(new CustomEvent('factorama:pong', { detail: JSON.parse(e.data) })); } catch { /* message illisible */ } });
      es.onerror = () => { es.close(); setTimeout(() => { if (!closed) { fn(); open(); } }, 4000); };
    };
    open();
    return () => { closed = true; es?.close(); };
  },
};
