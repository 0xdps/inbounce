CREATE TABLE apps (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  api_key TEXT NOT NULL UNIQUE,
  allowed_origins TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE schema_fields (
  id TEXT PRIMARY KEY NOT NULL,
  app_slug TEXT NOT NULL REFERENCES apps(slug) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  required INTEGER NOT NULL DEFAULT 0,
  "unique" INTEGER NOT NULL DEFAULT 0,
  position INTEGER NOT NULL DEFAULT 0,
  compound_key TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (app_slug, name)
);
CREATE INDEX schema_fields_by_position ON schema_fields(app_slug, position);

CREATE TABLE submissions (
  id TEXT PRIMARY KEY NOT NULL,
  app_slug TEXT NOT NULL REFERENCES apps(slug) ON DELETE CASCADE,
  data TEXT NOT NULL,
  idempotency_key TEXT,
  ip TEXT,
  meta TEXT,
  dup_count INTEGER NOT NULL DEFAULT 0,
  last_seen_at INTEGER,
  created_at INTEGER NOT NULL,
  UNIQUE (app_slug, idempotency_key)
);
CREATE INDEX submissions_by_date ON submissions(app_slug, created_at, id);

CREATE TABLE login_limits (
  ip TEXT PRIMARY KEY NOT NULL,
  attempts INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX login_limits_by_expiration ON login_limits(expires_at);
