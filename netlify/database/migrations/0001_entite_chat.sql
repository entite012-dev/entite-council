CREATE SEQUENCE IF NOT EXISTS entite_name_seq START WITH 1;

CREATE TABLE IF NOT EXISTS entite_users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'Wanderer',
  about TEXT NOT NULL DEFAULT 'A voice in the static.',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS entite_messages (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL CHECK (channel IN ('emperor', 'strength', 'time', 'honored-one', 'the-star', 'king-of-stars')),
  user_id TEXT NOT NULL REFERENCES entite_users(id) ON DELETE CASCADE,
  user_name TEXT NOT NULL,
  message_type TEXT NOT NULL CHECK (message_type IN ('text', 'ascii')),
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS entite_messages_channel_created_idx
  ON entite_messages (channel, created_at DESC);
CREATE INDEX IF NOT EXISTS entite_messages_user_created_idx
  ON entite_messages (user_id, created_at DESC);
