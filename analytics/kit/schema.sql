CREATE TABLE IF NOT EXISTS hits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  day TEXT NOT NULL,          -- UTC date, YYYY-MM-DD
  type TEXT NOT NULL,         -- view, leave, out, file, custom
  path TEXT,
  ref TEXT,                   -- other site's host name, or utm_source
  vid TEXT,                   -- hash that changes every day
  country TEXT,
  device TEXT,
  browser TEXT,
  os TEXT,
  label TEXT,
  seconds INTEGER
);
CREATE INDEX IF NOT EXISTS hits_day_type ON hits(day, type);
CREATE INDEX IF NOT EXISTS hits_day_vid ON hits(day, vid);
CREATE TABLE IF NOT EXISTS salts (day TEXT PRIMARY KEY, salt TEXT NOT NULL);
