import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "../packages/storage/sqlite/core/src/index";
import { AdvancedChatEngine } from "../packages/chat/engine/advanced/src/index";
import {
  SQLiteGroupConfigStore,
  defaultGroupRoomSettings,
  emptyGroupParticipant,
} from "../packages/groups/config/src/index";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const {
  GroupTurnDriver,
}: typeof import("../apps/mobile/composition/chat/group-driver") = require("../apps/mobile/composition/chat/group-driver");
const {
  createDevGroupLabPort,
  ensureDevGroupLabModel,
  DEV_GROUP_LAB_PROVIDER_ID,
}: typeof import("../apps/mobile/composition/chat/dev-group-lab") = require("../apps/mobile/composition/chat/dev-group-lab");

const conversationId = "018f0000-0000-7000-8000-000000000100";

function adapter(db: DatabaseSync): SQLiteDatabasePort {
  return {
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, ...params: SqliteBindValue[]) =>
      db.prepare(sql).run(...params),
    getFirstAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
      (db.prepare(sql).get(...params) as T | undefined) ?? null,
    getAllAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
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

const endpoint = new URL(
  process.env.LOCALLAB_LIVE_API_BASE ?? "http://127.0.0.1:11434",
);
assert(
  ["127.0.0.1", "localhost", "[::1]"].includes(endpoint.hostname) &&
    ["http:", "https:"].includes(endpoint.protocol) &&
    ["/", "/v1", "/v1/"].includes(endpoint.pathname),
  "Use a loopback OpenAI-compatible server",
);
const modelId = process.env.LOCALLAB_LIVE_MODEL ?? "qwen3-vl:2b";
let next = 1000;
const createId = () =>
  "018f0000-0000-7000-8000-" + String(next++).padStart(12, "0");
const sql = new DatabaseSync(":memory:");
const timeout = setTimeout(() => {
  console.error("Local chat timed out");
  process.exit(1);
}, 600000);
try {
  console.log(endpoint.origin, modelId);
  sql.exec(
    readFileSync(
      new URL("../packages/schema/core/001_core.sql", import.meta.url),
      "utf8",
    ),
  );
  const db = adapter(sql);
  await SQLiteGroupConfigStore.initialize(db);
  const config = new SQLiteGroupConfigStore(db);
  const groupId = createId();
  for (const id of [conversationId, groupId])
    sql
      .prepare("INSERT INTO conversations(id,title) VALUES (?, 'Local smoke')")
      .run(id);
  const binding = {
    providerConnectionId: DEV_GROUP_LAB_PROVIDER_ID,
    providerId: DEV_GROUP_LAB_PROVIDER_ID,
    modelRecordId: await ensureDevGroupLabModel(db, modelId),
    modelId,
    port: createDevGroupLabPort(endpoint.origin),
  };
  const engine = new AdvancedChatEngine({
    db,
    createId,
    retryAfterOutputLimit: false,
    context: { tokenBudget: 4096, reservedOutputTokens: 2048, policy: "roll" },
  });
  const run = await engine.send({
    conversationId,
    text: "Reply with just the number 7.",
    binding,
    parameters: { max_tokens: 2048 },
  });
  let reply = "",
    completed = false;
  for await (const event of run.events) {
    if (event.type === "TextDelta") reply += event.text;
    if (event.type === "RunFailed") throw new Error(JSON.stringify(event));
    if (event.type === "RunCompleted") completed = true;
  }
  assert(completed && reply.trim(), "Expected a streamed single-chat answer");
  console.log("Solo", reply);
  const roomId = await config.saveRoom(
    {
      id: null,
      name: "Local test",
      scenario: "Each participant repeats the requested number exactly.",
      userDisplayName: "Sam",
      conversationId: groupId,
      settings: {
        ...defaultGroupRoomSettings(),
        sharedModelId: modelId,
        responseLimitTokens: 2048,
        speakerOrder: "round-robin",
      },
      participants: ["Ada", "Grace"].map((displayName) => ({
        ...emptyGroupParticipant(),
        displayName,
      })),
    },
    createId,
  );
  const room = await config.loadRoom(roomId);
  assert(room);
  const driver = new GroupTurnDriver({
    engine,
    config,
    createId,
    runtime: { schedule: (run) => run() },
  });
  const result = await driver.startTurn({
    room,
    binding,
    history: [],
    trigger: "send",
    userText: "Both of you, reply with just the number 9.",
    presenter: {
      onStatus: (seat, status) => console.log(seat, status),
      onEntry: (entry) => console.log(entry.speakerName, entry.text),
    },
  });
  assert.equal(result.status, "completed");
  assert.deepEqual(
    result.entries.map((entry) => entry.speakerSeat),
    [-1, 0, 1],
  );
  assert(result.entries.every((entry) => entry.text.trim()));
  assert.deepEqual(
    sql
      .prepare(
        "SELECT participant_id FROM messages WHERE conversation_id=? ORDER BY sequence",
      )
      .all(groupId)
      .map((row) => row.participant_id),
    [null, ...room.participants.map((p) => p.id)],
  );
  assert.equal((await config.latestRound(roomId))?.round.status, "completed");
  console.log("PASS single chat, group replies and saved speaker order");
} finally {
  clearTimeout(timeout);
  sql.close();
}
