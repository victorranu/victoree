-- Makers can change their games (DEC-047). forge_games keeps the version everyone plays.
-- Its status can now also be "deleted", which nothing turns back.
ALTER TABLE forge_games ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE forge_games ADD COLUMN previous_version INTEGER; -- NULL when there is nothing to go back to
CREATE INDEX IF NOT EXISTS idx_forge_device ON forge_games(device_id);

-- Every version that was replaced, so its maker can go back and its scores still make sense.
CREATE TABLE IF NOT EXISTS forge_versions (
  game_id          INTEGER NOT NULL REFERENCES forge_games(id),
  version          INTEGER NOT NULL,
  previous_version INTEGER,
  spec             TEXT    NOT NULL,
  code             TEXT    NOT NULL,
  model            TEXT,
  PRIMARY KEY (game_id, version)
) WITHOUT ROWID;

-- At most one private draft for each game. AUTOINCREMENT, so an id never means two drafts.
CREATE TABLE IF NOT EXISTS forge_drafts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id    INTEGER NOT NULL UNIQUE REFERENCES forge_games(id),
  change     TEXT    NOT NULL,             -- what the maker asked for last
  spec       TEXT    NOT NULL,
  code       TEXT    NOT NULL,
  model      TEXT,
  created_at INTEGER NOT NULL
);
