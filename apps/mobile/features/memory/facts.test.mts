import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage-sqlite-core";
import {
  SQLiteMemoryStore,
  type MemoryPolicy,
} from "@locallab/personas/memory-extraction";
import { migrateSQLite } from "../../../../packages/schema/migrations/full";
import {
  defaultRememberedFacts,
  factTextForEdit,
  factsOfferedNext,
  openRememberedFact,
} from "./facts";

const ILLUSTRATION = "I'm vegetarian and I live in Lisbon.";

const id = (number: number) =>
  `0195c000-0000-7000-8000-${number.toString().padStart(12, "0")}`;

function port(database: DatabaseSync): SQLiteDatabasePort {
  return {
    execAsync: async (sql) => database.exec(sql),
    runAsync: async (sql, ...values: SqliteBindValue[]) =>
      database.prepare(sql).run(...values),
    getFirstAsync: async <T,>(sql: string, ...values: SqliteBindValue[]) =>
      (database.prepare(sql).get(...values) as T | undefined) ?? null,
    getAllAsync: async <T,>(sql: string, ...values: SqliteBindValue[]) =>
      database.prepare(sql).all(...values) as T[],
    withTransactionAsync: async (work) => {
      database.exec("BEGIN IMMEDIATE");
      try {
        await work();
        database.exec("COMMIT");
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

async function openStore() {
  const database = new DatabaseSync(":memory:");
  await migrateSQLite({
    exec: async (sql) => database.exec(sql),
    all: async <T extends Record<string, unknown>>(sql: string) =>
      database.prepare(sql).all() as T[],
    transaction: async (work) => {
      database.exec("BEGIN IMMEDIATE");
      try {
        const value = await work();
        database.exec("COMMIT");
        return value;
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
    readMigrationSource: (source) => readFile(source, "utf8"),
  });
  let sequence = 100;
  const store = new SQLiteMemoryStore(port(database), {
    deviceId: id(90),
    createId: () => id(sequence++),
  });
  await store.initialize();
  return { database, store };
}

async function nextChatPolicy(store: SQLiteMemoryStore): Promise<MemoryPolicy> {
  await store.savePreferences({
    extractionEnabled: true,
    injectionEnabled: true,
  });
  const preferences = await store.preferences();
  return {
    extract: preferences.extractionEnabled,
    inject: preferences.injectionEnabled,
    scope: { scope: "global", scopeId: null },
    includeGlobal: true,
  };
}

describe("remembered facts", () => {
  it("does not seed the sheet's example sentence", async () => {
    const production = ["facts.ts", "index.ts", "screen.tsx"]
      .map((name) =>
        readFileSync(new URL(`./${name}`, import.meta.url), "utf8"),
      )
      .join("\n");
    expect(production).not.toContain(ILLUSTRATION);
    expect(production).not.toContain("Lisbon");
    expect(defaultRememberedFacts()).toEqual([]);

    const { database, store } = await openStore();
    try {
      const policy = await nextChatPolicy(store);
      expect(policy.inject).toBe(true);
      expect(await store.list()).toEqual([]);
      expect(await store.promptContext(policy)).toBeNull();
    } finally {
      database.close();
    }
  });

  it("opens and edits a live fact and leaves a deleted fact closed", () => {
    const live = {
      deletedAt: null,
      entry: { id: id(1), content: "I prefer tea." },
    };
    const deleted = {
      deletedAt: "2026-09-26T12:00:00.000Z",
      entry: { id: id(2), content: "Old fact." },
    };
    expect(openRememberedFact([live, deleted], id(1)).entry.content).toBe(
      "I prefer tea.",
    );
    expect(() => openRememberedFact([deleted], id(2))).toThrow(
      /no longer on this device/,
    );
    expect(factTextForEdit("  I prefer coffee.  ")).toBe("I prefer coffee.");
    expect(() => factTextForEdit("   ")).toThrow(/1-1024/);
    expect(() => factTextForEdit("x".repeat(1025))).toThrow(/1-1024/);
    expect(
      factsOfferedNext([live, deleted]).map((fact) => fact.entry.id),
    ).toEqual([id(1)]);
  });

  it("omits a deleted fact from the next chat context", async () => {
    const { database, store } = await openStore();
    try {
      const policy = await nextChatPolicy(store);
      const kept = await store.createManual("I take the train to the office.");
      const saved = await store.createManual("I prefer tea in the morning.");
      const stored = await store.get(saved.entry.id);
      const opened = openRememberedFact(stored ? [stored] : [], saved.entry.id);
      expect(opened.entry.content).toBe("I prefer tea in the morning.");
      const edited = await store.edit(
        opened.entry.id,
        factTextForEdit("  I prefer coffee in the morning.  "),
      );
      const before = await store.promptContext(policy);
      expect(before?.kind).toBe("system");
      expect(before?.value).toContain("I prefer coffee in the morning.");
      expect(before?.value).toContain("I take the train to the office.");
      expect(before?.value).not.toContain("I prefer tea in the morning.");
      expect(before?.value).not.toContain(ILLUSTRATION);

      expect(await store.delete(edited.entry.id)).toBe(true);
      const next = await store.promptContext(policy);
      expect(next?.value).toContain(kept.entry.content);
      expect(next?.value ?? "").not.toContain(
        "I prefer coffee in the morning.",
      );
      expect(next?.value ?? "").not.toContain("I prefer tea in the morning.");
      expect(next?.value ?? "").not.toContain(ILLUSTRATION);
      expect(await store.get(edited.entry.id)).toBeNull();
      const tombstone = await store.get(edited.entry.id, true);
      expect(tombstone?.deletedAt).toEqual(expect.any(String));
      expect(() =>
        openRememberedFact(tombstone ? [tombstone] : [], edited.entry.id),
      ).toThrow(/no longer on this device/);
      const remaining = await store.list();
      expect(remaining.map((fact) => fact.entry.id)).toEqual([kept.entry.id]);
      expect(
        factsOfferedNext([...(tombstone ? [tombstone] : []), ...remaining]).map(
          (fact) => fact.entry.id,
        ),
      ).toEqual([kept.entry.id]);
    } finally {
      database.close();
    }
  });
});
