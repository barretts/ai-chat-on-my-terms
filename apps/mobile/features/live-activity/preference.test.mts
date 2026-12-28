import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage/sqlite-core";
import { backgroundContinuation } from "@locallab/generation-lifecycle-ios";
import {
  defaultAdvancedKnobs,
  setLiveActivity,
} from "../connections/remote-knobs";
import { settingsRows } from "../connections/settings-root";
import { ON_DEVICE_TARGET } from "../connections/servers";
import {
  bindLiveActivityPersistence,
  generationHost,
  liveActivityEnabled,
  loadLiveActivity,
  resetLiveActivityMemory,
  saveLiveActivity,
  setLiveActivityEnabled,
} from "./preference";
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

describe("live activity preference", () => {
  it("stays off until the advanced switch is saved", async () => {
    resetLiveActivityMemory();
    const { db, native } = database();
    try {
      expect(defaultAdvancedKnobs().liveActivity).toBe(false);
      expect(await loadLiveActivity(db)).toBe(false);
      expect(liveActivityEnabled()).toBe(false);
      const row = settingsRows({
        advanced: true,
        status: "Ready",
        connections: [],
        checkedTarget: ON_DEVICE_TARGET,
        knobs: defaultAdvancedKnobs(),
      }).find((item) => item.id === "live-activity");
      expect(row).toMatchObject({
        title: "Live Activity",
        role: "switch",
        switchOn: false,
      });
      expect(`${row?.title ?? ""} ${row?.subtitle ?? ""}`).not.toMatch(
        /Upgrade|Pro\b|LM Mini|Dynamic Island/,
      );

      await saveLiveActivity(db, true);
      expect(await loadLiveActivity(db)).toBe(true);
      const on = settingsRows({
        advanced: true,
        status: "Ready",
        connections: [],
        checkedTarget: ON_DEVICE_TARGET,
        knobs: setLiveActivity(defaultAdvancedKnobs(), true),
      }).find((item) => item.id === "live-activity");
      expect(on?.switchOn).toBe(true);

      resetLiveActivityMemory();
      bindLiveActivityPersistence((value) => saveLiveActivity(db, value));
      await Promise.all([
        setLiveActivityEnabled(true),
        setLiveActivityEnabled(false),
      ]);
      expect(liveActivityEnabled()).toBe(false);
      expect(await loadLiveActivity(db)).toBe(false);
      resetLiveActivityMemory();
      await setLiveActivityEnabled(true);
      expect(liveActivityEnabled()).toBe(true);
      expect(generationHost("ios", false)).toBe("ios");
      expect(generationHost("android", false)).toBe("android");
      expect(generationHost("web", true)).toBe("desktop");
      expect(backgroundContinuation("ios", true)).toEqual({
        kind: "lock-screen",
      });
      expect(backgroundContinuation("android", true)).toEqual({
        kind: "notify-when-ready",
      });
      expect(backgroundContinuation("desktop", true)).toEqual({
        kind: "notify-when-ready",
      });
      expect(backgroundContinuation("ios", false)).toEqual({ kind: "stop" });
    } finally {
      resetLiveActivityMemory();
      native.close();
    }
  });
});
