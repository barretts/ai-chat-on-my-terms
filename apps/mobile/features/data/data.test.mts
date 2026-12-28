import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage/sqlite-core";
import { ON_DEVICE_TARGET } from "../connections/servers";
import { defaultAdvancedKnobs } from "../connections/remote-knobs";
import {
  dataScreenHref,
  dataScreenTarget,
  settingsRows,
} from "../connections/settings-root";
import {
  ABOUT_YOU_LIMIT,
  aboutYouPrompt,
  clearAboutYou,
  loadAboutYou,
  newChatContext,
  saveAboutYou,
} from "./about";
import { analyticsChart, recordModelTiming } from "./analytics";
import { DATA_COPY } from "./copy";
import {
  cleanTemporaryStorage,
  deleteSelectedStorage,
  listStorage,
  loadStorageInventory,
  type StorageItem,
  type StoredModel,
} from "./storage";
import {
  exportAllChatsZip,
  importChatsIntoDatabase,
  readChats,
  readExportZip,
} from "./transfer";
import { withStoreTables } from "../../platform/migrated-test-database.mts";

function sqlitePort(native: DatabaseSync): SQLiteDatabasePort {
  return {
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
  };
}

function database(): { native: DatabaseSync; db: SQLiteDatabasePort } {
  const native = withStoreTables(new DatabaseSync(":memory:"));
  native.exec("PRAGMA foreign_keys = ON");
  return { native, db: sqlitePort(native) };
}

const CHAT_SQL = `
CREATE TABLE conversations (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE messages (
  id TEXT PRIMARY KEY NOT NULL,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('system', 'developer', 'user', 'assistant', 'tool')),
  parts_json TEXT NOT NULL CHECK (json_valid(parts_json)),
  sequence INTEGER NOT NULL CHECK (sequence >= 0),
  created_at TEXT NOT NULL,
  UNIQUE (conversation_id, sequence)
);
`;

describe("about you", () => {
  it("sends a 1500-character blurb with one chat and omits it from the next without a memory row", async () => {
    const { native, db } = database();
    try {
      await db.execAsync(`
        CREATE TABLE memory_items (
          id TEXT PRIMARY KEY NOT NULL,
          namespace TEXT NOT NULL DEFAULT 'default',
          content TEXT NOT NULL,
          metadata_json TEXT NOT NULL DEFAULT '{}',
          source_conversation_id TEXT,
          created_at TEXT NOT NULL DEFAULT '2026-01-01T00:00:00Z',
          updated_at TEXT NOT NULL DEFAULT '2026-01-01T00:00:00Z',
          deleted_at TEXT
        );
      `);
      await db.runAsync(
        "INSERT INTO memory_items (id, content) VALUES (?, ?)",
        "memory-1",
        "I like tea",
      );
      const overflow = `${"a".repeat(ABOUT_YOU_LIMIT)}OVERFLOW`;
      const capped = await saveAboutYou(db, { name: "Ada", blurb: overflow });
      expect(capped.blurb).toHaveLength(ABOUT_YOU_LIMIT);
      expect(capped.blurb).not.toContain("OVERFLOW");
      const marker = "I live in Lisbon ";
      const blurb = `${marker}${"b".repeat(ABOUT_YOU_LIMIT - marker.length - 1)}Z`;
      expect(Array.from(blurb)).toHaveLength(ABOUT_YOU_LIMIT);
      await saveAboutYou(db, { name: "Ada", blurb });
      const stored = await db.getFirstAsync<{ name: string; blurb: string }>(
        "SELECT name, blurb FROM about_you WHERE singleton = 1",
      );
      expect(stored).toEqual({ name: "Ada", blurb });
      await loadAboutYou(db);
      const first = newChatContext();
      expect(first).toHaveLength(1);
      expect(first[0]?.role).toBe("system");
      expect(first[0]?.text).toContain(blurb);
      expect(first[0]?.text).toContain("Ada");
      expect(aboutYouPrompt()).toContain(blurb);
      const memories = await db.getAllAsync<{ id: string; content: string }>(
        "SELECT id, content FROM memory_items",
      );
      expect(memories).toEqual([{ id: "memory-1", content: "I like tea" }]);
      await clearAboutYou(db);
      expect(newChatContext()).toEqual([]);
      expect(aboutYouPrompt()).toBe("");
      expect(aboutYouPrompt()).not.toContain("Lisbon");
      const cleared = await db.getFirstAsync<{ blurb: string }>(
        "SELECT blurb FROM about_you WHERE singleton = 1",
      );
      expect(cleared?.blurb).toBe("");
      expect(
        await db.getAllAsync("SELECT id, content FROM memory_items"),
      ).toEqual(memories);
    } finally {
      native.close();
    }
  });
});

describe("storage", () => {
  it("sorts biggest first, cleans a temp file, and deletes a model only through the catalog delete", async () => {
    const model: StoredModel = {
      catalogId: "qwen",
      blobId: "0197f100-0000-7000-8000-0000000000bb",
      name: "Qwen",
      sizeBytes: 5_000,
      sha256: "abc",
    };
    const items: StorageItem[] = [
      {
        id: "temporary:partial",
        kind: "temporary",
        name: "scratch",
        bytes: 9_000,
        path: "locallab/blobs/.model-partial-0197f100-0000-7000-8000-0000000000aa",
      },
      { id: "model:qwen", kind: "model", name: "Qwen", bytes: 5_000, model },
      {
        id: "image:1",
        kind: "image",
        name: "photo",
        bytes: 2_000,
        blobId: "img",
      },
      {
        id: "file:1",
        kind: "file",
        name: "notes.md",
        bytes: 800,
        path: "notes.md",
      },
      {
        id: "chat:1",
        kind: "chat",
        name: "Lisbon",
        bytes: 40,
        chatId: "chat-1",
      },
    ];
    expect(listStorage(items).map((item) => item.name)).toEqual([
      "Qwen",
      "photo",
      "notes.md",
      "Lisbon",
    ]);
    expect(listStorage(items).map((item) => item.kind)).toEqual([
      "model",
      "image",
      "file",
      "chat",
    ]);
    const disk = new Map(items.map((item) => [item.id, item]));
    const removed = await cleanTemporaryStorage(
      [...disk.values()],
      async (item) => {
        disk.delete(item.id);
      },
    );
    expect(removed.map((item) => item.id)).toEqual(["temporary:partial"]);
    expect([...disk.keys()].sort()).toEqual([
      "chat:1",
      "file:1",
      "image:1",
      "model:qwen",
    ]);
    const catalogDelete = vi.fn(async (stored: StoredModel) => {
      disk.delete(`model:${stored.catalogId}`);
    });
    const deleteOther = vi.fn(async (item: StorageItem) => {
      disk.delete(item.id);
    });
    await deleteSelectedStorage(
      [...disk.values()],
      ["model:qwen"],
      catalogDelete,
      deleteOther,
    );
    expect(catalogDelete).toHaveBeenCalledTimes(1);
    expect(catalogDelete).toHaveBeenCalledWith(model);
    expect(deleteOther).not.toHaveBeenCalled();
    expect(disk.has("model:qwen")).toBe(false);
    expect(disk.has("chat:1")).toBe(true);
    await deleteSelectedStorage(
      [...disk.values()],
      ["file:1", "image:1"],
      catalogDelete,
      deleteOther,
    );
    expect(catalogDelete).toHaveBeenCalledTimes(1);
    expect(disk.has("chat:1")).toBe(true);
    expect(disk.has("file:1")).toBe(false);
    const screen = await readFile(
      new URL("./screen.tsx", import.meta.url),
      "utf8",
    );
    expect(screen).toContain("deleteLocalModel,");
    expect(screen).toContain(
      "cleanTemporaryStorage(props.items, props.onRemoveTemporary)",
    );
    expect(screen).toContain('accessibilityRole="checkbox"');
    const files = await readFile(
      new URL("./device-files.ts", import.meta.url),
      "utf8",
    );
    expect(files).toContain("Refusing to remove a path that is not temporary.");
  });
});

describe("storage inventory", () => {
  it("lists a picked photo and leaves the starter persona pictures out", async () => {
    const { native, db } = database();
    native.exec(`
      DROP TABLE IF EXISTS managed_blobs; CREATE TABLE managed_blobs (
        id TEXT PRIMARY KEY NOT NULL, sha256 TEXT NOT NULL, mime_type TEXT NOT NULL,
        byte_length INTEGER NOT NULL, managed_path TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL
      );
      DROP TABLE IF EXISTS chat_attachments; CREATE TABLE chat_attachments (
        id TEXT PRIMARY KEY NOT NULL,
        blob_ref TEXT NOT NULL REFERENCES managed_blobs(id) ON DELETE CASCADE,
        descriptor_json TEXT NOT NULL CHECK(json_valid(descriptor_json))
      );
    `);
    const blob = native.prepare(
      "INSERT INTO managed_blobs VALUES (?, ?, ?, ?, ?, '2026-01-01T00:00:00Z')",
    );
    const attachment = native.prepare(
      "INSERT INTO chat_attachments VALUES (?, ?, ?)",
    );
    blob.run("avatar", "a", "image/png", 6_300, "blobs/avatar");
    blob.run("avatar-preview", "b", "image/png", 900, "blobs/avatar-preview");
    blob.run("photo", "c", "image/jpeg", 2_000, "blobs/photo");
    blob.run("loose", "d", "image/png", 100, "blobs/loose");
    blob.run("notes", "e", "text/plain", 50, "blobs/notes");
    attachment.run(
      "att-avatar",
      "avatar",
      JSON.stringify({
        name: "sunbeam.png",
        previewRef: "avatar-preview",
        metadata: { source: "bundled-avatar" },
      }),
    );
    attachment.run(
      "att-photo",
      "photo",
      JSON.stringify({ name: "holiday.jpg", metadata: {} }),
    );
    const images = (await loadStorageInventory(db)).filter(
      (item) => item.kind === "image",
    );
    expect(images.map((item) => item.blobId).sort()).toEqual([
      "loose",
      "photo",
    ]);
    expect(images.find((item) => item.blobId === "photo")?.bytes).toBe(2_000);

    // Without the attachments table every image blob is still listed.
    native.exec("DROP TABLE chat_attachments");
    expect(
      (await loadStorageInventory(db))
        .filter((item) => item.kind === "image")
        .map((item) => item.blobId)
        .sort(),
    ).toEqual(["avatar", "avatar-preview", "loose", "photo"]);
  });
});

describe("export and import", () => {
  it("exports two chats as a readable ZIP and names one bad file without dropping the good chats", async () => {
    const { native, db } = database();
    try {
      await db.execAsync(CHAT_SQL);
      const now = "2026-05-01T00:00:00.000Z";
      await db.runAsync(
        "INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)",
        "chat-one",
        "One",
        now,
        now,
      );
      await db.runAsync(
        "INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)",
        "chat-two",
        "Two",
        "2026-05-02T00:00:00.000Z",
        "2026-05-02T00:00:00.000Z",
      );
      await db.runAsync(
        "INSERT INTO messages (id, conversation_id, role, parts_json, sequence, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        "m-one",
        "chat-one",
        "user",
        JSON.stringify([{ type: "text", text: "Hello from one" }]),
        0,
        now,
      );
      await db.runAsync(
        "INSERT INTO messages (id, conversation_id, role, parts_json, sequence, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        "m-two",
        "chat-two",
        "assistant",
        JSON.stringify([{ type: "text", text: "Hello from two" }]),
        0,
        now,
      );
      const chats = await readChats(db);
      expect(chats.map((chat) => chat.title)).toEqual(["One", "Two"]);
      const zip = exportAllChatsZip(chats);
      const unzipped = unzipSync(zip);
      expect(strFromU8(unzipped["chats/chat-one.md"]!)).toContain(
        "Hello from one",
      );
      expect(strFromU8(unzipped["chats/chat-one.md"]!)).toContain("# One");
      expect(
        JSON.parse(strFromU8(unzipped["chats/chat-two.json"]!)).messages[0]
          .text,
      ).toBe("Hello from two");
      expect(readExportZip(zip)).toEqual(chats);
      let next = 0;
      const createId = () =>
        `0197f100-0000-7000-8000-${(++next).toString(16).padStart(12, "0")}`;
      const restored = await importChatsIntoDatabase(
        db,
        { name: "chats.zip", bytes: zip },
        createId,
      );
      expect(restored.badFiles).toEqual([]);
      expect(restored.titles).toEqual(["One", "Two"]);
      const lisbon = `# Lisbon

### User
I live in Lisbon.

### Assistant
Noted.
`;
      const alone = await importChatsIntoDatabase(
        db,
        { name: "lisbon.md", bytes: strToU8(lisbon) },
        createId,
      );
      expect(alone.badFiles).toEqual([]);
      expect(alone.titles).toEqual(["Lisbon"]);
      const packed = zipSync({
        "porto.md": strToU8(`# Porto\n\n### User\nNorth\n`),
        "broken.md": strToU8("this file is not a chat export"),
        "faro.md": strToU8(`# Faro\n\n**Assistant**\n\nSouth\n`),
      });
      const imported = await importChatsIntoDatabase(
        db,
        { name: "lmstudio.zip", bytes: packed },
        createId,
      );
      expect(imported.badFiles).toEqual(["broken.md"]);
      expect(imported.titles.sort()).toEqual(["Faro", "Porto"]);
      const titles = await db.getAllAsync<{ title: string }>(
        "SELECT title FROM conversations ORDER BY title",
      );
      expect(titles.map((row) => row.title)).toEqual([
        "Faro",
        "Lisbon",
        "One",
        "One",
        "Porto",
        "Two",
        "Two",
      ]);
      const lisbonMessages = await db.getAllAsync<{ parts_json: string }>(
        `SELECT parts_json FROM messages WHERE conversation_id = (
           SELECT id FROM conversations WHERE title = 'Lisbon'
         ) ORDER BY sequence`,
      );
      expect(
        lisbonMessages.map((row) => JSON.parse(row.parts_json)[0].text),
      ).toEqual(["I live in Lisbon.", "Noted."]);
    } finally {
      native.close();
    }
  });
});

describe("on-device analytics", () => {
  it("records a model's timing on device storage and charts it without a network call", async () => {
    const { native, db } = database();
    const original = globalThis.fetch;
    let networkCalls = 0;
    globalThis.fetch = async () => {
      networkCalls += 1;
      throw new Error("analytics must not use the network");
    };
    try {
      const sample = {
        modelId: "qwen",
        modelName: "Qwen 3.5",
        messages: 100,
        firstTokenMs: 1100,
        tokensPerSecond: 40,
      };
      await recordModelTiming(db, sample);
      await recordModelTiming(db, sample);
      await recordModelTiming(db, {
        modelId: "gemma",
        modelName: "Gemma 4",
        messages: 82,
        firstTokenMs: 1100,
        tokensPerSecond: 20,
      });
      const chart = await analyticsChart(db);
      const stored = await db.getFirstAsync<{ n: number }>(
        "SELECT COUNT(*) AS n FROM on_device_model_timings",
      );
      expect(stored?.n).toBe(3);
      expect(networkCalls).toBe(0);
      expect(chart.messageLabel).toBe("282 messages");
      expect(chart.firstTokenLabel).toBe("1.1 s first token");
      expect(chart.savedLabel).toBe("Saved on this device.");
      expect(chart.savedLabel.toLowerCase()).not.toContain("account");
      expect(chart.bars.map((bar) => bar.modelName)).toEqual([
        "Qwen 3.5",
        "Gemma 4",
      ]);
      expect(chart.bars[0]).toMatchObject({
        messages: 200,
        tokensPerSecond: 40,
        bar: 1,
        countLabel: "200 messages",
      });
      expect(chart.bars[1]).toMatchObject({ messages: 82, bar: 0.5 });
      const source = await readFile(
        new URL("./analytics.ts", import.meta.url),
        "utf8",
      );
      expect(source).not.toMatch(/fetch\(|XMLHttpRequest|WebSocket/);
    } finally {
      globalThis.fetch = original;
      native.close();
    }
  });
});

describe("data screen boundaries", () => {
  it("points the data rows at this screen and leaves price, backup, and the feature board out", async () => {
    const rows = settingsRows({
      advanced: false,
      status: "Ready",
      connections: [],
      checkedTarget: ON_DEVICE_TARGET,
      knobs: defaultAdvancedKnobs(),
    }).filter((row) => row.section === "data");
    expect(rows.map((row) => row.id)).toEqual([
      "data-header",
      "analytics",
      "about-you",
      "memories",
      "app-lock",
      "storage",
      "export-chats",
      "import-chats",
    ]);
    expect(dataScreenHref("about-you")).toBe("/data?section=about-you");
    expect(dataScreenHref("analytics")).toBe("/data?section=analytics");
    expect(dataScreenHref("storage")).toBe("/data?section=storage");
    expect(dataScreenHref("export-chats")).toBe("/data?section=export");
    expect(dataScreenHref("import-chats")).toBe("/data?section=import");
    expect(dataScreenTarget("cloud-backup")).toBeNull();
    expect(dataScreenTarget("memories")).toBeNull();
    expect(dataScreenTarget("app-lock")).toBeNull();
    expect(rows.find((row) => row.id === "about-you")?.href).toBe(
      "/data?section=about-you",
    );
    expect(rows.find((row) => row.id === "memories")?.href).toBeUndefined();
    expect(rows.find((row) => row.id === "app-lock")?.href).toBeUndefined();
    const sources = await Promise.all([
      readFile(new URL("./screen.tsx", import.meta.url), "utf8"),
      readFile(new URL("./copy.ts", import.meta.url), "utf8"),
      readFile(new URL("../../app/data.tsx", import.meta.url), "utf8"),
      readFile(
        new URL("../../composition/chat/screen.tsx", import.meta.url),
        "utf8",
      ),
      readFile(
        new URL("../../composition/runtime/create.ts", import.meta.url),
        "utf8",
      ),
      readFile(
        new URL("../../composition/chat/pages/settings.tsx", import.meta.url),
        "utf8",
      ),
      readFile(
        new URL("../../composition/chat/hooks/use-send.ts", import.meta.url),
        "utf8",
      ),
    ]);
    const visible = [
      ...Object.values(DATA_COPY),
      ...rows.flatMap((row) => [row.title, row.subtitle ?? ""]),
    ].join("\n");
    expect(visible).not.toMatch(/\$|FREE|Get Pro|paywall/);
    expect(visible).not.toMatch(
      /Cloud Backup|Encrypted backup|Feature Requests|votes/,
    );
    const implementation = [sources[0], sources[1], sources[2]].join("\n");
    expect(implementation).not.toMatch(
      /FREE|Get Pro|paywall|Cloud Backup|Feature Requests/,
    );
    expect(sources[5]).toContain("dataScreenTarget(id)");
    expect(sources[6]).toContain("aboutYouPrompt()");
    expect(sources[4]).toContain("loadAboutYou(database)");
    expect(sources[2]).toContain("deleteConversation");
  });
});
