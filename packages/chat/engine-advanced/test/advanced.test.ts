import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { withStoreTables } from "../../../schema/migrations/test-support";
import { describe, it } from "vitest";
import type { ProviderPort } from "@locallab/contracts/ports";
import type { RunEvent, RunRequest } from "@locallab/contracts/run-events";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage/sqlite-core";
import { AdvancedChatEngine } from "../src/index.js";

const conversationId = "018f0000-0000-7000-8000-000000000100";
const binding = {
  providerConnectionId: "018f0000-0000-7000-8000-000000000101",
  providerId: "p",
  modelRecordId: "m",
  modelId: "model-v2",
};

function adapter(db: DatabaseSync): SQLiteDatabasePort {
  return {
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, ...params: SqliteBindValue[]) =>
      db.prepare(sql).run(...params),
    getFirstAsync: async <T>(sql: string, ...params: SqliteBindValue[]) =>
      (db.prepare(sql).get(...params) as T | undefined) ?? null,
    getAllAsync: async <T>(sql: string, ...params: SqliteBindValue[]) =>
      db.prepare(sql).all(...params) as T[],
    withTransactionAsync: async (work) => {
      db.exec("BEGIN IMMEDIATE");
      try {
        await work();
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

async function createDb(): Promise<DatabaseSync> {
  const db = withStoreTables(new DatabaseSync(":memory:"));
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(
    await readFile(
      new URL("../../../schema/core/001_core.sql", import.meta.url),
      "utf8",
    ),
  );
  db.exec(
    "INSERT INTO providers(id,kind,name) VALUES ('p','cloud','provider'); INSERT INTO models(id,provider_id,name) VALUES ('m','p','model');",
  );
  db.prepare("INSERT INTO conversations(id,title) VALUES (?,NULL)").run(
    conversationId,
  );
  return db;
}

function event(
  request: RunRequest,
  type: RunEvent["type"],
  sequence: number,
  extra: Record<string, unknown> = {},
): RunEvent {
  return {
    type,
    runId: request.runId,
    sequence,
    timestamp: "2026-01-01T00:00:00.000Z",
    ...extra,
  } as RunEvent;
}

function createProvider(run: ProviderPort["startRun"]): ProviderPort {
  return {
    async listModels() {
      return { ok: true, value: ["model-v2"] };
    },
    async getCapabilities() {
      return { ok: true, value: {} };
    },
    startRun: run,
  };
}

const contextOptions = {
  tokenBudget: 256,
  reservedOutputTokens: 32,
  policy: "roll" as const,
  countTokens: (messages: readonly { parts: readonly { text?: string }[] }[]) =>
    messages.reduce((n, m) => n + (m.parts[0]?.text?.length ?? 0), 0),
};

describe("advanced chat engine", () => {
  it("packs conversation history, resolves the saved conversation binding and defers short greeting titles", async () => {
    const db = await createDb();
    try {
      let seenRequest: RunRequest | undefined;
      const provider = createProvider(async function* (request) {
        seenRequest = request;
        yield event(request, "RunStarted", 0);
        yield event(request, "TextDelta", 1, { text: "hello" });
        yield event(request, "RunCompleted", 2);
      });
      const engine = new AdvancedChatEngine({
        db: adapter(db),
        context: {
          ...contextOptions,
          tokenBudget: 18,
          reservedOutputTokens: 4,
          reservedToolTokens: 3,
        },
        resolveBinding: async (_id, saved) => {
          assert.equal(saved, "m");
          return { ...binding, port: provider };
        },
      });
      db.exec(
        "CREATE TABLE IF NOT EXISTS chat_history_metadata (conversation_id TEXT PRIMARY KEY, model_id TEXT, last_used_at TEXT)",
      );
      db.prepare(
        "INSERT INTO chat_history_metadata(conversation_id,model_id) VALUES (?, 'm')",
      ).run(conversationId);
      db.prepare(
        "INSERT INTO messages(id,conversation_id,role,parts_json,sequence) VALUES (?,?,?,?,?)",
      ).run(
        "018f0000-0000-7000-8000-000000000110",
        conversationId,
        "user",
        JSON.stringify([
          { type: "text", text: "old material that should be removed" },
        ]),
        0,
      );
      const run = await engine.send({ conversationId, text: "hello there" });
      const received: RunEvent[] = [];
      for await (const value of run.events) received.push(value);
      assert.equal(
        received.filter((value) => value.type === "RunCompleted").length,
        1,
      );
      assert.equal(seenRequest?.context.at(-1)?.kind, "user");
      assert.equal(seenRequest?.context.at(-1)?.value, "hello there");
      assert.equal(seenRequest?.context.length, 1);
      assert.deepEqual(run.contextUsage.omittedMessageIds, [
        "018f0000-0000-7000-8000-000000000110",
      ]);
      const saved = db
        .prepare("SELECT parameters_json FROM runs WHERE id=?")
        .get(run.runId) as { parameters_json: string };
      assert.deepEqual(JSON.parse(saved.parameters_json).contextSummary, {
        estimatedInputTokens: run.contextUsage.inputTokens,
        chatBudget: 18,
        reservedOutputTokens: 4,
        reservedToolTokens: 3,
        omittedMessages: 1,
      });
      assert.equal(run.contextUsage.tokenBudget, 18);
      assert.equal(
        (
          db
            .prepare("SELECT title FROM conversations WHERE id=?")
            .get(conversationId) as { title: string | null }
        ).title,
        null,
      );
    } finally {
      db.close();
    }
  });

  it("generates one title and continues an abrupt response once without repeating partial output", async () => {
    const db = await createDb();
    try {
      let calls = 0;
      let continuationRequest: RunRequest | undefined;
      const port = createProvider(async function* (request) {
        calls++;
        yield event(request, "RunStarted", 0);
        if (calls === 1) {
          yield event(request, "TextDelta", 1, { text: "partial" });
          yield event(request, "RunCompleted", 2, { finishReason: "length" });
        } else {
          continuationRequest = request;
          yield event(request, "TextDelta", 1, { text: " answer" });
          yield event(request, "RunCompleted", 2, { finishReason: "stop" });
        }
      });
      let idSequence = 0x201;
      const engine = new AdvancedChatEngine({
        db: adapter(db),
        context: contextOptions,
        createId: () =>
          `018f0000-0000-7000-8000-${(idSequence++).toString(16).padStart(12, "0")}`,
        generateTitle: async () => "Generated title",
      });
      const run = await engine.send({
        conversationId,
        text: "Explain how context packing works",
        binding: { ...binding, port },
      });
      const received: RunEvent[] = [];
      for await (const value of run.events) received.push(value);
      assert.equal(calls, 2);
      assert.equal(
        received.filter((value) => value.type === "RunCompleted").length,
        1,
      );
      assert.deepEqual(
        received
          .filter((value) => value.type === "TextDelta")
          .map((value) => (value.type === "TextDelta" ? value.text : "")),
        ["partial", " answer"],
      );
      assert.ok(
        continuationRequest?.context.some(
          (value) => value.kind === "assistant" && value.value === "partial",
        ),
      );
      assert.equal(
        (
          db
            .prepare("SELECT title FROM conversations WHERE id=?")
            .get(conversationId) as { title: string }
        ).title,
        "Generated title",
      );
      const rows = db.prepare("SELECT status FROM runs").all() as Array<{
        status: string;
      }>;
      assert.deepEqual(
        rows.map((row) => row.status),
        ["completed"],
      );
    } finally {
      db.close();
    }
  });

  it("preserves a capped reply without dispatching a second request when disabled", async () => {
    const db = await createDb();
    try {
      let calls = 0;
      let idSequence = 0x240;
      const port = createProvider(async function* (request) {
        calls++;
        yield event(request, "RunStarted", 0);
        yield event(request, "TextDelta", 1, { text: "A capped reply" });
        yield event(request, "RunCompleted", 2, {
          finishReason: "max_output_tokens",
        });
      });
      const engine = new AdvancedChatEngine({
        db: adapter(db),
        context: contextOptions,
        retryAfterOutputLimit: false,
        createId: () =>
          `018f0000-0000-7000-8000-${(idSequence++).toString(16).padStart(12, "0")}`,
      });
      const run = await engine.send({
        conversationId,
        text: "Use the configured response limit",
        binding: { ...binding, port },
      });
      const received: RunEvent[] = [];
      for await (const value of run.events) received.push(value);
      assert.equal(calls, 1);
      assert.deepEqual(
        received.map((value) => value.type),
        ["RunStarted", "TextDelta", "RunCompleted"],
      );
      assert.equal(
        received[1]?.type === "TextDelta" ? received[1].text : undefined,
        "A capped reply",
      );
      const terminal = received.at(-1);
      assert.equal(
        terminal?.type === "RunCompleted" ? terminal.finishReason : undefined,
        "max_output_tokens",
      );
    } finally {
      db.close();
    }
  });

  it("does not retry after an external tool call", async () => {
    const db = await createDb();
    try {
      let calls = 0;
      const port = createProvider(async function* (request) {
        calls++;
        yield event(request, "RunStarted", 0);
        yield event(request, "ToolCall", 1, {
          invocationId: "018f0000-0000-7000-8000-000000000202",
          name: "send_email",
          input: {},
        });
      });
      const engine = new AdvancedChatEngine({
        db: adapter(db),
        context: contextOptions,
      });
      const run = await engine.send({
        conversationId,
        text: "Please send this email now",
        binding: { ...binding, port },
      });
      const received: RunEvent[] = [];
      for await (const value of run.events) received.push(value);
      assert.equal(calls, 1);
      assert.equal(
        received.filter(
          (value) =>
            value.type === "RunCompleted" ||
            value.type === "RunFailed" ||
            value.type === "RunCanceled",
        ).length,
        1,
      );
      assert.equal(received.at(-1)?.type, "RunFailed");
    } finally {
      db.close();
    }
  });
});

describe("assistant-only group turns", () => {
  const participantId = "018f0000-0000-7000-8000-000000000201";
  const roundId = "018f0000-0000-7000-8000-000000000202";

  it("packs the prepared transcript, keeps the required instruction, and attributes the seat", async () => {
    const db = await createDb();
    try {
      let captured: RunRequest | undefined;
      const port = createProvider(async function* (request) {
        captured = request;
        yield event(request, "RunStarted", 0);
        yield event(request, "TextDelta", 1, { text: "hello from Ada" });
        yield event(request, "RunCompleted", 2);
      });
      const engine = new AdvancedChatEngine({
        db: adapter(db),
        context: contextOptions,
        resolveBinding: async () => ({ ...binding, port }),
      });
      engine.beginGroupRound(conversationId, roundId);
      const run = await engine.beginAssistantTurn({
        conversationId,
        participantId,
        preparedMessages: [
          {
            id: "seat-1",
            role: "assistant",
            parts: [{ type: "text", text: "x".repeat(200) }],
          },
          {
            id: "seat-2",
            role: "assistant",
            parts: [{ type: "text", text: "y".repeat(100) }],
          },
          {
            id: "group-instruction",
            role: "user",
            parts: [{ type: "text", text: "Ada, reply to the room now." }],
          },
        ],
      });
      const received: RunEvent[] = [];
      for await (const value of run.events) received.push(value);
      assert.equal(received.at(-1)?.type, "RunCompleted");
      assert.ok(captured);
      const instruction = captured!.context.at(-1);
      assert.equal(instruction?.kind, "user");
      assert.equal(instruction?.value, "Ada, reply to the room now.");
      assert.ok(
        run.contextUsage.omittedMessageIds.includes("seat-1"),
        "oldest filler must be dropped by the token budget",
      );
      const assistant = db
        .prepare(
          "SELECT role, participant_id, parts_json FROM messages WHERE role='assistant'",
        )
        .get() as {
        role: string;
        participant_id: string | null;
        parts_json: string;
      };
      assert.equal(assistant.participant_id, participantId);
      assert.ok(assistant.parts_json.includes("hello from Ada"));
      const userRows = db
        .prepare("SELECT COUNT(*) AS n FROM messages WHERE role='user'")
        .get() as { n: number };
      assert.equal(userRows.n, 0);
      engine.endGroupRound(conversationId, roundId);
      assert.equal(engine.isGroupRoundActive(conversationId), false);
    } finally {
      db.close();
    }
  });

  it("requires the guard and rejects a second round at the advanced seam", async () => {
    const db = await createDb();
    try {
      const port = createProvider(async function* (request) {
        yield event(request, "RunStarted", 0);
        yield event(request, "RunCompleted", 1);
      });
      const engine = new AdvancedChatEngine({
        db: adapter(db),
        context: contextOptions,
        resolveBinding: async () => ({ ...binding, port }),
      });
      await assert.rejects(
        () =>
          engine.beginAssistantTurn({
            conversationId,
            participantId,
            preparedMessages: [
              {
                id: "group-instruction",
                role: "user",
                parts: [{ type: "text", text: "reply" }],
              },
            ],
          }),
        /inside a group round guard/,
      );
      engine.beginGroupRound(conversationId, roundId);
      assert.throws(
        () => engine.beginGroupRound(conversationId, roundId),
        /group round/,
      );
      await assert.rejects(
        () =>
          engine.send({
            conversationId,
            text: "while guarded",
            binding: { ...binding, port },
          }),
        /group round/,
      );
    } finally {
      db.close();
    }
  });
});
