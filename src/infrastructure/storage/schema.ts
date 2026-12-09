export const SCHEMA_VERSION = 3;

export const SCHEMA_V1 = `
CREATE TABLE IF NOT EXISTS events (
  id            TEXT PRIMARY KEY NOT NULL,
  name          TEXT NOT NULL,
  starts_at     TEXT NOT NULL,
  ends_at       TEXT NOT NULL,
  downloaded_at TEXT
);

CREATE TABLE IF NOT EXISTS stages (
  id        TEXT PRIMARY KEY NOT NULL,
  event_id  TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  latitude  REAL NOT NULL,
  longitude REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS concerts (
  id        TEXT PRIMARY KEY NOT NULL,
  event_id  TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  stage_id  TEXT NOT NULL REFERENCES stages(id) ON DELETE CASCADE,
  artist    TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pois (
  id        TEXT PRIMARY KEY NOT NULL,
  event_id  TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  type      TEXT NOT NULL CHECK (type IN ('toilet','water','medical','gate','food')),
  name      TEXT NOT NULL,
  latitude  REAL NOT NULL,
  longitude REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY NOT NULL,
  login         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schedule_items (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  concert_id TEXT NOT NULL REFERENCES concerts(id) ON DELETE CASCADE,
  added_at   TEXT NOT NULL,
  PRIMARY KEY (user_id, concert_id)
);

CREATE TABLE IF NOT EXISTS check_ins (
  id         TEXT PRIMARY KEY NOT NULL,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  concert_id TEXT NOT NULL REFERENCES concerts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, concert_id)
);

CREATE TABLE IF NOT EXISTS saved_places (
  id        TEXT PRIMARY KEY NOT NULL,
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label     TEXT NOT NULL,
  type      TEXT NOT NULL CHECK (type IN ('tent','meeting_point','parking','other')),
  latitude  REAL NOT NULL,
  longitude REAL NOT NULL,
  saved_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS outbox_messages (
  id              TEXT PRIMARY KEY NOT NULL,
  crew_id         TEXT NOT NULL,
  author_id       TEXT NOT NULL,
  body            TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('queued','sent')),
  attempts        INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  created_at      TEXT NOT NULL,
  next_attempt_at TEXT,
  sent_at         TEXT
);

CREATE TABLE IF NOT EXISTS stops (
  id        INTEGER PRIMARY KEY NOT NULL,
  name      TEXT NOT NULL,
  latitude  REAL NOT NULL,
  longitude REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS departures (
  stop_id       INTEGER NOT NULL REFERENCES stops(id) ON DELETE CASCADE,
  route_name    TEXT NOT NULL,
  headsign      TEXT NOT NULL,
  departure_at  TEXT NOT NULL,
  delay_seconds INTEGER,
  fetched_at    TEXT NOT NULL,
  PRIMARY KEY (stop_id, route_name, departure_at)
);

CREATE TABLE IF NOT EXISTS transit_alerts (
  id         TEXT PRIMARY KEY NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  valid_from TEXT NOT NULL,
  valid_to   TEXT,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id            TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  high_contrast      INTEGER NOT NULL DEFAULT 0 CHECK (high_contrast IN (0, 1)),
  cvd_patterns       INTEGER NOT NULL DEFAULT 0 CHECK (cvd_patterns IN (0, 1)),
  text_scale         INTEGER NOT NULL DEFAULT 100 CHECK (text_scale IN (100, 150, 200)),
  reduce_motion      INTEGER NOT NULL DEFAULT 0 CHECK (reduce_motion IN (0, 1)),
  leave_alert_mode   TEXT NOT NULL DEFAULT 'sound' CHECK (leave_alert_mode IN ('sound', 'vibrate', 'muted')),
  alert_lead_minutes INTEGER NOT NULL DEFAULT 10 CHECK (alert_lead_minutes IN (5, 10, 15)),
  snoozed_until      TEXT,
  updated_at         TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS badges (
  id          TEXT PRIMARY KEY NOT NULL,
  code        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  description TEXT NOT NULL,
  icon        TEXT NOT NULL,
  goal        INTEGER NOT NULL CHECK (goal >= 1)
);

CREATE TABLE IF NOT EXISTS user_badges (
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_id  TEXT NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
  progress  INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0),
  earned_at TEXT,
  synced_at TEXT,
  PRIMARY KEY (user_id, badge_id)
);

CREATE TABLE IF NOT EXISTS datasets (
  id            TEXT PRIMARY KEY NOT NULL,
  event_id      TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL CHECK (kind IN ('lineup', 'map', 'stops', 'departures', 'weather')),
  version       INTEGER NOT NULL CHECK (version >= 1),
  size_bytes    INTEGER NOT NULL CHECK (size_bytes >= 0),
  sha256        TEXT NOT NULL CHECK (length(sha256) = 64),
  url           TEXT NOT NULL,
  valid_to      TEXT,
  published_at  TEXT NOT NULL,
  downloaded_at TEXT,
  UNIQUE (event_id, kind)
);

CREATE TABLE IF NOT EXISTS weather_forecasts (
  event_id      TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  forecast_for  TEXT NOT NULL,
  temperature_c REAL NOT NULL,
  rain_mm       REAL NOT NULL CHECK (rain_mm >= 0),
  summary       TEXT NOT NULL,
  fetched_at    TEXT NOT NULL,
  PRIMARY KEY (event_id, forecast_for)
);

CREATE INDEX IF NOT EXISTS idx_stages_event          ON stages(event_id);
CREATE INDEX IF NOT EXISTS idx_concerts_event_starts ON concerts(event_id, starts_at);
CREATE INDEX IF NOT EXISTS idx_concerts_stage        ON concerts(stage_id);
CREATE INDEX IF NOT EXISTS idx_pois_event_lat_lon    ON pois(event_id, latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_stops_lat_lon         ON stops(latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_schedule_concert      ON schedule_items(concert_id);
CREATE INDEX IF NOT EXISTS idx_check_ins_concert     ON check_ins(concert_id);
CREATE INDEX IF NOT EXISTS idx_saved_places_user     ON saved_places(user_id);
CREATE INDEX IF NOT EXISTS idx_outbox_status_next    ON outbox_messages(status, next_attempt_at);
CREATE INDEX IF NOT EXISTS idx_outbox_crew_created   ON outbox_messages(crew_id, created_at);
CREATE INDEX IF NOT EXISTS idx_user_badges_badge     ON user_badges(badge_id);
`;

/** v2: the four badges (F11) – user_badges.badge_id needs these rows. */
export const SCHEMA_V2 = `
INSERT OR IGNORE INTO badges (id, code, name, description, icon, goal) VALUES
  ('prepared', 'prepared', 'Przygotowany', 'Pobierz dane festiwalu przed startem', 'download', 1),
  ('night_owl', 'night_owl', 'Nocny marek', 'Bądź na koncercie po północy', 'moon', 1),
  ('all_three_days', 'all_three_days', 'Wszystkie 3 dni', 'Zrób check-in w każdym dniu festiwalu', 'calendar', 3),
  ('three_stages', 'three_stages', 'Trzy sceny', 'Zrób check-in na trzech różnych scenach', 'stage', 3);
`;

/** v3: S10 settings that v1 could not store – snooze length and "follow the system" for reduce motion. */
export const SCHEMA_V3 = `
ALTER TABLE user_settings ADD COLUMN snooze_minutes INTEGER NOT NULL DEFAULT 5 CHECK (snooze_minutes IN (5, 10, 15));
ALTER TABLE user_settings ADD COLUMN reduce_motion_follows_system INTEGER NOT NULL DEFAULT 1 CHECK (reduce_motion_follows_system IN (0, 1));
`;
