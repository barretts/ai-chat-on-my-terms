import { DatabaseSync } from "node:sqlite";
import { migrateEmbeddedSQLite } from "@locallab/schema/embedded";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage-sqlite-core";
import { EMBEDDED_MIGRATIONS } from "../../../packages/schema/migrations/embedded-data.generated";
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
  const adopted = EMBEDDED_MIGRATIONS.find(
    (migration) => migration.name === "0011-adopt-local-tables",
  );
  if (!adopted) throw new Error("Migration 0011 is not registered.");
  for (const statement of adopted.sql.split(";\n")) {
    const sql = statement.replace(/^\s*--[^\n]*\n/gm, "").trim();
    if (!sql) continue;
    try {
      native.exec(sql);
    } catch (cause) {
      // An index on a table from an earlier migration, which this test did
      // not build.
      if (!/^CREATE (UNIQUE )?INDEX/i.test(sql)) throw cause;
    }
  }
  return native;
}
