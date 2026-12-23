import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type { SqliteBindValue } from "@locallab/storage-sqlite-core";
import {
  DEFAULT_ADVANCED_PREFS,
  loadAdvancedPrefs,
  parseAdvancedPrefs,
  saveAdvancedPrefs,
} from "./advanced-prefs";

function database() {
  const native = new DatabaseSync(":memory:");
  return {
    native,
    port: {
      execAsync: async (sql: string) => {
        native.exec(sql);
      },
      runAsync: async (sql: string, ...params: SqliteBindValue[]) =>
        native.prepare(sql).run(...params),
      getFirstAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
        (native.prepare(sql).get(...params) as T | undefined) ?? null,
    },
  };
}

describe("advanced settings choices", () => {
  it("start off on a fresh install", async () => {
    expect(await loadAdvancedPrefs(database().port)).toEqual(
      DEFAULT_ADVANCED_PREFS,
    );
  });

  it("survive closing and reopening the screen", async () => {
    const { port } = database();
    const chosen = {
      advanced: true,
      showRuntimeInfo: true,
      semanticSearch: false,
    };
    await saveAdvancedPrefs(port, chosen);
    expect(await loadAdvancedPrefs(port)).toEqual(chosen);
    await saveAdvancedPrefs(port, { ...chosen, showRuntimeInfo: false });
    expect(await loadAdvancedPrefs(port)).toEqual({
      ...chosen,
      showRuntimeInfo: false,
    });
  });

  it("fall back to off for anything that is not a stored boolean", () => {
    expect(parseAdvancedPrefs(null)).toEqual(DEFAULT_ADVANCED_PREFS);
    expect(parseAdvancedPrefs("not json")).toEqual(DEFAULT_ADVANCED_PREFS);
    expect(parseAdvancedPrefs("[true]")).toEqual(DEFAULT_ADVANCED_PREFS);
    expect(
      parseAdvancedPrefs(
        JSON.stringify({ advanced: "yes", showRuntimeInfo: true, extra: 1 }),
      ),
    ).toEqual({
      advanced: false,
      showRuntimeInfo: true,
      semanticSearch: false,
    });
  });
});
