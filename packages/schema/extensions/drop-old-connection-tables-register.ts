import { registerMigration } from "../migrations/registry.js";

export const DROP_OLD_CONNECTION_TABLES_MIGRATION = registerMigration(
  "0014-drop-old-connection-tables",
  new URL("./0014_drop_old_connection_tables.sql", import.meta.url),
);
