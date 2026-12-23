-- Plays, scores and leaderboards. Score limits live in shared/arcade.ts, not here (R4).
CREATE TABLE IF NOT EXISTS plays (
  id            INTEGER PRIMARY KEY,
  device_id     INTEGER NOT NULL REFERENCES devices(id),
  game_id       TEXT    NOT NULL,             -- core slug, or "forge:<public id>"
  nonce_hash    TEXT    NOT NULL UNIQUE,
  started_at_ms INTEGER NOT NULL,
  spent_at_ms   INTEGER
);

CREATE TABLE IF NOT EXISTS scores (
  id           INTEGER PRIMARY KEY,
  play_id      INTEGER NOT NULL UNIQUE REFERENCES plays(id),
  device_id    INTEGER NOT NULL REFERENCES devices(id),
  game_id      TEXT    NOT NULL,
  week_key     INTEGER NOT NULL,
  score        REAL    NOT NULL,
  tiebreak     REAL,
  rank_value   REAL    NOT NULL,              -- higher is always better
  rank_tb      REAL    NOT NULL DEFAULT 0,
  metrics      TEXT,
  duration_ms  INTEGER NOT NULL,
  created_at   INTEGER NOT NULL
);

-- One row per device, game and scope. scope 0 = all time, otherwise a week_key.
CREATE TABLE IF NOT EXISTS bests (
  game_id     TEXT    NOT NULL,
  scope       INTEGER NOT NULL,
  device_id   INTEGER NOT NULL REFERENCES devices(id),
  score_id    INTEGER NOT NULL REFERENCES scores(id),
  rank_value  REAL    NOT NULL,
  rank_tb     REAL    NOT NULL,
  week_key    INTEGER NOT NULL,               -- week the best was set
  PRIMARY KEY (game_id, scope, device_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_bests_board
  ON bests(game_id, scope, rank_value DESC, rank_tb DESC, score_id);
