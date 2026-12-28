import { DatabaseSync } from "node:sqlite";
import { migrateEmbeddedSQLite } from "@locallab/schema/embedded";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage/sqlite-core";
import { applyStoreTables } from "../../../packages/schema/migrations/test-support";
import { mobileMigrationDatabase } from "./migrations";

/**
 * An in-memory database as the app sees it after opening: the whole
 * migration chain has run. Tests of stores that no longer create their own
 * tables start from this.
 */
export async function migratedTestDatabase(): Promise<{
  native: DatabaseSync;
  db: SQLiteDatabasePort;
}> {
  const native = new DatabaseSync(":memory:");
  const db: SQLiteDatabasePort = {
    execAsync: async (sql) => native.exec(sql),
    runAsync: async (sql, ...params: SqliteBindValue[]) =>
      native.prepare(sql).run(...params),
    getFirstAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
      (native.prepare(sql).get(...params) as T | undefined) ?? null,
    getAllAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
      native.prepare(sql).all(...params) as T[],
    withTransactionAsync: async (work) => {
      native.exec("BEGIN IMMEDIATE");
      try {
        await work();
        native.exec("COMMIT");
      } catch (cause) {
        native.exec("ROLLBACK");
        throw cause;
      }
    },
  };
  await migrateEmbeddedSQLite(mobileMigrationDatabase(db));
  return { native, db };
}

/**
 * For tests that build their own port around `node:sqlite` and their own
 * cut-down core tables: adds only the tables that stores used to create
 * for themselves and migration 0011 now owns. Safe to call again on a
 * reopened file.
 */
export function withStoreTables(native: DatabaseSync): DatabaseSync {
  applyStoreTables((sql) => native.exec(sql));
  return native;
}
