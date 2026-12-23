import { describe, expect, it } from "vitest";
import { emptyGroupParticipant } from "@locallab/groups-config";
import {
  interruptedEntries,
  liveSeatDelta,
  liveSeatEnded,
  liveSeatFor,
  liveSeatStarted,
  replyModeCaption,
  seatFailureMessage,
  type GroupSeatLive,
} from "./live";

const participants = [
  { ...emptyGroupParticipant(), displayName: "Ada", accentColor: "#111111" },
  { ...emptyGroupParticipant(), displayName: "  ", accentColor: "#222222" },
  { ...emptyGroupParticipant(), displayName: "Grace", accentColor: "#333333" },
];

/** Replays presenter events the way the room route applies them. */
function replay(
  events: (
    | ["thinking" | "done" | "failed", number]
    | ["delta", number, string]
  )[],
): GroupSeatLive[] {
  let live: GroupSeatLive[] = [];
  for (const event of events) {
    if (event[0] === "thinking")
      live = liveSeatStarted(live, liveSeatFor(participants, event[1]));
    else if (event[0] === "delta")
      live = liveSeatDelta(live, event[1], event[2]);
    else live = liveSeatEnded(live, event[1]);
  }
  return live;
}

describe("live seats in a group round", () => {
  it("names a seat, falling back when the name is blank or the seat is gone", () => {
    expect(liveSeatFor(participants, 0)).toEqual({
      seatIndex: 0,
      displayName: "Ada",
      accentColor: "#111111",
      text: "",
    });
    expect(liveSeatFor(participants, 1).displayName).toBe("Participant 2");
    expect(liveSeatFor(participants, 7)).toMatchObject({
      displayName: "Participant 8",
      accentColor: "",
    });
  });

  it("shows one seat at a time when seats take turns", () => {
    expect(replay([["thinking", 0]]).map((seat) => seat.seatIndex)).toEqual([
      0,
    ]);
    expect(
      replay([
        ["thinking", 0],
        ["delta", 0, "Hel"],
        ["delta", 0, "Hello"],
      ]),
    ).toMatchObject([{ seatIndex: 0, text: "Hello" }]);
    expect(
      replay([
        ["thinking", 0],
        ["done", 0],
        ["thinking", 1],
      ]).map((seat) => seat.seatIndex),
    ).toEqual([1]);
  });

  it("keeps every seat that is writing, each with its own text", () => {
    const live = replay([
      ["thinking", 0],
      ["thinking", 1],
      ["thinking", 2],
      ["delta", 2, "third"],
      ["delta", 0, "first"],
      ["done", 1],
    ]);
    expect(live.map((seat) => [seat.seatIndex, seat.text])).toEqual([
      [0, "first"],
      [2, "third"],
    ]);
  });

  it("drops a failed seat and ignores text for a seat that is not live", () => {
    expect(
      replay([
        ["thinking", 0],
        ["failed", 0],
        ["delta", 0, "late"],
      ]),
    ).toEqual([]);
  });

  it("does not list a seat twice if it starts again", () => {
    expect(
      replay([
        ["thinking", 0],
        ["delta", 0, "old"],
        ["thinking", 0],
      ]),
    ).toEqual([liveSeatFor(participants, 0)]);
  });
});

describe("a stopped round", () => {
  it("keeps what each cut-off seat had written, in speaking order", () => {
    const live = replay([
      ["thinking", 2],
      ["thinking", 0],
      ["thinking", 1],
      ["delta", 0, "from Ada"],
      ["delta", 2, "from Grace"],
    ]);
    expect(interruptedEntries(live, "round-1", [2, 0, 1])).toEqual([
      {
        id: "stopped-round-1-2",
        speakerSeat: 2,
        speakerName: "Grace",
        accentColor: "#333333",
        text: "from Grace (interrupted)",
      },
      {
        id: "stopped-round-1-0",
        speakerSeat: 0,
        speakerName: "Ada",
        accentColor: "#111111",
        text: "from Ada (interrupted)",
      },
    ]);
  });

  it("leaves nothing for seats that had not written anything", () => {
    expect(
      interruptedEntries(replay([["thinking", 0]]), "round-1", [0, 1, 2]),
    ).toEqual([]);
    expect(interruptedEntries([], "round-1", [0, 1, 2])).toEqual([]);
  });
});

describe("room captions", () => {
  it("says how replies will arrive", () => {
    const base = {
      replyTiming: "sequential",
      canReplyTogether: false,
    } as const;
    expect(replyModeCaption({ ...base, replyDisplay: "complete" })).toBe(
      "Replies appear when each participant finishes.",
    );
    expect(replyModeCaption({ ...base, replyDisplay: "live" })).toBe(
      "Replies stream in as each participant generates.",
    );
    expect(
      replyModeCaption({
        replyDisplay: "live",
        replyTiming: "together",
        canReplyTogether: true,
      }),
    ).toBe("Everyone replies at the same time.");
  });

  it("never promises replies at the same time on a one-reply model", () => {
    expect(
      replyModeCaption({
        replyDisplay: "live",
        replyTiming: "together",
        canReplyTogether: false,
      }),
    ).toBe(
      "This room's model writes one reply at a time, so replies come in turn.",
    );
  });

  it("names the seat that could not finish", () => {
    expect(seatFailureMessage(participants, 0)).toBe(
      "Ada could not finish a reply.",
    );
    expect(seatFailureMessage(participants, 1)).toBe(
      "Participant could not finish a reply.",
    );
  });
});
