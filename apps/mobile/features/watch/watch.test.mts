import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage-sqlite-core";
import { platformScreenHref } from "../connections/settings-root";
import { loadWatchSettings, saveWatchSettings, watchReach } from "./settings";
import { withStoreTables } from "../../platform/migrated-test-database.mts";

function database(): { native: DatabaseSync; db: SQLiteDatabasePort } {
  const native = withStoreTables(new DatabaseSync(":memory:"));
  return {
    native,
    db: {
      execAsync: async (sql) => {
        native.exec(sql);
      },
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
        } catch (error) {
          native.exec("ROLLBACK");
          throw error;
        }
      },
    },
  };
}

describe("watch settings", () => {
  it("persists both switches for the next time the phone reaches the watch", async () => {
    const { db, native } = database();
    try {
      expect(await loadWatchSettings(db)).toEqual({
        showPersonas: true,
        assistantBubbles: true,
      });
      expect(
        await saveWatchSettings(db, {
          showPersonas: false,
          assistantBubbles: false,
        }),
      ).toEqual({ showPersonas: false, assistantBubbles: false });
      const mixed = await saveWatchSettings(db, {
        showPersonas: true,
        assistantBubbles: false,
      });
      expect(await loadWatchSettings(db)).toEqual(mixed);
      expect(Object.keys(mixed).sort()).toEqual([
        "assistantBubbles",
        "showPersonas",
      ]);
      expect(watchReach(mixed)).toEqual({
        personaRow: true,
        replyWidth: "full",
        applies: "next-reach",
      });
      expect(
        watchReach({ showPersonas: false, assistantBubbles: true }),
      ).toEqual({
        personaRow: false,
        replyWidth: "bubble",
        applies: "next-reach",
      });
      expect(platformScreenHref("apple-watch")).toBe("/watch");
    } finally {
      native.close();
    }
  });
});
