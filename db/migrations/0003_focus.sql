-- Focus sessions. client_id is made on the device, so syncing twice is harmless (D1).
CREATE TABLE IF NOT EXISTS focus_sessions (
  id            INTEGER PRIMARY KEY,
  device_id     INTEGER NOT NULL REFERENCES devices(id),
  client_id     TEXT    NOT NULL,
  kind          TEXT    NOT NULL,             -- focus, short, long
  planned_s     INTEGER NOT NULL,
  actual_s      INTEGER NOT NULL,
  started_at_ms INTEGER NOT NULL,
  ended_at_ms   INTEGER NOT NULL,
  note          TEXT    NOT NULL DEFAULT '',
  updated_at_ms INTEGER NOT NULL,             -- device clock; last write wins on notes
  UNIQUE (device_id, client_id)
);
CREATE INDEX IF NOT EXISTS idx_focus_feed ON focus_sessions(device_id, started_at_ms DESC, client_id DESC);
