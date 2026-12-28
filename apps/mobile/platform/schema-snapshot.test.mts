import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  applySQLiteMigrations,
  migrateEmbeddedSQLite,
} from "@locallab/schema/embedded";
import {
  EMBEDDED_CORE_BASELINE,
  EMBEDDED_MIGRATIONS,
} from "../../../packages/schema/migrations/embedded-data.generated";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage/sqlite-core";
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

function readSchema(native: DatabaseSync) {
  const rows = native
    .prepare(
      "SELECT type, name, tbl_name AS tableName, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name",
    )
    .all() as { type: string; name: string; tableName: string; sql: string }[];
  return rows.map((row) => ({
    ...row,
    sql: row.sql ? normaliseSql(row.sql) : null,
  }));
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
  return { failures, schema: readSchema(native) };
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

  it("leaves an install that already made its own tables exactly as it was (migration 0011)", async () => {
    const native = new DatabaseSync(":memory:");
    try {
      const db = mobileMigrationDatabase(port(native));
      // The app as it was before 0011: ten migrations, then every table and
      // index the stores made for themselves at that time (a frozen list;
      // the stores have since stopped making them).
      await applySQLiteMigrations(db, EMBEDDED_MIGRATIONS.slice(0, 10), {
        baseline: EMBEDDED_CORE_BASELINE,
      });
      for (const sql of JSON.parse(
        readFileSync(
          join(
            repoRoot,
            "packages/schema/migrations/fixtures/self-made-statements-before-0011.json",
          ),
          "utf8",
        ),
      ) as string[])
        native.exec(sql);
      const before = readSchema(native);
      // 0011 alone changes nothing on such an install.
      await applySQLiteMigrations(db, EMBEDDED_MIGRATIONS.slice(0, 11), {
        baseline: EMBEDDED_CORE_BASELINE,
      });
      expect(readSchema(native)).toEqual(before);
      // Later migrations add tables and drop the four old connection
      // tables (0014): everything else that was there is unchanged, and the
      // result is the snapshot.
      expect(await migrateEmbeddedSQLite(db)).toBe(EMBEDDED_MIGRATIONS.length);
      const after = readSchema(native);
      const key = (row: { type: string; name: string }) =>
        `${row.type}:${row.name}`;
      const was = new Set(before.map(key));
      const now = new Set(after.map(key));
      expect(
        before
          .filter((row) => !now.has(key(row)))
          .map((row) => row.name)
          .sort(),
      ).toEqual([
        "chat_provider_connections",
        "chat_provider_selections",
        "connection_catalog_imports_local",
        "provider_connections_local",
      ]);
      expect(after.filter((row) => was.has(key(row)))).toEqual(
        before.filter((row) => now.has(key(row))),
      );
      expect(`${JSON.stringify(after, null, 2)}\n`).toBe(
        readFileSync(snapshotPath, "utf8"),
      );
    } finally {
      native.close();
    }
  });

  it("gives a new install every table from the migrations alone, except the ones left to their stores", async () => {
    const native = new DatabaseSync(":memory:");
    try {
      await migrateEmbeddedSQLite(mobileMigrationDatabase(port(native)));
      const created = new Set(
        readSchema(native).map((row) => `${row.type}:${row.name}`),
      );
      const full = JSON.parse(readFileSync(snapshotPath, "utf8")) as {
        type: string;
        name: string;
      }[];
      const missing = full
        .map((row) => `${row.type}:${row.name}`)
        .filter((key) => !created.has(key));
      // Semantic search (FTS5, unreachable in the app) and the two
      // compatibility probes keep creating their own tables.
      expect(missing).toEqual([
        "index:semantic_search_conversation",
        "table:probe",
        "table:semantic_search_documents",
        "table:semantic_search_fts",
        "table:semantic_search_fts_config",
        "table:semantic_search_fts_content",
        "table:semantic_search_fts_data",
        "table:semantic_search_fts_docsize",
        "table:semantic_search_fts_idx",
        "table:semantic_search_state",
        "table:transport_probe",
      ]);
    } finally {
      native.close();
    }
  });

  it("has no table or index statement in application code that differs from the database's own", () => {
    const held = new Map(
      (
        JSON.parse(readFileSync(snapshotPath, "utf8")) as {
          type: string;
          name: string;
          sql: string | null;
        }[]
      ).map((row) => [row.name, row.sql]),
    );
    const same = (sql: string) =>
      sql.replace(/ IF NOT EXISTS/i, "").replace(/\s+/g, "");
    const drifted = collectLocalStatements()
      .filter((statement) => statement.ifNotExists && !statement.dynamic)
      .filter((statement) => {
        const stored = held.get(statement.name);
        return !stored || same(stored) !== same(statement.sql);
      })
      .map((statement) => `${statement.name} in ${statement.file}`);
    // A statement left in a store must say exactly what the migration that
    // owns the table says; otherwise the store's copy is a silent lie.
    expect(drifted).toEqual([]);
  });

  it("adds no table outside the migration chain", () => {
    // Tables that stores still create for themselves. The list only shrinks:
    // a new table goes in a migration under packages/schema.
    const allowed = new Set(
      (
        JSON.parse(readFileSync(snapshotPath, "utf8")) as {
          type: string;
          name: string;
        }[]
      ).map((row) => row.name),
    );
    allowed.add("web_research_settings_v2");
    const unknown = collectLocalStatements()
      .map((statement) => statement.name)
      .filter((name) => !allowed.has(name));
    expect(unknown).toEqual([]);
  });

  it("keeps docs/schema-inventory.md current", async () => {
    const rendered = await renderInventory();
    if (update) writeFileSync(inventoryPath, rendered);
    expect(readFileSync(inventoryPath, "utf8")).toBe(rendered);
  });
});
