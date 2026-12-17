-- ADR-0007: snapshot bytes live in D1, not R2. The body is the JSON text, at most 1.5 MB (the D1 row limit is 2 MB).
ALTER TABLE city_versions DROP COLUMN r2_key;
ALTER TABLE city_versions ADD COLUMN body TEXT NOT NULL DEFAULT '';

-- Named counters. 'stored_bytes' is the sum of city_versions.bytes, kept up to date in the same batch as each write,
-- so the storage guard reads one row instead of scanning the table.
CREATE TABLE counters (
  name  TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);
INSERT INTO counters (name, value) SELECT 'stored_bytes', COALESCE(SUM(bytes), 0) FROM city_versions;
