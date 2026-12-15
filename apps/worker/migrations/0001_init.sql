-- Share storage (PLAN 11.2) plus removed_at for soft delete (spec share.md, decision 6).
CREATE TABLE cities (
  share_id        TEXT PRIMARY KEY,
  title           TEXT NOT NULL,
  visibility      TEXT NOT NULL CHECK (visibility IN ('unlisted','public')),
  current_version INTEGER NOT NULL,
  edit_token_hash TEXT NOT NULL,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  removed_at      TEXT
);

CREATE TABLE city_versions (
  share_id    TEXT NOT NULL REFERENCES cities(share_id),
  version     INTEGER NOT NULL,
  r2_key      TEXT NOT NULL,
  bytes       INTEGER NOT NULL,
  sha256      TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  PRIMARY KEY (share_id, version)
);
