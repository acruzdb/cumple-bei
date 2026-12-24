CREATE TABLE IF NOT EXISTS letters (
  id          TEXT PRIMARY KEY,
  space       TEXT NOT NULL DEFAULT 'bei',
  kind        TEXT NOT NULL CHECK (kind IN ('birthday','special')),
  year        INTEGER,
  date        TEXT NOT NULL,
  title       TEXT NOT NULL DEFAULT '',
  name        TEXT NOT NULL DEFAULT '',
  icon        TEXT NOT NULL DEFAULT '',
  theme       TEXT NOT NULL DEFAULT 'cumple',
  seal        TEXT NOT NULL DEFAULT 'corazon',
  orientation TEXT NOT NULL DEFAULT 'horizontal',
  body        TEXT NOT NULL DEFAULT '[]',
  has_photo   INTEGER NOT NULL DEFAULT 0,
  updated_at  INTEGER NOT NULL,
  pieces      TEXT,
  status      TEXT NOT NULL DEFAULT 'published',
  occasion    TEXT NOT NULL DEFAULT 'otras'
);
CREATE INDEX IF NOT EXISTS letters_space_date ON letters (space, date);
CREATE TABLE IF NOT EXISTS attempts (
  ip TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS opens (
  id  TEXT NOT NULL,
  pid TEXT NOT NULL,
  ts  INTEGER NOT NULL,
  PRIMARY KEY (id, pid)
);
CREATE TABLE IF NOT EXISTS pet (
  space TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS gifts (
  id TEXT PRIMARY KEY,
  space TEXT NOT NULL DEFAULT 'bei',
  item TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  created INTEGER NOT NULL
);
