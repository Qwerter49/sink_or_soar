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
-- One row a flight, for the private page (worker.js). place: 'main', 'dev' or 'try' (the try-out page). mode to device are '' from a build
-- that sends no record of the flight (src/services/flight-log.js); air and dist are then what the boards were told.
CREATE TABLE IF NOT EXISTS flights (
  id INTEGER PRIMARY KEY,
  player TEXT NOT NULL,
  copy TEXT NOT NULL,
  place TEXT NOT NULL,
  at INTEGER NOT NULL,
  build TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT '',
  site TEXT NOT NULL DEFAULT '',
  glider TEXT NOT NULL DEFAULT '',
  start TEXT NOT NULL DEFAULT '',
  air INTEGER NOT NULL DEFAULT 0, -- s
  dist INTEGER NOT NULL DEFAULT 0, -- m, the farthest from where it started
  high INTEGER NOT NULL DEFAULT 0, -- m above where it started
  real INTEGER NOT NULL DEFAULT 0, -- s by the clock
  score INTEGER NOT NULL DEFAULT 0,
  how TEXT NOT NULL DEFAULT '',
  cause TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS flights_of ON flights (player, copy, at);
-- How many flights were written each day (UTC), so that a flood stays inside the free plan.
CREATE TABLE IF NOT EXISTS day_counts (day TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0);
-- The owner's own devices, hidden on the private page unless asked for.
CREATE TABLE IF NOT EXISTS mine (player TEXT PRIMARY KEY);
