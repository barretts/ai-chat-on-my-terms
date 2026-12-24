import type {
  GroupParticipantDraft,
  GroupRoomSettings,
} from "@locallab/groups-config";

// "Talk when mentioned" and "I choose who speaks" are not offered: the room
// driver has no mention routing, and both used to save as plain take-turns.
export type GroupPrimaryTalk = "take-turns";

export type GroupExtraOrder = "dice" | "topic-interest" | null;

export interface GroupTalkChoices {
  primary: GroupPrimaryTalk | null;
  extraOrder: GroupExtraOrder;
  replyToYouOnly: boolean;
  /** Text appears while a reply is being written, instead of when it ends. */
  showRepliesLive: boolean;
  /** Seats answer together. Only offered when the room's model can do it. */
  replyAtTheSameTime: boolean;
}

export const GROUP_TALK_CARDS: readonly {
  id: GroupPrimaryTalk;
  title: string;
  sentence: string;
}[] = [
  {
    id: "take-turns",
    title: "Take turns",
    sentence: "Everyone answers in order, one after another.",
  },
];

export type GroupMoreSwitchId =
  | "reply-to-you-only"
  | "show-replies-live"
  | "reply-at-the-same-time";

export interface GroupMoreSwitch {
  id: GroupMoreSwitchId;
  title: string;
  sentence: string;
}

export const GROUP_MORE_SWITCHES: readonly GroupMoreSwitch[] = [
  {
    id: "reply-to-you-only",
    title: "Reply to you only",
    sentence: "Each AI ignores the other AIs — best for smaller models.",
  },
  {
    id: "show-replies-live",
    title: "Show replies as they are written",
    sentence:
      "Text appears while each AI is still writing, instead of when it finishes.",
  },
  {
    id: "reply-at-the-same-time",
    title: "Reply at the same time",
    sentence: "When more than one AI should answer, stream them together.",
  },
];

/**
 * A model on this device writes one reply at a time, so only a room whose
 * shared model is served elsewhere can have its seats answer together.
 * On-device shared models are stored as `blob:<id>` (see groupModelChoices).
 */
export function roomModelRepliesTogether(
  sharedModelId: string | null,
): boolean {
  return sharedModelId !== null && !sharedModelId.startsWith("blob:");
}

/** The switches a room can actually honor with its current shared model. */
export function groupMoreSwitches(
  sharedModelId: string | null,
): readonly GroupMoreSwitch[] {
  return roomModelRepliesTogether(sharedModelId)
    ? GROUP_MORE_SWITCHES
    : GROUP_MORE_SWITCHES.filter(
        (option) => option.id !== "reply-at-the-same-time",
      );
}

export function moreSwitchValue(
  choices: GroupTalkChoices,
  id: GroupMoreSwitchId,
  sharedModelId: string | null,
): boolean {
  const together =
    choices.replyAtTheSameTime && roomModelRepliesTogether(sharedModelId);
  if (id === "reply-to-you-only") return choices.replyToYouOnly;
  if (id === "reply-at-the-same-time") return together;
  // Replies written together are always shown as they are written.
  return choices.showRepliesLive || together;
}

export function setMoreSwitch(
  choices: GroupTalkChoices,
  id: GroupMoreSwitchId,
  value: boolean,
): GroupTalkChoices {
  if (id === "reply-to-you-only") return { ...choices, replyToYouOnly: value };
  if (id === "reply-at-the-same-time")
    return { ...choices, replyAtTheSameTime: value };
  return {
    ...choices,
    showRepliesLive: value,
    // Turning live text off also turns off replying together, which needs it.
    replyAtTheSameTime: value ? choices.replyAtTheSameTime : false,
  };
}

export const GROUP_MORE_ORDERS: readonly {
  id: Exclude<GroupExtraOrder, null>;
  title: string;
}[] = [
  { id: "dice", title: "Dice roll" },
  { id: "topic-interest", title: "Topic interest" },
];

export const GROUP_INFO_TITLE = "How Group Chat works";

export const GROUP_INFO_PARAGRAPHS = [
  "Invite at least two AI people into one conversation. Each has its own personality; everyone in the room uses the room's one model.",
  "Take turns: every AI answers your message in order.",
] as const;

export const GROUP_INFO_DISMISS = "Got it";

/** A room without a shared model cannot run; seats do not fall back to their own. */
export const GROUP_NO_SHARED_MODEL = "No shared model";

/** Shown in the seat editor above the per-seat provider and model pickers. */
export const GROUP_SEAT_MODEL_NOTE =
  "The room's shared model answers for everyone. This person's own provider and model are saved, but are not used yet.";

/**
 * The seat editor's Drunk switch. It does two things in the group driver:
 * adds a looser, funnier, shorter-replies instruction for that person, and
 * limits what they are sent of the room to its newest messages (about 512
 * tokens). Stored history is untouched, so turning it off restores the rest.
 */
export const GROUP_SEAT_DRUNK = {
  title: "Drunk",
  sentence:
    "Looser, funnier, shorter replies, and this person only remembers the last few messages in the room. Turn it off and they remember everything again.",
  label: (name: string) => `Drunk mode for ${name.trim() || "this person"}`,
} as const;

export const GROUP_START_HINT = "Add at least 2 to start";

/** No purchase badge. Start wakes up only because two people are in the room. */
export const GROUP_SETUP_CHROME = {
  title: "New Group",
  who: "Who's in the chat?",
  invite: "Tap people below to invite them.",
  nameLabel: "Your name (optional)",
  sceneLabel: "Scene (optional)",
  proFeature: null,
} as const;

export function defaultGroupTalkChoices(): GroupTalkChoices {
  return {
    primary: "take-turns",
    extraOrder: null,
    replyToYouOnly: false,
    showRepliesLive: false,
    replyAtTheSameTime: false,
  };
}

export function groupCanStart(participantCount: number): {
  enabled: boolean;
  hint: typeof GROUP_START_HINT | null;
} {
  if (participantCount >= 2) return { enabled: true, hint: null };
  return { enabled: false, hint: GROUP_START_HINT };
}

export function selectPrimaryTalk(
  choices: GroupTalkChoices,
  primary: GroupPrimaryTalk,
): GroupTalkChoices {
  return { ...choices, primary, extraOrder: null };
}

export function selectExtraOrder(
  choices: GroupTalkChoices,
  order: Exclude<GroupExtraOrder, null>,
): GroupTalkChoices {
  return {
    ...choices,
    primary: null,
    extraOrder: choices.extraOrder === order ? null : order,
  };
}

export function settingsForChoices(
  choices: GroupTalkChoices,
  base: GroupRoomSettings,
): GroupRoomSettings {
  const together =
    choices.replyAtTheSameTime && roomModelRepliesTogether(base.sharedModelId);
  return {
    ...base,
    conversationMode: choices.replyToYouOnly ? "independent" : "discussion",
    replyDisplay: choices.showRepliesLive || together ? "live" : "complete",
    replyTiming: together ? "together" : "sequential",
    speakerOrder:
      choices.extraOrder === "dice"
        ? "dice"
        : choices.extraOrder === "topic-interest"
          ? "topic-interest"
          : "round-robin",
  };
}

export function choicesFromSettings(
  settings: GroupRoomSettings,
): GroupTalkChoices {
  return {
    primary: settings.speakerOrder === "round-robin" ? "take-turns" : null,
    extraOrder:
      settings.speakerOrder === "dice"
        ? "dice"
        : settings.speakerOrder === "topic-interest"
          ? "topic-interest"
          : null,
    replyToYouOnly: settings.conversationMode === "independent",
    showRepliesLive: settings.replyDisplay === "live",
    replyAtTheSameTime:
      settings.replyTiming === "together" &&
      roomModelRepliesTogether(settings.sharedModelId),
  };
}

export function seatProviderId(seat: GroupParticipantDraft): string | null {
  if (seat.providerConnectionId) return seat.providerConnectionId;
  const stored = seat.voice?.groupSeatConnectionId;
  return typeof stored === "string" && stored !== "" ? stored : null;
}

/** One seat's model changes. A persona seat keeps its persona and does not also become a direct model. */
export function changeSeatModel(
  participants: readonly GroupParticipantDraft[],
  index: number,
  choice: { modelId: string; providerConnectionId: string | null },
): GroupParticipantDraft[] {
  return participants.map((seat, seatIndex) => {
    if (seatIndex !== index) return seat;
    if (seat.personaId) {
      const voice = { ...(seat.voice ?? {}) };
      if (choice.providerConnectionId)
        voice.groupSeatConnectionId = choice.providerConnectionId;
      else delete voice.groupSeatConnectionId;
      return {
        ...seat,
        modelId: choice.modelId,
        providerConnectionId: null,
        voice: Object.keys(voice).length > 0 ? voice : null,
      };
    }
    return {
      ...seat,
      modelId: choice.modelId,
      providerConnectionId: choice.providerConnectionId,
    };
  });
}

export function optionalDisplayNameErrors<
  T extends { participantIndex: number | null; message: string },
>(problems: readonly T[]): T[] {
  return problems.filter(
    (problem) =>
      !(
        problem.participantIndex === null &&
        problem.message.startsWith("Enter your display name")
      ),
  );
}
