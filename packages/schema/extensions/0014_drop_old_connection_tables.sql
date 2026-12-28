-- Immutable migration: removes the four tables that migration 0012 copied
-- into `connections` and `connection_selections`. Nothing has read them
-- since 0012.
--
-- Owner decision, 2026-12-28: drop them now rather than after one released
-- build. A build older than 0012 cannot open this database in any case,
-- because the migration runner refuses migrations it does not know.
--
-- The selections table goes first: it has a foreign key to the
-- registrations table.

DROP TABLE IF EXISTS chat_provider_selections;
DROP TABLE IF EXISTS chat_provider_connections;
DROP TABLE IF EXISTS connection_catalog_imports_local;
DROP TABLE IF EXISTS provider_connections_local;
