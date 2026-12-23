-- Immutable additive migration: whether a room's seats reply one after
-- another or together. A side table, like group_participant_prefs, so
-- group_room_settings (created by both 0009 and the config store) is never
-- altered. Absent row means 'sequential', which is what every room did
-- before this migration.
CREATE TABLE IF NOT EXISTS group_room_prefs (
  room_id TEXT PRIMARY KEY NOT NULL REFERENCES group_rooms(id) ON DELETE CASCADE,
  reply_timing TEXT NOT NULL DEFAULT 'sequential'
    CHECK (reply_timing IN ('sequential', 'together'))
);
