import { registerMigration } from "../migrations/registry.js";

export const CONNECTIONS_MIGRATION = registerMigration(
  "0012-connections",
  new URL("./0012_connections.sql", import.meta.url),
);
