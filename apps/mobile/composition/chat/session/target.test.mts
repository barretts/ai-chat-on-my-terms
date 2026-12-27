import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ProviderPort } from "@locallab/contracts/ports";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage-sqlite-core";
import {
  allocateChatConversation,
  createChatId,
  initializeFirstRunChat,
} from "../../first-run-chat";
import type { ChatProviderRegistration } from "../providers";
import {
  ChatSendBlocked,
  openChatTarget,
  type ChatTargetDeps,
  type ChatTargetInput,
} from "./target";

function database(native: DatabaseSync): SQLiteDatabasePort {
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

const port = (label: string) => ({ label }) as unknown as ProviderPort<any>;
const server: ChatProviderRegistration = {
  id: "00000000-0000-7000-8000-000000000201",
  label: "Home server",
  kind: "lmstudio",
  modelId: "qwen-small",
  endpoint: "https://home.test/v1",
};

let native: DatabaseSync;
let db: SQLiteDatabasePort;
let conversationId: string;
let calls: string[];

beforeEach(async () => {
  native = new DatabaseSync(":memory:");
  db = database(native);
  const history = await initializeFirstRunChat(db);
  conversationId = (
    await allocateChatConversation(history, "local", createChatId)
  ).conversation.id;
  calls = [];
});
afterEach(() => native.close());

function deps(overrides: Partial<ChatTargetDeps> = {}): ChatTargetDeps {
  return {
    db,
    createId: createChatId,
    resolveHeaders: async () => ({}),
    savedEndpoint: async () => null,
    requestSharing: async (endpoint) => {
      calls.push(`share ${endpoint}`);
    },
    assertActive: () => {
      calls.push("active?");
    },
    portCache: new Map(),
    ports: {
      registered: (registration, options) => {
        calls.push(
          `registered ${registration.label} tools=${options.toolsEnabled}`,
        );
        return port(`registered:${registration.id}`);
      },
      onDevice: () => port("on-device"),
      openAIEndpoint: (modelId) => port(`openai:${modelId}`),
    },
    ...overrides,
  };
}
const input = (overrides: Partial<ChatTargetInput> = {}): ChatTargetInput => ({
  selected: undefined,
  sendOnDevice: false,
  mode: "local",
  selectedModel: "",
  conversationId,
  fallbackConnectionId: "00000000-0000-7000-8000-000000000158",
  fallbackModelId: null,
  toolsEnabled: false,
  ninferThinkingControl: false,
  ...overrides,
});
const blocked = async (work: Promise<unknown>) => {
  const cause = await work.then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(cause).toBeInstanceOf(ChatSendBlocked);
  return cause as ChatSendBlocked;
};
const firstRunRow = (mode: string) =>
  native
    .prepare(
      "SELECT conversation_id, model_id, model_record_id, connection_id FROM first_run_chat_settings WHERE mode=?",
    )
    .get(mode);

describe("opening what will answer a message", () => {
  it("runs a saved connection and records its model once", async () => {
    const shared = deps();
    const first = await openChatTarget(shared, input({ selected: server }));
    expect(first).toMatchObject({
      modelId: "qwen-small",
      providerId: server.id,
      connectionId: server.id,
    });
    const again = await openChatTarget(shared, input({ selected: server }));
    expect(again.modelRecordId).toBe(first.modelRecordId);
    expect(again.port).toBe(first.port);
    expect(calls).toEqual(["registered Home server tools=false"]);
    expect(
      native
        .prepare("SELECT name, runtime, format FROM models WHERE id=?")
        .get(first.modelRecordId),
    ).toEqual({ name: "qwen-small", runtime: "remote", format: "lmstudio" });
    expect(firstRunRow("local")).toBeUndefined();
  });

  it("builds a separate port when the turn needs tools", async () => {
    const shared = deps();
    const plain = await openChatTarget(shared, input({ selected: server }));
    const tools = await openChatTarget(
      shared,
      input({ selected: server, toolsEnabled: true }),
    );
    expect(tools.port).not.toBe(plain.port);
    expect(calls).toEqual([
      "registered Home server tools=false",
      "registered Home server tools=true",
    ]);
  });

  it("stops, and says so in the chat, when the connection has no model yet", async () => {
    const cause = await blocked(
      openChatTarget(
        deps(),
        input({ selected: { ...server, modelId: "model-discovery" } }),
      ),
    );
    expect(cause.message).toBe("Choose a model in Connections before sending.");
    expect(cause.announce).toBe(true);
    expect(cause.openSetup).toBe(false);
  });

  it("stops before building anything when a saved key cannot be read", async () => {
    const cause = await blocked(
      openChatTarget(
        deps({
          resolveHeaders: async () => {
            throw new Error("keychain locked");
          },
        }),
        input({
          selected: {
            ...server,
            credentialRef: "sec_key" as NonNullable<
              ChatProviderRegistration["credentialRef"]
            >,
          },
        }),
      ),
    );
    expect(cause.announce).toBe(true);
    expect(cause.message).toContain("Read connection credentials");
    expect(cause.message).toContain("enter the key again");
    expect(calls).toEqual([]);
  });

  it("runs the installed GGUF and remembers it as the on-device choice", async () => {
    const target = await openChatTarget(
      deps(),
      input({ selectedModel: "blob-123" }),
    );
    expect(target).toMatchObject({
      modelId: "blob:blob-123",
      providerId: "00000000-0000-7000-8000-000000000026",
      connectionId: "00000000-0000-7000-8000-000000000026",
    });
    expect(firstRunRow("local")).toEqual({
      conversation_id: conversationId,
      model_id: "blob:blob-123",
      model_record_id: target.modelRecordId,
      connection_id: "00000000-0000-7000-8000-000000000026",
    });
  });

  it("asks for a model, without an error line, when no GGUF is installed", async () => {
    const cause = await blocked(openChatTarget(deps(), input()));
    expect(cause.message).toBe(
      "Install a compatible GGUF from Models before starting offline chat.",
    );
    expect(cause.announce).toBe(false);
  });

  it("uses this device when it was checked, even in a chat set up for the OpenAI endpoint", async () => {
    const target = await openChatTarget(
      deps(),
      input({ mode: "openai", sendOnDevice: true, selectedModel: "blob-9" }),
    );
    expect(target.modelId).toBe("blob:blob-9");
    expect(calls).toEqual([]);
  });

  it("opens endpoint setup when the OpenAI route was never set up", async () => {
    const cause = await blocked(
      openChatTarget(deps(), input({ mode: "openai" })),
    );
    expect(cause.message).toBe("Set up your OpenAI endpoint before sending.");
    expect(cause.openSetup).toBe(true);
    expect(cause.announce).toBe(false);
  });

  it("asks before sharing with the saved endpoint and prefers the chat's own model", async () => {
    const saved = { endpointUrl: "https://api.test/v1", modelId: "gpt-saved" };
    const target = await openChatTarget(
      deps({ savedEndpoint: async () => saved }),
      input({ mode: "openai", fallbackModelId: "gpt-chosen" }),
    );
    expect(calls).toEqual(["share https://api.test/v1", "active?"]);
    expect(target).toMatchObject({
      modelId: "gpt-chosen",
      providerId: "00000000-0000-7000-8000-000000000021",
      connectionId: "00000000-0000-7000-8000-000000000158",
    });
    expect(firstRunRow("openai")).toMatchObject({ model_id: "gpt-chosen" });
  });
});
