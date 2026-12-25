import type { ProviderPort } from "@locallab/contracts/ports";
import type { RunEvent } from "@locallab/contracts/run-events";

/** The one model id this port answers for. The system picks the variant. */
export const APPLE_SYSTEM_MODEL_ID = "apple:system";

export type AppleModelStatus =
  | "available"
  | "device-not-eligible"
  | "not-enabled"
  | "model-not-ready"
  | "unsupported-os";

export interface AppleModelAvailability {
  readonly status: AppleModelStatus;
  /** Reported from iOS 27. "core-advanced" is AFM 3 Core Advanced (20B). */
  readonly variant?: "core-advanced" | "core" | "other";
  readonly variantName?: string;
  readonly contextSize?: number;
}

export interface AppleModelNative {
  availability(): Promise<AppleModelAvailability>;
  /** Yields reply text as deltas; throws `{ code, message }` on failure. */
  run(input: {
    messages: readonly {
      role: "system" | "user" | "assistant";
      content: string;
    }[];
    temperature?: number;
    maxTokens?: number;
    signal: AbortSignal;
  }): AsyncIterable<string>;
}

type EventFields = RunEvent extends infer E
  ? E extends RunEvent
    ? Omit<E, "runId" | "sequence" | "timestamp">
    : never
  : never;

const unavailable = {
  code: "unsupported" as const,
  message:
    "Apple's on-device model is not part of this build or this device. Use a downloaded model or a server.",
  recoverable: true,
};

export function appleModelUnavailableMessage(status: AppleModelStatus): string {
  switch (status) {
    case "not-enabled":
      return "Apple Intelligence is turned off. Turn it on in Settings, then try again.";
    case "model-not-ready":
      return "Apple's model is still downloading or getting ready. Try again later.";
    case "device-not-eligible":
      return "This device does not support Apple's on-device model. Use a downloaded model or a server.";
    case "unsupported-os":
      return "Apple's on-device model needs iOS 26 or later.";
    case "available":
      return "";
  }
}

/** Chat port for SystemLanguageModel. Text only: no tools, images or JSON mode. */
export function createAppleModelPort(
  native: AppleModelNative | null,
): ProviderPort {
  return {
    async listModels() {
      if (!native) return { ok: false, error: { ...unavailable } };
      return { ok: true, value: [APPLE_SYSTEM_MODEL_ID] };
    },
    async getCapabilities() {
      if (!native) return { ok: false, error: { ...unavailable } };
      return {
        ok: true,
        value: {
          streaming: "yes",
          tools: "no",
          "parameter.temperature": "yes",
          "parameter.max_output_tokens": "yes",
        },
      };
    },
    async *startRun(request, signal) {
      let sequence = 0;
      const emit = (fields: EventFields): RunEvent =>
        ({
          ...fields,
          runId: request.runId,
          sequence: sequence++,
          timestamp: new Date().toISOString(),
        }) as RunEvent;
      yield emit({ type: "RunStarted" });
      if (signal.aborted) {
        yield emit({ type: "RunCanceled", reason: "aborted" });
        return;
      }
      if (!native) {
        yield emit({ type: "RunFailed", error: { ...unavailable } });
        return;
      }
      try {
        const availability = await native.availability();
        if (availability.status !== "available") {
          yield emit({
            type: "RunFailed",
            error: {
              code:
                availability.status === "model-not-ready"
                  ? "missing-model"
                  : "unsupported",
              message: appleModelUnavailableMessage(availability.status),
              recoverable: true,
            },
          });
          return;
        }
        const messages = request.context.flatMap(({ kind, value }) => {
          const role =
            kind === "system" || kind === "developer"
              ? ("system" as const)
              : kind === "assistant"
                ? ("assistant" as const)
                : kind === "user" || kind === "text"
                  ? ("user" as const)
                  : null;
          const content = textOf(value);
          return role && content ? [{ role, content }] : [];
        });
        const p = request.parameters;
        const temperature = p["temperature"];
        const maxTokens =
          p["max_output_tokens"] ?? p["max_tokens"] ?? p["maxOutputTokens"];
        for await (const text of native.run({
          messages,
          ...(typeof temperature === "number" && Number.isFinite(temperature)
            ? { temperature: Math.max(0, Math.min(2, temperature)) }
            : {}),
          ...(typeof maxTokens === "number" && Number.isFinite(maxTokens)
            ? { maxTokens: Math.max(1, Math.min(8192, Math.trunc(maxTokens))) }
            : {}),
          signal,
        })) {
          if (signal.aborted) break;
          if (text) yield emit({ type: "TextDelta", text });
        }
        if (signal.aborted)
          yield emit({ type: "RunCanceled", reason: "aborted" });
        else yield emit({ type: "RunCompleted", finishReason: "stop" });
      } catch (error) {
        if (signal.aborted) {
          yield emit({ type: "RunCanceled", reason: "aborted" });
          return;
        }
        const code =
          error && typeof error === "object" && "code" in error
            ? String(error.code)
            : "host-stopped";
        yield emit({
          type: "RunFailed",
          error: {
            code,
            message:
              error instanceof Error && error.message
                ? error.message
                : "Apple's model could not answer.",
            recoverable: code !== "malformed",
          },
        });
      }
    },
  };
}

function textOf(value: unknown): string {
  return typeof value === "string"
    ? value
    : value &&
        typeof value === "object" &&
        "text" in value &&
        typeof value.text === "string"
      ? value.text
      : "";
}
