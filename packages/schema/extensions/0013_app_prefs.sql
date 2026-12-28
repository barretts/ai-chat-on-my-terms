-- Immutable migration: one table for preferences.
--
-- Until now each preference got a table of its own with a single row
-- (dozens of them). New preferences go here instead, read and written
-- through apps/mobile/platform/app-prefs.ts. The existing single-row tables
-- are not moved by this migration; each moves when its feature is next
-- changed.
--
-- scope names the owner of the value: 'app' for the whole app, or the kind
-- and id of what it belongs to (for example 'conversation:<id>').

CREATE TABLE app_prefs (
  scope TEXT NOT NULL,
  key TEXT NOT NULL,
  value_json TEXT NOT NULL CHECK (json_valid(value_json)),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (scope, key)
) WITHOUT ROWID;
