-- One like per person and game. Taking it back deletes the row (DEC-044).
CREATE TABLE IF NOT EXISTS likes (
  game_id    TEXT    NOT NULL,             -- core slug, or "forge:<public id>"
  device_id  INTEGER NOT NULL REFERENCES devices(id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (game_id, device_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_likes_device ON likes(device_id);
