import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  applySQLiteMigrations,
  migrateEmbeddedSQLite,
} from "@locallab/schema/embedded";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage/sqlite-core";
import {
  EMBEDDED_CORE_BASELINE,
  EMBEDDED_MIGRATIONS,
} from "../../../../packages/schema/migrations/embedded-data.generated";
import { openConnectionCatalog } from "../../composition/chat/connection-catalog";
import { mobileMigrationDatabase } from "../../platform/migrations";
import {
  SQLiteChatProviderRegistry,
  SQLiteConnectionRepository,
} from "./store";

// Migration 0012 is the one step of the refactor that rewrites what the
// user saved. This builds an install as the app left it before 0012, with
// rows written the way the two old stores wrote them, upgrades it, and
// checks that Settings and the chat see exactly what they saw before.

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

const id = (n: number) =>
  `019a0000-0000-7000-8000-${String(n).padStart(12, "0")}`;
const ref = (n: number) =>
  `sec_00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const LOCAL = id(1);
const CLOUD = id(2);
const HEADERS = id(3);
const NO_ADAPTER = id(4);
const UNLINKED = id(5);
const NOT_YET_OFFERED = id(6);
const ON_DEVICE = id(7);
const BUILT_IN = id(8);
const CHAT_A = id(101);
const CHAT_B = id(102);
const CHAT_C = id(103);

type OldServer = {
  id: string;
  name: string;
  kind: string;
  host: string;
  credential_ref: string | null;
  header_refs_json: string;
  custom_headers_enabled: number;
  position: number;
  created_at: string;
  updated_at: string;
};

const servers: OldServer[] = [
  {
    id: LOCAL,
    name: "Desk Ollama",
    kind: "ollama",
    host: "http://192.168.1.20:11434",
    credential_ref: null,
    header_refs_json: "[]",
    custom_headers_enabled: 0,
    position: 0,
    created_at: "2026-11-01T10:00:00.000Z",
    updated_at: "2026-11-02T10:00:00.000Z",
  },
  {
    id: CLOUD,
    name: "OpenRouter",
    kind: "openrouter",
    host: "https://openrouter.ai",
    credential_ref: ref(1),
    header_refs_json: "[]",
    custom_headers_enabled: 0,
    position: 1,
    created_at: "2026-11-03T10:00:00.000Z",
    updated_at: "2026-11-03T10:00:00.000Z",
  },
  {
    id: HEADERS,
    name: "Proxy",
    kind: "lmstudio",
    host: "https://proxy.example",
    credential_ref: ref(2),
    header_refs_json: JSON.stringify([ref(3)]),
    custom_headers_enabled: 1,
    position: 2,
    created_at: "2026-11-04T10:00:00.000Z",
    updated_at: "2026-11-04T10:00:00.000Z",
  },
  {
    id: NO_ADAPTER,
    name: "Image server",
    kind: "comfyui",
    host: "http://192.168.1.30:8188",
    credential_ref: null,
    header_refs_json: "[]",
    custom_headers_enabled: 0,
    position: 3,
    created_at: "2026-11-05T10:00:00.000Z",
    updated_at: "2026-11-05T10:00:00.000Z",
  },
  {
    id: UNLINKED,
    name: "Removed from chat",
    kind: "ollama",
    host: "http://192.168.1.40:11434",
    credential_ref: null,
    header_refs_json: "[]",
    custom_headers_enabled: 0,
    position: 4,
    created_at: "2026-11-06T10:00:00.000Z",
    updated_at: "2026-11-06T10:00:00.000Z",
  },
  {
    id: NOT_YET_OFFERED,
    name: "Saved a minute ago",
    kind: "ollama",
    host: "http://192.168.1.50:11434",
    credential_ref: null,
    header_refs_json: "[]",
    custom_headers_enabled: 0,
    position: 5,
    created_at: "2026-11-07T10:00:00.000Z",
    updated_at: "2026-11-07T10:00:00.000Z",
  },
];

// Registrations exactly as the old code stored them: the first as the
// Settings store rewrote it after an edit (no `favorite` key), the others as
// the registry saved them.
const registrations: { json: Record<string, unknown>; updatedAt: string }[] = [
  {
    json: {
      id: LOCAL,
      label: "Desk Ollama",
      kind: "ollama",
      modelId: "llama3.2:3b",
      endpoint: "http://192.168.1.20:11434",
      cleartextAuthorized: true,
      allowCrossProviderRouting: false,
    },
    updatedAt: "2026-11-02T10:00:00.000Z",
  },
  {
    json: {
      id: CLOUD,
      label: "OpenRouter",
      kind: "openrouter",
      modelId: "anthropic/claude-sonnet",
      endpoint: "https://openrouter.ai/api/v1",
      credentialRef: ref(1),
      cleartextAuthorized: false,
      allowCrossProviderRouting: true,
      favorite: true,
    },
    updatedAt: "2026-11-03T11:00:00.000Z",
  },
  {
    json: {
      id: HEADERS,
      label: "Proxy",
      kind: "lmstudio",
      modelId: "model-discovery",
      endpoint: "https://proxy.example",
      credentialRef: ref(2),
      headerRefs: [ref(3)],
      cleartextAuthorized: false,
      allowCrossProviderRouting: false,
      favorite: false,
    },
    updatedAt: "2026-11-04T10:00:00.000Z",
  },
  {
    json: {
      id: ON_DEVICE,
      label: "Qwen 3 4B",
      kind: "local-gguf",
      modelId: `blob:${id(900)}`,
      cleartextAuthorized: false,
      allowCrossProviderRouting: false,
      favorite: false,
    },
    updatedAt: "2026-11-08T10:00:00.000Z",
  },
  {
    json: {
      id: BUILT_IN,
      label: "Built in",
      kind: "compatible",
      modelId: "default-model",
      endpoint: "https://built-in.example/v1",
      credentialRef: ref(4),
      cleartextAuthorized: false,
      allowCrossProviderRouting: false,
      favorite: false,
    },
    updatedAt: "2026-10-01T10:00:00.000Z",
  },
];

async function installBefore0012() {
  const native = new DatabaseSync(":memory:");
  native.exec("PRAGMA foreign_keys=ON");
  const db = port(native);
  await applySQLiteMigrations(
    mobileMigrationDatabase(db),
    EMBEDDED_MIGRATIONS.slice(0, 11),
    { baseline: EMBEDDED_CORE_BASELINE },
  );
  for (const chat of [CHAT_A, CHAT_B, CHAT_C])
    native
      .prepare("INSERT INTO conversations (id, title) VALUES (?, 'Chat')")
      .run(chat);
  for (const row of servers)
    native
      .prepare(
        "INSERT INTO provider_connections_local (id,name,kind,host,credential_ref,header_refs_json,custom_headers_enabled,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
      )
      .run(...Object.values(row));
  for (const row of registrations)
    native
      .prepare(
        "INSERT INTO chat_provider_connections (id,registration_json,updated_at) VALUES (?,?,?)",
      )
      .run(row.json.id as string, JSON.stringify(row.json), row.updatedAt);
  for (const imported of [LOCAL, CLOUD, HEADERS, UNLINKED])
    native
      .prepare(
        "INSERT INTO connection_catalog_imports_local (connection_id,imported_at) VALUES (?, '2026-11-06T10:00:00.000Z')",
      )
      .run(imported);
  for (const [chat, connection] of [
    [CHAT_A, LOCAL],
    [CHAT_B, CLOUD],
    [CHAT_C, ON_DEVICE],
  ])
    native
      .prepare(
        "INSERT INTO chat_provider_selections (conversation_id,connection_id) VALUES (?,?)",
      )
      .run(chat, connection);
  return { native, db };
}

const dump = (native: DatabaseSync, table: string) =>
  native.prepare(`SELECT * FROM ${table} ORDER BY 1`).all();

describe("migration 0012: one connections table", () => {
  it("shows Settings and the chat exactly what the two old tables held", async () => {
    const { native, db } = await installBefore0012();
    try {
      const oldTables = [
        "provider_connections_local",
        "chat_provider_connections",
        "chat_provider_selections",
        "connection_catalog_imports_local",
      ];
      const before = oldTables.map((table) => dump(native, table));
      // Up to 0012 only: 0014 later drops the old tables.
      await applySQLiteMigrations(
        mobileMigrationDatabase(db),
        EMBEDDED_MIGRATIONS.slice(0, 12),
        { baseline: EMBEDDED_CORE_BASELINE },
      );

      // Settings > Servers: the same rows in the same order. Only a server
      // with a chat half takes that half's last-changed time.
      const repository = new SQLiteConnectionRepository(db);
      const linkedUpdatedAt = new Map(
        registrations.map((row) => [row.json.id, row.updatedAt]),
      );
      expect(await repository.list()).toEqual(
        servers.map((row) => ({
          id: row.id,
          name: row.name,
          kind: row.kind,
          host: row.host,
          credentialRef: row.credential_ref,
          headerRefs: JSON.parse(row.header_refs_json),
          customHeadersEnabled: row.custom_headers_enabled === 1,
          position: row.position,
          createdAt: row.created_at,
          updatedAt: linkedUpdatedAt.get(row.id) ?? row.updated_at,
        })),
      );

      // The chat: every registration, field for field, in the old order
      // (favorites first, then most recently changed). A registration
      // stored without a `favorite` key reads as not a favorite.
      const registry = new SQLiteChatProviderRegistry(db);
      const expected = [...registrations]
        .sort(
          (a, b) =>
            Number(b.json.favorite === true) -
              Number(a.json.favorite === true) ||
            b.updatedAt.localeCompare(a.updatedAt),
        )
        .map((row) => ({ ...row.json, favorite: row.json.favorite === true }));
      expect(await registry.list()).toEqual(expected);
      for (const row of expected)
        expect(await registry.get(row.id as string)).toEqual(row);

      // Each chat still uses the connection it used.
      expect((await registry.selected(CHAT_A))?.id).toBe(LOCAL);
      expect((await registry.selected(CHAT_B))?.id).toBe(CLOUD);
      expect((await registry.selected(CHAT_C))?.id).toBe(ON_DEVICE);

      // Servers without a chat half have none.
      for (const without of [NO_ADAPTER, UNLINKED, NOT_YET_OFFERED])
        expect(await registry.get(without)).toBeUndefined();

      // 0012 leaves the old tables exactly as they were.
      expect(oldTables.map((table) => dump(native, table))).toEqual(before);
      expect(native.prepare("PRAGMA foreign_key_check").all()).toEqual([]);

      // The rest of the chain drops them (0014) and changes nothing the
      // app reads.
      expect(await migrateEmbeddedSQLite(mobileMigrationDatabase(db))).toBe(
        EMBEDDED_MIGRATIONS.length,
      );
      expect(
        native
          .prepare(
            `SELECT name FROM sqlite_master WHERE name IN (${oldTables.map(() => "?").join(",")})`,
          )
          .all(...oldTables),
      ).toEqual([]);
      expect(await registry.list()).toEqual(expected);
      expect((await registry.selected(CHAT_A))?.id).toBe(LOCAL);
      expect(native.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    } finally {
      native.close();
    }
  });

  it("offers the chat half only to the server that had not been offered it", async () => {
    const { native, db } = await installBefore0012();
    try {
      await migrateEmbeddedSQLite(mobileMigrationDatabase(db));
      const registry = await openConnectionCatalog(db);
      expect(await registry.get(NOT_YET_OFFERED)).toMatchObject({
        kind: "ollama",
        modelId: "model-discovery",
        endpoint: "http://192.168.1.50:11434",
        cleartextAuthorized: false,
      });
      // Removed from the chat by the user before the upgrade: stays removed.
      expect(await registry.get(UNLINKED)).toBeUndefined();
      // No chat adapter for this kind.
      expect(await registry.get(NO_ADAPTER)).toBeUndefined();
      // Running it again changes nothing.
      const once = dump(native, "connections");
      await openConnectionCatalog(db);
      expect(dump(native, "connections")).toEqual(once);
    } finally {
      native.close();
    }
  });

  it("keeps working after the upgrade: edit, choose a model, remove, delete", async () => {
    const { native, db } = await installBefore0012();
    try {
      await migrateEmbeddedSQLite(mobileMigrationDatabase(db));
      const repository = new SQLiteConnectionRepository(db);
      const registry = new SQLiteChatProviderRegistry(db);

      // Renaming a server renames it in the chat and keeps its model, its
      // unencrypted-HTTP grant (same host) and the chat that uses it.
      await repository.save({
        id: LOCAL,
        name: "Desk",
        kind: "ollama",
        host: "http://192.168.1.20:11434",
      });
      expect(await registry.get(LOCAL)).toMatchObject({
        label: "Desk",
        modelId: "llama3.2:3b",
        cleartextAuthorized: true,
      });
      expect((await registry.selected(CHAT_A))?.id).toBe(LOCAL);

      // Choosing a model changes only the model.
      const cloud = (await registry.get(CLOUD))!;
      await registry.save({ ...cloud, modelId: "openai/gpt" });
      expect(await registry.get(CLOUD)).toEqual({
        ...cloud,
        modelId: "openai/gpt",
      });
      expect((await repository.list())[1]).toMatchObject({
        name: "OpenRouter",
        credentialRef: ref(1),
      });

      // Removing a server from the chat keeps it in Settings.
      await registry.remove(HEADERS, CHAT_A);
      expect(await registry.get(HEADERS)).toBeUndefined();
      expect((await repository.list()).map((row) => row.id)).toContain(HEADERS);

      // A connection a chat is using cannot be removed from that chat.
      await expect(registry.remove(LOCAL, CHAT_A)).rejects.toThrow(
        "Choose another provider",
      );

      // Deleting a server deletes it everywhere and frees its chats.
      await repository.delete(CLOUD);
      expect(await registry.get(CLOUD)).toBeUndefined();
      expect(await registry.selected(CHAT_B)).toBeUndefined();
      expect(native.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    } finally {
      native.close();
    }
  });

  it("opens even when an old row is not what the app would have written", async () => {
    const { native, db } = await installBefore0012();
    try {
      const odd = id(50);
      const empty = id(51);
      native
        .prepare(
          "INSERT INTO chat_provider_connections (id,registration_json,updated_at) VALUES (?,?,?), (?,?,?)",
        )
        .run(
          odd,
          JSON.stringify({
            id: odd,
            label: "Odd",
            kind: "ollama",
            modelId: "m",
            headerRefs: "not-a-list",
            cleartextAuthorized: "yes",
            favorite: 7,
          }),
          "2026-11-09T10:00:00.000Z",
          empty,
          "{}",
          "2026-11-09T10:00:00.000Z",
        );
      native
        .prepare(
          "UPDATE chat_provider_selections SET connection_id=? WHERE conversation_id=?",
        )
        .run(empty, CHAT_C);
      native
        .prepare(
          "UPDATE provider_connections_local SET header_refs_json='oops' WHERE id=?",
        )
        .run(NO_ADAPTER);
      await migrateEmbeddedSQLite(mobileMigrationDatabase(db));
      const registry = new SQLiteChatProviderRegistry(db);
      expect(await registry.get(odd)).toEqual({
        id: odd,
        label: "Odd",
        kind: "ollama",
        modelId: "m",
        cleartextAuthorized: false,
        allowCrossProviderRouting: false,
        favorite: false,
      });
      // A registration with no kind or model could never answer; it and the
      // choice of it are not carried over.
      expect(await registry.get(empty)).toBeUndefined();
      expect(await registry.selected(CHAT_C)).toBeUndefined();
      expect(
        (await new SQLiteConnectionRepository(db).list()).find(
          (row) => row.id === NO_ADAPTER,
        )?.headerRefs,
      ).toEqual([]);
    } finally {
      native.close();
    }
  });
});
