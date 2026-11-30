export const CHANNELS = new Set(['emperor', 'strength', 'time', 'honored-one', 'the-star', 'king-of-stars']);

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}

async function readBody(request) {
  const text = await request.text();
  if (text.length > 12_000) throw Object.assign(new Error('Request too large'), { status: 413 });
  try { return text ? JSON.parse(text) : {}; }
  catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}

export function createHandler(store) {
  return async function handle(request) {
    const url = new URL(request.url);
    try {
      if (request.method === 'POST' && url.pathname === '/api/join') {
        const body = await readBody(request);
        if (body.id !== null && body.id !== undefined && typeof body.id !== 'string') {
          return json({ error: 'Invalid visitor id' }, 400);
        }
        return json({ user: await store.join(body.id || null) });
      }

      if (request.method === 'GET' && url.pathname === '/api/state') {
        const channel = url.searchParams.get('channel');
        if (!CHANNELS.has(channel)) return json({ error: 'Unknown channel' }, 400);
        const visitorId = url.searchParams.get('user');
        return json(await store.state(channel, visitorId));
      }

      if (request.method === 'POST' && url.pathname === '/api/messages') {
        const body = await readBody(request);
        if (!CHANNELS.has(body.channel)) return json({ error: 'Unknown channel' }, 400);
        if (body.type !== 'text' && body.type !== 'ascii') return json({ error: 'Unknown message type' }, 400);
        if (typeof body.text !== 'string' || !body.text.trim()) return json({ error: 'Message is empty' }, 400);
        const maxLength = body.type === 'ascii' ? 7000 : 2000;
        if (body.text.length > maxLength) return json({ error: 'Message is too long' }, 413);
        const message = await store.postMessage(body.id, body.channel, body.type, body.text);
        if (!message) return json({ error: 'Join before sending messages' }, 401);
        return json({ message }, 201);
      }

      if (request.method === 'PUT' && url.pathname === '/api/profile') {
        const body = await readBody(request);
        if (typeof body.about !== 'string' || (body.role !== undefined && typeof body.role !== 'string')) {
          return json({ error: 'Profile fields must be text' }, 400);
        }
        const user = await store.updateProfile(body.id, (body.role || '').trim().slice(0, 60), body.about.trim().slice(0, 180));
        if (!user) return json({ error: 'Join before editing your profile' }, 401);
        return json({ user });
      }

      return json({ error: 'Not found' }, 404);
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : 500;
      return json({ error: status === 500 ? 'Server error' : error.message }, status);
    }
  };
}
