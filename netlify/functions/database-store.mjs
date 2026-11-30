import { randomUUID } from 'node:crypto';

function user(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    about: row.about,
    createdAt: new Date(row.created_at).getTime()
  };
}

function message(row) {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name,
    type: row.message_type,
    text: row.body,
    time: new Date(row.created_at).getTime()
  };
}

export function createDatabaseStore(db) {
  return {
    async join(id) {
      if (id) {
        const existing = await db.sql`
          UPDATE entite_users SET last_seen = NOW()
          WHERE id = ${id}
          RETURNING id, name, role, about, created_at
        `;
        if (existing.length) return user(existing[0]);
      }
      const sequence = await db.sql`SELECT nextval('entite_name_seq') AS number`;
      const number = Number(sequence[0].number);
      const rows = await db.sql`
        INSERT INTO entite_users (id, name)
        VALUES (${randomUUID()}, ${`Entite ${number}`})
        RETURNING id, name, role, about, created_at
      `;
      return user(rows[0]);
    },

    async state(channel, visitorId) {
      if (visitorId) {
        await db.sql`UPDATE entite_users SET last_seen = NOW() WHERE id = ${visitorId}`;
      }
      const [members, rows] = await Promise.all([
        db.sql`
          SELECT id, name, role, about, created_at
          FROM entite_users
          WHERE last_seen > NOW() - INTERVAL '90 seconds'
          ORDER BY created_at ASC
        `,
        db.sql`
          SELECT id, user_id, user_name, message_type, body, created_at
          FROM entite_messages
          WHERE channel = ${channel}
          ORDER BY created_at DESC
          LIMIT 300
        `
      ]);
      return { members: members.map(user), messages: rows.map(message).reverse() };
    },

    async postMessage(id, channel, type, text) {
      const users = await db.sql`
        SELECT id, name FROM entite_users WHERE id = ${id}
      `;
      if (!users.length) return null;
      const recent = await db.sql`
        SELECT COUNT(*)::int AS count
        FROM entite_messages
        WHERE user_id = ${id} AND created_at > NOW() - INTERVAL '10 seconds'
      `;
      if (Number(recent[0].count) >= 8) {
        throw Object.assign(new Error('Slow down a little before sending again.'), { status: 429 });
      }
      await db.sql`UPDATE entite_users SET last_seen = NOW() WHERE id = ${id}`;
      const rows = await db.sql`
        INSERT INTO entite_messages (id, channel, user_id, user_name, message_type, body)
        VALUES (${randomUUID()}, ${channel}, ${id}, ${users[0].name}, ${type}, ${text})
        RETURNING id, user_id, user_name, message_type, body, created_at
      `;
      return message(rows[0]);
    },

    async updateProfile(id, role, about) {
      const rows = await db.sql`
        UPDATE entite_users
        SET role = ${role}, about = ${about}, last_seen = NOW()
        WHERE id = ${id}
        RETURNING id, name, role, about, created_at
      `;
      return user(rows[0]);
    }
  };
}
