import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { HostScopedSecretStore } from "@locallab/remote/secrets";
import type { FetchLike } from "@locallab/providers/http";
import type { RunEvent, RunRequest } from "@locallab/contracts/run-events";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage/sqlite-core";
import {
  CLOUD_CONNECTION_KINDS,
  SQLiteConnectionRepository,
  type CloudConnectionKind,
  type SavedConnection,
} from "../../features/connections";
import { draftForSheetRow } from "../../features/connections/servers";
import { createChatId } from "../first-run-chat";
import { testSavedCloudConnection } from "./cloud-connection-test";
import {
  openConnectionCatalog,
  savedConnectionRegistration,
} from "./connection-catalog";
import { supportsContextDiscovery } from "./model-context";
import { putProviderCredential } from "./provider-setup-helpers";
import { createRegisteredChatProvider } from "./providers";
import { withStoreTables } from "../../platform/migrated-test-database.mts";

const KEY = "fixture-key-never-sent-anywhere";

function sqlitePort(native: DatabaseSync): SQLiteDatabasePort {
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
      } catch (error) {
        native.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

/** A device store that outlives one SecretStore instance, like a keychain. */
function keychain() {
  const values = new Map<string, string>();
  const open = () =>
    new HostScopedSecretStore(
      {
        get: async (key) => values.get(key) ?? null,
        set: async (key, value) => {
          values.set(key, value);
        },
        delete: async (key) => {
          values.delete(key);
        },
      },
      "cloud-connections-fixture",
    );
  return { values, open };
}

/** What each provider's own API expects, taken from its public reference. */
const EXPECTED: Record<
  CloudConnectionKind,
  {
    models: string;
    chat: string;
    auth: [header: string, value: string];
    list: unknown;
  }
> = {
  openai: {
    models: "https://api.openai.com/v1/models",
    chat: "https://api.openai.com/v1/responses",
    auth: ["authorization", `Bearer ${KEY}`],
    list: { data: [{ id: "m" }] },
  },
  anthropic: {
    models: "https://api.anthropic.com/v1/models",
    chat: "https://api.anthropic.com/v1/messages",
    auth: ["x-api-key", KEY],
    list: { data: [{ id: "m" }] },
  },
  gemini: {
    models: "https://generativelanguage.googleapis.com/v1beta/models",
    chat: "https://generativelanguage.googleapis.com/v1beta/models/m:streamGenerateContent",
    auth: ["x-goog-api-key", KEY],
    list: {
      models: [
        { name: "models/m", supportedGenerationMethods: ["generateContent"] },
      ],
    },
  },
  mistral: {
    models: "https://api.mistral.ai/v1/models",
    chat: "https://api.mistral.ai/v1/chat/completions",
    auth: ["authorization", `Bearer ${KEY}`],
    list: { data: [{ id: "m" }] },
  },
  openrouter: {
    models: "https://openrouter.ai/api/v1/models",
    chat: "https://openrouter.ai/api/v1/chat/completions",
    auth: ["authorization", `Bearer ${KEY}`],
    list: { data: [{ id: "m" }] },
  },
  deepseek: {
    models: "https://api.deepseek.com/v1/models",
    chat: "https://api.deepseek.com/v1/chat/completions",
    auth: ["authorization", `Bearer ${KEY}`],
    list: { data: [{ id: "m" }] },
  },
  zai: {
    models: "https://open.bigmodel.cn/api/paas/v4/models",
    chat: "https://open.bigmodel.cn/api/paas/v4/chat/completions",
    auth: ["authorization", `Bearer ${KEY}`],
    list: { data: [{ id: "m" }] },
  },
  "vercel-gateway": {
    models: "https://ai-gateway.vercel.sh/v1/models",
    chat: "https://ai-gateway.vercel.sh/v1/chat/completions",
    auth: ["authorization", `Bearer ${KEY}`],
    // The gateway's model ids name their vendor.
    list: { data: [{ id: "acme/m" }] },
  },
};

interface Seen {
  method: string;
  url: string;
  headers: Headers;
  body: string;
}

function recordingFetch(kind: CloudConnectionKind, seen: Seen[]): FetchLike {
  return async (input, init) => {
    const url = String(input);
    seen.push({
      method: init?.method ?? "GET",
      url,
      headers: new Headers(init?.headers),
      body: typeof init?.body === "string" ? init.body : "",
    });
    if ((init?.method ?? "GET") === "GET")
      return new Response(
        JSON.stringify(
          url.endsWith("/key") ? { data: { label: "k" } } : EXPECTED[kind].list,
        ),
        { headers: { "content-type": "application/json" } },
      );
    return new Response(JSON.stringify({ error: { message: "stop here" } }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  };
}

async function savedRow(
  kind: CloudConnectionKind,
  store: ReturnType<ReturnType<typeof keychain>["open"]>,
): Promise<SavedConnection> {
  const draft = draftForSheetRow(kind);
  const credential = await putProviderCredential(store, kind, draft.host, KEY);
  return {
    id: createChatId(),
    name: draft.name,
    kind: draft.kind,
    host: draft.host,
    credentialRef: credential.ref,
    headerRefs: [],
    customHeadersEnabled: false,
    position: 0,
    createdAt: "",
    updatedAt: "",
  };
}

async function drain(events: AsyncIterable<RunEvent>): Promise<void> {
  try {
    for await (const event of events) void event;
  } catch {
    // The fake refuses the chat request; only the request shape matters here.
  }
}

describe("cloud providers saved in Settings", () => {
  for (const kind of CLOUD_CONNECTION_KINDS) {
    it(`${kind}: lists models and starts a chat at the provider's own API with the saved key`, async () => {
      const store = keychain().open();
      const row = await savedRow(kind, store);
      const model = kind === "vercel-gateway" ? "acme/m" : "m";
      const registration = savedConnectionRegistration(row, model);
      expect(registration?.kind).toBe(kind);
      expect(registration?.credentialRef).toBe(row.credentialRef);
      expect(registration?.cleartextAuthorized).toBe(false);
      expect(new URL(registration!.endpoint!).protocol).toBe("https:");

      const seen: Seen[] = [];
      const port = createRegisteredChatProvider(registration!, {
        secrets: store,
        fetch: recordingFetch(kind, seen),
      });
      const models = await port.listModels(undefined);
      expect(models).toEqual({ ok: true, value: [model] });
      const expected = EXPECTED[kind];
      expect(seen).toHaveLength(1);
      expect(seen[0]!.method).toBe("GET");
      expect(seen[0]!.url).toBe(expected.models);
      expect(seen[0]!.headers.get(expected.auth[0])).toBe(expected.auth[1]);

      seen.length = 0;
      const request: RunRequest = {
        runId: createChatId(),
        conversationId: createChatId(),
        messageId: createChatId(),
        providerConnectionId: registration!.id,
        modelId: model,
        context: [{ kind: "user", value: "hello" }],
        parameters: {},
        permittedTools: [],
        attachmentRefs: [],
        reasoning: false,
        json: false,
      };
      await drain(port.startRun(request, new AbortController().signal));
      expect(seen).toHaveLength(1);
      expect(seen[0]!.method).toBe("POST");
      expect(seen[0]!.url.split("?")[0]).toBe(expected.chat);
      expect(seen[0]!.headers.get(expected.auth[0])).toBe(expected.auth[1]);
      expect(seen[0]!.body).toContain("hello");
      // The key travels in its header only, and only to the provider.
      for (const call of seen) {
        expect(call.url).not.toContain(KEY);
        expect(call.body).not.toContain(KEY);
        expect(new URL(call.url).origin).toBe(new URL(row.host).origin);
      }
      await port.dispose?.();
    });

    it(`${kind}: Test checks the key at the provider's own address`, async () => {
      const store = keychain().open();
      const row = await savedRow(kind, store);
      const seen: Seen[] = [];
      await testSavedCloudConnection(row, store, recordingFetch(kind, seen));
      expect(seen.map((call) => call.url)).toEqual(
        kind === "openrouter"
          ? ["https://openrouter.ai/api/v1/key", EXPECTED[kind].models]
          : [EXPECTED[kind].models],
      );
      const [header, value] = EXPECTED[kind].auth;
      for (const call of seen) expect(call.headers.get(header)).toBe(value);

      const rejecting: FetchLike = async () =>
        new Response(JSON.stringify({ error: { message: "bad key" } }), {
          status: 401,
          headers: { "content-type": "application/json" },
        });
      let failure: unknown;
      await testSavedCloudConnection(row, store, rejecting).catch(
        (cause: unknown) => (failure = cause),
      );
      expect(failure).toBeInstanceOf(Error);
      expect(String((failure as Error).message)).not.toContain(KEY);

      seen.length = 0;
      await expect(
        testSavedCloudConnection(
          { ...row, credentialRef: null },
          store,
          recordingFetch(kind, seen),
        ),
      ).rejects.toThrow(/Enter an API key/);
      expect(seen).toHaveLength(0);
    });
  }

  it("keeps the key out of the database, reads it back after a restart, and deletes it", async () => {
    const device = keychain();
    const native = withStoreTables(new DatabaseSync(":memory:"));
    const db = sqlitePort(native);
    native.exec(
      "CREATE TABLE conversations (id TEXT PRIMARY KEY NOT NULL, title TEXT)",
    );
    const repo = new SQLiteConnectionRepository(db);
    const draft = draftForSheetRow("openrouter");
    const credential = await putProviderCredential(
      device.open(),
      "openrouter",
      draft.host,
      KEY,
    );
    const saved = await repo.save({
      name: draft.name,
      kind: draft.kind,
      host: draft.host,
      credentialRef: credential.ref,
    });
    const registry = await openConnectionCatalog(db);
    const registration = await registry.get(saved.id);
    expect(registration?.kind).toBe("openrouter");
    expect(registration?.endpoint).toBe("https://openrouter.ai/api/v1");
    // The address chat reads the model's context size from.
    expect(supportsContextDiscovery(registration!)).toBe(true);
    expect(registration?.credentialRef).toBe(credential.ref);

    // Only the opaque reference is in SQLite, in either table.
    const dump = JSON.stringify([
      native.prepare("SELECT * FROM provider_connections_local").all(),
      native.prepare("SELECT * FROM chat_provider_connections").all(),
    ]);
    expect(dump).toContain(credential.ref);
    expect(dump).not.toContain(KEY);

    // A new store over the same device storage still resolves the key.
    const reopened = device.open();
    expect(await reopened.resolveHeaders(draft.host, [credential.ref])).toEqual(
      { authorization: `Bearer ${KEY}` },
    );
    const seen: Seen[] = [];
    await testSavedCloudConnection(
      (await repo.list())[0]!,
      reopened,
      recordingFetch("openrouter", seen),
    );
    expect(seen.at(-1)?.headers.get("authorization")).toBe(`Bearer ${KEY}`);

    // The key is bound to its host and is gone once removed.
    await expect(
      reopened.resolveHeaders("https://example.com", [credential.ref]),
    ).rejects.toThrow();
    await reopened.remove(credential.ref);
    expect([...device.values.values()].join("\n")).not.toContain(KEY);
    await expect(
      device.open().resolveHeaders(draft.host, [credential.ref]),
    ).rejects.toThrow();
  });

  it("follows a later key or name change into the chat registration", async () => {
    const device = keychain();
    const native = withStoreTables(new DatabaseSync(":memory:"));
    const db = sqlitePort(native);
    native.exec(
      "CREATE TABLE conversations (id TEXT PRIMARY KEY NOT NULL, title TEXT)",
    );
    const repo = new SQLiteConnectionRepository(db);
    const draft = draftForSheetRow("openai");
    const saved = await repo.save({
      name: draft.name,
      kind: draft.kind,
      host: draft.host,
    });
    const registry = await openConnectionCatalog(db);
    expect((await registry.get(saved.id))?.credentialRef).toBeUndefined();
    expect((await registry.get(saved.id))?.endpoint).toBe(
      "https://api.openai.com/v1/responses",
    );
    const credential = await putProviderCredential(
      device.open(),
      "openai",
      draft.host,
      KEY,
    );
    await repo.save({
      id: saved.id,
      name: "Work OpenAI",
      kind: draft.kind,
      host: draft.host,
      credentialRef: credential.ref,
    });
    const updated = await registry.get(saved.id);
    expect(updated?.label).toBe("Work OpenAI");
    expect(updated?.credentialRef).toBe(credential.ref);
    expect(updated?.endpoint).toBe("https://api.openai.com/v1/responses");
    expect(updated?.kind).toBe("openai");
  });
});
