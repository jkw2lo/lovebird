CREATE TABLE IF NOT EXISTS shares (
  id TEXT PRIMARY KEY,
  pin TEXT NOT NULL UNIQUE,
  content TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Wrong PINs per visitor and overall, counted by the hour.
CREATE TABLE IF NOT EXISTS guesses (
  who TEXT NOT NULL,
  hour INTEGER NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (who, hour)
);
