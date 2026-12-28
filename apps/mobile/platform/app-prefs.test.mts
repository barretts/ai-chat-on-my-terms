import { describe, expect, it } from "vitest";
import { AppPrefs } from "./app-prefs";
import { migratedTestDatabase } from "./migrated-test-database.mts";

describe("app preferences", () => {
  it("keeps a value per scope and key, replaces it, and removes it", async () => {
    const { native, db } = await migratedTestDatabase();
    try {
      const prefs = new AppPrefs(db);
      expect(await prefs.get("app", "theme")).toBeUndefined();
      await prefs.set("app", "theme", { name: "teal", dark: true });
      await prefs.set("conversation:c1", "theme", "amber");
      expect(await prefs.get("app", "theme")).toEqual({
        name: "teal",
        dark: true,
      });
      expect(await prefs.get("conversation:c1", "theme")).toBe("amber");
      await prefs.set("app", "theme", null);
      expect(await prefs.get("app", "theme")).toBeNull();
      await prefs.remove("app", "theme");
      expect(await prefs.get("app", "theme")).toBeUndefined();
      await prefs.set("conversation:c1", "font", 18);
      await prefs.removeScope("conversation:c1");
      expect(await prefs.get("conversation:c1", "theme")).toBeUndefined();
      expect(await prefs.get("conversation:c1", "font")).toBeUndefined();
    } finally {
      native.close();
    }
  });

  it("refuses a value that is not JSON and an empty scope or key", async () => {
    const { native, db } = await migratedTestDatabase();
    try {
      const prefs = new AppPrefs(db);
      await expect(prefs.set("app", "bad", undefined)).rejects.toThrow("JSON");
      await expect(prefs.set(" ", "key", 1)).rejects.toThrow("scope");
      await expect(prefs.set("app", "", 1)).rejects.toThrow("key");
    } finally {
      native.close();
    }
  });
});
