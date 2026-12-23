import type {
  GroupParticipantDraft,
  GroupRoomDraft,
} from "@locallab/groups-config";
import type { GroupTranscriptEntry } from "../../features/group-chat";
import { stripSpeakerPrefix } from "./group-driver";

/** One stored message of a room's conversation, with its selected variant. */
export interface RoomMessageRow {
  id: string;
  role: "user" | "assistant";
  parts_json: string;
  selected_parts_json: string | null;
  participant_id: string | null;
}

function partsText(json: string): string {
  const parts = JSON.parse(json) as Array<{ type?: string; text?: string }>;
  return parts
    .filter((part) => part.type === "text")
    .map((part) => part.text ?? "")
    .join("");
}

/**
 * The room transcript as shown on reopen, from the conversation's stored
 * messages in sequence order. It must read the same as the live transcript
 * the driver published: no selector rows, no speaker-name prefix, and no
 * row for a reply that was stopped or failed before any text.
 */
export function roomTranscriptEntries(
  rows: readonly RoomMessageRow[],
  room: GroupRoomDraft,
): GroupTranscriptEntry[] {
  const seatByParticipant = new Map<string, GroupParticipantDraft>();
  for (const seat of room.participants) {
    if (seat.id) seatByParticipant.set(seat.id, seat);
  }
  const entries: GroupTranscriptEntry[] = [];
  for (const row of rows) {
    if (row.role === "assistant" && row.participant_id === null) {
      // The topic-interest selector's JSON reply is an unattributed
      // assistant row: NEVER part of the room transcript (GR-06).
      continue;
    }
    const json = row.selected_parts_json ?? row.parts_json;
    if (row.role === "user") {
      entries.push({
        id: row.id,
        speakerSeat: -1,
        speakerName:
          room.userDisplayName.trim() === "" ? "You" : room.userDisplayName,
        accentColor: "",
        text: partsText(json),
      });
      continue;
    }
    const seat = seatByParticipant.get(row.participant_id ?? "");
    const speakerName = seat?.displayName.trim() || "Participant";
    const text = stripSpeakerPrefix(partsText(json), speakerName);
    if (!text.trim()) continue;
    entries.push({
      id: row.id,
      speakerSeat: seat ? room.participants.indexOf(seat) : -2,
      speakerName,
      accentColor: seat?.accentColor ?? "",
      text,
    });
  }
  return entries;
}
