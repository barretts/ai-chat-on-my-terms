import { type ComposerSendPayload } from "../../../features/composer/advanced";
import {
  type AssistantTranscriptMessage,
  type UserTranscriptMessage,
} from "../../../features/transcript/core";
import { createId as createChatId } from "../../../platform/crypto";
import {
  type FirstRunMode,
  allocateChatConversation,
  managedBlobIdFromModelId,
} from "../../first-run-chat";
import { type ChatRuntime } from "../../runtime/create";
import { presentTranscript } from "../present-transcript";
import { type ChatProviderRegistration } from "../providers";
import { saveActiveChat } from "../selection";
import { type ChatActivity } from "../session/activity";
import { type Dispatch, type RefObject, type SetStateAction } from "react";

export interface UseModeSwitchInput {
  activity: ChatActivity;
  setWorking: Dispatch<SetStateAction<boolean>>;
  runtime: ChatRuntime | null;
  setMode: Dispatch<SetStateAction<FirstRunMode>>;
  setError: Dispatch<SetStateAction<string>>;
  setShowSetup: Dispatch<SetStateAction<boolean>>;
  lastPayload: RefObject<ComposerSendPayload | null>;
  lastUserMessageId: RefObject<string | undefined>;
  lastAssistantMessageId: RefObject<string | undefined>;
  setRegistration: Dispatch<
    SetStateAction<ChatProviderRegistration | undefined>
  >;
  setRuntime: Dispatch<SetStateAction<ChatRuntime | null>>;
  setSelectedModel: Dispatch<SetStateAction<string>>;
  setUsers: Dispatch<SetStateAction<UserTranscriptMessage[]>>;
  setAssistants: Dispatch<SetStateAction<AssistantTranscriptMessage[]>>;
}

/** Switches a chat with no saved connection between its two first-run modes: on this device, or the OpenAI endpoint. */
export function useModeSwitch(input: UseModeSwitchInput) {
  const {
    activity,
    setWorking,
    runtime,
    setMode,
    setError,
    setShowSetup,
    lastPayload,
    lastUserMessageId,
    lastAssistantMessageId,
    setRegistration,
    setRuntime,
    setSelectedModel,
    setUsers,
    setAssistants,
  } = input;
  const selectMode = async (next: FirstRunMode) => {
    if (activity.busy) return;
    activity.hold();
    setWorking(true);
    try {
      await runtime?.identities.memoryExtraction.cancelPending();
      setMode(next);
      setError("");
      setShowSetup(false);
      lastPayload.current = null;
      lastUserMessageId.current = undefined;
      lastAssistantMessageId.current = undefined;
      if (!runtime) return;
      const conversation = await allocateChatConversation(
        runtime.history,
        next,
        createChatId,
      );
      await runtime.registry.clearSelection(conversation.conversation.id);
      await saveActiveChat(runtime.db, conversation.conversation.id);
      setRegistration(undefined);
      setRuntime((current) =>
        current
          ? {
              ...current,
              conversationId: conversation.conversation.id,
              fallbackModelId: null,
            }
          : current,
      );
      const settings = await runtime.db.getFirstAsync<{ model_id: string }>(
        "SELECT model_id FROM first_run_chat_settings WHERE mode=?",
        next,
      );
      if (next === "local")
        setSelectedModel(managedBlobIdFromModelId(settings?.model_id));
      const transcript = await presentTranscript(
        runtime.db,
        runtime.engine,
        conversation.conversation.id,
      );
      setUsers(transcript.users);
      setAssistants(transcript.assistants);
    } finally {
      activity.release();
      setWorking(false);
    }
  };

  return {
    selectMode,
  };
}
