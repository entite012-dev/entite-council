import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../lib/chat-api.mjs';

function memoryStore() {
  const users = new Map();
  const messages = new Map();
  let number = 0;
  return {
    async join(id) {
      if (users.has(id)) return users.get(id);
      const user = { id: `u-${++number}`, name: `Entite ${number}`, role: 'Wanderer', about: 'A voice in the static.' };
      users.set(user.id, user);
      return user;
    },
    async state(channel) { return { members: [...users.values()], messages: messages.get(channel) || [] }; },
    async postMessage(id, channel, type, text) {
      const user = users.get(id);
      if (!user) return null;
      const list = messages.get(channel) || [];
      const message = { id: `m-${list.length + 1}`, userId: id, userName: user.name, type, text, time: 1700000000000 };
      list.push(message); messages.set(channel, list); return message;
    },
    async updateProfile(id, role, about) {
      const user = users.get(id);
      if (!user) return null;
      user.role = role; user.about = about; return user;
    }
  };
}

const json = (path, method, body) => new Request(`https://entite.test${path}`, {
  method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
});

test('joins anonymous users with sequential names and returns room members', async () => {
  const handler = createHandler(memoryStore());
  const first = await (await handler(json('/api/join', 'POST', { id: null }))).json();
  const second = await (await handler(json('/api/join', 'POST', { id: null }))).json();
  const state = await (await handler(new Request('https://entite.test/api/state?channel=the-star'))).json();
  assert.equal(first.user.name, 'Entite 1');
  assert.equal(second.user.name, 'Entite 2');
  assert.deepEqual(state.members.map(user => user.name), ['Entite 1', 'Entite 2']);
});

test('shares messages and profile updates through the public API paths', async () => {
  const handler = createHandler(memoryStore());
  const user = await (await handler(json('/api/join', 'POST', { id: null }))).json();
  const sent = await handler(json('/api/messages', 'POST', { id: user.user.id, channel: 'the-star', type: 'text', text: 'hello' }));
  const updated = await handler(json('/api/profile', 'PUT', { id: user.user.id, role: 'Signal Keeper', about: 'I live between frames.' }));
  const state = await (await handler(new Request('https://entite.test/api/state?channel=the-star'))).json();
  assert.equal(sent.status, 201);
  assert.equal(state.messages[0].text, 'hello');
  assert.equal(state.messages[0].userName, 'Entite 1');
  assert.equal(updated.status, 200);
  assert.equal(state.members[0].about, 'I live between frames.');
});

test('rejects invalid channels and overly long messages', async () => {
  const handler = createHandler(memoryStore());
  const user = await (await handler(json('/api/join', 'POST', { id: null }))).json();
  const badRoom = await handler(json('/api/messages', 'POST', { id: user.user.id, channel: 'nope', type: 'text', text: 'x' }));
  const tooLong = await handler(json('/api/messages', 'POST', { id: user.user.id, channel: 'the-star', type: 'text', text: 'x'.repeat(2001) }));
  assert.equal(badRoom.status, 400);
  assert.equal(tooLong.status, 413);
});
