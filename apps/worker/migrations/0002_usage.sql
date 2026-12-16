-- Daily counters for creates (threat model TM-001). One row per day and key: a client key, or '*' for the global total.
CREATE TABLE usage (
  day   TEXT NOT NULL,
  key   TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (day, key)
);
