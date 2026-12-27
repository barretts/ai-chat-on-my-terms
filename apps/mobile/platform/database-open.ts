import * as SQLite from "expo-sqlite";
import { migrateEmbeddedSQLite } from "@locallab/schema/embedded";
import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import { sharedMobileDatabase } from "./database";
import { isDesktopBridge } from "./desktop/bridge";
import { openDesktopDatabase } from "./desktop/database";
import { mobileMigrationDatabase } from "./migrations";

let appDatabase: Promise<SQLiteDatabasePort> | undefined;

/** Routes share one app-lifetime connection; unmounting a screen must not close it. */
export function openMobileDatabase(): Promise<SQLiteDatabasePort> {
  appDatabase ??= (
    isDesktopBridge()
      ? openDesktopDatabase()
      : SQLite.openDatabaseAsync("locallab.db").then((database) =>
          sharedMobileDatabase(database as unknown as SQLiteDatabasePort),
        )
  )
    .then(async (database) => {
      // Every table comes from the migration chain, so it runs before any
      // screen or store is handed the connection.
      await migrateEmbeddedSQLite(mobileMigrationDatabase(database));
      return database;
    })
    .catch((error: unknown) => {
      appDatabase = undefined;
      throw error;
    });
  return appDatabase;
}
