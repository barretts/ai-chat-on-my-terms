import {
  OUTPUT_LIMIT_NOTICE,
  formatNativeContextReduction,
  formatNativePromptBudget,
} from "../../../features/chat-settings";
import {
  type ReplyTiming,
  createReplyTimer,
} from "../../../features/data/reply-timing";
import { describeError } from "../../../features/diagnostics/errors";
import { traceLog } from "../../../features/diagnostics/trace-log";
import { chatFailureCause } from "@locallab/chat-integration";
import {
  type RunEvent,
  isOutputLimitFinish,
} from "@locallab/contracts/run-events";

/** Where the progress of a reply is shown. */
export interface ReplyView {
  /** What the on-device model is doing before its first text; "" clears it. */
  stage(text: string): void;
  /** Adds to the line under the context bar. */
  contextNote(update: (usage: string) => string): void;
  error(message: string): void;
  /** Re-reads the chat and shows it. Returns the last reply as plain text, when there is one. */
  refresh(): Promise<string | undefined>;
}

export interface ReplyOutcome {
  runFailed: boolean;
  runCanceled: boolean;
  /** The reply as plain text, as last shown. */
  finalAssistant: string;
  /** Speed of an on-device reply that ran to its end; otherwise null. */
  replyTiming: ReplyTiming | null;
}

/**
 * Reads a run's events to the end, showing the chat again after each one
 * and reporting load progress, an output limit, a stop or a failure.
 */
export async function followReply(
  events: AsyncIterable<RunEvent>,
  options: { nativeGguf: boolean },
  view: ReplyView,
): Promise<ReplyOutcome> {
  let runFailed = false;
  let runCanceled = false;
  let finalAssistant = "";
  let showingGenerationStage = false;
  const replyTimer = createReplyTimer();
  for await (const event of events) {
    replyTimer.observe(event);
    if (event.type === "RunFailed") runFailed = true;
    if (
      options.nativeGguf &&
      (event.type === "LoadProgress" || event.type === "PromptProgress")
    ) {
      if (event.detail) {
        showingGenerationStage = true;
        view.stage(event.detail);
      }
      const budgetDetail =
        event.type === "LoadProgress"
          ? formatNativeContextReduction(event.contextAllocation)
          : formatNativePromptBudget(event.nativeBudget);
      if (budgetDetail)
        view.contextNote((usage) =>
          usage.includes(budgetDetail) ? usage : `${usage} ${budgetDetail}`,
        );
      traceLog.event(
        event.type === "PromptProgress"
          ? "Prepare on-device prompt"
          : event.fraction === 1
            ? "Prepare on-device generation"
            : "Load on-device model",
        "start",
      );
    }
    if (
      showingGenerationStage &&
      (event.type === "TextDelta" || event.type === "ReasoningDelta")
    ) {
      showingGenerationStage = false;
      view.stage("");
    }
    if (event.type === "RunStarted")
      traceLog.event("Generate response", "start");
    if (event.type === "RunCompleted") {
      traceLog.event("Generate response", "complete");
      if (isOutputLimitFinish(event.finishReason))
        view.contextNote((usage) => `${usage} ${OUTPUT_LIMIT_NOTICE}`);
    }
    if (event.type === "RunCanceled") {
      runCanceled = true;
      traceLog.event("Generate response", "cancelled");
    }
    if (event.type === "RunFailed")
      view.error(
        describeError(chatFailureCause(event.error), {
          operation: "Generate response",
          recovery:
            "Check the model and connection, then retry your saved message.",
        }),
      );
    const shown = await view.refresh();
    if (shown !== undefined) finalAssistant = shown;
  }
  return {
    runFailed,
    runCanceled,
    finalAssistant,
    // The Analytics chart is built from these on-device samples. Nothing
    // is recorded for a stopped reply or one that reported no tokens.
    replyTiming:
      options.nativeGguf && !runCanceled ? replyTimer.sample() : null,
  };
}
