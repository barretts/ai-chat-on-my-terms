import { describe, expect, it } from "vitest";
import { createReplyTimer, type ReplyTimingEvent } from "./reply-timing";

/** Feeds events at given clock times and returns the sample. */
function time(steps: [number, ReplyTimingEvent][], createdAt = 0) {
  let clock = createdAt;
  const timer = createReplyTimer(() => clock);
  for (const [at, event] of steps) {
    clock = at;
    timer.observe(event);
  }
  return timer.sample();
}

describe("reply timing from run events", () => {
  it("measures first token from the run start and speed after the first token", () => {
    expect(
      time([
        [100, { type: "RunStarted" }],
        [400, { type: "LoadProgress" }],
        [900, { type: "TextDelta" }],
        [1500, { type: "TextDelta" }],
        [2900, { type: "Usage", outputTokens: 50 }],
        [2900, { type: "RunCompleted" }],
      ]),
    ).toEqual({ firstTokenMs: 800, tokensPerSecond: 25 });
  });

  it("counts reasoning text as the first token", () => {
    expect(
      time([
        [0, { type: "RunStarted" }],
        [200, { type: "ReasoningDelta" }],
        [700, { type: "TextDelta" }],
        [1200, { type: "Usage", outputTokens: 10 }],
        [1200, { type: "RunCompleted" }],
      ])?.firstTokenMs,
    ).toBe(200);
  });

  it("measures from when the timer was made if no start event arrives", () => {
    expect(
      time(
        [
          [350, { type: "TextDelta" }],
          [1350, { type: "Usage", outputTokens: 5 }],
          [1350, { type: "RunCompleted" }],
        ],
        50,
      ),
    ).toEqual({ firstTokenMs: 300, tokensPerSecond: 5 });
  });

  it("gives no sample for a stopped or failed reply", () => {
    for (const type of ["RunCanceled", "RunFailed"])
      expect(
        time([
          [0, { type: "RunStarted" }],
          [100, { type: "TextDelta" }],
          [500, { type: "Usage", outputTokens: 4 }],
          [500, { type }],
        ]),
      ).toBeNull();
  });

  it("gives no sample without text, without a token count, or with no time to divide by", () => {
    expect(
      time([
        [0, { type: "RunStarted" }],
        [500, { type: "Usage", outputTokens: 4 }],
        [500, { type: "RunCompleted" }],
      ]),
    ).toBeNull();
    expect(
      time([
        [0, { type: "RunStarted" }],
        [100, { type: "TextDelta" }],
        [500, { type: "RunCompleted" }],
      ]),
    ).toBeNull();
    expect(
      time([
        [0, { type: "RunStarted" }],
        [100, { type: "TextDelta" }],
        [500, { type: "Usage", outputTokens: 0 }],
        [500, { type: "RunCompleted" }],
      ]),
    ).toBeNull();
    expect(
      time([
        [0, { type: "RunStarted" }],
        [100, { type: "TextDelta" }],
        [100, { type: "Usage", outputTokens: 3 }],
        [100, { type: "RunCompleted" }],
      ]),
    ).toBeNull();
  });

  it("ignores events after the reply has ended", () => {
    expect(
      time([
        [0, { type: "RunStarted" }],
        [100, { type: "TextDelta" }],
        [1100, { type: "Usage", outputTokens: 20 }],
        [1100, { type: "RunCompleted" }],
        [9000, { type: "Usage", outputTokens: 999 }],
      ]),
    ).toEqual({ firstTokenMs: 100, tokensPerSecond: 20 });
  });
});
