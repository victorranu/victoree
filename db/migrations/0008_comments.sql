-- Comments, reports, and the switch that turns comments off (DEC-045).
CREATE TABLE IF NOT EXISTS comments (
  id          INTEGER PRIMARY KEY,
  game_id     TEXT    NOT NULL,            -- core slug, or "forge:<public id>"
  device_id   INTEGER NOT NULL REFERENCES devices(id),
  body        TEXT    NOT NULL,            -- plain text. Emptied when the comment is deleted.
  created_at  INTEGER NOT NULL,            -- unix seconds
  deleted_at  INTEGER,
  reviewed_at INTEGER                      -- Victor kept it, so reports no longer hide it
);
CREATE INDEX IF NOT EXISTS idx_comments_game ON comments(game_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_comments_device ON comments(device_id);

CREATE TABLE IF NOT EXISTS comment_reports (
  comment_id INTEGER NOT NULL REFERENCES comments(id),
  device_id  INTEGER NOT NULL REFERENCES devices(id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (comment_id, device_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_reports_device ON comment_reports(device_id);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,                  -- "comments_off" is there only while comments are off
  value TEXT NOT NULL
) WITHOUT ROWID;
