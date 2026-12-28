import { registerMigration } from "../migrations/registry.js";

export const APP_PREFS_MIGRATION = registerMigration(
  "0013-app-prefs",
  new URL("./0013_app_prefs.sql", import.meta.url),
);
