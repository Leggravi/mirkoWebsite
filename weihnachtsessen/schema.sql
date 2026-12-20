-- D1-Schema für die Weihnachtsessen-Abstimmung
-- Anwenden: npx wrangler d1 execute weihnachtsessen --remote --file=schema.sql

CREATE TABLE IF NOT EXISTS participants (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  submitted    INTEGER NOT NULL DEFAULT 0,
  submitted_at TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS dishes (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  category      TEXT NOT NULL CHECK (category IN ('nachtisch','mittag','suppen')),
  emoji         TEXT NOT NULL DEFAULT '🍽️',
  colors        TEXT NOT NULL DEFAULT '["#b4452f","#e0a458"]',
  blurb         TEXT NOT NULL DEFAULT '',
  time_min      INTEGER,
  difficulty    INTEGER,
  vegetarian    INTEGER NOT NULL DEFAULT 0,
  image_url     TEXT,
  image_credit  TEXT,
  ingredients   TEXT NOT NULL DEFAULT '[]',
  steps         TEXT NOT NULL DEFAULT '[]',
  added_by      INTEGER REFERENCES participants(id),
  is_custom     INTEGER NOT NULL DEFAULT 0,
  hidden        INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS votes (
  participant_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  dish_id        TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  score          INTEGER NOT NULL CHECK (score BETWEEN -2 AND 3),
  day            TEXT,
  updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (participant_id, dish_id)
);

CREATE TABLE IF NOT EXISTS comments (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  dish_id        TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  participant_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  text           TEXT NOT NULL,
  edited_at      TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS archive (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  year       INTEGER NOT NULL,
  data       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_votes_dish ON votes(dish_id);
CREATE INDEX IF NOT EXISTS idx_comments_dish ON comments(dish_id);

INSERT OR IGNORE INTO settings (key, value) VALUES
  ('phase',    'voting'),
  ('title',    'Weihnachtsessen 2026'),
  ('persons',  '6'),
  ('days',     '["24. Dez","25. Dez","26. Dez","27. Dez","28. Dez","29. Dez","30. Dez","31. Dez","1. Jan"]'),
  ('deadline', ''),
  ('final_menu', '');

-- Gemeinsamer Planer (der Worker legt diese Tabellen bei Bedarf auch selbst an)
CREATE TABLE IF NOT EXISTS proposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT, author_id INTEGER NOT NULL, title TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '', menu TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS proposal_likes (
  proposal_id INTEGER NOT NULL, participant_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (proposal_id, participant_id));
CREATE TABLE IF NOT EXISTS proposal_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, proposal_id INTEGER NOT NULL, participant_id INTEGER NOT NULL,
  text TEXT NOT NULL, edited_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
