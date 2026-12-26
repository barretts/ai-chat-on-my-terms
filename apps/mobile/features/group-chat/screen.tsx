import { useState } from "react";
import { Image, ScrollView, View } from "react-native";
import { Text, TextInput, useTheme } from "react-native-paper";
import {
  NativeButton,
  NativeSurface,
  VisibleSwitch as Switch,
  containerEdgeColor,
} from "@locallab/ui-native-primitives";
import type { SpeechOutputPort } from "@locallab/audio-session";
import type {
  GroupReplyDisplay,
  GroupReplyTiming,
  GroupRoomDraft,
} from "@locallab/groups-config";
import { ErrorNotice } from "../diagnostics/error-notice";
import { RichMarkdown } from "../transcript/rich/renderer";
import type { StudioPaperTheme } from "../themes";
import {
  groupSpeakQueue,
  playGroupSpeakQueue,
  SEAT_TOOLS,
  seatWithTools,
  type GroupSpeakStatus,
  type GroupTranscriptEntry,
} from ".";
import { replyModeCaption, type GroupSeatLive } from "./live";
import { notifyTodo, useAnnouncedState } from "../feedback/notice";

export type { GroupSeatLive } from "./live";

/** Send/Pass/Ask/Stop turn controller (GR-05): one action per tap. */
export interface GroupChatController {
  /** A round is generating seats right now. */
  running: boolean;
  /** Pass only makes sense once the room has content. */
  hasConversation: boolean;
  /** A stored round never finished; input stays locked until a fresh round. */
  staleRound: boolean;
  replyDisplay: GroupReplyDisplay;
  replyTiming: GroupReplyTiming;
  /** The room's model can write more than one reply at once. */
  canReplyTogether: boolean;
  onSend(text: string): void;
  onPass(): void;
  onStop(): void;
  onStartNewRound(): void;
}

export interface GroupChatScreenProps {
  room: GroupRoomDraft;
  entries: readonly GroupTranscriptEntry[];
  speech: SpeechOutputPort;
  controller: GroupChatController;
  /** Every seat generating right now, in the order they started. */
  live: readonly GroupSeatLive[];
  queuedSeats?: readonly number[];
  /** Ask routes one direct request to a participant (composer text optional). */
  onAsk: (seatIndex: number, text: string) => void;
  /** Per-seat tool permission; never a global toggle (GR-04). */
  onToolsToggle: (participants: GroupRoomDraft["participants"]) => void;
  onScenarioChanged?: (scenario: string) => void;
  /** Resolved seat photos indexed by seat index (persona avatars, GR-13). */
  seatAvatars?: readonly (string | undefined)[];
  /** Custom photo stored for this room's conversation (GR-13). */
  roomAvatarUri?: string;
  /** Return to the chats the room was opened from (Recent chats or setup). */
  onBack?: () => void;
}

export function GroupChatScreen(props: GroupChatScreenProps) {
  const theme = useTheme<StudioPaperTheme>();
  const [statuses, setStatuses] = useState<
    ReadonlyMap<number, GroupSpeakStatus>
  >(new Map());
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useAnnouncedState("", "error");
  const [draft, setDraft] = useState("");
  const [participants, setParticipants] = useState(() => [
    ...props.room.participants,
  ]);
  const { controller, live } = props;
  const locked = controller.running || controller.staleRound;

  const setSeatStatus = (seatIndex: number, status: GroupSpeakStatus) => {
    setStatuses((current) => {
      const next = new Map(current);
      next.set(seatIndex, status);
      return next;
    });
  };

  const play = async () => {
    setPlaying(true);
    setError("");
    const queue = groupSpeakQueue(participants, props.entries);
    for (const intent of queue)
      setSeatStatus(intent.seatIndex, { kind: "queued" });
    try {
      await playGroupSpeakQueue(props.speech, queue, setSeatStatus);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPlaying(false);
    }
  };

  const toggleSeatTools = (seatIndex: number, enabled: boolean) => {
    const next = seatWithTools(participants, seatIndex, enabled);
    notifyTodo(
      "this switch changes nothing yet, because group replies do not use tools. Needed: save each person's tools setting with the room and make the group driver read it.",
    );
    setParticipants(next);
    props.onToolsToggle(next);
  };

  const send = () => {
    const text = draft.trim();
    if (text === "") return;
    setDraft("");
    controller.onSend(text);
  };
  const seatAvatar = (seatIndex: number, name: string, accent: string) => {
    const uri = props.seatAvatars?.[seatIndex];
    if (uri)
      return (
        <Image
          source={{ uri }}
          accessible={false}
          style={{ width: 24, height: 24, borderRadius: 12 }}
        />
      );
    return (
      <Text
        accessibilityLabel={`${name} avatar`}
        style={{
          color: theme.studio ? theme.colors.onPrimary : "#ffffff",
          backgroundColor: theme.studio ? theme.colors.primary : accent,
          borderRadius: 12,
          width: 24,
          height: 24,
          textAlign: "center",
          lineHeight: 24,
        }}
      >
        {(name.trim()[0] ?? "?").toUpperCase()}
      </Text>
    );
  };

  return (
    <View
      style={{
        flex: 1,
        minHeight: 0,
        backgroundColor: theme.colors.background,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 12,
          minHeight: 48,
          backgroundColor: theme.colors.surface,
        }}
      >
        {props.onBack ? (
          <NativeButton
            accessibilityLabel="Back to Recent chats"
            icon="arrow-left"
            mode="text"
            onPress={props.onBack}
          >
            Chats
          </NativeButton>
        ) : null}
        <Text
          variant="titleMedium"
          accessibilityRole="header"
          style={{ flex: 1 }}
        >
          {props.room.name?.trim() || "Group chat"}
        </Text>
      </View>
      <View
        style={{
          backgroundColor: theme.studio?.stripBg ?? theme.colors.surfaceVariant,
        }}
      >
        <ScrollView
          horizontal
          style={{ flexGrow: 0 }}
          contentContainerStyle={{
            paddingHorizontal: 12,
            paddingVertical: 4,
            gap: 12,
          }}
        >
          {participants.map((seat, seatIndex) => (
            <View
              key={seatIndex}
              style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
            >
              {seatAvatar(seatIndex, seat.displayName, theme.colors.primary)}
              <Text variant="bodySmall" accessibilityLiveRegion="polite">
                {seat.displayName || `Participant ${seatIndex + 1}`}
                {live.some((item) => item.seatIndex === seatIndex)
                  ? " · Responding"
                  : props.queuedSeats?.includes(seatIndex)
                    ? " · Queued"
                    : ""}
              </Text>
            </View>
          ))}
        </ScrollView>
      </View>
      <ScrollView
        style={{ flex: 1, minHeight: 0 }}
        keyboardShouldPersistTaps="handled"
        accessibilityLabel="Group chat transcript"
      >
        <NativeSurface
          accessibilityLabel="Group transcript surface"
          style={{ padding: 16, gap: 12 }}
        >
          {error ? <ErrorNotice message={error} /> : null}
          {props.room.scenario ? (
            <Text variant="titleMedium">{props.room.scenario}</Text>
          ) : null}
          {props.roomAvatarUri ? (
            <Image
              source={{ uri: props.roomAvatarUri }}
              accessibilityLabel={`Group room avatar for ${
                props.room.name || "Group chat"
              }`}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                alignSelf: "flex-start",
              }}
            />
          ) : null}
          {controller.staleRound ? (
            <View accessibilityLabel="Interrupted round notice">
              <Text variant="bodyMedium">
                A previous round did not finish. Completed replies are saved,
                but the unfinished round will not resume automatically.
              </Text>
              <NativeButton
                accessibilityLabel="Start a new round"
                onPress={() => controller.onStartNewRound()}
              >
                Start a new round
              </NativeButton>
            </View>
          ) : null}
          {props.entries.length === 0 && live.length === 0 ? (
            <Text variant="bodyMedium">
              No replies yet. Send a message to the room, or ask a participant
              directly to start the conversation.
            </Text>
          ) : null}
          {props.entries.map((entry) => (
            <View key={entry.id} style={{ gap: 4 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                {entry.speakerSeat >= 0
                  ? seatAvatar(
                      entry.speakerSeat,
                      entry.speakerName,
                      entry.accentColor || theme.colors.primary,
                    )
                  : null}
                <Text
                  variant="titleSmall"
                  style={{
                    color:
                      theme.studio?.textSecondary ??
                      (entry.accentColor || theme.colors.primary),
                  }}
                >
                  {entry.speakerName}
                </Text>
              </View>
              <RichMarkdown markdown={entry.text} />
            </View>
          ))}
          {live.map((seat) => (
            <View
              key={`live-${seat.seatIndex}`}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              {seatAvatar(
                seat.seatIndex,
                seat.displayName,
                seat.accentColor || theme.colors.primary,
              )}
              <Text
                variant="bodySmall"
                style={{ flex: 1 }}
                accessibilityLiveRegion="polite"
              >
                {seat.text === ""
                  ? `${seat.displayName} is thinking…`
                  : seat.text}
              </Text>
            </View>
          ))}
          <Text variant="bodySmall">{replyModeCaption(controller)}</Text>
          <Text variant="titleMedium">Ask a participant</Text>
          <View style={{ gap: 8 }}>
            {participants.map((seat, seatIndex) => (
              <View
                key={`${seat.displayName}-${seatIndex}`}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                {seatAvatar(
                  seatIndex,
                  seat.displayName || `Participant ${seatIndex + 1}`,
                  theme.colors.primary,
                )}
                <NativeButton
                  accessibilityLabel={`Ask ${seat.displayName || "participant"}`}
                  disabled={locked || playing}
                  onPress={() => props.onAsk(seatIndex, draft.trim())}
                >
                  Ask {seat.displayName || `Participant ${seatIndex + 1}`}
                </NativeButton>
                <Text variant="bodySmall" style={{ flex: 1 }}>
                  {SEAT_TOOLS.title}
                </Text>
                <Switch
                  accessibilityLabel={SEAT_TOOLS.label(seat.displayName)}
                  value={seat.toolsEnabled}
                  disabled={locked || playing}
                  onValueChange={(value) => toggleSeatTools(seatIndex, value)}
                />
              </View>
            ))}
          </View>
          <Text
            variant="bodySmall"
            style={{ color: theme.colors.onSurfaceVariant }}
          >
            {SEAT_TOOLS.note}
          </Text>
          {participants.map((seat, seatIndex) => {
            const status = statuses.get(seatIndex);
            if (!status || status.kind === "idle") return null;
            return status.kind === "failed" ? (
              <ErrorNotice
                key={`status-${seatIndex}`}
                message={status.message}
              />
            ) : (
              <Text key={`status-${seatIndex}`} variant="bodySmall">
                {seat.displayName}:{" "}
                {status.kind === "queued" ? "queued" : "speaking"}
              </Text>
            );
          })}
          <NativeButton
            accessibilityLabel="Play group replies in order"
            disabled={playing || locked || props.entries.length === 0}
            onPress={() => void play()}
          >
            Play replies in order
          </NativeButton>
          <Text variant="bodySmall">
            Playback follows the transcript order; each participant speaks with
            its own voice, and a completed reply plays even while a new round
            waits.
          </Text>
        </NativeSurface>
      </ScrollView>
      <NativeSurface
        accessibilityLabel="Group composer surface"
        style={{
          padding: 12,
          gap: 8,
          borderTopWidth: 1,
          borderColor: containerEdgeColor(theme.colors),
        }}
      >
        <TextInput
          label="Message the room"
          placeholder="Send one message; everyone answers in turn…"
          value={draft}
          multiline
          style={{ maxHeight: 88 }}
          disabled={locked}
          onChangeText={setDraft}
          accessibilityLabel="Group message composer"
        />
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <NativeButton
            accessibilityLabel="Send message to the room"
            mode="contained"
            disabled={locked || draft.trim() === ""}
            onPress={send}
          >
            Send
          </NativeButton>
          <NativeButton
            accessibilityLabel="Pass: keep the conversation going"
            disabled={locked || !controller.hasConversation}
            onPress={() => controller.onPass()}
          >
            Pass
          </NativeButton>
          <NativeButton
            accessibilityLabel="Stop the current round"
            disabled={!controller.running}
            onPress={() => controller.onStop()}
          >
            Stop
          </NativeButton>
        </View>
      </NativeSurface>
    </View>
  );
}
