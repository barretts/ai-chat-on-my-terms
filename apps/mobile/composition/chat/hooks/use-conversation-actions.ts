import { type ComposerSendPayload } from "../../../features/composer/advanced";
import { describeError } from "../../../features/diagnostics/errors";
import { DraftShelf, planNewChat } from "../../../features/history";
import { selectActivePromptForNewChat } from "../../../features/personas/prompts";
import {
  type AssistantTranscriptMessage,
  type UserTranscriptMessage,
} from "../../../features/transcript/core";
import { createId as createChatId } from "../../../platform/crypto";
import {
  type FirstRunMode,
  managedBlobIdFromModelId,
} from "../../first-run-chat";
import {
  type ChatRuntime,
  conversationCleanupPorts,
} from "../../runtime/create";
import {
  deleteConversation,
  runConversationCleanups,
} from "../conversation-lifecycle";
import { ForegroundRunAdmission } from "../foreground";
import { type ChatPage } from "../navigation";
import { type ChatProviderRegistration } from "../providers";
import { readFallbackChatSelection, saveActiveChat } from "../selection";
import { type ChatActivity } from "../session/activity";
import { SQLiteGroupConfigStore } from "@locallab/groups-config";
import { useRouter } from "expo-router";
import { type Dispatch, type RefObject, type SetStateAction } from "react";
import { announce } from "../announce";
import type { PendingLeave } from "../types";

export interface UseConversationActionsInput {
  runtime: ChatRuntime | null;
  activity: ChatActivity;
  drafts: DraftShelf;
  groupConfigStore: SQLiteGroupConfigStore | null;
  setPanel: (
    next: ChatPage | null | ((current: ChatPage | null) => ChatPage | null),
  ) => void;
  setError: Dispatch<SetStateAction<string>>;
  setPendingLeave: Dispatch<SetStateAction<PendingLeave | null>>;
  router: ReturnType<typeof useRouter>;
  setRegistration: Dispatch<
    SetStateAction<ChatProviderRegistration | undefined>
  >;
  setMode: Dispatch<SetStateAction<FirstRunMode>>;
  setSelectedModel: Dispatch<SetStateAction<string>>;
  setRuntime: Dispatch<SetStateAction<ChatRuntime | null>>;
  lastPayload: RefObject<ComposerSendPayload | null>;
  lastUserMessageId: RefObject<string | undefined>;
  lastAssistantMessageId: RefObject<string | undefined>;
  setContextProgress: Dispatch<SetStateAction<string>>;
  setShowSetup: Dispatch<SetStateAction<boolean>>;
  setSourceMessageId: Dispatch<SetStateAction<string | undefined>>;
  setHeaderNotice: Dispatch<SetStateAction<string>>;
  foregroundAdmission: ForegroundRunAdmission;
  navigationPending: RefObject<boolean>;
  setWorking: Dispatch<SetStateAction<boolean>>;
  registration: ChatProviderRegistration | undefined;
  users: UserTranscriptMessage[];
  assistants: AssistantTranscriptMessage[];
  pendingLeave: PendingLeave | null;
}

/** Opening, starting, leaving and deleting chats from the open chat, including what to do when a reply is still being written. */
export function useConversationActions(input: UseConversationActionsInput) {
  const {
    runtime,
    activity,
    drafts,
    groupConfigStore,
    setPanel,
    setError,
    setPendingLeave,
    router,
    setRegistration,
    setMode,
    setSelectedModel,
    setRuntime,
    lastPayload,
    lastUserMessageId,
    lastAssistantMessageId,
    setContextProgress,
    setShowSetup,
    setSourceMessageId,
    setHeaderNotice,
    foregroundAdmission,
    navigationPending,
    setWorking,
    registration,
    users,
    assistants,
    pendingLeave,
  } = input;
  const openConversation = async (
    conversationId: string,
    focusMessageId?: string,
    options: { keepPanel?: boolean } = {},
  ) => {
    if (!runtime) return;
    if (activity.busy)
      throw new Error(
        "Stop the current response before opening another conversation.",
      );
    if (!(await runtime.history.getConversation(conversationId)))
      throw new Error("Conversation is unavailable.");
    const leftDraft =
      conversationId !== runtime.conversationId &&
      drafts.has(runtime.conversationId);
    await runtime.identities.memoryExtraction.cancelPending();
    // A group chat is a chat with a style: any open request (history list,
    // library search) lands on the room screen instead of the solo engine.
    const room = groupConfigStore
      ? await groupConfigStore.roomForConversation(conversationId)
      : null;
    if (room) {
      setPanel(null);
      setError("");
      setPendingLeave(null);
      router.push({ pathname: "/group-chat", params: { roomId: room.id } });
      return;
    }
    await saveActiveChat(runtime.db, conversationId);
    const selected = await runtime.registry.selected(conversationId);
    const fallback = selected
      ? undefined
      : await readFallbackChatSelection(runtime.db, conversationId);
    setRegistration(selected);
    if (fallback) {
      setMode(fallback.mode);
      if (fallback.mode === "local")
        setSelectedModel(managedBlobIdFromModelId(fallback.modelId));
    }
    setRuntime({
      ...runtime,
      conversationId,
      fallbackModelId: fallback?.modelId ?? null,
      connectionId: fallback?.connectionId ?? runtime.connectionId,
    });
    lastPayload.current = null;
    lastUserMessageId.current = undefined;
    lastAssistantMessageId.current = undefined;
    setContextProgress("");
    if (!options.keepPanel) setPanel(null);
    setShowSetup(false);
    setError("");
    setSourceMessageId(focusMessageId);
    setPendingLeave(null);
    if (leftDraft) {
      const text =
        "Your unsent message is saved in the previous chat. It will be there when you go back.";
      setHeaderNotice(text);
      announce(text);
    } else setHeaderNotice("");
  };

  /** Stops the streaming reply, if any, and waits until the run has fully settled. */
  const stopActiveReply = async () => {
    const settled = activity.settled;
    foregroundAdmission.stop();
    await activity.stopRun();
    await settled;
  };

  const replyInProgress = () => activity.busy;

  const createNewChat = async () => {
    if (!runtime || navigationPending.current || replyInProgress()) return;
    navigationPending.current = true;
    setWorking(true);
    try {
      const id = createChatId();
      await runtime.history.allocateConversation({
        id,
        allocationKey: `new-chat:${id}`,
        now: new Date().toISOString(),
      });
      if (registration) await runtime.registry.select(id, registration.id);
      await selectActivePromptForNewChat(
        runtime.identities.personas,
        id,
        registration?.id,
      );
      await openConversation(id);
    } finally {
      navigationPending.current = false;
      setWorking(false);
    }
  };

  const requestNewChat = () => {
    if (navigationPending.current) return;
    const plan = planNewChat({
      working: replyInProgress(),
      messageCount: users.length + assistants.length,
    });
    if (plan === "confirm-stop") {
      setPendingLeave({ kind: "new" });
      announce(
        "A reply is still being written. Stop it and start a new chat, or keep waiting.",
      );
      return;
    }
    setPanel(null);
    if (plan === "already-new") {
      const text = "This is already a new chat. Type below to start.";
      setHeaderNotice(text);
      announce(text);
      return;
    }
    void createNewChat().catch((cause) =>
      setError(
        describeError(cause, {
          operation: "Create new chat",
          recovery:
            "Retry New chat. Check available device storage if this keeps failing.",
        }),
      ),
    );
  };

  const openFromHistory = (conversationId: string) => {
    if (!runtime) return;
    if (conversationId === runtime.conversationId) {
      setPanel(null);
      return;
    }
    if (replyInProgress()) {
      setPendingLeave({ kind: "open", conversationId });
      announce(
        "A reply is still being written. Stop it and open the other chat, or keep waiting.",
      );
      return;
    }
    void openConversation(conversationId).catch((cause) =>
      setError(
        describeError(cause, {
          operation: "Open saved chat",
          recovery:
            "Choose the chat again in Recent chats. Its saved data was not changed.",
        }),
      ),
    );
  };

  const confirmLeave = async () => {
    const leave = pendingLeave;
    if (!leave) return;
    setPendingLeave(null);
    await stopActiveReply();
    if (leave.kind === "new") await createNewChat();
    else await openConversation(leave.conversationId);
  };

  /** Throws on failure so History can say nothing was removed. */
  const deleteFromHistory = async (conversationId: string) => {
    if (!runtime) return;
    const current = conversationId === runtime.conversationId;
    if (
      pendingLeave?.kind === "open" &&
      pendingLeave.conversationId === conversationId
    )
      setPendingLeave(null);
    let replacement = runtime.conversationId;
    if (current) {
      // Move to a fresh chat first so the screen never shows a deleted conversation.
      await stopActiveReply();
      const id = createChatId();
      await runtime.history.allocateConversation({
        id,
        allocationKey: `new-chat:${id}`,
        now: new Date().toISOString(),
      });
      if (registration) await runtime.registry.select(id, registration.id);
      await selectActivePromptForNewChat(
        runtime.identities.personas,
        id,
        registration?.id,
      );
      await openConversation(id, undefined, { keepPanel: true });
      replacement = id;
    }
    await deleteConversation(runtime.db, conversationId, {
      reassignTo: replacement,
    });
    drafts.forget(conversationId);
    void runConversationCleanups(
      runtime.db,
      conversationCleanupPorts(runtime.intake, runtime.blobs),
    ).catch((cause) =>
      setError(
        describeError(cause, {
          operation: "Clean up deleted chat files",
          recovery:
            "The chat was removed. Reopen the app to retry cleaning its unused files.",
        }),
      ),
    );
  };
  return {
    openConversation,
    requestNewChat,
    confirmLeave,
    openFromHistory,
    deleteFromHistory,
  };
}
