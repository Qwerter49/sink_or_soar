-- The shared careers' database (Cloudflare D1). See README.md beside this file. Times are milliseconds since 1970.
CREATE TABLE IF NOT EXISTS careers (
  id TEXT PRIMARY KEY, -- the SHA-256 of the key its devices hold: the database alone opens no career
  copy TEXT NOT NULL, -- 'main' (the game), 'dev' (the DEV page) or 'test' (TEST CHANGES). They never mix
  rev INTEGER NOT NULL, -- goes up with every save
  over INTEGER NOT NULL DEFAULT 0, -- the last save that replaces what other devices have, whatever they flew
  kind TEXT NOT NULL, -- 'phone' or 'pc': what saved it last
  data TEXT NOT NULL, -- the saves of the career, as JSON { key: text }
  devices INTEGER NOT NULL DEFAULT 1,
  created INTEGER NOT NULL,
  saved INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS careers_new ON careers (created);
-- A code to type on the other device. Gone once used, or when its time is up.
CREATE TABLE IF NOT EXISTS codes (
  code TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  until INTEGER NOT NULL
) WITHOUT ROWID;
