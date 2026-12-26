-- Names are held first and earned later (DEC-042). Every device from before this counts as earned,
-- so nothing is freed until scripts/release-names.mjs is run.
--   held      theirs until held_until
--   returned  kept because they came back, until 90 days without a visit
--   earned    kept for good
--   free      has no name. moniker is then "~" and something unique, because it may not be empty.
ALTER TABLE devices ADD COLUMN name_state TEXT NOT NULL DEFAULT 'earned';
ALTER TABLE devices ADD COLUMN held_until INTEGER NOT NULL DEFAULT 0;  -- unix seconds
ALTER TABLE devices ADD COLUMN former_moniker TEXT;                    -- given back if still free
CREATE INDEX IF NOT EXISTS idx_devices_hold ON devices(name_state, held_until);
