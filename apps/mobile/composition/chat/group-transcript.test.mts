import { describe, expect, it } from "vitest";
import {
  defaultGroupRoomSettings,
  emptyGroupParticipant,
  type GroupRoomDraft,
} from "@locallab/groups-config";
import { roomTranscriptEntries, type RoomMessageRow } from "./group-transcript";

const room: GroupRoomDraft = {
  id: "room",
  name: "Room",
  scenario: "",
  userDisplayName: "Sam",
  conversationId: "conversation",
  settings: defaultGroupRoomSettings(),
  participants: [
    {
      ...emptyGroupParticipant(),
      id: "seat-a",
      displayName: "Ada",
      accentColor: "#111111",
    },
    {
      ...emptyGroupParticipant(),
      id: "seat-b",
      displayName: "Grace",
      accentColor: "#222222",
    },
  ],
};

const text = (value: string) => JSON.stringify([{ type: "text", text: value }]);
const row = (
  patch: Partial<RoomMessageRow> & { id: string },
): RoomMessageRow => ({
  role: "assistant",
  parts_json: text(""),
  selected_parts_json: null,
  participant_id: null,
  ...patch,
});

describe("room transcript on reopen", () => {
  it("attributes each reply to its seat and the user row to the user", () => {
    const entries = roomTranscriptEntries(
      [
        row({ id: "u1", role: "user", parts_json: text("hello") }),
        row({ id: "a1", participant_id: "seat-a", parts_json: text("hi") }),
        row({ id: "b1", participant_id: "seat-b", parts_json: text("hey") }),
      ],
      room,
    );
    expect(entries).toEqual([
      {
        id: "u1",
        speakerSeat: -1,
        speakerName: "Sam",
        accentColor: "",
        text: "hello",
      },
      {
        id: "a1",
        speakerSeat: 0,
        speakerName: "Ada",
        accentColor: "#111111",
        text: "hi",
      },
      {
        id: "b1",
        speakerSeat: 1,
        speakerName: "Grace",
        accentColor: "#222222",
        text: "hey",
      },
    ]);
  });

  it("calls the user You when the room has no display name", () => {
    expect(
      roomTranscriptEntries(
        [row({ id: "u1", role: "user", parts_json: text("hello") })],
        { ...room, userDisplayName: "  " },
      )[0]?.speakerName,
    ).toBe("You");
  });

  it("hides the topic selector's unattributed reply", () => {
    expect(
      roomTranscriptEntries(
        [row({ id: "s1", parts_json: text('{"order":[1,0]}') })],
        room,
      ),
    ).toEqual([]);
  });

  it("strips an echoed speaker prefix and skips replies with no visible text", () => {
    const entries = roomTranscriptEntries(
      [
        row({
          id: "a1",
          participant_id: "seat-a",
          parts_json: text("Ada: Ada: hi"),
        }),
        // Stopped before any text, or a reply that was only its own label.
        row({ id: "a2", participant_id: "seat-a", parts_json: text("") }),
        row({
          id: "b1",
          participant_id: "seat-b",
          parts_json: text("Grace:  "),
        }),
      ],
      room,
    );
    expect(entries.map((entry) => [entry.id, entry.text])).toEqual([
      ["a1", "hi"],
    ]);
  });

  it("uses the selected response variant over the original parts", () => {
    expect(
      roomTranscriptEntries(
        [
          row({
            id: "a1",
            participant_id: "seat-a",
            parts_json: text("first draft"),
            selected_parts_json: text("chosen"),
          }),
        ],
        room,
      )[0]?.text,
    ).toBe("chosen");
  });

  it("keeps a reply from a seat that has since been removed", () => {
    expect(
      roomTranscriptEntries(
        [
          row({
            id: "x1",
            participant_id: "gone",
            parts_json: text("still here"),
          }),
        ],
        room,
      ),
    ).toEqual([
      {
        id: "x1",
        speakerSeat: -2,
        speakerName: "Participant",
        accentColor: "",
        text: "still here",
      },
    ]);
  });
});
