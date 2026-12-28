import { type ComposerSendPayload } from "../../../features/composer/advanced";
import { describeError } from "../../../features/diagnostics/errors";
import { notifyTodo } from "../../../features/feedback/notice";
import { historyDisplayTitle } from "../../../features/history";
import { type FaceCrop } from "../../../features/personas/avatar";
import { CustomizeChatSheet } from "../../../features/themes/customize-sheet";
import {
  type AssistantTranscriptMessage,
  type UserTranscriptMessage,
  assistantPlainText,
} from "../../../features/transcript/core";
import {
  type BranchState,
  branchFromMessage,
  saveMessageInPlace,
  selectSibling,
} from "../../../features/transcript/core/thread";
import { Transcript } from "../../../features/transcript/core/transcript";
import { ThreadChrome } from "../../../features/transcript/thread-chrome";
import {
  continueVoiceSetup,
  dismissVoiceSetup,
  resolveReadAloudTarget,
  voiceSettingsFromSetup,
} from "../../../features/voice";
import { VoiceSetupSheet } from "../../../features/voice/call-view";
import { writeClipboardMarkdown } from "../../../platform/clipboard";
import { createId as createChatId } from "../../../platform/crypto";
import { type FirstRunMode } from "../../first-run-chat";
import { type ChatRuntime } from "../../runtime/create";
import { type ChatPage } from "../navigation";
import { type ChatProviderRegistration } from "../providers";
import { type ChatActivity } from "../session/activity";
import { type ContextPolicy } from "@locallab/chat/context";
import { type PersonaRecord } from "@locallab/personas/library";
import { VisibleButton as Button } from "@locallab/ui-native-primitives";
import { type Dispatch, type SetStateAction } from "react";
import { Keyboard, Linking, View } from "react-native";
import { Icon, Text } from "react-native-paper";
import type { RefObject } from "react";
import type { MD3Theme } from "react-native-paper";
import type { useRouter } from "expo-router";
import type { useAppearanceBehavior } from "../../../features/appearance-behavior/provider";
import type {
  SpritePosition,
  SpriteSize,
} from "../../../features/appearance-behavior/look";
import type { VoicePreferences } from "../../../features/voice";
import type { mobileSpeech } from "../../../platform/speech";
import { presentTranscript } from "../present-transcript";

/** The open chat: its title bar, the look sheet, voice setup, and the transcript with every message action. */
export interface ChatThreadProps {
  conversationTitle: string | null;
  persona: PersonaRecord | null;
  threadFace: { uri: string; crop: FaceCrop | null } | null;
  appearanceBehavior: ReturnType<typeof useAppearanceBehavior>;
  setCustomizeOpen: Dispatch<SetStateAction<boolean>>;
  activeRegistration: ChatProviderRegistration | undefined;
  settingsModelId: string | undefined;
  chatOverridesGlobal: boolean;
  error: string;
  registration: ChatProviderRegistration | undefined;
  assistants: AssistantTranscriptMessage[];
  users: UserTranscriptMessage[];
  runtime: ChatRuntime;
  setPanel: (
    next: ChatPage | null | ((current: ChatPage | null) => ChatPage | null),
  ) => void;
  openHeaderVoice: () => void;
  setConversationTitle: Dispatch<SetStateAction<string | null>>;
  setPhoneMenuOpen: Dispatch<SetStateAction<boolean>>;
  customizeOpen: boolean;
  voiceRoute: "setup" | null;
  speechState: ReturnType<typeof mobileSpeech.snapshot>;
  setVoiceRoute: Dispatch<SetStateAction<"setup" | "call" | null>>;
  saveVoicePrefs: (update: Partial<VoicePreferences>) => void;
  chatLookFrame: {
    sprite: {
      uri: string;
      position: SpritePosition;
      size: SpriteSize;
      pixels: number;
    } | null;
    messageAvatar: boolean;
    pictureAbove: boolean;
    hidePictures: boolean;
    assistantUsesRow: boolean;
    textSize: number;
    buttonSize: number;
    plainStream: boolean;
    followReplies: boolean;
    faceUri: string | null;
  };
  working: boolean;
  setUsers: Dispatch<SetStateAction<UserTranscriptMessage[]>>;
  setAssistants: Dispatch<SetStateAction<AssistantTranscriptMessage[]>>;
  setError: Dispatch<SetStateAction<string>>;
  setPromptRevision: Dispatch<
    SetStateAction<{
      conversationId: string;
      text: string;
      consume(): void;
      save(text: string): Promise<void>;
    } | null>
  >;
  activity: ChatActivity;
  liveRuntime: RefObject<ChatRuntime | null>;
  lastUserMessageId: RefObject<string | undefined>;
  lastPayload: RefObject<ComposerSendPayload | null>;
  lastAssistantMessageId: RefObject<string | undefined>;
  send: (
    payload: ComposerSendPayload,
    retryUserMessageId?: string,
    requestedPolicy?: ContextPolicy,
  ) => Promise<false | undefined>;
  layout: {
    width: number;
    fontScale: number;
    phone: boolean;
    compact: boolean;
    keyboardVisible: boolean;
    showClock: boolean;
  };
  theme: MD3Theme;
  mode: FirstRunMode;
  selectedModel: string;
  configured: boolean;
  setSettingsStart: Dispatch<SetStateAction<"add" | null>>;
  router: ReturnType<typeof useRouter>;
  voicePrefsRef: RefObject<VoicePreferences>;
  setClipboardResult: Dispatch<
    SetStateAction<{ message: string; failed: boolean } | null>
  >;
  continuationText: string;
  omissionNote: string;
  branches: Record<string, BranchState>;
  setBranches: Dispatch<SetStateAction<Record<string, BranchState>>>;
  sourceMessageId: string | undefined;
  activeStop: (() => Promise<void>) | null;
}

export function ChatThread(props: ChatThreadProps) {
  const {
    conversationTitle,
    persona,
    threadFace,
    appearanceBehavior,
    setCustomizeOpen,
    activeRegistration,
    settingsModelId,
    chatOverridesGlobal,
    error,
    registration,
    assistants,
    users,
    runtime,
    setPanel,
    openHeaderVoice,
    setConversationTitle,
    setPhoneMenuOpen,
    customizeOpen,
    voiceRoute,
    speechState,
    setVoiceRoute,
    saveVoicePrefs,
    chatLookFrame,
    working,
    setUsers,
    setAssistants,
    setError,
    setPromptRevision,
    activity,
    liveRuntime,
    lastUserMessageId,
    lastPayload,
    lastAssistantMessageId,
    send,
    layout,
    theme,
    mode,
    selectedModel,
    configured,
    setSettingsStart,
    router,
    voicePrefsRef,
    setClipboardResult,
    continuationText,
    omissionNote,
    branches,
    setBranches,
    sourceMessageId,
    activeStop,
  } = props;
  return (
    <>
      <ThreadChrome
        title={historyDisplayTitle({ title: conversationTitle })}
        personaName={persona?.name ?? ""}
        {...(threadFace
          ? {
              personaFaceUri: threadFace.uri,
              ...(threadFace.crop ? { personaFaceCrop: threadFace.crop } : {}),
            }
          : {})}
        frosted={appearanceBehavior.effects() === "glass"}
        onCustomizeChat={() => setCustomizeOpen(true)}
        modelName={
          activeRegistration?.label ?? (settingsModelId ? "Model" : "No model")
        }
        modelId={settingsModelId ?? ""}
        hasOverride={chatOverridesGlobal}
        errorText={error}
        {...((activeRegistration?.endpoint ?? registration?.endpoint)
          ? {
              endpoint: (activeRegistration?.endpoint ??
                registration?.endpoint) as string,
            }
          : {})}
        {...(assistants.at(-1) || users.at(-1)
          ? {
              preview: assistants.at(-1)
                ? assistantPlainText(assistants.at(-1)!)
                : (users.at(-1)?.text ?? ""),
            }
          : {})}
        conversationId={runtime.conversationId}
        messages={[
          ...users.map((message) => ({
            id: message.id,
            role: "user",
            text: message.text,
            order: message.order ?? 0,
          })),
          ...assistants.map((message) => ({
            id: message.id,
            role: "assistant",
            text: assistantPlainText(message),
            order: message.order ?? 0,
            ...(message.modelId ? { modelId: message.modelId } : {}),
          })),
        ]
          .sort((left, right) => left.order - right.order)
          .map(({ order: _order, ...message }) => message)}
        onBack={() => setPanel("history")}
        onOpenPanel={(next) => setPanel(next)}
        onVoice={openHeaderVoice}
        onOpenSupport={() => setPanel("settings")}
        onRenameTitle={async (title) => {
          await runtime.db.runAsync(
            "UPDATE conversations SET title=?, updated_at=? WHERE id=?",
            title,
            new Date().toISOString(),
            runtime.conversationId,
          );
          setConversationTitle(title);
        }}
        onOpenSystemSettings={() => {
          void Linking.openSettings();
        }}
        onOpenMenu={() => {
          Keyboard.dismiss();
          setPhoneMenuOpen(true);
        }}
      />
      <CustomizeChatSheet
        key={runtime.conversationId}
        visible={customizeOpen}
        conversationId={runtime.conversationId}
        onClose={() => setCustomizeOpen(false)}
      />
      {voiceRoute === "setup" ? (
        <VoiceSetupSheet
          kokoroReady={speechState.installedModelIds.includes("kokoro-v1")}
          onNotNow={() => setVoiceRoute(dismissVoiceSetup().step)}
          onContinue={() => {
            const next = continueVoiceSetup();
            saveVoicePrefs({ engine: next.engine });
            setVoiceRoute(next.step);
          }}
          onVoiceSettings={() => {
            const next = voiceSettingsFromSetup();
            setVoiceRoute(next.step);
            setPanel(next.panel);
          }}
        />
      ) : null}
      <Transcript
        users={users}
        assistants={assistants}
        lookFrame={chatLookFrame}
        {...(settingsModelId || activeRegistration?.label
          ? {
              assistantModel: {
                ...(settingsModelId ? { modelId: settingsModelId } : {}),
                ...(activeRegistration?.label
                  ? { modelName: activeRegistration.label }
                  : {}),
              },
            }
          : {})}
        {...(!working
          ? {
              onCommitEdit: async (messageId: string, text: string) => {
                await runtime.history.editUserMessage(
                  runtime.conversationId,
                  messageId,
                  text,
                );
                setUsers((current) =>
                  saveMessageInPlace(current, messageId, text),
                );
              },
              onDeleteMessage: async (messageId: string) => {
                try {
                  await runtime.db
                    .runAsync(
                      "DELETE FROM response_variants WHERE message_id=?",
                      messageId,
                    )
                    .catch(() => undefined);
                  await runtime.db.runAsync(
                    "DELETE FROM messages WHERE id=? AND conversation_id=?",
                    messageId,
                    runtime.conversationId,
                  );
                  const transcript = await presentTranscript(
                    runtime.db,
                    runtime.engine,
                    runtime.conversationId,
                  );
                  setUsers(transcript.users);
                  setAssistants(transcript.assistants);
                } catch (cause) {
                  setError(
                    describeError(cause, {
                      operation: "Delete a message",
                      recovery:
                        "The message is still in the chat. Try Delete again.",
                    }),
                  );
                  throw cause;
                }
              },
              onEditPrompt: (message: UserTranscriptMessage) =>
                setPromptRevision({
                  conversationId: runtime.conversationId,
                  text: message.text,
                  consume: () => setPromptRevision(null),
                  save: async (text) => {
                    if (activity.busy)
                      throw new Error(
                        "Wait for the current response before editing your prompt.",
                      );
                    activity.hold();
                    try {
                      await runtime.history.editUserMessage(
                        runtime.conversationId,
                        message.id,
                        text,
                      );
                      if (
                        liveRuntime.current?.conversationId !==
                        runtime.conversationId
                      )
                        return;
                      if (
                        lastUserMessageId.current === message.id &&
                        lastPayload.current
                      )
                        lastPayload.current = {
                          ...lastPayload.current,
                          text,
                        };
                      setUsers((current) =>
                        current.map((user) =>
                          user.id === message.id ? { ...user, text } : user,
                        ),
                      );
                    } finally {
                      activity.release();
                    }
                  },
                }),
            }
          : {})}
        {...(!working &&
        lastPayload.current &&
        lastUserMessageId.current &&
        lastAssistantMessageId.current
          ? {
              regenerateReply: {
                messageId: lastAssistantMessageId.current,
                onPress: () => {
                  const payload = lastPayload.current;
                  const userMessageId = lastUserMessageId.current;
                  const assistantMessageId = lastAssistantMessageId.current;
                  if (payload && userMessageId)
                    void (async () => {
                      if (assistantMessageId) {
                        await runtime.db
                          .runAsync(
                            "DELETE FROM response_variants WHERE message_id=?",
                            assistantMessageId,
                          )
                          .catch(() => undefined);
                        await runtime.db.runAsync(
                          "DELETE FROM messages WHERE id=? AND conversation_id=? AND role='assistant'",
                          assistantMessageId,
                          runtime.conversationId,
                        );
                      }
                      await send(payload, userMessageId);
                    })().catch((cause: unknown) =>
                      setError(
                        describeError(cause, {
                          operation: "Regenerate response",
                          recovery:
                            "Check the selected model or connection, then retry.",
                        }),
                      ),
                    );
                },
              },
            }
          : {})}
        {...(error && assistants.at(-1)?.status === "failed"
          ? { displayedErrorRunId: assistants.at(-1)!.runId }
          : {})}
        {...(layout.phone
          ? {
              emptyContent: (
                <View
                  style={{
                    flex: 1,
                    justifyContent: "center",
                    alignItems: "center",
                    paddingHorizontal: 16,
                    paddingVertical: layout.compact ? 16 : 32,
                    gap: layout.compact ? 12 : 16,
                  }}
                >
                  <View
                    style={{
                      width: layout.compact ? 48 : 72,
                      height: layout.compact ? 48 : 72,
                      borderRadius: layout.compact ? 16 : 24,
                      backgroundColor: theme.colors.primaryContainer,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Icon
                      source="message-text-outline"
                      size={32}
                      color={theme.colors.onPrimaryContainer}
                    />
                  </View>
                  <Text
                    variant="headlineMedium"
                    accessibilityRole="header"
                    style={{
                      textAlign: "center",
                      fontWeight: "600",
                      ...(layout.compact
                        ? { fontSize: 24, lineHeight: 30 }
                        : {}),
                    }}
                  >
                    {registration ||
                    (mode === "local" ? selectedModel : configured)
                      ? "Where should we start?"
                      : "Make room for a good idea."}
                  </Text>
                  <Text
                    variant="bodyLarge"
                    style={{
                      textAlign: "center",
                      color: theme.colors.onSurfaceVariant,
                      maxWidth: 320,
                      lineHeight: 25,
                      ...(layout.compact
                        ? { fontSize: 15, lineHeight: 22 }
                        : {}),
                    }}
                  >
                    {registration ||
                    (mode === "local" ? selectedModel : configured)
                      ? "Ask a question, work through an idea, or write something together."
                      : "Use your PC, connect an online service, or download a model to your iPhone."}
                  </Text>
                  {!registration &&
                  !(mode === "local" ? selectedModel : configured) ? (
                    <View
                      style={{
                        width: "100%",
                        maxWidth: 320,
                        gap: 8,
                        marginTop: 8,
                      }}
                    >
                      <Button
                        mode="contained"
                        contentStyle={{ minHeight: 48 }}
                        accessibilityLabel="Connect a model"
                        onPress={() => {
                          setSettingsStart("add");
                          setPanel("providers");
                        }}
                      >
                        Connect a model
                      </Button>
                      <Button
                        mode="text"
                        contentStyle={{ minHeight: 44 }}
                        icon="cellphone"
                        onPress={() => router.navigate("/models")}
                      >
                        Browse offline models
                      </Button>
                    </View>
                  ) : null}
                </View>
              ),
            }
          : {})}
        onReadAloud={(text) => {
          const current = liveRuntime.current;
          if (!current) return;
          void current.voiceStudio
            .readAloud(
              resolveReadAloudTarget(
                voicePrefsRef.current,
                persona ?? undefined,
              ),
              text,
              voicePrefsRef.current.locale,
            )
            .catch((cause: unknown) => {
              setError(
                describeError(cause, {
                  operation: "Read response aloud",
                  recovery:
                    "Open Voice settings, pick a ready voice, and try again.",
                }),
              );
            });
        }}
        onCopyMarkdown={(markdown) => {
          setClipboardResult(null);
          void writeClipboardMarkdown(markdown).then(
            () =>
              setClipboardResult({
                message: "Markdown copied.",
                failed: false,
              }),
            (cause: unknown) =>
              setClipboardResult({
                message:
                  cause instanceof Error
                    ? cause.message
                    : "Markdown could not be copied. Try again.",
                failed: true,
              }),
          );
        }}
        {...(continuationText ? { continuationText } : {})}
        {...(omissionNote ? { omissionNote } : {})}
        branches={branches}
        onBranch={(messageId, text) => {
          notifyTodo(
            "Branch only makes a temporary copy of this message, shown as dots beside it. It is not saved and replies do not continue from it. Needed: save branches with the chat and send the selected one as context.",
          );
          const siblingId = createChatId();
          setBranches((current) => ({
            ...current,
            [messageId]: branchFromMessage(
              { id: messageId, text },
              { id: siblingId, text },
              current[messageId],
            ),
          }));
        }}
        onSelectSibling={(messageId, siblingId) => {
          setBranches((current) => {
            const state = current[messageId];
            if (!state) return current;
            return {
              ...current,
              [messageId]: selectSibling(state, siblingId),
            };
          });
        }}
        {...(sourceMessageId ? { focusMessageId: sourceMessageId } : {})}
        {...(activeStop ? { onStop: () => void activeStop() } : {})}
      />
    </>
  );
}
