import type {
  GroupParticipantDraft,
  GroupRoomSettings,
} from "@locallab/groups-config";

export type GroupPrimaryTalk =
  | "take-turns"
  | "talk-when-mentioned"
  | "choose-who-speaks";

export type GroupExtraOrder = "dice" | "topic-interest" | null;

export interface GroupTalkChoices {
  primary: GroupPrimaryTalk | null;
  extraOrder: GroupExtraOrder;
  replyToYouOnly: boolean;
  replyAtTheSameTime: boolean;
  saveMemoryOnLocalModels: boolean;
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
  {
    id: "talk-when-mentioned",
    title: "Talk when mentioned",
    sentence: "If one AI names another, that person can jump in.",
  },
  {
    id: "choose-who-speaks",
    title: "I choose who speaks",
    sentence: "Only the person you @mention replies.",
  },
];

export const GROUP_MORE_SWITCHES: readonly {
  id: "reply-to-you-only" | "reply-at-the-same-time" | "save-memory";
  title: string;
  sentence: string;
}[] = [
  {
    id: "reply-to-you-only",
    title: "Reply to you only",
    sentence: "Each AI ignores the other AIs — best for smaller models.",
  },
  {
    id: "reply-at-the-same-time",
    title: "Reply at the same time",
    sentence: "When more than one AI should answer, stream them together.",
  },
  {
    id: "save-memory",
    title: "Save memory on local models",
    sentence:
      "Unload one model before loading the next — helpful when people use different LM Studio, Ollama, or on-device models.",
  },
];

export const GROUP_MORE_ORDERS: readonly {
  id: Exclude<GroupExtraOrder, null>;
  title: string;
}[] = [
  { id: "dice", title: "Dice roll" },
  { id: "topic-interest", title: "Topic interest" },
];

export const GROUP_INFO_TITLE = "How Group Chat works";

export const GROUP_INFO_PARAGRAPHS = [
  "Invite at least two AI people into one conversation. Each can use a different model and personality.",
  "Take turns: every AI answers your message in order.",
  "Talk when mentioned: after someone replies, another AI can continue if they were named.",
  "I choose who speaks: use @Name so only that person replies.",
  "Save memory: for local models, unload the previous model before loading the next so phones and PCs with less RAM can still run a group.",
  "Tap a person in the room to change their provider and model anytime.",
] as const;

export const GROUP_INFO_DISMISS = "Got it";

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
    replyAtTheSameTime: false,
    saveMemoryOnLocalModels: false,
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
  return {
    ...base,
    conversationMode: choices.replyToYouOnly ? "independent" : "discussion",
    replyDisplay: choices.replyAtTheSameTime ? "live" : "complete",
    speakerOrder:
      choices.extraOrder === "dice"
        ? "dice"
        : choices.extraOrder === "topic-interest"
          ? "topic-interest"
          : "round-robin",
  };
}

export function choicesFromSettings(settings: GroupRoomSettings): GroupTalkChoices {
  return {
    primary:
      settings.speakerOrder === "round-robin" ? "take-turns" : null,
    extraOrder:
      settings.speakerOrder === "dice"
        ? "dice"
        : settings.speakerOrder === "topic-interest"
          ? "topic-interest"
          : null,
    replyToYouOnly: settings.conversationMode === "independent",
    replyAtTheSameTime: settings.replyDisplay === "live",
    saveMemoryOnLocalModels: false,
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

export function optionalDisplayNameErrors<T extends { participantIndex: number | null; message: string }>(
  problems: readonly T[],
): T[] {
  return problems.filter(
    (problem) =>
      !(
        problem.participantIndex === null &&
        problem.message.startsWith("Enter your display name")
      ),
  );
}
