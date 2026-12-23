-- Anonymous devices, visits, and rate limits (DEC-002, DEC-003, DEC-004).
CREATE TABLE IF NOT EXISTS devices (
  id            INTEGER PRIMARY KEY,
  token_hash    TEXT    NOT NULL UNIQUE,      -- sha256 hex of the token; the token is never stored
  moniker       TEXT    NOT NULL UNIQUE,      -- "Mission 2"
  moniker_base  TEXT    NOT NULL,             -- "Mission", for least-used picking
  visit_count   INTEGER NOT NULL DEFAULT 1,
  first_week_key INTEGER NOT NULL,            -- week_year * 100 + week_no
  created_at    INTEGER NOT NULL,             -- unix seconds, UTC
  last_seen_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_devices_base ON devices(moniker_base);

CREATE TABLE IF NOT EXISTS visits (
  id         INTEGER PRIMARY KEY,
  device_id  INTEGER NOT NULL REFERENCES devices(id),
  week_key   INTEGER NOT NULL,
  at         INTEGER NOT NULL,
  path       TEXT
);
CREATE INDEX IF NOT EXISTS idx_visits_week ON visits(week_key, device_id);

CREATE TABLE IF NOT EXISTS rate_limits (
  key          TEXT    NOT NULL,              -- "newdev:<ip hash>", "forge:<device id>"
  window_start INTEGER NOT NULL,              -- unix seconds
  count        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
) WITHOUT ROWID;
