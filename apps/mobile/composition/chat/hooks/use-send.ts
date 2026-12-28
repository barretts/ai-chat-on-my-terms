import {
  EMPTY_PRESETS,
  catalogPublisherDefaults,
  formatContextSummary,
  resolveSettings,
} from "../../../features/chat-settings";
import { type ComposerSendPayload } from "../../../features/composer/advanced";
import { aboutYouPrompt } from "../../../features/data/about";
import { traceLog } from "../../../features/diagnostics/trace-log";
import { liveActivityEnabled } from "../../../features/live-activity/preference";
import { resolveOpenAIEndpointConnection } from "../../../features/openai-endpoint-setup";
import {
  eligibleMcpServers,
  prepareMcpToolsForRun,
} from "../../../features/tool-settings/mcp-servers";
import { resolveToolPolicy } from "../../../features/tool-settings/settings";
import {
  type AssistantTranscriptMessage,
  type UserTranscriptMessage,
  assistantPlainText,
} from "../../../features/transcript/core";
import { type VoicePreferences } from "../../../features/voice";
import {
  SQLiteWorkspaceFiles,
  createWorkspaceTools,
  validateWorkspacePath,
} from "../../../features/workspace-files";
import { braveSearchFetch } from "../../../platform/brave-search-fetch";
import { createId as createChatId } from "../../../platform/crypto";
import { createLocalChatPort } from "../../../platform/local-chat-provider";
import {
  requestNetworkSharing,
  requestResearchSharing,
} from "../../../platform/network-sharing-state";
import {
  providerFetch,
  researchProviderFetch,
} from "../../../platform/provider-fetch";
import { webAccessFetch } from "../../../platform/web-access";
import {
  type FirstRunMode,
  createProviderBinding,
  managedBlobIdFromModelId,
} from "../../first-run-chat";
import { type ChatRuntime } from "../../runtime/create";
import { ForegroundRunAdmission } from "../foreground";
import {
  createMobileChatIntegration,
  personaMemoryPolicy,
  personaSystemPrompt,
} from "../index";
import {
  discoverRegisteredModelContext,
  modelContextKey,
  supportsContextDiscovery,
} from "../model-context";
import { nativeChatPort } from "../native-port";
import { presentTranscript } from "../present-transcript";
import {
  type ChatProviderRegistration,
  createRegisteredChatProvider,
  registeredSharingEndpoint,
  safeChatProvider,
  selectedCapabilities,
} from "../providers";
import { type ChatActivity } from "../session/activity";
import { afterReply } from "../session/after-reply";
import { planContextBudget } from "../session/budget";
import { chooseChatConnection } from "../session/connection";
import { followReply } from "../session/follow-reply";
import { wrapProviderForTurn } from "../session/provider-wrap";
import {
  ChatSendBlocked,
  type ChatTarget,
  openChatTarget,
} from "../session/target";
import { planTurnTools, turnFileRequest } from "../session/turn-tools";
import {
  WEB_FETCH_TOOL,
  createWebResearchClient,
  offlineInstructionRequested,
} from "../web-research";
import {
  DEFAULT_WEB_RESEARCH_MODE,
  createConfiguredWebResearchClient,
  resolveWebResearchPolicy,
} from "../web-research-settings";
import { createWebResearchTools } from "../web-research-tools";
import { workspaceDocumentInstruction } from "../workspace-file-intent";
import {
  fitPhotoToPhysicalBatch,
  visionTokensFromBytes,
} from "@locallab/chat/attachments";
import { AdvancedChatEngine } from "@locallab/chat/engine-advanced";
import { toRecoverableChatError } from "@locallab/chat/integration";
import {
  ContextBudgetError,
  type ContextPolicy,
  OMISSION_NOTE,
  STOP_SEND_ERROR,
} from "@locallab/chat/context";
import { type Capability, type ProviderPort } from "@locallab/contracts/ports";
import { type FetchLike } from "@locallab/providers/http";
import {
  DEFAULT_PERSONA_ID,
  type PersonaRecord,
} from "@locallab/personas/library";
import { createOpenAIResponsesProvider } from "@locallab/providers/openai-first-run";
import { createCurrentTimeTool } from "@locallab/tools/builtins";
import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useCallback,
} from "react";
import { AppState } from "react-native";
import type { GlobalLook } from "../../../features/appearance-behavior/look";
import type { LocalModel } from "../types";

export interface UseSendInput {
  runtime: ChatRuntime | null;
  activity: ChatActivity;
  foregroundAdmission: ForegroundRunAdmission;
  setActiveStop: Dispatch<SetStateAction<(() => Promise<void>) | null>>;
  setAttachmentNotice: Dispatch<SetStateAction<string>>;
  setAnswerReady: Dispatch<SetStateAction<string>>;
  setWorking: Dispatch<SetStateAction<boolean>>;
  pendingSettingsWrites: RefObject<Promise<void>>;
  setError: Dispatch<SetStateAction<string>>;
  setRegistration: Dispatch<
    SetStateAction<ChatProviderRegistration | undefined>
  >;
  screenMounted: RefObject<boolean>;
  currentContextKey: RefObject<string | null>;
  setServerContext: Dispatch<
    SetStateAction<{
      key: string;
      status: "checking" | "available" | "unavailable";
      tokens?: number;
      maxOutputTokens?: number;
      toolsSupported?: true;
    } | null>
  >;
  mode: FirstRunMode;
  workspaceFiles: SQLiteWorkspaceFiles | undefined;
  providerCache: RefObject<Map<string, ProviderPort<unknown>>>;
  selectedModel: string;
  setShowSetup: Dispatch<SetStateAction<boolean>>;
  users: UserTranscriptMessage[];
  setCapabilities: Dispatch<
    SetStateAction<Readonly<Record<string, Capability>>>
  >;
  models: LocalModel[];
  contextPolicy: ContextPolicy;
  compactSaved: RefObject<{ visible: string } | null>;
  lastPayload: RefObject<ComposerSendPayload | null>;
  lastUserMessageId: RefObject<string | undefined>;
  lastAssistantMessageId: RefObject<string | undefined>;
  setSourceMessageId: Dispatch<SetStateAction<string | undefined>>;
  appearanceLookRef: RefObject<GlobalLook>;
  setContextUsed: Dispatch<SetStateAction<number>>;
  setContextBudget: Dispatch<SetStateAction<number>>;
  omissionTold: RefObject<boolean>;
  setOmissionNote: Dispatch<SetStateAction<string>>;
  setContextProgress: Dispatch<SetStateAction<string>>;
  setGenerationStage: Dispatch<SetStateAction<string>>;
  setUsers: Dispatch<SetStateAction<UserTranscriptMessage[]>>;
  setAssistants: Dispatch<SetStateAction<AssistantTranscriptMessage[]>>;
  voicePrefsRef: RefObject<VoicePreferences>;
  callListening: RefObject<boolean>;
  persona: PersonaRecord | null;
  loadTranscript: () => Promise<void>;
}

/** Sends one message: chooses what answers, plans the turn, runs the reply and what follows it, and reports each step to the screen. */
export function useSend(input: UseSendInput) {
  const {
    runtime,
    activity,
    foregroundAdmission,
    setActiveStop,
    setAttachmentNotice,
    setAnswerReady,
    setWorking,
    pendingSettingsWrites,
    setError,
    setRegistration,
    screenMounted,
    currentContextKey,
    setServerContext,
    mode,
    workspaceFiles,
    providerCache,
    selectedModel,
    setShowSetup,
    users,
    setCapabilities,
    models,
    contextPolicy,
    compactSaved,
    lastPayload,
    lastUserMessageId,
    lastAssistantMessageId,
    setSourceMessageId,
    appearanceLookRef,
    setContextUsed,
    setContextBudget,
    omissionTold,
    setOmissionNote,
    setContextProgress,
    setGenerationStage,
    setUsers,
    setAssistants,
    voicePrefsRef,
    callListening,
    persona,
    loadTranscript,
  } = input;
  const send = useCallback(
    async (
      payload: ComposerSendPayload,
      retryUserMessageId?: string,
      requestedPolicy?: ContextPolicy,
    ) => {
      if (!runtime) throw new Error("Chat is still starting.");
      if (activity.busy)
        throw new Error(
          "Stop the current response before sending another message.",
        );
      const admission = foregroundAdmission.begin();
      activity.hold();
      setActiveStop(() => async () => {
        admission.stop();
        await activity.stopRun();
      });
      setAttachmentNotice("");
      setAnswerReady("");
      setWorking(true);
      activity.expectSettle();
      let mcpFinalize: (() => Promise<void>) | null = null;
      try {
        await pendingSettingsWrites.current;
        runtime.generationSession.assertActive();
        await runtime.identities.memoryExtraction.cancelPending();
        admission.assertActive();
        const identity = await runtime.identities.personas.snapshotForNextRun(
          runtime.conversationId,
        );
        const memoryPolicy = personaMemoryPolicy(
          identity,
          await runtime.identities.memory.preferences(),
        );
        const memoryPrompt =
          await runtime.identities.memory.promptContext(memoryPolicy);
        const text = payload.text;
        setError("");
        const connectionChoice = await chooseChatConnection(
          {
            registry: runtime.registry,
            servers: runtime.connectionRepo,
            readStoredTarget: async () => {
              try {
                const row = await runtime.db.getFirstAsync<{ target: string }>(
                  "SELECT target FROM connection_active_target_local WHERE singleton = 1",
                );
                return row?.target ?? null;
              } catch {
                return null;
              }
            },
          },
          {
            conversationId: runtime.conversationId,
            personaProfile: identity.profile,
          },
        );
        if (connectionChoice.status === "persona-model-missing") {
          setError(connectionChoice.message);
          throw new Error(connectionChoice.message);
        }
        const { selected, sendOnDevice } = connectionChoice;
        if (connectionChoice.shown)
          setRegistration(connectionChoice.shown.registration);
        const sharingEndpoint = selected
          ? registeredSharingEndpoint(selected)
          : undefined;
        if (sharingEndpoint) {
          await requestNetworkSharing(sharingEndpoint, admission.signal);
          admission.assertActive();
        }
        // Refresh each send: the same model can be restarted with a different limit.
        const detectedContext = selected
          ? await discoverRegisteredModelContext(
              selected,
              { fetch: providerFetch as FetchLike, secrets: runtime.secrets },
              admission.signal,
            )
          : undefined;
        if (
          selected &&
          supportsContextDiscovery(selected) &&
          screenMounted.current &&
          currentContextKey.current === modelContextKey(selected)
        ) {
          setServerContext({
            key: modelContextKey(selected),
            status: detectedContext ? "available" : "unavailable",
            ...(detectedContext
              ? {
                  ...(detectedContext.contextWindowTokens
                    ? { tokens: detectedContext.contextWindowTokens }
                    : {}),
                  ...(detectedContext.maxOutputTokens
                    ? { maxOutputTokens: detectedContext.maxOutputTokens }
                    : {}),
                  ...(detectedContext.toolsSupported
                    ? { toolsSupported: true as const }
                    : {}),
                }
              : {}),
          });
        }
        const { fileIntent, wantsFiles } = turnFileRequest(
          text,
          payload.toolIds,
        );
        const savedWebSettings = await runtime.webSettings.read();
        const savedWebOverride =
          await runtime.webSettings.readConversationOverride(
            runtime.conversationId,
          );
        const savedToolPolicy = {
          global: await runtime.toolSettings.load(),
          conversation: await runtime.toolSettings.loadConversation(
            runtime.conversationId,
          ),
        };
        const offlineRequested = offlineInstructionRequested(text);
        const mcpAllowed =
          !offlineRequested &&
          resolveToolPolicy({
            ...savedToolPolicy,
            capabilities: { tools: "yes" },
          }).engaged;
        const mcpCandidates = mcpAllowed
          ? await runtime.mcpServers
              .load()
              .then(eligibleMcpServers)
              .catch((cause: unknown) => {
                traceLog.event("Read saved tool servers", "failed", {
                  errorName: cause instanceof Error ? cause.name : "Error",
                });
                return [];
              })
          : [];
        // Autonomous research needs the adapter built with tool support, so
        // the saved Auto policy must be consulted before the port is created.
        const { wantsTime, toolsEnabled } = planTurnTools({
          text,
          wantsFiles,
          onDeviceGguf:
            selected?.kind === "local-gguf" || (!selected && mode === "local"),
          serverReportsTools: detectedContext?.toolsSupported === true,
          webMode: savedWebSettings.mode,
          webOverride: savedWebOverride,
          toolServerCount: mcpCandidates.length,
        });
        const fileStore = workspaceFiles!;
        const existingFile = fileIntent
          ? await fileStore.read(validateWorkspacePath(fileIntent.path))
          : undefined;
        let target: ChatTarget;
        try {
          target = await openChatTarget(
            {
              db: runtime.db,
              createId: createChatId,
              resolveHeaders: (origin, refs) =>
                runtime.secrets.resolveHeaders(origin, refs),
              savedEndpoint: (id) => runtime.setup.get(id),
              requestSharing: (endpoint) =>
                requestNetworkSharing(endpoint, admission.signal),
              assertActive: () => admission.assertActive(),
              portCache: providerCache.current,
              ports: {
                registered: (registration, options) =>
                  createRegisteredChatProvider(registration, {
                    ...options,
                    fetch: providerFetch as FetchLike,
                    secrets: runtime.secrets,
                    lmStudioIntegrations: () =>
                      runtime.lmStudioIntegrations.load(),
                    nativePort: nativeChatPort(runtime.blobs),
                  }),
                onDevice: () => createLocalChatPort(runtime.blobs),
                openAIEndpoint: (endpointModelId) =>
                  createOpenAIResponsesProvider({
                    secrets: runtime.secrets,
                    resolveConnection: async (id: string) => {
                      const connection = await resolveOpenAIEndpointConnection(
                        runtime.setup,
                        id,
                      );
                      return { ...connection, modelId: endpointModelId };
                    },
                    fetch: providerFetch as FetchLike,
                  }),
              },
            },
            {
              selected,
              sendOnDevice,
              mode,
              selectedModel,
              conversationId: runtime.conversationId,
              fallbackConnectionId: runtime.connectionId,
              fallbackModelId: runtime.fallbackModelId,
              toolsEnabled,
              ninferThinkingControl: detectedContext?.toolsSupported === true,
            },
          );
        } catch (cause) {
          if (cause instanceof ChatSendBlocked) {
            if (cause.announce) setError(cause.message);
            if (cause.openSetup) setShowSetup(true);
          }
          throw cause;
        }
        const { modelId, modelRecordId, providerId, connectionId } = target;
        let port = target.port;
        const binding = createProviderBinding({
          connectionId,
          providerId,
          modelRecordId,
          modelId,
          port,
        });
        port = safeChatProvider(port);
        const providerCapabilities = await selectedCapabilities(port, modelId);
        const appCapabilities = {
          ...providerCapabilities,
          "chat.systemPrompt": "yes" as const,
          "parameter.contextWindow": "yes" as const,
        };
        const toolPolicy = resolveToolPolicy({
          ...savedToolPolicy,
          capabilities: providerCapabilities,
        });
        const webPolicy = resolveWebResearchPolicy({
          appWideMode: savedWebSettings.mode ?? DEFAULT_WEB_RESEARCH_MODE,
          conversationOverride: savedWebOverride,
          capabilities: providerCapabilities,
          text,
          searchEnabled: payload.searchEnabled,
          fetchPagesEnabled: payload.toolIds.includes(WEB_FETCH_TOOL),
          previousUserMessages: users.map((message) => message.text),
        });
        const webPlan = webPolicy.intent;
        setCapabilities(appCapabilities);
        const settingsStore = runtime.composition.settingsForConversation(
          runtime.conversationId,
        );
        const presets = await settingsStore.loadPresets({
          modelId,
          personaId: identity.personaId,
        });
        const runCatalogId = models.find(
          (model) => model.id === managedBlobIdFromModelId(modelId),
        )?.catalogId;
        const publisherDefaults = runCatalogId
          ? catalogPublisherDefaults(runCatalogId)
          : undefined;
        const settings = resolveSettings({
          presets: { ...EMPTY_PRESETS, ...presets },
          personaEnabled: identity.personaId !== DEFAULT_PERSONA_ID,
          capabilities: appCapabilities,
          ...(detectedContext
            ? {
                ...(detectedContext.contextWindowTokens
                  ? { serverContextWindow: detectedContext.contextWindowTokens }
                  : {}),
              }
            : {}),
          ...(publisherDefaults ? { publisherDefaults } : {}),
        });
        const transport =
          selected?.kind === "openai" || (!selected && mode === "openai")
            ? ("openai-responses" as const)
            : ("text" as const);
        const prepared = await runtime.intake.prepare({
          refs: payload.attachments.map((item) => item.id),
          text,
          capabilities: providerCapabilities,
          transport,
        });
        if (selected?.kind === "gemini" || selected?.kind === "mistral") {
          const upstream = port;
          // This route prepares document text in context; these adapters reserve refs for images.
          port = {
            ...upstream,
            startRun: (request, signal) =>
              upstream.startRun({ ...request, attachmentRefs: [] }, signal),
          };
        }
        const nativeGguf =
          selected?.kind === "local-gguf" || (!selected && mode === "local");
        const onDeviceRun = nativeGguf || selected?.kind === "apple-fm";
        const explicitResearch = webPlan.search || webPlan.fetchPages;
        const automaticResearch =
          !explicitResearch && webPolicy.automaticTools && toolPolicy.engaged;
        const fileTools =
          toolsEnabled && wantsFiles
            ? createWorkspaceTools(fileStore).filter(
                (tool) => toolPolicy.tools[tool.name] !== false,
              )
            : [];
        // One autonomous turn owns its research client so search/read counts
        // and the configured provider stay per answer.
        const researchClient =
          explicitResearch || automaticResearch
            ? await createConfiguredWebResearchClient({
                settings: runtime.webSettings,
                secrets: runtime.secrets,
                publicFetch: webAccessFetch,
                searchApiFetch: braveSearchFetch,
                providerFetch: researchProviderFetch,
              })
            : createWebResearchClient(
                webAccessFetch,
                undefined,
                requestResearchSharing,
              );
        const webTools = automaticResearch
          ? createWebResearchTools(researchClient).filter(
              (tool) => toolPolicy.tools[tool.name] !== false,
            )
          : [];
        const timeTools =
          toolsEnabled && wantsTime
            ? [createCurrentTimeTool()].filter(
                (tool) => toolPolicy.tools[tool.name] !== false,
              )
            : [];
        const mcpCollected =
          toolPolicy.engaged && mcpCandidates.length
            ? await prepareMcpToolsForRun(
                mcpCandidates,
                runtime.secrets,
                admission.signal,
              )
            : undefined;
        mcpFinalize = mcpCollected?.finalize ?? null;
        admission.assertActive();
        const loopTools = [
          ...fileTools,
          ...webTools,
          ...timeTools,
          ...(mcpCollected?.tools ?? []),
        ];
        const {
          budget,
          toolReservation,
          webReservation,
          chatBudget,
          reservation,
        } = planContextBudget({
          tools: loopTools,
          contextWindow: settings.outbound.contextWindow,
          maxOutputTokens: settings.outbound.max_output_tokens,
          reasoning: settings.outbound.reasoning === true,
          onDeviceRun,
          detected: detectedContext,
          explicitResearch,
        });
        const generationPort = wrapProviderForTurn(
          port,
          {
            createId: createChatId,
            toolInvocations: runtime.toolInvocations,
            fileStore,
            researchClient,
          },
          {
            loopTools,
            webToolCount: webTools.length,
            toolPolicy,
            capabilities: providerCapabilities,
            budget,
            reservation,
            webReservation,
            fileIntent,
            existingFile,
            wantsFiles,
            text,
            webPlan,
          },
        );
        const engine = new AdvancedChatEngine({
          db: runtime.db,
          createId: createChatId,
          generationOwner: runtime.generationSession.owner,
          retryAfterOutputLimit: false,
          context: {
            tokenBudget: chatBudget,
            reservedToolTokens: toolReservation + webReservation,
            reservedOutputTokens: reservation,
            policy: requestedPolicy ?? contextPolicy,
          },
          resolveContextParts: async (parts) => {
            const keepThinking = settings.effective.keepThinking === true;
            const visible = parts.flatMap((part) => {
              if (part.type !== "reasoning") return [part];
              if (!keepThinking) return [];
              const text = typeof part.text === "string" ? part.text : "";
              return text ? [{ ...part, type: "text", text }] : [];
            });
            const batchNotes: string[] = [];
            const resolved = await Promise.all(
              visible.map(async (part) => {
                if (typeof part.attachmentId !== "string") return part;
                const item = await runtime.intake.attachments.get(
                  part.attachmentId,
                );
                if (!item)
                  throw new Error("A saved attachment is unavailable.");
                if (item.kind !== "image") {
                  return {
                    type: "text",
                    attachmentId: item.id,
                    text: `[Attachment: ${item.name}]\n${item.extractedText?.slice(0, 64_000) ?? ""}`,
                  };
                }
                const fitted = fitPhotoToPhysicalBatch(
                  {
                    id: item.id,
                    visionTokens: visionTokensFromBytes(item.byteLength),
                  },
                  settings.effective.resize_images === true,
                );
                if (fitted.note) batchNotes.push(fitted.note);
                return {
                  type: "image",
                  attachmentId: item.id,
                  byteLength: item.byteLength,
                };
              }),
            );
            if (batchNotes[0]) setAttachmentNotice(batchNotes[0]);
            return resolved;
          },
          resolveProviderContext: async (message) => {
            const refs = message.parts.flatMap((part) =>
              typeof part.attachmentId === "string" ? [part.attachmentId] : [],
            );
            const text = message.parts
              .filter((part) => part.type === "text" && !part.attachmentId)
              .map((part) => part.text ?? "")
              .join("\n");
            if (!refs.length) return [{ kind: message.role, value: text }];
            return (
              await runtime.intake.prepare({
                refs,
                text,
                capabilities: providerCapabilities,
                transport,
              })
            ).providerContext;
          },
        });
        const integration = createMobileChatIntegration(
          retryUserMessageId
            ? {
                send: (input) =>
                  engine.regenerate({
                    ...input,
                    userMessageId: retryUserMessageId,
                  }),
              }
            : engine,
          runtime.features,
        );
        const handle = await admission.admit(() =>
          integration.send({
            conversationId: runtime.conversationId,
            text,
            binding: { ...binding, port: generationPort },
            parameters: {
              ...settings.outbound,
              max_output_tokens: reservation,
              ...(nativeGguf
                ? { contextWindow: budget, max_output_tokens: reservation }
                : {}),
            },
            userParts: prepared.userParts,
            attachmentRefs: prepared.attachmentRefs,
            ...(loopTools.length
              ? { permittedTools: loopTools.map((tool) => tool.name) }
              : {}),
            contextParts: prepared.contextParts,
            pendingContext: prepared.providerContext,
            systemPrompt: [
              aboutYouPrompt(),
              compactSaved.current?.visible,
              personaSystemPrompt(
                identity,
                settings.outbound.systemPrompt,
                memoryPrompt?.value,
              ),
              fileIntent
                ? workspaceDocumentInstruction(fileIntent, toolsEnabled)
                : fileTools.length
                  ? "Files are saved in this chat workspace. Use workspace_list_files, workspace_read_file and workspace_write_file for file requests. Read the current revision before updating an existing file. Only say a file is saved after a successful write result."
                  : undefined,
              fileIntent && existingFile && !toolsEnabled
                ? `Existing file ${JSON.stringify(existingFile.path)} (revision ${existingFile.revision}) to update:\n${existingFile.content}`
                : undefined,
              webTools.length
                ? "You can use web_search and web_fetch for current, changing or uncertain facts. Run them instead of guessing, cite the pages they return, and answer directly when no fresh information is needed. Stay within two searches and four page reads per answer."
                : undefined,
            ]
              .filter(Boolean)
              .join("\n\n"),
            reasoning: settings.outbound.reasoning === true,
            json: settings.outbound.json_mode === true,
          }),
        );
        lastPayload.current = payload;
        lastUserMessageId.current = handle.userMessageId;
        lastAssistantMessageId.current = handle.assistantMessageId;
        setAttachmentNotice(
          prepared.truncatedAttachmentIds.length
            ? "Attachment text was shortened to fit this message. Original files remain saved."
            : "",
        );
        setSourceMessageId(undefined);
        activity.runStarted(handle);
        if (
          !screenMounted.current ||
          (AppState.currentState !== "active" && !liveActivityEnabled())
        )
          await handle.stop();
        else if (AppState.currentState !== "active")
          await runtime.lifecycle.continueAfterBackground(handle.runId);
        try {
          const captured = await runtime.identities.personas.captureRun(
            runtime.conversationId,
            handle.runId,
            identity,
          );
          if (
            captured.photoAttachmentId &&
            appearanceLookRef.current.showCharacterItsLook
          ) {
            await runtime.intake.attachments.retain(
              `persona-run:${handle.runId}`,
              captured.photoAttachmentId,
            );
          }
          await runtime.features.beginRun(
            handle,
            runtime.conversationId,
            onDeviceRun ? "local" : "remote",
          );
          const title = payload.text.trim().replace(/\s+/g, " ").slice(0, 60);
          if (title) {
            await runtime.db.runAsync(
              "UPDATE conversations SET title=? WHERE id=? AND (title IS NULL OR title IN ('Offline chat','OpenAI chat'))",
              title,
              runtime.conversationId,
            );
          }
          for (const ref of prepared.attachmentRefs) {
            await runtime.intake.attachments.retain(
              `message:${handle.userMessageId}`,
              ref,
            );
            await runtime.intake.attachments.release(
              `draft:${runtime.conversationId}`,
              ref,
            );
          }
          setContextUsed(handle.contextUsage.inputTokens);
          setContextBudget(handle.contextUsage.tokenBudget);
          const packedPolicy = requestedPolicy ?? contextPolicy;
          if (
            (packedPolicy === "roll" || packedPolicy === "cut-middle") &&
            handle.contextUsage.omittedMessageIds.length > 0 &&
            !omissionTold.current
          ) {
            omissionTold.current = true;
            setOmissionNote(OMISSION_NOTE);
          }
          setContextProgress(
            formatContextSummary({
              estimatedInputTokens: handle.contextUsage.inputTokens,
              chatBudget: handle.contextUsage.tokenBudget,
              reservedOutputTokens: handle.contextUsage.reservedOutputTokens,
              reservedToolTokens: toolReservation + webReservation,
              omittedMessages: handle.contextUsage.omittedMessageIds.length,
            }) ?? "",
          );
          const { runFailed, runCanceled, finalAssistant, replyTiming } =
            await followReply(
              handle.events,
              { nativeGguf },
              {
                stage: setGenerationStage,
                contextNote: setContextProgress,
                error: setError,
                refresh: async () => {
                  const transcript = await presentTranscript(
                    runtime.db,
                    runtime.engine,
                    runtime.conversationId,
                  );
                  setUsers(transcript.users);
                  setAssistants(transcript.assistants);
                  const lastAssistant = transcript.assistants.at(-1);
                  return lastAssistant
                    ? assistantPlainText(lastAssistant)
                    : undefined;
                },
              },
            );
          if (runFailed) return false;
          await afterReply(
            {
              runtime,
              createId: createChatId,
              screenMounted: () => screenMounted.current,
              appActive: () => AppState.currentState === "active",
              voicePrefs: () => voicePrefsRef.current,
              callListening: () => callListening.current,
              look: () => appearanceLookRef.current,
              onError: setError,
            },
            {
              handle,
              runCanceled,
              finalAssistant,
              replyTiming,
              modelId,
              modelName: selected?.label?.trim() || modelId,
              connectionId,
              port,
              identity,
              persona,
              memoryPolicy,
              systemPrompt: settings.outbound.systemPrompt,
              structuredOutput: providerCapabilities.structuredOutput === "yes",
            },
          );
        } catch (cause) {
          await handle.stop();
          try {
            // Setup can fail before iteration; deliver the durable cancellation to feature hooks.
            for await (const _event of handle.events) {
              /* settle cancellation */
            }
          } catch (settleCause) {
            // Preserve the original recoverable error after the engine has settled the run.
            traceLog.event("Settle failed response", "failed", {
              errorName:
                settleCause instanceof Error ? settleCause.name : "Error",
            });
          }
          throw toRecoverableChatError(cause);
        } finally {
          activity.runEnded();
          await loadTranscript();
        }
      } catch (cause) {
        if (
          cause instanceof ContextBudgetError &&
          (requestedPolicy ?? contextPolicy) === "stop"
        ) {
          setError(STOP_SEND_ERROR);
          return;
        }
        throw cause;
      } finally {
        setGenerationStage("");
        if (mcpFinalize !== null) await mcpFinalize().catch(() => undefined);
        admission.finish();
        setActiveStop(null);
        activity.release();
        setWorking(false);
        activity.settle();
      }
    },
    [
      contextPolicy,
      loadTranscript,
      mode,
      models,
      runtime,
      selectedModel,
      users,
      workspaceFiles,
    ],
  );
  return {
    send,
  };
}
