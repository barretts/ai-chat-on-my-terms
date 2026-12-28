import { EMBEDDED_MIGRATIONS } from "./embedded-data.generated";

/**
 * For tests that build their own cut-down core tables: runs only the
 * migrations that own the tables stores used to create for themselves
 * (0004 to 0011; every statement in them is `IF NOT EXISTS`). An index on a
 * core table that the test did not build is skipped. Safe to call again on
 * a reopened file.
 */
export function applyStoreTables(exec: (sql: string) => void): void {
  const first = EMBEDDED_MIGRATIONS.findIndex((migration) =>
    migration.name.startsWith("0004-"),
  );
  if (first < 0) throw new Error("Migration 0004 is not registered.");
  for (const migration of EMBEDDED_MIGRATIONS.slice(first))
    for (const statement of migration.sql
      .replace(/^\s*--[^\n]*\n/gm, "")
      .split(";\n")) {
      const sql = statement.trim();
      if (!sql) continue;
      try {
        exec(sql);
      } catch (cause) {
        if (!/^CREATE (UNIQUE )?INDEX/i.test(sql)) throw cause;
      }
    }
}

/** The whole chain, without a ledger, for tests that hold their own database handle. */
export function applyAppSchema(exec: (sql: string) => void): void {
  for (const migration of EMBEDDED_MIGRATIONS) exec(migration.sql);
}

/** `applyStoreTables` for a `node:sqlite` handle; returns the handle. */
export function withStoreTables<T extends { exec(sql: string): unknown }>(
  native: T,
): T {
  applyStoreTables((sql) => native.exec(sql));
  return native;
}
