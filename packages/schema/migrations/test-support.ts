import { EMBEDDED_MIGRATIONS } from "./embedded-data.generated";

/**
 * For tests that build their own cut-down core tables: runs only the
 * statements of migration 0011, which owns the tables stores used to create
 * for themselves. An index on a table from an earlier migration that the
 * test did not build is skipped. Safe to call again on a reopened file.
 */
export function applyStoreTables(exec: (sql: string) => void): void {
  const adopted = EMBEDDED_MIGRATIONS.find(
    (migration) => migration.name === "0011-adopt-local-tables",
  );
  if (!adopted) throw new Error("Migration 0011 is not registered.");
  for (const statement of adopted.sql.split(";\n")) {
    const sql = statement.replace(/^\s*--[^\n]*\n/gm, "").trim();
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
