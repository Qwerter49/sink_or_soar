-- The scoreboard's database (Cloudflare D1). See README.md beside this file. Times are milliseconds since 1970.
-- copy: 'main' (the game) or 'dev' (the DEV page). They never mix.
CREATE TABLE IF NOT EXISTS players (
  id TEXT NOT NULL,
  copy TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  first_seen INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  last_flight INTEGER NOT NULL DEFAULT 0,
  flights INTEGER NOT NULL DEFAULT 0,
  build TEXT NOT NULL DEFAULT '',
  hidden INTEGER NOT NULL DEFAULT 0, -- 1: kept off the public lists (set on the private page)
  PRIMARY KEY (id, copy)
);
-- A pilot's best on a board, for all time (week '') and for each week they flew in (the date of its Monday, UTC).
CREATE TABLE IF NOT EXISTS bests (
  player TEXT NOT NULL,
  copy TEXT NOT NULL,
  board TEXT NOT NULL,
  week TEXT NOT NULL,
  value REAL NOT NULL,
  site TEXT NOT NULL DEFAULT '',
  at INTEGER NOT NULL,
  PRIMARY KEY (player, copy, board, week)
);
CREATE INDEX IF NOT EXISTS bests_top ON bests (copy, board, week, value DESC);
CREATE INDEX IF NOT EXISTS players_new ON players (first_seen);
