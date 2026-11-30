import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, onTestFinished } from "vitest";
import { nodeBackupCrypto } from "@locallab/backup/node";
import type { BackupObjectStorePort } from "./client";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage-sqlite-core";
import { mobileArchiveZip } from "../../composition/chat/archives/zip";
import { createBackupClient } from "./client";
import { snapshotDatabase } from "./db-snapshot";

function fixtureDatabase(): SQLiteDatabasePort {
  const native = new DatabaseSync(":memory:");
  onTestFinished(() => native.close());
  native.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE conversations (id TEXT PRIMARY KEY, title TEXT, thumb BLOB);
    CREATE TABLE chat_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE
    );
    CREATE TABLE persona_profiles (id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE workspace_files (path TEXT PRIMARY KEY, bytes BLOB NOT NULL);

    INSERT INTO conversations VALUES ('c1', 'one', X'090807'), ('c2', NULL, NULL);
    INSERT INTO chat_messages VALUES ('m1', 'c1');
    INSERT INTO persona_profiles VALUES ('p1', 'helper');
    INSERT INTO workspace_files VALUES ('attachments/photo.png', X'0102');
  `);
  const db: SQLiteDatabasePort = {
    async execAsync(sql) {
      native.exec(sql);
    },
    async runAsync(sql, ...params) {
      return native.prepare(sql).run(...params);
    },
    async getFirstAsync<T>(sql: string, ...params: SqliteBindValue[]) {
      return (native.prepare(sql).get(...params) ?? null) as T | null;
    },
    async getAllAsync<T>(sql: string, ...params: SqliteBindValue[]) {
      return native.prepare(sql).all(...params) as T[];
    },
    async withTransactionAsync(work) {
      native.exec("BEGIN");
      try {
        await work(db);
        native.exec("COMMIT");
      } catch (error) {
        native.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return db;
}

const crypto = nodeBackupCrypto();

const FAST_KDF = {
  memoryKiB: 1024,
  iterations: 1,
  parallelism: 1,
  keyLengthBytes: 32,
};

function makeStore(): BackupObjectStorePort {
  const objects = new Map<string, Uint8Array>();
  return {
    async put(id, bytes) {
      objects.set(id, bytes);
    },
    async get(id) {
      return objects.get(id) ?? null;
    },
  };
}

function clientFor(db: SQLiteDatabasePort, store: BackupObjectStorePort) {
  return createBackupClient({
    db,
    crypto,
    zip: mobileArchiveZip,
    store,
    kdfParams: FAST_KDF,
    now: () => new Date("2026-10-14T00:00:00.000Z"),
  });
}

describe("encrypted backup client", () => {
  it("snapshots every table into sorted zip entries", async () => {
    const entries = await snapshotDatabase(fixtureDatabase());
    expect(entries.map((entry) => entry.path)).toEqual([
      "db/chat_messages.json",
      "db/conversations.json",
      "db/persona_profiles.json",
      "db/workspace_files.json",
    ]);
  });

  it("creates, uploads, downloads and restores the whole workspace", async () => {
    const store = makeStore();
    const db = fixtureDatabase();
    const client = clientFor(db, store);
    const { bytes, preview } = await client.create("longer passphrase");
    expect(preview.manifest.counts.chats).toBe(2);
    await client.upload("ws-1", bytes);
    expect(await client.download("ws-1")).toEqual(bytes);

    const mutated = fixtureDatabase();
    await mutated.runAsync('DELETE FROM "conversations"');
    await mutated.runAsync("UPDATE persona_profiles SET name = 'drift'");
    const restored = clientFor(mutated, store);
    const downloaded = await restored.download("ws-1");
    expect(downloaded).not.toBeNull();
    const after = await restored.restore(downloaded!, "longer passphrase");
    expect(after.manifest.createdAt).toBe("2026-10-14T00:00:00.000Z");
    expect(await snapshotDatabase(mutated)).toEqual(await snapshotDatabase(db));
    expect(await mutated.getAllAsync("PRAGMA foreign_key_check")).toEqual([]);
    expect(await mutated.getFirstAsync("PRAGMA foreign_keys")).toEqual({
      foreign_keys: 1,
    });
  });

  it("a wrong passphrase rejects and changes nothing in the database", async () => {
    const store = makeStore();
    const db = fixtureDatabase();
    const client = clientFor(db, store);
    const { bytes } = await client.create("right passphrase");
    const untouched = await snapshotDatabase(db);
    await expect(client.restore(bytes, "wrong passphrase")).rejects.toThrow();
    expect(await snapshotDatabase(db)).toEqual(untouched);
  });

  it("tampering with the ciphertext fails the tag check before restore", async () => {
    const store = makeStore();
    const db = fixtureDatabase();
    const client = clientFor(db, store);
    const { bytes } = await client.create("right passphrase");
    const tampered = Uint8Array.from(bytes);
    const idx = tampered.length - 5;
    tampered[idx] = (tampered[idx] ?? 0) ^ 0xff;
    const untouched = await snapshotDatabase(db);
    await expect(
      client.restore(tampered, "right passphrase"),
    ).rejects.toThrow();
    expect(await snapshotDatabase(db)).toEqual(untouched);
  });

  it("a failing row insert rolls the whole restore back", async () => {
    const store = makeStore();
    const db = fixtureDatabase();
    const client = clientFor(db, store);
    const { bytes } = await client.create("right passphrase");
    const target = fixtureDatabase();
    await target.execAsync(`
      UPDATE conversations SET title = 'target';
      CREATE TRIGGER reject_restored_persona BEFORE INSERT ON persona_profiles
      BEGIN SELECT RAISE(ABORT, 'insert failed'); END;
    `);
    const untouched = await snapshotDatabase(target);
    const targetClient = clientFor(target, store);
    await expect(
      targetClient.restore(bytes, "right passphrase"),
    ).rejects.toThrow(/insert failed/);
    expect(await snapshotDatabase(target)).toEqual(untouched);
  });

  it("rolls back a backup with an orphaned message", async () => {
    const store = makeStore();
    const source = fixtureDatabase();
    await source.execAsync(`
      PRAGMA foreign_keys = OFF;
      UPDATE conversations SET title = 'source';
      INSERT INTO chat_messages VALUES ('orphan', 'missing');
    `);
    const { bytes } = await clientFor(source, store).create("right passphrase");

    const target = fixtureDatabase();
    const untouched = await snapshotDatabase(target);
    await expect(
      clientFor(target, store).restore(bytes, "right passphrase"),
    ).rejects.toThrow(/invalid foreign-key references/);
    expect(await snapshotDatabase(target)).toEqual(untouched);
    expect(await target.getAllAsync("PRAGMA foreign_key_check")).toEqual([]);
  });
});
