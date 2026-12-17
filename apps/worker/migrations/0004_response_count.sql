-- TM-003 on the server: the response count of the current version, so an update that adds only 1 or 2 responses is refused.
-- NULL for a city made before this migration: the check is skipped for it until its next update.
ALTER TABLE cities ADD COLUMN response_count INTEGER;
UPDATE cities SET response_count = (
  SELECT json_extract(v.body, '$.dataset.responseCount') FROM city_versions v WHERE v.share_id = cities.share_id AND v.version = cities.current_version
);
