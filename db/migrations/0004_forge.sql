-- Games made in Forge, and every AI call's cost (used by the monthly spending cap).
CREATE TABLE IF NOT EXISTS forge_games (
  id          INTEGER PRIMARY KEY,
  public_id   TEXT    NOT NULL UNIQUE,
  device_id   INTEGER REFERENCES devices(id), -- NULL for the built-in example
  prompt      TEXT    NOT NULL,
  spec        TEXT    NOT NULL,               -- JSON, shape in shared/forge.ts
  code        TEXT    NOT NULL,
  status      TEXT    NOT NULL,               -- ready, hidden
  model       TEXT,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_forge_recent ON forge_games(status, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_usage (
  id          INTEGER PRIMARY KEY,
  month_key   INTEGER NOT NULL,               -- year * 100 + month, UTC
  purpose     TEXT    NOT NULL,               -- forge-spec, forge-build, golf-scan
  model       TEXT    NOT NULL,
  tokens_in   INTEGER NOT NULL,
  tokens_out  INTEGER NOT NULL,
  cost_usd    REAL    NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_month ON ai_usage(month_key);
