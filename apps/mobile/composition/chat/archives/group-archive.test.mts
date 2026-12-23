import { describe, expect, it } from "vitest";
import { validateArchivedRooms } from "./group-archive";

const room = (settings: Record<string, unknown>) => ({
  id: "0195c000-0000-7000-8000-0000000000c1",
  name: "Main room",
  scenario: "",
  userDisplayName: "",
  settings: {
    conversationMode: "discussion",
    speakerOrder: "round-robin",
    replyDisplay: "complete",
    sharedModelId: null,
    responseLimitTokens: 256,
    ...settings,
  },
  participants: [],
});

describe("archived group room settings", () => {
  it("accepts archives written before reply timing existed", () => {
    const rooms = validateArchivedRooms([room({})]);
    expect(rooms[0]?.settings.replyTiming).toBeUndefined();
  });

  it("accepts both reply timings and rejects anything else", () => {
    for (const replyTiming of ["sequential", "together"])
      expect(
        validateArchivedRooms([room({ replyTiming })])[0]?.settings.replyTiming,
      ).toBe(replyTiming);
    expect(() => validateArchivedRooms([room({ replyTiming: "sometimes" })])).toThrow(
      "Invalid archived group room settings",
    );
  });
});
