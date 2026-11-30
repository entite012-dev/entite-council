'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const CHANNELS = new Set(['emperor', 'strength', 'time', 'honored-one', 'the-star', 'king-of-stars']);
const MAX_MESSAGES_PER_CHANNEL = 400;
const PRESENCE_MS = 90_000;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon'
};

function createServer({
  dataFile = path.join(__dirname, '.entite-chat-data.json'),
  staticDir = __dirname,
  now = Date.now
} = {}) {
  const dir = path.dirname(dataFile);
  fs.mkdirSync(dir, { recursive: true });
  let state;
  try {
    state = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    if (!state || !Number.isInteger(state.nextUser) || !state.users || !state.channels) throw new Error('Invalid state');
  } catch {
    state = { nextUser: 1, users: {}, channels: {} };
  }

  function persist() {
    const temp = `${dataFile}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(state), { mode: 0o600 });
    fs.renameSync(temp, dataFile);
  }

  function send(res, status, data) {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(data));
  }

  async function readBody(req) {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 12_000) throw Object.assign(new Error('Request too large'), { status: 413 });
    }
    try { return body ? JSON.parse(body) : {}; }
    catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
  }

  function userView(user) {
    return { id: user.id, name: user.name, about: user.about, role: user.role, createdAt: user.createdAt };
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      try {
        if (req.method === 'GET' && url.pathname === '/api/state') {
          const channel = url.searchParams.get('channel');
          if (!CHANNELS.has(channel)) return send(res, 400, { error: 'Unknown channel' });
          const visitorId = url.searchParams.get('user');
          const visitor = visitorId && state.users[visitorId];
          if (visitor && now() - visitor.lastSeen > 10_000) {
            visitor.lastSeen = now();
            persist();
          }
          const members = Object.values(state.users)
            .filter(user => now() - user.lastSeen <= PRESENCE_MS)
            .sort((a, b) => a.createdAt - b.createdAt)
            .map(userView);
          const messages = state.channels[channel] || [];
          return send(res, 200, { members, messages });
        }

        if (req.method === 'POST' && url.pathname === '/api/join') {
          const body = await readBody(req);
          let user = typeof body.id === 'string' ? state.users[body.id] : null;
          if (!user) {
            user = {
              id: randomUUID(), name: `Entite ${state.nextUser++}`,
              about: 'A voice in the static.', role: 'Wanderer',
              createdAt: now(), lastSeen: now()
            };
            state.users[user.id] = user;
          }
          user.lastSeen = now();
          persist();
          return send(res, 200, { user: userView(user) });
        }

        if (req.method === 'POST' && url.pathname === '/api/messages') {
          const body = await readBody(req);
          const user = state.users[body.id];
          if (!user) return send(res, 401, { error: 'Join before sending messages' });
          if (!CHANNELS.has(body.channel)) return send(res, 400, { error: 'Unknown channel' });
          const type = body.type === 'ascii' ? 'ascii' : 'text';
          if (typeof body.text !== 'string' || !body.text.trim()) return send(res, 400, { error: 'Message is empty' });
          const maxLength = type === 'ascii' ? 7000 : 2000;
          if (body.text.length > maxLength) return send(res, 413, { error: 'Message is too long' });
          const message = {
            id: randomUUID(), userId: user.id, userName: user.name,
            type, text: body.text, time: now()
          };
          const channelMessages = state.channels[body.channel] || (state.channels[body.channel] = []);
          channelMessages.push(message);
          if (channelMessages.length > MAX_MESSAGES_PER_CHANNEL) channelMessages.splice(0, channelMessages.length - MAX_MESSAGES_PER_CHANNEL);
          user.lastSeen = now();
          persist();
          return send(res, 201, { message });
        }

        if (req.method === 'PUT' && url.pathname === '/api/profile') {
          const body = await readBody(req);
          const user = state.users[body.id];
          if (!user) return send(res, 401, { error: 'Join before editing your profile' });
          if (typeof body.about !== 'string' || (body.role !== undefined && typeof body.role !== 'string')) return send(res, 400, { error: 'Profile fields must be text' });
          user.about = body.about.trim().slice(0, 180);
          if (typeof body.role === 'string') user.role = body.role.trim().slice(0, 60);
          user.lastSeen = now();
          persist();
          return send(res, 200, { user: userView(user) });
        }

        return send(res, 404, { error: 'Not found' });
      } catch (error) {
        return send(res, error.status || 500, { error: error.status ? error.message : 'Server error' });
      }
    }

    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405); return res.end('Method not allowed');
    }
    let pathname;
    try { pathname = decodeURIComponent(url.pathname); }
    catch { res.writeHead(400); return res.end('Bad request'); }
    if (pathname === '/') pathname = '/index.html';
    const file = path.resolve(staticDir, `.${pathname}`);
    if (!file.startsWith(path.resolve(staticDir) + path.sep) || path.basename(file).startsWith('.')) {
      res.writeHead(404); return res.end('Not found');
    }
    let bytes;
    try { bytes = fs.readFileSync(file); }
    catch { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(req.method === 'HEAD' ? undefined : bytes);
  }

  return http.createServer((req, res) => { void handle(req, res); });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 8765);
  const server = createServer();
  server.listen(port, '0.0.0.0', () => {
    console.log(`ENTITE chat listening on http://0.0.0.0:${port}`);
    console.log('For others on your Wi-Fi, share this computer’s LAN IP and port.');
  });
}

module.exports = { createServer, CHANNELS };
