import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage-sqlite-core";
import { platformScreenHref } from "../connections/settings-root";
import { createWidgetSnapshotPublisher } from "./snapshot-publisher";
import {
  latestWidgetValue,
  loadWidgetPrompts,
  noteWidgetRefresh,
  publishWidgetResult,
  republishStoredWidgets,
  saveWidgetPrompt,
  widgetBackgroundAvailable,
  widgetPageCopy,
} from "./prompts";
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

function bridgeDouble() {
  const bridge = {
    snapshots: [] as unknown[],
    async writeSnapshot(snapshot: unknown) {
      bridge.snapshots.push(snapshot);
    },
    async startActivity() {
      return null;
    },
    async updateActivity() {},
    async endActivity() {},
    async listActivities() {
      return [];
    },
  };
  return bridge;
}

describe("widget prompts", () => {
  it("saves a prompt and publishes the fixture result, not the prompt", async () => {
    const { db, native } = database();
    const bridge = bridgeDouble();
    const publisher = createWidgetSnapshotPublisher({ bridge });
    const prompt = "Summarize the morning in one line";
    const result = "Rain until noon, then clear.";
    const newsPrompt = "Topics: science and local weather";
    const newsResult = "A short science note.";
    try {
      const saved = await saveWidgetPrompt(db, "background", prompt);
      expect(saved.prompt).toBe(prompt);
      expect(saved.result).toBeNull();
      expect(latestWidgetValue(saved)).toBe("No content yet.");
      const echoed = await publishWidgetResult(db, publisher, {
        kind: "background",
        result: prompt,
        now: "2026-05-01T00:00:00.000Z",
      });
      expect(echoed).toBe(false);
      expect(bridge.snapshots).toHaveLength(0);

      const published = await publishWidgetResult(db, publisher, {
        kind: "background",
        result,
        now: "2026-05-01T00:00:00.000Z",
      });
      expect(published).toBe(true);
      await saveWidgetPrompt(db, "news", newsPrompt);
      const newsPublished = await publishWidgetResult(db, publisher, {
        kind: "news",
        result: newsResult,
        now: "2026-05-01T01:00:00.000Z",
      });
      expect(newsPublished).toBe(true);

      const payload = bridge.snapshots.at(-1) as {
        backgroundResult?: string | null;
        newsResult?: string | null;
      };
      const encoded = JSON.stringify(payload);
      expect(payload.backgroundResult).toBe(result);
      expect(payload.newsResult).toBe(newsResult);
      expect(encoded).toContain(result);
      expect(encoded).not.toContain(prompt);
      expect(encoded).not.toContain(newsPrompt);
      expect(payload).not.toHaveProperty("prompt");

      const stored = await loadWidgetPrompts(db);
      expect(stored.background.prompt).toBe(prompt);
      expect(stored.background.result).toBe(result);
      expect(latestWidgetValue(stored.background)).toBe(result);
      expect(latestWidgetValue(stored.news)).toBe(newsResult);

      const replaced = "A different question";
      await saveWidgetPrompt(db, "background", replaced);
      const cleared = await republishStoredWidgets(
        db,
        publisher,
        "2026-05-01T03:00:00.000Z",
      );
      expect(cleared).toBe(true);
      const clearedPayload = JSON.stringify(bridge.snapshots.at(-1));
      expect(clearedPayload).not.toContain(result);
      expect(clearedPayload).not.toContain(replaced);
      expect(clearedPayload).toContain(newsResult);

      const untouched = await noteWidgetRefresh(
        db,
        "news",
        "2026-05-01T02:00:00.000Z",
      );
      expect(untouched.result).toBe(newsResult);
      expect(untouched.prompt).toBe(newsPrompt);
      const empty = await loadWidgetPrompts(db);
      expect(
        latestWidgetValue({
          ...empty.background,
          result: null,
          prompt: "",
          refreshedAt: null,
        }),
      ).toBe("never");

      const copy = widgetPageCopy(widgetBackgroundAvailable());
      expect(widgetBackgroundAvailable()).toBe(false);
      expect(copy.intro).toMatch(/the widget updates when the app is opened/i);
      expect(
        `${copy.intro}\n${copy.backgroundHelp}\n${copy.newsHelp}`,
      ).not.toMatch(/every few hours|Upgrade|Pro\b|LM Mini|lmmini/);
      expect(platformScreenHref("widgets")).toBe("/widgets");
      expect(platformScreenHref("siri")).toBeNull();
    } finally {
      native.close();
    }
  });
});
