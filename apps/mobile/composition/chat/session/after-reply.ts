import { requestMissingExpression } from "../../../features/appearance-behavior/look";
import { recordModelTiming } from "../../../features/data/analytics";
import { type ReplyTiming } from "../../../features/data/reply-timing";
import { describeError } from "../../../features/diagnostics/errors";
import { traceLog } from "../../../features/diagnostics/trace-log";
import { DEFAULT_WORKFLOW as DEFAULT_MEDIA_WORKFLOW } from "../../../features/media";
import {
  personaImageWorkflow,
  readPersonaStage,
  replyMood,
} from "../../../features/personas/stage";
import {
  type VoicePreferences,
  resolveReadAloudTarget,
} from "../../../features/voice";
import { type ChatRuntime } from "../../runtime/create";
import { memoryModelControlPrompt } from "../persona-memory";
import { onChatTurnCompleted } from "@locallab/chat/media-hooks";
import { type ProviderPort } from "@locallab/contracts/ports";
import {
  ProviderMemoryExtractor,
  type MemoryPolicy,
} from "@locallab/personas/memory-extraction";
import {
  type PersonaRecord,
  type PersonaRunSnapshot,
} from "@locallab/personas/library";

export interface AfterReplyDeps {
  runtime: ChatRuntime;
  createId(): string;
  /** The chat screen is still on screen. */
  screenMounted(): boolean;
  /** The app is in the foreground. */
  appActive(): boolean;
  /** The current voice settings, read when they are used. */
  voicePrefs(): VoicePreferences;
  /** A voice call is listening, so nothing is read aloud. */
  callListening(): boolean;
  /** The current look settings, read when they are used. */
  look(): { createMissingExpressions: boolean };
  onError(message: string): void;
}

export interface AfterReplyInput {
  handle: { runId: string; userMessageId: string };
  /** The reply was stopped before it finished. */
  runCanceled: boolean;
  /** The reply as plain text. */
  finalAssistant: string;
  /** Speed of an on-device reply; null for a server reply, a stopped one, or one with no token count. */
  replyTiming: ReplyTiming | null;
  modelId: string;
  modelName: string;
  connectionId: string;
  /** The model's provider, for the memory extraction request. */
  port: ProviderPort<any>;
  identity: PersonaRunSnapshot;
  persona: PersonaRecord | null;
  memoryPolicy: MemoryPolicy;
  /** The chat's system prompt setting. */
  systemPrompt: unknown;
  /** The model takes structured output. */
  structuredOutput: boolean;
}

/**
 * What follows a reply that did not fail: the speed sample for Analytics,
 * an image the reply asked for, a missing expression picture, reading the
 * reply aloud, and memory extraction. Each is started and left to finish
 * on its own; none of them can fail the send.
 */
export async function afterReply(deps: AfterReplyDeps, input: AfterReplyInput) {
  const { runtime } = deps;
  const {
    handle,
    runCanceled,
    finalAssistant,
    replyTiming,
    modelId,
    modelName,
    connectionId,
    port,
    identity,
    persona,
    memoryPolicy,
    systemPrompt,
    structuredOutput,
  } = input;
  if (replyTiming)
    void recordModelTiming(runtime.db, {
      modelId,
      modelName,
      ...replyTiming,
    }).catch((cause: unknown) =>
      traceLog.event("Record reply timing", "failed", {
        errorName: cause instanceof Error ? cause.name : "unknown",
      }),
    );
  if (runtime.media.service && !runCanceled && deps.appActive())
    void onChatTurnCompleted(
      {
        conversationId: runtime.conversationId,
        assistantText: finalAssistant,
        finalState: "completed",
        personaProfile: identity.profile,
      },
      {
        service: runtime.media.service,
        defaultWorkflow: DEFAULT_MEDIA_WORKFLOW,
        findWorkflow: (workflowName) =>
          workflowName === DEFAULT_MEDIA_WORKFLOW.name
            ? DEFAULT_MEDIA_WORKFLOW
            : undefined,
      },
    ).catch((cause: unknown) =>
      traceLog.event("Image request from reply", "failed", {
        errorName: cause instanceof Error ? cause.name : "unknown",
      }),
    );
  const missingMood = replyMood(finalAssistant);
  if (
    deps.look().createMissingExpressions &&
    missingMood &&
    runtime.media.service &&
    !runCanceled
  ) {
    const stage = readPersonaStage(identity.profile);
    const savedImageServer = await runtime.media.serverConfigs
      .load()
      .catch(() => undefined);
    const personaWorkflow = personaImageWorkflow(stage);
    const workflow =
      savedImageServer?.backend === "comfyui" && personaWorkflow
        ? personaWorkflow
        : DEFAULT_MEDIA_WORKFLOW;
    requestMissingExpression(
      true,
      missingMood,
      {
        create: ({ prompt }) => {
          const service = runtime.media.service;
          if (!service) return;
          void service
            .requestGeneration({
              conversationId: runtime.conversationId,
              prompt,
              requestedBy: "button",
              workflow,
            })
            .catch((cause: unknown) =>
              traceLog.event("Create missing expression", "failed", {
                errorName: cause instanceof Error ? cause.name : "unknown",
              }),
            );
        },
      },
      stage.sprites,
    );
  }
  if (
    deps.voicePrefs().autoRead &&
    !deps.callListening() &&
    finalAssistant.trim() !== "" &&
    !runCanceled &&
    deps.screenMounted() &&
    deps.appActive()
  ) {
    traceLog.event("Read reply aloud", "start");
    void runtime.voiceStudio
      .readAloud(
        resolveReadAloudTarget(deps.voicePrefs(), persona ?? undefined),
        finalAssistant,
        deps.voicePrefs().locale,
      )
      .catch((cause: unknown) =>
        deps.onError(
          describeError(cause, {
            operation: "Read reply aloud",
            recovery:
              "Open Voice settings, choose a ready voice, or turn auto-read off.",
          }),
        ),
      );
  }
  if (memoryPolicy.extract && deps.screenMounted() && deps.appActive()) {
    const extractor = new ProviderMemoryExtractor({
      port,
      providerConnectionId: connectionId,
      modelId,
      createId: deps.createId,
      modelSystemPrompt: memoryModelControlPrompt(systemPrompt),
      json: structuredOutput,
    });
    void runtime.identities.memoryExtraction
      .enqueueCompleted({
        runId: handle.runId,
        userMessageId: handle.userMessageId,
        conversationId: runtime.conversationId,
        policy: memoryPolicy,
        extractor,
        isStillAllowed: async (transaction) =>
          (await runtime.identities.memory.preferences(transaction))
            .extractionEnabled,
      })
      .then((result) => {
        if (deps.screenMounted() && result.status === "failed")
          deps.onError(
            "The reply is saved, but memory extraction failed. You can add a fact in Memory.",
          );
      })
      .catch((cause) => {
        if (deps.screenMounted())
          deps.onError(
            describeError(cause, {
              operation: "Update memory from reply",
              recovery:
                "Your reply is saved. Open Memory to add a fact manually or turn automatic memory off.",
            }),
          );
      });
  }
}
