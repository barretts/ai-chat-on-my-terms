import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage-sqlite-core";
import { readHeaderFace } from "../../features/personas/avatar";
import {
  createChatId,
  createFirstRunChatEngine,
  initializeFirstRunChat,
  readTranscript,
} from "../first-run-chat";
import {
  insertPersonaOpening,
  personaHeaderFace,
  personaOpeningInserts,
} from "./persona-thread";

function adapter(native: DatabaseSync): SQLiteDatabasePort {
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

describe("persona thread opening", () => {
  it("inserts a set first message as a visible assistant row, not a system prefix", async () => {
    const sentence = "I am here when you are ready.";
    const prompt = "Be helpful, concise, and practical.";
    const rows = personaOpeningInserts([
      { role: "assistant", text: sentence },
      { role: "user", text: "Hi" },
    ]);
    expect(rows).toEqual([
      { role: "assistant", text: sentence },
      { role: "user", text: "Hi" },
    ]);
    expect(rows.some((row) => row.role === "system")).toBe(false);
    expect(rows[0]?.text).toBe(sentence);
    expect(rows[0]?.text.startsWith(prompt)).toBe(false);

    const native = new DatabaseSync(":memory:");
    const db = adapter(native);
    const history = await initializeFirstRunChat(db);
    const conversationId = createChatId();
    await history.allocateConversation({
      allocationKey: conversationId,
      id: conversationId,
      now: "2026-12-01T12:00:00.000Z",
      title: "Mini",
    });
    await insertPersonaOpening(
      db,
      conversationId,
      rows,
      createChatId,
      () => "2026-12-01T12:00:01.000Z",
    );
    const stored = await db.getAllAsync<{ role: string; parts_json: string }>(
      "SELECT role, parts_json FROM messages WHERE conversation_id = ? ORDER BY sequence",
      conversationId,
    );
    expect(stored.map((row) => row.role)).toEqual(["assistant", "user"]);
    const transcript = await readTranscript(
      db,
      createFirstRunChatEngine(db),
      conversationId,
    );
    expect(transcript.assistants[0]?.parts).toEqual([
      { type: "text", text: sentence },
    ]);
    expect(transcript.users.map((row) => row.text)).toEqual(["Hi"]);
  });

  it("uses the cropped circle for the header when a crop is stored", () => {
    const photo = "file:///fixture-private/mini.png";
    const crop = { centerX: 0.32, centerY: 0.4, radius: 0.18 };
    const face = personaHeaderFace({ photoUri: photo, crop });
    expect(face).toEqual(readHeaderFace({ uri: photo, crop }));
    expect(face?.crop).not.toBeNull();
    const full = personaHeaderFace({ photoUri: photo, crop: null });
    expect(full).toEqual({ uri: photo, crop: null });
  });
});
