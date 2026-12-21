CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS incidents (
  generation INTEGER NOT NULL,
  incident_id TEXT NOT NULL,
  org TEXT NOT NULL,
  status TEXT NOT NULL,
  date TEXT NOT NULL,
  year INTEGER NOT NULL,
  month TEXT NOT NULL,
  day INTEGER NOT NULL,
  date_rule TEXT NOT NULL,
  countries TEXT NOT NULL,
  country_names TEXT NOT NULL,
  sources TEXT NOT NULL,
  hibp INTEGER NOT NULL,
  people INTEGER,
  people_unit TEXT,
  caveat TEXT,
  feeds TEXT NOT NULL,
  PRIMARY KEY (generation, incident_id)
);

CREATE INDEX IF NOT EXISTS idx_incidents_gen_month ON incidents (generation, month);
