import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { migrateEmbeddedSQLite } from "@locallab/schema/embedded";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage-sqlite-core";
import {
  collectLocalStatements,
  inventoryPath,
  normaliseSql,
  renderInventory,
  repoRoot,
} from "../../../tools/schema-inventory.mts";
import { mobileMigrationDatabase } from "./migrations";

// The schema a fully used install ends up with: the migration chain plus
// every table and index application code creates for itself. Moving that
// second group into the migration chain (plans/architecture-refactor.md,
// phase 2) must leave this snapshot byte for byte the same.
//
// LOCALLAB_UPDATE_SCHEMA_SNAPSHOT=1 rewrites the snapshot and the inventory.

const snapshotPath = join(
  repoRoot,
  "packages/schema/migrations/fixtures/app-schema.snapshot.json",
);
const update = process.env.LOCALLAB_UPDATE_SCHEMA_SNAPSHOT === "1";

function port(native: DatabaseSync): SQLiteDatabasePort {
  return {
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
}

export async function appSchema(native: DatabaseSync) {
  await migrateEmbeddedSQLite(mobileMigrationDatabase(port(native)));
  const failures: string[] = [];
  for (const statement of collectLocalStatements()) {
    if (!statement.ifNotExists || statement.dynamic) continue;
    try {
      native.exec(statement.sql);
    } catch (cause) {
      failures.push(
        `${statement.file}:${statement.line} ${statement.name}: ${String(cause)}`,
      );
    }
  }
  const rows = native
    .prepare(
      "SELECT type, name, tbl_name AS tableName, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name",
    )
    .all() as { type: string; name: string; tableName: string; sql: string }[];
  return {
    failures,
    schema: rows.map((row) => ({
      ...row,
      sql: row.sql ? normaliseSql(row.sql) : null,
    })),
  };
}

describe("application schema", () => {
  it("creates every self-made table and index on top of the migration chain", async () => {
    const native = new DatabaseSync(":memory:");
    try {
      const { failures, schema } = await appSchema(native);
      expect(failures).toEqual([]);
      const rendered = `${JSON.stringify(schema, null, 2)}\n`;
      if (update || !existsSync(snapshotPath))
        writeFileSync(snapshotPath, rendered);
      expect(rendered).toBe(readFileSync(snapshotPath, "utf8"));
    } finally {
      native.close();
    }
  });

  it("keeps docs/schema-inventory.md current", async () => {
    const rendered = await renderInventory();
    if (update) writeFileSync(inventoryPath, rendered);
    expect(readFileSync(inventoryPath, "utf8")).toBe(rendered);
  });
});
