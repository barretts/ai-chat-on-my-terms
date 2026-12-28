import { type ChatAppearance } from "../../../features/chat-settings";
import {
  ON_DEVICE_TARGET,
  sendBlockedReason,
} from "../../../features/connections/servers";
import { describeError } from "../../../features/diagnostics/errors";
import { resolveOpenAIEndpointConnection } from "../../../features/openai-endpoint-setup";
import {
  type AssistantTranscriptMessage,
  type UserTranscriptMessage,
} from "../../../features/transcript/core";
import { createLocalChatPort } from "../../../platform/local-chat-provider";
import { listInstalledModels } from "../../../platform/model-download";
import { providerFetch } from "../../../platform/provider-fetch";
import {
  type FirstRunMode,
  managedBlobIdFromModelId,
} from "../../first-run-chat";
import { type ChatRuntime } from "../../runtime/create";
import { answerReadiness } from "../checked-server";
import { nativeChatPort } from "../native-port";
import { presentTranscript } from "../present-transcript";
import {
  type ChatProviderRegistration,
  createRegisteredChatProvider,
  selectedCapabilities,
} from "../providers";
import { type LocalModel } from "../types";
import { type ContextPolicy } from "@locallab/chat/context";
import {
  type Capability,
  type CapabilityMap,
  type ProviderPort,
} from "@locallab/contracts/ports";
import { type FetchLike } from "@locallab/providers/http";
import { type PersonaRecord } from "@locallab/personas/library";
import { createOpenAIResponsesProvider } from "@locallab/providers/openai-first-run";
import { useFocusEffect } from "expo-router";
import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useState,
} from "react";

function formatBytes(bytes: number) {
  return bytes >= 1024 ** 3
    ? `${(bytes / 1024 ** 3).toFixed(1)} GB`
    : `${Math.ceil(bytes / 1024 ** 2)} MB`;
}

export interface UseChatLoadingInput {
  runtime: ChatRuntime | null;
  setModels: Dispatch<SetStateAction<LocalModel[]>>;
  setSelectedModel: Dispatch<SetStateAction<string>>;
  setError: Dispatch<SetStateAction<string>>;
  setUsers: Dispatch<SetStateAction<UserTranscriptMessage[]>>;
  setAssistants: Dispatch<SetStateAction<AssistantTranscriptMessage[]>>;
  setRegistration: Dispatch<
    SetStateAction<ChatProviderRegistration | undefined>
  >;
  setPersona: Dispatch<SetStateAction<PersonaRecord | null>>;
  setAppearance: Dispatch<SetStateAction<ChatAppearance>>;
  setContextPolicy: Dispatch<SetStateAction<ContextPolicy>>;
  setConfigured: Dispatch<SetStateAction<boolean>>;
  setConfiguredModel: Dispatch<SetStateAction<string>>;
  setToolFacts: Dispatch<
    SetStateAction<{
      webSearch: boolean;
      searxng: boolean;
      sandbox: boolean;
      think: boolean;
    }>
  >;
  setChatOverridesGlobal: Dispatch<SetStateAction<boolean>>;
  setConversationTitle: Dispatch<SetStateAction<string | null>>;
  users: UserTranscriptMessage[];
  assistants: AssistantTranscriptMessage[];
  setServerFacts: Dispatch<
    SetStateAction<{
      storedTarget: string | null;
      registrations: ChatProviderRegistration[];
    } | null>
  >;
  panel:
    | "providers"
    | "voice"
    | "voices"
    | "library"
    | "files"
    | "settings"
    | "search"
    | "archives"
    | "personas"
    | "groups"
    | "media"
    | "memory"
    | "history"
    | "research"
    | "diagnostics"
    | "tools"
    | null;
  layout: {
    width: number;
    fontScale: number;
    phone: boolean;
    compact: boolean;
    keyboardVisible: boolean;
    showClock: boolean;
  };
  registration: ChatProviderRegistration | undefined;
  mode: FirstRunMode;
  selectedModel: string;
  configured: boolean;
  serverFacts: {
    storedTarget: string | null;
    registrations: ChatProviderRegistration[];
  } | null;
  activeRegistration: ChatProviderRegistration | undefined;
  activeServerContext:
    | {
        key: string;
        status: "checking" | "available" | "unavailable";
        tokens?: number;
        maxOutputTokens?: number;
        toolsSupported?: true;
      }
    | undefined;
  providerCache: RefObject<Map<string, ProviderPort<unknown>>>;
  personaConnectionId: string | undefined;
  setCapabilities: Dispatch<
    SetStateAction<Readonly<Record<string, Capability>>>
  >;
}

/** Keeps what the open chat shows in step with storage: installed models, the transcript, the chat's connection and settings, saved servers, and why Send is blocked. */
export function useChatLoading(input: UseChatLoadingInput) {
  const {
    runtime,
    setModels,
    setSelectedModel,
    setError,
    setUsers,
    setAssistants,
    setRegistration,
    setPersona,
    setAppearance,
    setContextPolicy,
    setConfigured,
    setConfiguredModel,
    setToolFacts,
    setChatOverridesGlobal,
    setConversationTitle,
    users,
    assistants,
    setServerFacts,
    panel,
    layout,
    registration,
    mode,
    selectedModel,
    configured,
    serverFacts,
    activeRegistration,
    activeServerContext,
    providerCache,
    personaConnectionId,
    setCapabilities,
  } = input;
  const loadModels = useCallback(async () => {
    if (!runtime) return;
    try {
      const installed = await listInstalledModels();
      const available = (await runtime.blobs.list())
        .filter((blob) => /gguf/i.test(blob.mimeType))
        .map((blob) => {
          const local = installed.find((model) => model.blobId === blob.id);
          return {
            id: blob.id,
            label: local?.name ?? `GGUF  -  ${formatBytes(blob.byteLength)}`,
            sha256: blob.sha256,
            ...(local?.catalogId ? { catalogId: local.catalogId } : {}),
          };
        });
      setModels(available);
      const saved = await runtime.db.getFirstAsync<{ model_id: string }>(
        "SELECT model_id FROM first_run_chat_settings WHERE mode='local'",
      );
      const savedBlobId = managedBlobIdFromModelId(saved?.model_id);
      setSelectedModel((current) =>
        available.some((model) => model.id === current)
          ? current
          : available.some((model) => model.id === savedBlobId)
            ? savedBlobId
            : (available[0]?.id ?? ""),
      );
    } catch (cause) {
      setError(
        describeError(cause, {
          operation: "Read installed models",
          recovery:
            "Open Models and retry. Your saved conversations remain available.",
        }),
      );
    }
  }, [runtime]);

  const loadTranscript = useCallback(async () => {
    if (!runtime) return;
    try {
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
          operation: "Reopen conversation",
          recovery:
            "Choose the chat again in Recent chats. Your saved data was not changed.",
        }),
      );
    }
  }, [runtime]);

  useEffect(() => {
    void loadModels();
    void loadTranscript();
    if (runtime)
      void Promise.all([
        runtime.registry.selected(runtime.conversationId).then(setRegistration),
        runtime.identities.personas
          .selected(runtime.conversationId)
          .then(setPersona),
        runtime.composition
          .settingsForConversation(runtime.conversationId)
          .loadAppearance(runtime.conversationId)
          .then(setAppearance),
        runtime.composition
          .settingsForConversation(runtime.conversationId)
          .loadContextPolicy()
          .then(setContextPolicy),
      ]).catch((cause) =>
        setError(
          describeError(cause, {
            operation: "Load saved chat settings",
            recovery: "Reopen Settings and retry before sending.",
          }),
        ),
      );
    if (runtime)
      void runtime.setup
        .get(runtime.connectionId)
        .then((saved) => {
          setConfigured(!!saved);
          setConfiguredModel(saved?.modelId ?? "");
        })
        .catch((cause) =>
          setError(
            describeError(cause, {
              operation: "Load saved endpoint",
              recovery:
                "Open Connections to review or save the endpoint again.",
            }),
          ),
        );
  }, [loadModels, loadTranscript, runtime]);

  useEffect(() => {
    if (!runtime) return;
    let active = true;
    void (async () => {
      try {
        const [saved, override] = await Promise.all([
          runtime.webSettings.read(),
          runtime.webSettings.readConversationOverride(runtime.conversationId),
        ]);
        if (!active) return;
        const mode = override ?? saved.mode ?? "manual";
        const enabled = mode !== "off";
        setToolFacts({
          webSearch: enabled && saved.provider !== "searxng",
          searxng: enabled && saved.provider === "searxng",
          sandbox: false,
          think: false,
        });
        setChatOverridesGlobal(override !== null);
      } catch {
        if (active) {
          setToolFacts({
            webSearch: false,
            searxng: false,
            sandbox: false,
            think: false,
          });
          setChatOverridesGlobal(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [runtime]);

  useEffect(() => {
    if (!runtime) return;
    let live = true;
    void runtime.history
      .getConversation(runtime.conversationId)
      .then((conversation) => {
        if (live) setConversationTitle(conversation?.title?.trim() || null);
      })
      .catch((cause) => {
        if (live)
          setError(
            describeError(cause, {
              operation: "Load chat title",
              recovery:
                "Reopen this conversation from Recent chats. Its saved messages remain available.",
            }),
          );
      });
    return () => {
      live = false;
    };
  }, [runtime, users.length, assistants.length]);

  // Settings reads these to say what can answer; a failed read leaves the
  // status line naming only the checked row.
  const refreshServerFacts = useCallback(() => {
    if (!runtime) return;
    void (async () => {
      const registrations = await runtime.registry.list();
      let storedTarget: string | null = null;
      try {
        const row = await runtime.db.getFirstAsync<{ target: string }>(
          "SELECT target FROM connection_active_target_local WHERE singleton = 1",
        );
        storedTarget = row?.target ?? null;
      } catch {
        storedTarget = null;
      }
      setServerFacts({ storedTarget, registrations });
    })().catch(() => setServerFacts(null));
  }, [runtime]);
  useEffect(() => {
    if (panel === "providers") refreshServerFacts();
  }, [panel, refreshServerFacts]);
  // A phone chat with nothing to answer it says why under the composer, in
  // the words of the Settings status line. Read again on each return to the
  // chat, since Settings and Model Selection are where the answer changes.
  const sendBlocked =
    layout.phone &&
    !registration &&
    !(mode === "local" ? selectedModel : configured);
  const [savedServers, setSavedServers] = useState<
    { id: string; name: string; kind: string }[] | null
  >(null);
  useEffect(() => {
    if (!runtime || !sendBlocked || panel) return;
    let live = true;
    refreshServerFacts();
    void runtime.connectionRepo
      .list()
      .then((items) => {
        if (live)
          setSavedServers(
            items.map(({ id, name, kind }) => ({ id, name, kind })),
          );
      })
      .catch(() => {
        if (live) setSavedServers(null);
      });
    return () => {
      live = false;
    };
  }, [runtime, sendBlocked, panel, refreshServerFacts]);
  const sendBlockedText = !sendBlocked
    ? null
    : ((serverFacts && savedServers
        ? sendBlockedReason({
            connections: savedServers,
            checkedTarget: serverFacts.storedTarget ?? ON_DEVICE_TARGET,
            readiness: answerReadiness({
              ...serverFacts,
              conversation: registration,
              deviceModelReady: false,
            }),
          })
        : null) ?? "Connect a model to send this message.");

  useFocusEffect(
    useCallback(() => {
      if (runtime) {
        void loadModels();
        refreshServerFacts();
        void runtime.registry
          .selected(runtime.conversationId)
          .then(setRegistration)
          .catch((cause) =>
            setError(
              describeError(cause, {
                operation: "Reopen selected connection",
                recovery:
                  "Open Connections, choose the saved connection, and retry.",
              }),
            ),
          );
      }
      return undefined;
    }, [loadModels, refreshServerFacts, runtime]),
  );

  useEffect(() => {
    if (!runtime) return;
    let live = true;
    void (async () => {
      let caps: CapabilityMap = { streaming: "yes" };
      if (activeRegistration) {
        const toolsEnabled = activeServerContext?.toolsSupported === true;
        const ninferThinkingControl =
          activeServerContext?.toolsSupported === true;
        const cacheKey = JSON.stringify([
          activeRegistration,
          toolsEnabled,
          ninferThinkingControl,
        ]);
        const port =
          providerCache.current.get(cacheKey) ??
          createRegisteredChatProvider(activeRegistration, {
            toolsEnabled,
            ninferThinkingControl,
            fetch: providerFetch as FetchLike,
            secrets: runtime.secrets,
            nativePort: nativeChatPort(runtime.blobs),
          });
        providerCache.current.set(cacheKey, port);
        caps = await selectedCapabilities(port, activeRegistration.modelId);
      } else if (!personaConnectionId && mode === "local") {
        caps = await selectedCapabilities(
          createLocalChatPort(runtime.blobs),
          `blob:${selectedModel ?? ""}`,
        );
      } else if (!personaConnectionId && mode === "openai") {
        const saved = await runtime.setup.get(runtime.connectionId);
        if (saved)
          caps = await selectedCapabilities(
            createOpenAIResponsesProvider({
              fetch: providerFetch as FetchLike,
              secrets: runtime.secrets,
              resolveConnection: (id) =>
                resolveOpenAIEndpointConnection(runtime.setup, id),
            }),
            runtime.fallbackModelId ?? saved.modelId,
          );
        else caps = {};
      }
      if (live)
        setCapabilities({
          ...caps,
          "chat.systemPrompt": "yes",
          "parameter.contextWindow": "yes",
        });
    })().catch((cause) => {
      if (live) {
        setError(
          describeError(cause, {
            operation: "Read model capabilities",
            recovery:
              "Check the selected model in Connections. Basic controls remain available.",
          }),
        );
        setCapabilities({
          "chat.systemPrompt": "yes",
          "parameter.contextWindow": "yes",
        });
      }
    });
    return () => {
      live = false;
    };
  }, [
    runtime,
    activeRegistration,
    personaConnectionId,
    mode,
    selectedModel,
    activeServerContext?.toolsSupported,
  ]);
  return {
    loadTranscript,
    refreshServerFacts,
    sendBlockedText,
  };
}
