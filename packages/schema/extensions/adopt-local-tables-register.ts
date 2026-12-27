import { registerMigration } from "../migrations/registry.js";

export const ADOPT_LOCAL_TABLES_MIGRATION = registerMigration(
  "0011-adopt-local-tables",
  new URL("./0011_adopt_local_tables.sql", import.meta.url),
);
