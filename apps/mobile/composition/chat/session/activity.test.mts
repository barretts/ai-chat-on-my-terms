import { describe, expect, it } from "vitest";
import { ChatActivity } from "./activity";

const run = (log: string[] = []) => ({
  runId: "run-1",
  stop: async () => {
    log.push("stop");
  },
});

describe("what the open chat is in the middle of", () => {
  it("starts idle", () => {
    const activity = new ChatActivity();
    expect(activity.phase).toBe("idle");
    expect(activity.busy).toBe(false);
    expect(activity.run).toBeNull();
    expect(activity.settled).toBeNull();
  });

  it("goes from preparing to streaming and back to idle over one send", () => {
    const activity = new ChatActivity();
    activity.hold();
    activity.expectSettle();
    expect(activity.phase).toBe("preparing");
    activity.runStarted(run());
    expect(activity.phase).toBe("streaming");
    activity.runEnded();
    expect(activity.phase).toBe("preparing");
    activity.release();
    activity.settle();
    expect(activity.phase).toBe("idle");
    expect(activity.busy).toBe(false);
  });

  it("stays busy while a reply is being written even after the hold is released", () => {
    const activity = new ChatActivity();
    activity.hold();
    activity.runStarted(run());
    activity.release();
    expect(activity.busy).toBe(true);
    expect(activity.phase).toBe("streaming");
  });

  it("stops the reply being written, and does nothing when there is none", async () => {
    const log: string[] = [];
    const activity = new ChatActivity();
    await activity.stopRun();
    activity.runStarted(run(log));
    await activity.stopRun();
    expect(log).toEqual(["stop"]);
  });

  it("lets a caller wait until the send has completely finished", async () => {
    const activity = new ChatActivity();
    activity.hold();
    activity.expectSettle();
    const waiting = activity.settled;
    let finished = false;
    void waiting?.then(() => {
      finished = true;
    });
    await Promise.resolve();
    expect(finished).toBe(false);
    activity.settle();
    await waiting;
    expect(finished).toBe(true);
    expect(activity.settled).toBeNull();
  });
});
