import { describe, expect, it } from "vitest";
import type { RunEvent } from "@locallab/contracts/run-events";
import { OUTPUT_LIMIT_NOTICE } from "../../../features/chat-settings";
import { followReply, type ReplyView } from "./follow-reply";

async function* stream(events: readonly Record<string, unknown>[]) {
  for (const event of events) yield event as unknown as RunEvent;
}

function view(replies: (string | undefined)[] = []) {
  const shown: string[] = [];
  let note = "Context: 10 of 4096.";
  let refreshes = 0;
  const port: ReplyView = {
    stage: (text) => shown.push(`stage:${text}`),
    contextNote: (update) => {
      note = update(note);
    },
    error: (message) => shown.push(`error:${message}`),
    refresh: async () => {
      const reply = replies[Math.min(refreshes, replies.length - 1)];
      refreshes += 1;
      return reply;
    },
  };
  return {
    port,
    shown,
    note: () => note,
    refreshes: () => refreshes,
  };
}

const started = { type: "RunStarted" };
const text = { type: "TextDelta", text: "Hi" };
const completed = { type: "RunCompleted", finishReason: "stop" };

describe("following a reply to its end", () => {
  it("shows the chat again after every event and returns the last reply", async () => {
    const screen = view(["H", "Hi", "Hi there"]);
    const outcome = await followReply(
      stream([started, text, completed]),
      { nativeGguf: false },
      screen.port,
    );
    expect(outcome).toEqual({
      runFailed: false,
      runCanceled: false,
      finalAssistant: "Hi there",
      replyTiming: null,
    });
    expect(screen.refreshes()).toBe(3);
    expect(screen.shown).toEqual([]);
  });

  it("keeps the last reply text when a later read finds no reply", async () => {
    const screen = view(["Hi", undefined]);
    const outcome = await followReply(
      stream([text, completed]),
      { nativeGguf: false },
      screen.port,
    );
    expect(outcome.finalAssistant).toBe("Hi");
  });

  it("reports a failed run and says how to retry", async () => {
    const screen = view([undefined]);
    const outcome = await followReply(
      stream([
        started,
        {
          type: "RunFailed",
          error: {
            code: "network",
            message: "socket closed",
            recoverable: true,
          },
        },
      ]),
      { nativeGguf: false },
      screen.port,
    );
    expect(outcome.runFailed).toBe(true);
    expect(screen.shown).toHaveLength(1);
    expect(screen.shown[0]).toContain("Generate response");
    expect(screen.shown[0]).toContain("retry your saved message");
  });

  it("reports a stopped run without an error", async () => {
    const screen = view(["Partial"]);
    const outcome = await followReply(
      stream([started, text, { type: "RunCanceled" }]),
      { nativeGguf: true },
      screen.port,
    );
    expect(outcome).toMatchObject({
      runCanceled: true,
      runFailed: false,
      finalAssistant: "Partial",
      replyTiming: null,
    });
    expect(screen.shown).toEqual([]);
  });

  it("shows what an on-device model is doing until its first text arrives", async () => {
    const screen = view(["Hi"]);
    await followReply(
      stream([
        { type: "LoadProgress", fraction: 0.5, detail: "Loading model" },
        { type: "PromptProgress", fraction: 1, detail: "Reading the chat" },
        text,
        completed,
      ]),
      { nativeGguf: true },
      screen.port,
    );
    expect(screen.shown).toEqual([
      "stage:Loading model",
      "stage:Reading the chat",
      "stage:",
    ]);
  });

  it("ignores load progress from a server model", async () => {
    const screen = view(["Hi"]);
    await followReply(
      stream([
        { type: "LoadProgress", fraction: 0.5, detail: "Loading model" },
        text,
        completed,
      ]),
      { nativeGguf: false },
      screen.port,
    );
    expect(screen.shown).toEqual([]);
  });

  it("adds a note when the reply stopped at its token limit", async () => {
    const screen = view(["Hi"]);
    await followReply(
      stream([text, { type: "RunCompleted", finishReason: "length" }]),
      { nativeGguf: false },
      screen.port,
    );
    expect(screen.note()).toBe(`Context: 10 of 4096. ${OUTPUT_LIMIT_NOTICE}`);
  });
});
