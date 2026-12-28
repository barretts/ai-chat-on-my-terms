import { type ComposerSendPayload } from "../../../features/composer/advanced";
import { type AssistantTranscriptMessage } from "../../../features/transcript/core";
import { createId as createChatId } from "../../../platform/crypto";
import { type ChatRuntime } from "../../runtime/create";
import { type ChatPage } from "../navigation";
import { ChatPanels } from "../panels";
import { type ChatProviderRegistration } from "../providers";
import { type ContextPolicy } from "@locallab/chat/context";
import {
  DEFAULT_PERSONA_ID,
  type PersonaRecord,
} from "@locallab/personas/library";
import { type Dispatch, type RefObject, type SetStateAction } from "react";
import type { Capability } from "@locallab/contracts/ports";
import type { PersonaAvatarPort } from "../../../features/personas";

/** Library, Search and chat Settings: the pages that read and change the open chat's own settings and context. */
export interface ChatSettingsPagesProps {
  panel: "library" | "settings" | "search";
  layout: {
    width: number;
    fontScale: number;
    phone: boolean;
    compact: boolean;
    keyboardVisible: boolean;
    showClock: boolean;
  };
  runtime: ChatRuntime;
  settingsModelId: string | undefined;
  activeRegistration: ChatProviderRegistration | undefined;
  personaConnectionId: string | undefined;
  personaModelLoaded: boolean;
  setPanel: (
    next: ChatPage | null | ((current: ChatPage | null) => ChatPage | null),
  ) => void;
  capabilities: Readonly<Record<string, Capability>>;
  activeServerContext:
    | {
        key: string;
        status: "checking" | "available" | "unavailable";
        tokens?: number;
        maxOutputTokens?: number;
        toolsSupported?: true;
      }
    | undefined;
  catalogModelId: string | undefined;
  persona: PersonaRecord | null;
  openConversation: (
    conversationId: string,
    focusMessageId?: string,
    options?: { keepPanel?: boolean },
  ) => Promise<void>;
  contextProgress: string;
  contextPolicy: ContextPolicy;
  assistants: AssistantTranscriptMessage[];
  handleSettingsChanged: (kind: "parameters" | "appearance") => void;
  trackSettingsWrites: (completion: Promise<void>) => void;
  avatarPort: PersonaAvatarPort | undefined;
  lastPayload: RefObject<ComposerSendPayload | null>;
  lastUserMessageId: RefObject<string | undefined>;
  setContextProgress: Dispatch<SetStateAction<string>>;
  setContextPolicy: Dispatch<SetStateAction<ContextPolicy>>;
  send: (
    payload: ComposerSendPayload,
    retryUserMessageId?: string,
    requestedPolicy?: ContextPolicy,
  ) => Promise<false | undefined>;
}

export function ChatSettingsPages(props: ChatSettingsPagesProps) {
  const {
    panel,
    layout,
    runtime,
    settingsModelId,
    activeRegistration,
    personaConnectionId,
    personaModelLoaded,
    setPanel,
    capabilities,
    activeServerContext,
    catalogModelId,
    persona,
    openConversation,
    contextProgress,
    contextPolicy,
    assistants,
    handleSettingsChanged,
    trackSettingsWrites,
    avatarPort,
    lastPayload,
    lastUserMessageId,
    setContextProgress,
    setContextPolicy,
    send,
  } = props;
  return (
    <ChatPanels
      panel={panel}
      hideBackButton={layout.phone}
      db={runtime.db}
      conversationId={runtime.conversationId}
      {...(settingsModelId ? { modelId: settingsModelId } : {})}
      {...(activeRegistration
        ? {
            modelLabel: activeRegistration.label,
            modelConnectionId: activeRegistration.id,
            modelSource: personaConnectionId ? "Persona" : "This chat",
          }
        : personaConnectionId
          ? {
              modelLabel: personaModelLoaded
                ? "Persona model unavailable"
                : "Checking Persona model…",
            }
          : {})}
      onOpenConnections={() =>
        setPanel(personaConnectionId ? "personas" : "providers")
      }
      onOpenWebSearch={() => setPanel("research")}
      webSettings={runtime.webSettings}
      capabilities={capabilities}
      {...(activeServerContext?.tokens
        ? { serverContextWindow: activeServerContext.tokens }
        : {})}
      {...(activeServerContext?.maxOutputTokens
        ? { serverMaxOutputTokens: activeServerContext.maxOutputTokens }
        : {})}
      {...(activeServerContext
        ? { serverContextStatus: activeServerContext.status }
        : {})}
      {...(catalogModelId ? { catalogModelId } : {})}
      {...(persona
        ? {
            personaId: persona.id,
            personaEnabled: persona.id !== DEFAULT_PERSONA_ID,
          }
        : {})}
      createId={createChatId}
      library={runtime.composition.library}
      onOpenConversation={(conversationId, source) =>
        openConversation(conversationId, source?.messageId)
      }
      onClose={() => setPanel(null)}
      contextProgress={contextProgress}
      contextPolicy={contextPolicy}
      refreshKey={assistants.length}
      onSettingsChanged={handleSettingsChanged}
      onPendingSettingsWrites={trackSettingsWrites}
      {...(avatarPort ? { avatarPort } : {})}
      compactActionLabel={
        lastPayload.current && lastUserMessageId.current
          ? "Compact and retry"
          : "Save context policy"
      }
      summaryUnavailableReason="Summary compaction is not available in this build."
      {...(!lastPayload.current || !lastUserMessageId.current
        ? {
            retryUnavailableReason:
              "Send a message in this session before retrying its response.",
          }
        : {})}
      onContextReload={() => {
        setContextProgress(
          "Saved context settings will apply to your next message.",
        );
      }}
      onContextPolicyChange={async (policy) => {
        await runtime.composition
          .settingsForConversation(runtime.conversationId)
          .saveContextPolicy(policy);
        setContextPolicy(policy);
      }}
      onCompact={async (policy) => {
        if (policy === "summarize")
          throw new Error("Summary compaction is not available in this build.");
        await runtime.composition
          .settingsForConversation(runtime.conversationId)
          .saveContextPolicy(policy);
        setContextPolicy(policy);
        setContextProgress(
          "Context packing policy saved for the next message.",
        );
        if (lastPayload.current && lastUserMessageId.current) {
          setPanel(null);
          await send(lastPayload.current, lastUserMessageId.current, policy);
        }
      }}
      onRetry={async () => {
        if (!lastPayload.current || !lastUserMessageId.current) return;
        setPanel(null);
        await send(lastPayload.current, lastUserMessageId.current);
      }}
    />
  );
}
