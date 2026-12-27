import { describe, expect, it } from "vitest";
import {
  DEFAULT_ADVANCED_PREFS,
  loadAdvancedPrefs,
  parseAdvancedPrefs,
  saveAdvancedPrefs,
} from "./advanced-prefs";
import { migratedTestDatabase } from "../../platform/migrated-test-database.mts";

describe("advanced settings choices", () => {
  it("start off on a fresh install", async () => {
    const { db } = await migratedTestDatabase();
    expect(await loadAdvancedPrefs(db)).toEqual(DEFAULT_ADVANCED_PREFS);
  });

  it("survive closing and reopening the screen", async () => {
    const { db: port } = await migratedTestDatabase();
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
