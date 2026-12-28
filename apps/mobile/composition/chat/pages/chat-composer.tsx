import { type ComposerSendPayload } from "../../../features/composer/advanced";
import { AdvancedComposer } from "../../../features/composer/advanced/composer";
import { describeError } from "../../../features/diagnostics/errors";
import { DraftShelf } from "../../../features/history";
import { selectedTranscriptionModel } from "../../../features/speech/ladder";
import {
  type AssistantTranscriptMessage,
  type UserTranscriptMessage,
} from "../../../features/transcript/core";
import { buildToolPills } from "../../../features/transcript/core/thread";
import { whisperTranscription } from "../../../platform/whisper";
import { type ChatRuntime } from "../../runtime/create";
import { type MobileChatAttachmentIntake } from "../attachments";
import { type ChatPage } from "../navigation";
import { WEB_FETCH_TOOL } from "../web-research";
import { WORKSPACE_FILES_TOOL } from "../workspace-file-intent";
import { type ContextPolicy } from "@locallab/chat/context";
import { type Dispatch, type SetStateAction } from "react";
import type { DictationOutcome } from "../../../features/composer/advanced";
import type { DictationController, DictationPreferences } from "../dictation";
import type { useAppTheme } from "../../../features/themes/provider";

/** The message box: drafts, attachments, dictation, tools for the turn, Send and Stop. */
export interface ChatComposerProps {
  users: UserTranscriptMessage[];
  assistants: AssistantTranscriptMessage[];
  sendBlockedText: string | null;
  runtime: ChatRuntime;
  drafts: DraftShelf;
  promptRevision: {
    conversationId: string;
    text: string;
    consume(): void;
    save(text: string): Promise<void>;
  } | null;
  dictationAvailability: "ready" | "permission" | "unavailable" | "unknown";
  startDictation: (handlers: {
    onPartial: (text: string) => void;
  }) => Promise<DictationOutcome>;
  dictation: DictationController;
  dictationPrefs: DictationPreferences;
  send: (
    payload: ComposerSendPayload,
    retryUserMessageId?: string,
    requestedPolicy?: ContextPolicy,
  ) => Promise<false | undefined>;
  setError: Dispatch<SetStateAction<string>>;
  workspace: ReturnType<typeof useAppTheme>;
  layout: {
    width: number;
    fontScale: number;
    phone: boolean;
    compact: boolean;
    keyboardVisible: boolean;
    showClock: boolean;
  };
  setPanel: (
    next: ChatPage | null | ((current: ChatPage | null) => ChatPage | null),
  ) => void;
  working: boolean;
  activeStop: (() => Promise<void>) | null;
  toolFacts: {
    webSearch: boolean;
    searxng: boolean;
    sandbox: boolean;
    think: boolean;
  };
  acceptAttachment: (
    pick: () => Promise<
      Awaited<ReturnType<MobileChatAttachmentIntake["pickFile"]>>
    >,
  ) => Promise<{
    id: string;
    name: string;
    uri: string;
    mediaType: string;
    sizeBytes: number;
  } | null>;
}

export function ChatComposer(props: ChatComposerProps) {
  const {
    users,
    assistants,
    sendBlockedText,
    runtime,
    drafts,
    promptRevision,
    dictationAvailability,
    startDictation,
    dictation,
    dictationPrefs,
    send,
    setError,
    workspace,
    layout,
    setPanel,
    working,
    activeStop,
    toolFacts,
    acceptAttachment,
  } = props;
  return (
    <AdvancedComposer
      chatEmpty={users.length === 0 && assistants.length === 0}
      {...(sendBlockedText ? { sendUnavailableReason: sendBlockedText } : {})}
      key={runtime.conversationId}
      initialDraft={drafts.get(runtime.conversationId)}
      {...(promptRevision?.conversationId === runtime.conversationId
        ? { promptRevision }
        : {})}
      onDraftChange={(draft) => drafts.put(runtime.conversationId, draft)}
      {...(dictationAvailability === "unavailable"
        ? {
            dictationUnavailableReason:
              "Dictation uses the iPhone's system speech recognizer, which this platform does not expose.",
          }
        : {
            onDictate: startDictation,
            onDictateStop: () => dictation.stop(),
            onDictateCancel: () => dictation.cancel(),
          })}
      dictationAutosend={dictationPrefs.autosend}
      onSend={send}
      onSendError={setError}
      toolsCollapsed={workspace.layout.composerCollapsed}
      onToolsCollapsedChange={(collapsed) => {
        void workspace
          .setLayoutPreferences({ composerCollapsed: collapsed })
          .catch((cause) =>
            setError(
              describeError(cause, {
                operation: "Save composer layout",
                recovery:
                  "Try the layout option again. It may reset after reopening the app.",
              }),
            ),
          );
      }}
      starters={[
        {
          id: "explain",
          title: "Explain a concept",
          prompt: "Explain a useful programming concept with a short example.",
        },
        {
          id: "code",
          title: "Help with code",
          prompt: "Help me write a small function. Ask me what it should do.",
        },
      ]}
      tools={[
        {
          id: WORKSPACE_FILES_TOOL,
          label: "Write files",
          description: "Save Markdown and text in this chat",
        },
        {
          id: WEB_FETCH_TOOL,
          label: layout.phone ? "Read linked pages" : "Fetch pages",
          description: "Include content from links in your message",
        },
      ]}
      onOpenWebSettings={() => setPanel("research")}
      onRemoveAttachment={(item) =>
        runtime.intake.attachments.release(
          `draft:${runtime.conversationId}`,
          item.id,
        )
      }
      isWorking={working}
      {...(activeStop ? { onStop: activeStop } : {})}
      preferences={runtime.preferences}
      toolPills={buildToolPills(toolFacts)}
      onPickPhoto={() =>
        acceptAttachment(() =>
          runtime.intake.pickImage(`draft:${runtime.conversationId}`),
        )
      }
      onTakePhoto={() =>
        acceptAttachment(() =>
          runtime.intake.takePhoto(`draft:${runtime.conversationId}`),
        )
      }
      onPickImageFile={() =>
        acceptAttachment(() =>
          runtime.intake.pickFile(`draft:${runtime.conversationId}`),
        )
      }
      onPickDocument={() =>
        acceptAttachment(() =>
          runtime.intake.pickFile(`draft:${runtime.conversationId}`),
        )
      }
      onTranscribe={async ({ file }) => {
        const modelId = selectedTranscriptionModel();
        const snap = whisperTranscription.snapshot();
        if (
          modelId &&
          snap.installedModelIds.includes(modelId) &&
          snap.modelId !== modelId
        )
          await whisperTranscription.setModel(modelId);
        return {
          text: await whisperTranscription.transcribeFile(file.uri),
        };
      }}
      onPickAttachment={() =>
        acceptAttachment(() =>
          runtime.intake.pickFile(`draft:${runtime.conversationId}`),
        )
      }
    />
  );
}
