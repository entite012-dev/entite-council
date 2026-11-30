const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server');

let dir, server, base;
async function request(route, body, method = body ? 'POST' : 'GET') {
  const response = await fetch(base + route, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: response.status, data: await response.json() };
}

beforeEach(async () => {
  const scratch = path.join(os.homedir(), '.hermes', 'cache', 'scratch');
  await fs.mkdir(scratch, { recursive: true });
  dir = await fs.mkdtemp(path.join(scratch, 'entite-chat-'));
  server = createServer({ dataFile: path.join(dir, 'state.json') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
  await new Promise(resolve => server.close(resolve));
  await fs.rm(dir, { recursive: true, force: true });
});

test('assigns sequential Entite names and preserves identity on reconnect', async () => {
  const first = await request('/api/join', { id: null });
  const second = await request('/api/join', { id: null });
  const reconnect = await request('/api/join', { id: first.data.user.id });

  assert.equal(first.status, 200);
  assert.equal(first.data.user.name, 'Entite 1');
  assert.equal(second.data.user.name, 'Entite 2');
  assert.equal(reconnect.data.user.name, 'Entite 1');
  assert.equal(reconnect.data.user.id, first.data.user.id);
});

test('shares channel messages and member profiles between participants', async () => {
  const a = await request('/api/join', { id: null });
  const b = await request('/api/join', { id: null });
  const sent = await request('/api/messages', {
    id: a.data.user.id, channel: 'the-star', type: 'text', text: 'hello from the static'
  });
  const state = await request('/api/state?channel=the-star');

  assert.equal(sent.status, 201);
  assert.equal(state.status, 200);
  assert.equal(state.data.messages.at(-1).text, 'hello from the static');
  assert.equal(state.data.messages.at(-1).userName, 'Entite 1');
  assert.deepEqual(state.data.members.map(user => user.name), ['Entite 1', 'Entite 2']);
  assert.ok(state.data.members.every(user => typeof user.about === 'string'));
  assert.equal(b.data.user.name, 'Entite 2');
});

test('updates a visible profile and rejects unknown channels', async () => {
  const joined = await request('/api/join', { id: null });
  const profile = await request('/api/profile', {
    id: joined.data.user.id, about: 'Keeper of the last signal'
  }, 'PUT');
  const state = await request('/api/state?channel=emperor');
  const bad = await request('/api/messages', {
    id: joined.data.user.id, channel: 'not-a-channel', type: 'text', text: 'no'
  });

  assert.equal(profile.status, 200);
  assert.equal(state.data.members[0].about, 'Keeper of the last signal');
  assert.equal(bad.status, 400);
});
