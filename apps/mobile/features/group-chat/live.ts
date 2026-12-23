import type {
  GroupParticipantDraft,
  GroupReplyDisplay,
  GroupReplyTiming,
} from "@locallab/groups-config";
import type { GroupTranscriptEntry } from ".";

/** A seat generating right now; drives its thinking line and live text. */
export interface GroupSeatLive {
  seatIndex: number;
  displayName: string;
  accentColor: string;
  /** Cumulative streamed text; empty in complete-reply mode. */
  text: string;
}

/** The live row for a seat that has just started, before any text arrives. */
export function liveSeatFor(
  participants: readonly GroupParticipantDraft[],
  seatIndex: number,
): GroupSeatLive {
  const seat = participants[seatIndex];
  return {
    seatIndex,
    displayName:
      seat && seat.displayName.trim() !== ""
        ? seat.displayName
        : `Participant ${seatIndex + 1}`,
    accentColor: seat?.accentColor ?? "",
    text: "",
  };
}

/** A seat began generating. Seats keep the order in which they started. */
export function liveSeatStarted(
  live: readonly GroupSeatLive[],
  seat: GroupSeatLive,
): GroupSeatLive[] {
  return [...live.filter((item) => item.seatIndex !== seat.seatIndex), seat];
}

/** New cumulative text for one seat; ignored if that seat is not live. */
export function liveSeatDelta(
  live: readonly GroupSeatLive[],
  seatIndex: number,
  text: string,
): GroupSeatLive[] {
  return live.map((item) =>
    item.seatIndex === seatIndex ? { ...item, text } : item,
  );
}

/** A seat finished or failed; its reply (if any) arrives as a transcript entry. */
export function liveSeatEnded(
  live: readonly GroupSeatLive[],
  seatIndex: number,
): GroupSeatLive[] {
  return live.filter((item) => item.seatIndex !== seatIndex);
}

/**
 * After Stop, the text each cut-off seat had streamed so far, marked as
 * interrupted and listed in the round's speaking order. Seats that had not
 * produced any text leave nothing behind.
 */
export function interruptedEntries(
  live: readonly GroupSeatLive[],
  roundId: string,
  frozenOrder: readonly number[],
): GroupTranscriptEntry[] {
  const position = (seatIndex: number) => {
    const index = frozenOrder.indexOf(seatIndex);
    return index < 0 ? frozenOrder.length : index;
  };
  return live
    .filter((seat) => seat.text !== "")
    .sort((a, b) => position(a.seatIndex) - position(b.seatIndex))
    .map((seat) => ({
      id: `stopped-${roundId}-${seat.seatIndex}`,
      speakerSeat: seat.seatIndex,
      speakerName: seat.displayName,
      accentColor: seat.accentColor,
      text: `${seat.text} (interrupted)`,
    }));
}

/** What the room tells the user about how replies will arrive. */
export function replyModeCaption(input: {
  replyDisplay: GroupReplyDisplay;
  replyTiming: GroupReplyTiming;
  /** The room's model can write more than one reply at once. */
  canReplyTogether: boolean;
}): string {
  if (input.replyTiming === "together")
    return input.canReplyTogether
      ? "Everyone replies at the same time."
      : "This room's model writes one reply at a time, so replies come in turn.";
  return input.replyDisplay === "live"
    ? "Replies stream in as each participant generates."
    : "Replies appear when each participant finishes.";
}

/** Shown when one seat's reply could not be completed; the round goes on. */
export function seatFailureMessage(
  participants: readonly GroupParticipantDraft[],
  seatIndex: number,
): string {
  const name = participants[seatIndex]?.displayName.trim();
  return `${name || "Participant"} could not finish a reply.`;
}
