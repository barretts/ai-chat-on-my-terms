import { describeError } from "../../../features/diagnostics/errors";
import { traceLog } from "../../../features/diagnostics/trace-log";
import { type BranchState } from "../../../features/transcript/core/thread";
import { providerFetch } from "../../../platform/provider-fetch";
import { mobileSpeech } from "../../../platform/speech";
import {
  type FirstRunMode,
  managedBlobIdFromModelId,
} from "../../first-run-chat";
import { type ChatRuntime, openChatSelection } from "../../runtime/create";
import {
  acquireAppRuntime,
  appRuntimeListeners,
  takeInterruptedRuns,
} from "../../runtime/shared";
import { ForegroundRunAdmission } from "../foreground";
import {
  discoverRegisteredModelContext,
  modelContextKey,
  supportsContextDiscovery,
} from "../model-context";
import { type ChatProviderRegistration } from "../providers";
import { type ChatActivity } from "../session/activity";
import { chatStartupError } from "../startup-errors";
import { type LocalModel } from "../types";
import { type ProviderPort } from "@locallab/contracts/ports";
import { type FetchLike } from "@locallab/providers/http";
import { readPersonaModelSettings } from "@locallab/personas/bindings";
import { type PersonaRecord } from "@locallab/personas/library";
import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from "react";
import { Platform } from "react-native";

export interface UseChatStartupInput {
  persona: PersonaRecord | null;
  runtime: ChatRuntime | null;
  registration: ChatProviderRegistration | undefined;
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
  mode: FirstRunMode;
  selectedModel: string;
  configuredModel: string;
  models: LocalModel[];
  serverContext: {
    key: string;
    status: "checking" | "available" | "unavailable";
    tokens?: number;
    maxOutputTokens?: number;
    toolsSupported?: true;
  } | null;
  setServerContext: Dispatch<
    SetStateAction<{
      key: string;
      status: "checking" | "available" | "unavailable";
      tokens?: number;
      maxOutputTokens?: number;
      toolsSupported?: true;
    } | null>
  >;
  setClipboardResult: Dispatch<
    SetStateAction<{ message: string; failed: boolean } | null>
  >;
  setAttachmentNotice: Dispatch<SetStateAction<string>>;
  setContextProgress: Dispatch<SetStateAction<string>>;
  setContextUsed: Dispatch<SetStateAction<number>>;
  setContextBudget: Dispatch<SetStateAction<number>>;
  setContinuationText: Dispatch<SetStateAction<string>>;
  setOmissionNote: Dispatch<SetStateAction<string>>;
  setBranches: Dispatch<SetStateAction<Record<string, BranchState>>>;
  compactSaved: RefObject<{ visible: string } | null>;
  omissionTold: RefObject<boolean>;
  screenMounted: RefObject<boolean>;
  activity: ChatActivity;
  setError: Dispatch<SetStateAction<string>>;
  publishAnswerReady: RefObject<(message: string) => void>;
  setSetupStyle: Dispatch<SetStateAction<"beginner" | "power">>;
  setMode: Dispatch<SetStateAction<FirstRunMode>>;
  setRuntime: Dispatch<SetStateAction<ChatRuntime | null>>;
  foregroundAdmission: ForegroundRunAdmission;
  providerCache: RefObject<Map<string, ProviderPort<unknown>>>;
  openAttempt: number;
  liveRuntime: RefObject<ChatRuntime | null>;
}

/** Starts the chat screen: acquires the shared runtime, opens the chat to show, and works out which connection and context window apply to it. */
export function useChatStartup(input: UseChatStartupInput) {
  const {
    persona,
    runtime,
    registration,
    panel,
    mode,
    selectedModel,
    configuredModel,
    models,
    serverContext,
    setServerContext,
    setClipboardResult,
    setAttachmentNotice,
    setContextProgress,
    setContextUsed,
    setContextBudget,
    setContinuationText,
    setOmissionNote,
    setBranches,
    compactSaved,
    omissionTold,
    screenMounted,
    activity,
    setError,
    publishAnswerReady,
    setSetupStyle,
    setMode,
    setRuntime,
    foregroundAdmission,
    providerCache,
    openAttempt,
    liveRuntime,
  } = input;
  const { connectionId: personaConnectionId } = readPersonaModelSettings(
    persona?.profile,
  );
  const [personaRegistration, setPersonaRegistration] = useState<{
    connectionId: string;
    value: ChatProviderRegistration | undefined;
  }>();
  useEffect(() => {
    if (!runtime || !personaConnectionId) return;
    let active = true;
    void runtime.registry.get(personaConnectionId).then(
      (value) => {
        if (active)
          setPersonaRegistration({ connectionId: personaConnectionId, value });
      },
      () => {
        if (active)
          setPersonaRegistration({
            connectionId: personaConnectionId,
            value: undefined,
          });
      },
    );
    return () => {
      active = false;
    };
  }, [runtime, personaConnectionId, registration, panel]);
  const personaModelLoaded =
    personaRegistration?.connectionId === personaConnectionId;
  const activeRegistration = personaConnectionId
    ? personaModelLoaded
      ? personaRegistration?.value
      : undefined
    : registration;
  const settingsModelId =
    activeRegistration?.modelId ??
    (personaConnectionId
      ? undefined
      : mode === "local"
        ? selectedModel
          ? `blob:${selectedModel}`
          : undefined
        : (runtime?.fallbackModelId ?? (configuredModel || undefined)));
  const catalogModelId = models.find(
    (model) => model.id === managedBlobIdFromModelId(settingsModelId),
  )?.catalogId;
  const selectedContextKey = activeRegistration
    ? modelContextKey(activeRegistration)
    : null;
  const currentContextKey = useRef(selectedContextKey);
  currentContextKey.current = selectedContextKey;
  const activeServerContext =
    serverContext?.key === selectedContextKey ? serverContext : undefined;

  useEffect(() => {
    if (
      !runtime ||
      !activeRegistration ||
      !supportsContextDiscovery(activeRegistration)
    ) {
      setServerContext(null);
      return;
    }
    const key = modelContextKey(activeRegistration);
    const controller = new AbortController();
    setServerContext((previous) => ({
      key,
      status: "checking",
      ...(previous?.key === key && previous.tokens
        ? { tokens: previous.tokens }
        : {}),
      ...(previous?.key === key && previous.maxOutputTokens
        ? { maxOutputTokens: previous.maxOutputTokens }
        : {}),
    }));
    void discoverRegisteredModelContext(
      activeRegistration,
      { fetch: providerFetch as FetchLike, secrets: runtime.secrets },
      controller.signal,
    )
      .then((detected) => {
        if (controller.signal.aborted || currentContextKey.current !== key)
          return;
        setServerContext({
          key,
          status: detected ? "available" : "unavailable",
          ...(detected?.contextWindowTokens
            ? { tokens: detected.contextWindowTokens }
            : {}),
          ...(detected?.maxOutputTokens
            ? { maxOutputTokens: detected.maxOutputTokens }
            : {}),
          ...(detected?.toolsSupported
            ? { toolsSupported: true as const }
            : {}),
        });
      })
      .catch(() => {
        if (controller.signal.aborted || currentContextKey.current !== key)
          return;
        setServerContext({ key, status: "unavailable" });
      });
    return () => controller.abort();
  }, [runtime, selectedContextKey]);

  useEffect(() => {
    setClipboardResult(null);
    setAttachmentNotice("");
    setContextProgress("");
    setContextUsed(0);
    setContextBudget(4096);
    setContinuationText("");
    setOmissionNote("");
    setBranches({});
    compactSaved.current = null;
    omissionTold.current = false;
  }, [runtime?.conversationId]);

  useEffect(() => {
    screenMounted.current = true;
    let mounted = true;
    let closed = false;
    // The stores outlive this screen (composition/runtime/shared.ts); leaving
    // it only ends what the screen itself started.
    const close = async () => {
      if (closed) return;
      closed = true;
      await activity.stopRun();
      await mobileSpeech.stop();
      await activity.settled;
    };
    setError("");
    appRuntimeListeners.onCleanupError = (cause) => {
      if (mounted)
        setError(
          describeError(cause, {
            operation: "Clean up unused chat files",
            recovery:
              "Your saved chats remain available. Reopen the app to retry cleaning unused files.",
          }),
        );
    };
    appRuntimeListeners.notifyReady = (message) =>
      publishAnswerReady.current(message);
    void acquireAppRuntime()
      .then(async (app) => {
        if (!mounted) return;
        const opened = await openChatSelection(app);
        if (!mounted) return;
        setSetupStyle(opened.setupStyle);
        if (opened.fallbackMode) setMode(opened.fallbackMode);
        setRuntime({ ...app, ...opened.selection });
        if (
          takeInterruptedRuns().some(
            (run) => run.conversationId === opened.selection.conversationId,
          )
        )
          setError(
            "A response was interrupted when the app closed. Its saved text remains in this chat.",
          );
      })
      .catch(async (cause: unknown) => {
        await close().catch((cleanupCause) => {
          traceLog.event("Clean up failed chat startup", "failed", {
            errorName:
              cleanupCause instanceof Error ? cleanupCause.name : "Error",
          });
        });
        if (mounted)
          setError(
            describeError(cause, {
              operation: "Open chat storage",
              recovery: chatStartupError(cause, Platform.OS),
            }),
          );
      });
    return () => {
      mounted = false;
      screenMounted.current = false;
      foregroundAdmission.suspend();
      void close().catch((cause) => {
        traceLog.event("Close chat runtime", "failed", {
          errorName: cause instanceof Error ? cause.name : "Error",
        });
      });
      for (const port of providerCache.current.values())
        void Promise.resolve()
          .then(() => port.dispose?.())
          .catch((cause) => {
            traceLog.event("Close model connection", "failed", {
              errorName: cause instanceof Error ? cause.name : "Error",
            });
          });
    };
  }, [openAttempt]);

  useEffect(() => {
    liveRuntime.current = runtime;
  }, [runtime]);
  return {
    activeRegistration,
    activeServerContext,
    personaConnectionId,
    currentContextKey,
    settingsModelId,
    personaModelLoaded,
    catalogModelId,
  };
}
