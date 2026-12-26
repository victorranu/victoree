-- Victor's own profile (DEC-043). One row is Alameda Landing. Each linked browser keeps its own row and
-- its own private ID, and points at that one, so any browser can be unlinked without touching the rest.
ALTER TABLE devices ADD COLUMN linked_to INTEGER REFERENCES devices(id);
ALTER TABLE devices ADD COLUMN linked_at INTEGER;      -- unix seconds
ALTER TABLE devices ADD COLUMN browser_label TEXT;     -- "iPhone, Safari", so Victor can tell them apart
ALTER TABLE devices ADD COLUMN blocked_at INTEGER;     -- unix seconds; may not like, comment or report
CREATE INDEX IF NOT EXISTS idx_devices_linked ON devices(linked_to) WHERE linked_to IS NOT NULL;

-- Until the name was reserved, a visitor could have been given it. They get a name nobody else can have.
UPDATE devices SET moniker = 'Alameda ' || id, moniker_base = 'Alameda'
  WHERE moniker_base = 'Alameda Landing';
-- "owner" is not a hash, so no browser's private ID can ever match this row.
INSERT INTO devices (token_hash, moniker, moniker_base, name_state, visit_count, first_week_key, created_at, last_seen_at)
  VALUES ('owner', 'Alameda Landing', 'Alameda Landing', 'earned', 0, 202652, unixepoch(), unixepoch());

CREATE TABLE IF NOT EXISTS owner_links (
  id         INTEGER PRIMARY KEY,
  code_hash  TEXT    NOT NULL UNIQUE,   -- sha256 hex of the code; the code is never stored
  expires_at INTEGER NOT NULL,          -- unix seconds
  used_at    INTEGER,
  used_by    INTEGER REFERENCES devices(id)
);
