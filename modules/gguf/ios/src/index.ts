import type { RunEvent, RunRequest } from "@locallab/contracts/run-events";
import type { BlobMetadata, BlobStore } from "@locallab/storage-blobs";
import type { LlamaContext } from "llama.rn";
import { createLlamaStreamDecoder, type StreamDeltas } from "./stream-decoder";
import { nativeChatRequest, nativeToolCalls } from "./tool-protocol";

export const GGUF_SAMPLING_DEFAULTS = Object.freeze({
  temperature: 0.7,
  top_p: 0.95,
  top_k: 40,
  penalty_repeat: 1,
});

type RunEventFields = RunEvent extends infer Event
  ? Event extends RunEvent
    ? Omit<Event, "runId" | "sequence" | "timestamp">
    : never
  : never;

export interface InferencePort {
  startRun(request: RunRequest, signal: AbortSignal): AsyncIterable<RunEvent>;
  dispose(): Promise<void>;
}

export interface ManagedModelFile {
  /** Blob ID from the app-owned blob catalog; arbitrary paths and URIs are rejected. */
  blobId: string;
}

export interface ModelFileLease {
  uri: string;
  release(): Promise<void>;
}

export interface ManagedModelFiles {
  /** Verifies the catalog entry and GGUF signature, then returns a protected runtime lease. */
  acquire(
    model: ManagedModelFile,
    signal?: AbortSignal,
  ): Promise<ModelFileLease>;
}

export type LlamaRuntime = {
  initLlama(
    options: {
      model: string;
      n_ctx: number;
      n_batch: number;
      n_gpu_layers: number;
      n_parallel: number;
      use_mlock: boolean;
    },
    onProgress?: (fraction: number) => void,
  ): Promise<LlamaContext>;
};

export type GgufInferenceOptions = {
  files: ManagedModelFiles;
  runtime?: LlamaRuntime;
  contextSize?: number;
  batchSize?: number;
  gpuLayers?: number;
  memory?: { availableBytes(): Promise<number> };
  thermal?: {
    currentState(): Promise<
      "nominal" | "fair" | "serious" | "critical" | "unknown"
    >;
  };
  maxContextSize?: number;
  /** Time allowed without native output after the request has been queued. */
  generationIdleTimeoutMs?: number;
};

/** Converts the shared RunRequest stream contract to the pinned llama.rn API. */
export function createGgufInferencePort(
  options: GgufInferenceOptions,
): InferencePort {
  const generationIdleTimeoutMs = boundedInteger(
    options.generationIdleTimeoutMs,
    120_000,
    1,
    300_000,
  );
  const active = new Set<{
    cancel(): Promise<void>;
    resourcesDrained: Promise<void>;
  }>();
  let disposed = false;
  return {
    async *startRun(request, signal) {
      if (disposed) throw typedError("host-stopped", "GGUF worker is disposed");
      if (signal.aborted) {
        yield event(request, 0, { type: "RunCanceled", reason: "aborted" });
        return;
      }
      let sequence = 0;
      const emit = (fields: RunEventFields): RunEvent =>
        event(request, sequence++, fields);
      yield emit({ type: "RunStarted" });

      let lease: ModelFileLease | undefined;
      let context: LlamaContext | undefined;
      let run:
        | Awaited<ReturnType<LlamaContext["parallel"]["completion"]>>
        | undefined;
      let canceled = false;
      let settled = false;
      let cancelPromise: Promise<void> | undefined;
      let idleTimer: ReturnType<typeof setTimeout> | undefined;
      let idleFailure: Error | undefined;
      let nativeFinished = false;
      let wake: (() => void) | undefined;
      const notify = () => {
        wake?.();
        wake = undefined;
      };
      let resolveDrained!: () => void;
      let rejectDrained!: (error: unknown) => void;
      const resourcesDrained = new Promise<void>((resolve, reject) => {
        resolveDrained = resolve;
        rejectDrained = reject;
      });
      // Cleanup failures are reported by the iterator/dispose caller.
      void resourcesDrained.catch(() => undefined);
      const cancel = async () => {
        if (settled || canceled) return;
        canceled = true;
        clearTimeout(idleTimer);
        cancelPromise = run ? run.stop() : Promise.resolve();
        notify();
        await cancelPromise;
      };
      const refreshIdleTimer = () => {
        clearTimeout(idleTimer);
        if (!run || canceled || nativeFinished || settled) return;
        idleTimer = setTimeout(() => {
          if (canceled || nativeFinished || settled || signal.aborted) return;
          idleFailure = typedError(
            "timeout",
            "On-device generation stopped making progress. Retry this message or choose another model.",
          );
          void cancel().catch(() => undefined);
        }, generationIdleTimeoutMs);
      };
      const onAbort = () => {
        void cancel().catch(() => undefined);
      };
      signal.addEventListener("abort", onAbort, { once: true });
      const activeRun = { cancel, resourcesDrained };
      active.add(activeRun);
      try {
        if (disposed || signal.aborted) {
          canceled = true;
          yield emit({
            type: "RunCanceled",
            reason: "host stopped or aborted",
          });
          return;
        }
        yield emit({
          type: "LoadProgress",
          fraction: 0,
          detail: "Checking on-device model",
        });
        if (canceled || signal.aborted) throw new Error("Generation stopped");
        const model = parseManagedModel(request.modelId);
        lease = await options.files.acquire(model, signal);
        if (canceled || signal.aborted) {
          canceled = true;
          yield emit({
            type: "RunCanceled",
            reason: "aborted during model validation",
          });
          return;
        }
        const memory = await options.memory?.availableBytes();
        const chosenContext = boundedInteger(
          request.parameters["contextWindow"] ?? request.parameters["n_ctx"],
          options.contextSize ?? 2048,
          256,
          options.maxContextSize ?? 8192,
        );
        const thermal = (await options.thermal?.currentState()) ?? "unknown";
        const thermalBound =
          thermal === "critical"
            ? 512
            : thermal === "serious"
              ? 1024
              : (options.maxContextSize ?? 8192);
        const availableBound =
          memory === undefined
            ? chosenContext
            : Math.max(256, Math.floor(memory / 1_500_000));
        const nCtx = Math.min(
          chosenContext,
          availableBound,
          thermalBound,
          options.maxContextSize ?? 8192,
        );
        const nBatch = boundedInteger(
          request.parameters["n_batch"],
          options.batchSize ?? 256,
          32,
          Math.min(nCtx, 1024),
        );
        const thermalGpuBound =
          thermal === "critical" ? 0 : thermal === "serious" ? 16 : 256;
        const nGpuLayers = boundedInteger(
          request.parameters["n_gpu_layers"],
          options.gpuLayers ?? 99,
          0,
          Math.min(256, thermalGpuBound),
        );
        const runtime = options.runtime ?? (await loadRuntime());
        yield emit({
          type: "LoadProgress",
          fraction: 0,
          detail:
            nCtx < chosenContext
              ? `Loading on-device model with ${nCtx} of ${chosenContext} requested context tokens`
              : "Loading on-device model",
        });
        if (canceled || signal.aborted) throw new Error("Generation stopped");
        context = await runtime.initLlama({
          model: lease.uri,
          n_ctx: nCtx,
          n_batch: nBatch,
          n_gpu_layers: nGpuLayers,
          n_parallel: 1,
          use_mlock: false,
        });
        if (canceled || signal.aborted) {
          canceled = true;
          yield emit({
            type: "RunCanceled",
            reason: "aborted during model load",
          });
          return;
        }

        yield emit({
          type: "LoadProgress",
          fraction: 1,
          contextAllocation: { requested: chosenContext, allocated: nCtx },
          detail: "Preparing on-device generation",
        });
        if (canceled || signal.aborted) throw new Error("Generation stopped");

        // Queued completions require parallel mode in llama.rn 0.12.4.
        // One slot retains the full selected context for this foreground
        // run; initLlama already reserved that slot via n_parallel: 1, so
        // runtimes without a runtime enable/configure toggle are valid and
        // must not be failed by an unconditional enable call.
        if (typeof context.parallel.enable === "function") {
          await context.parallel.enable({ n_parallel: 1, n_batch: nBatch });
        }
        if (canceled || signal.aborted) {
          canceled = true;
          yield emit({
            type: "RunCanceled",
            reason: "aborted during admission",
          });
          return;
        }

        const { messages, tools } = nativeChatRequest(request);
        const prompt = textOf(request.context.at(-1)?.value);
        const params = request.parameters;
        const penaltyRepeat = boundedNumber(
          params["penalty_repeat"],
          GGUF_SAMPLING_DEFAULTS.penalty_repeat,
          0,
          2,
        );
        const completionParams = {
          messages,
          ...(tools.length ? { jinja: true, tools, tool_choice: "auto" } : {}),
          n_predict: boundedInteger(
            params["max_output_tokens"] ??
              params["max_tokens"] ??
              params["maxOutputTokens"],
            512,
            1,
            8192,
          ),
          temperature: boundedNumber(
            params["temperature"],
            GGUF_SAMPLING_DEFAULTS.temperature,
            0,
            2,
          ),
          top_p: boundedNumber(
            params["top_p"],
            GGUF_SAMPLING_DEFAULTS.top_p,
            0,
            1,
          ),
          top_k: boundedInteger(
            params["top_k"],
            GGUF_SAMPLING_DEFAULTS.top_k,
            0,
            1000,
          ),
          penalty_repeat: penaltyRepeat,
          // llama.rn names verified in lib/typescript/types.d.ts (0.12.4):
          // top_k, penalty_last_n, penalty_repeat - not repeat_penalty.
          ...(penaltyRepeat === 1
            ? {}
            : {
                penalty_last_n: boundedInteger(
                  params["penalty_last_n"],
                  64,
                  0,
                  8192,
                ),
              }),
          enable_thinking:
            typeof params["enable_thinking"] === "boolean"
              ? params["enable_thinking"]
              : request.reasoning,
          // Native parsing moves template think blocks into reasoning_content.
          reasoning_format: "auto" as const,
          ...(request.json
            ? { response_format: { type: "json_object" as const } }
            : {}),
          ...(messages.length ? {} : { prompt }),
        };
        const queued: RunEvent[] = [];
        const decoder = createLlamaStreamDecoder({
          toolsEnabled: tools.length > 0,
        });
        const queueDeltas = ({ reasoning, text }: StreamDeltas) => {
          if (reasoning)
            queued.push(emit({ type: "ReasoningDelta", text: reasoning }));
          if (text) queued.push(emit({ type: "TextDelta", text }));
        };
        yield emit({
          type: "PromptProgress",
          fraction: 0,
          detail: "Preparing on-device prompt",
        });
        if (canceled || signal.aborted) throw new Error("Generation stopped");
        if (nCtx < chosenContext) {
          const formatted = completionParams.messages.length
            ? await context.getFormattedChat(
                completionParams.messages,
                undefined,
                {
                  ...(tools.length
                    ? { jinja: true, tools, tool_choice: "auto" }
                    : {}),
                  enable_thinking: completionParams.enable_thinking,
                  reasoning_format: completionParams.reasoning_format,
                  ...(completionParams.response_format
                    ? { response_format: completionParams.response_format }
                    : {}),
                },
              )
            : { prompt };
          if (canceled || signal.aborted) throw new Error("Generation stopped");
          const { tokens } = await context.tokenize(formatted.prompt);
          if (canceled || signal.aborted) throw new Error("Generation stopped");

          // The public tokenizer omits the optional beginning-of-sequence token.
          const replyCapacity = nCtx - tokens.length - 1;
          if (replyCapacity < 1)
            throw typedError(
              "context-full",
              `The on-device runtime allocated ${nCtx} context tokens instead of ${chosenContext}. The formatted prompt uses ${tokens.length} tokens before the reply. Shorten the current message or instructions, or compact the chat history before retrying.`,
            );
          const requestedReplyLimit = completionParams.n_predict;
          completionParams.n_predict = Math.min(
            requestedReplyLimit,
            replyCapacity,
          );
          yield emit({
            type: "PromptProgress",
            fraction: 1,
            detail: "Starting on-device reply",
            nativeBudget: {
              formattedInputTokens: tokens.length,
              replyLimit: completionParams.n_predict,
              requestedReplyLimit,
            },
          });
          if (canceled || signal.aborted) throw new Error("Generation stopped");
        }
        const pending = await context.parallel.completion(
          completionParams,
          (_id, token) => {
            if (canceled || signal.aborted) return;
            const deltas = decoder.push(token);
            if (deltas.reasoning || deltas.text) refreshIdleTimer();
            queueDeltas(deltas);
            notify();
          },
        );
        run = pending;
        const streamPromise = pending.promise.then(
          (value) => ({ value }),
          (error: unknown) => ({ error }),
        );
        void streamPromise.then(() => {
          nativeFinished = true;
          clearTimeout(idleTimer);
          notify();
        });
        // The native cancel API removes the result callback, so its completion
        // promise may stay pending even after the queued work has been stopped.
        if (canceled) cancelPromise = pending.stop();
        else refreshIdleTimer();
        while (!canceled && !signal.aborted) {
          while (queued.length && !canceled && !signal.aborted)
            yield queued.shift()!;
          if (canceled || signal.aborted) break;
          const outcome = await Promise.race([
            streamPromise,
            new Promise<undefined>((resolve) => {
              wake = () => resolve(undefined);
            }),
          ]);
          if (!outcome) continue;
          if ("error" in outcome) {
            if (!canceled) throw outcome.error;
          }
          break;
        }
        while (queued.length && !canceled && !signal.aborted)
          yield queued.shift()!;
        settled = true;
        if (cancelPromise) await cancelPromise;
        if (idleFailure && !signal.aborted) throw idleFailure;
        if (canceled || signal.aborted)
          yield emit({ type: "RunCanceled", reason: "aborted" });
        else {
          const result = (
            (await streamPromise) as {
              value: {
                text?: string;
                content?: string;
                reasoning_content?: string;
                accumulated_text?: string;
                timings?: { prompt_n?: number; predicted_n?: number };
                stopped_limit?: number;
                tool_calls?: unknown;
              };
            }
          ).value;
          const calls = nativeToolCalls(
            result.tool_calls,
            request,
            tools.map((tool) => tool.function.name),
          );
          if (calls.length && result.stopped_limit)
            throw typedError(
              "context-full",
              "The native model reached its output limit before finishing a tool call. Increase the response limit and retry.",
            );
          if (
            !calls.length &&
            tools.length &&
            `${result.content ?? ""}${result.text ?? ""}`.includes(
              "<tool_call>",
            )
          )
            throw typedError(
              "malformed",
              "The native runtime did not parse the model's tool call. Check this GGUF's chat template.",
            );
          queueDeltas(decoder.finish(result));
          while (queued.length) yield queued.shift()!;
          for (const call of calls) yield emit({ type: "ToolCall", ...call });
          yield emit({
            type: "Usage",
            ...(result.timings?.prompt_n === undefined
              ? {}
              : { inputTokens: result.timings.prompt_n }),
            ...(result.timings?.predicted_n === undefined
              ? {}
              : { outputTokens: result.timings.predicted_n }),
          });
          yield emit({
            type: "RunCompleted",
            finishReason: calls.length
              ? "tool_calls"
              : result.stopped_limit
                ? "length"
                : "stop",
          });
        }
      } catch (error) {
        settled = true;
        if (signal.aborted || (canceled && !idleFailure))
          yield emit({ type: "RunCanceled", reason: "aborted" });
        else {
          const mapped = mapError(idleFailure ?? error);
          yield emit({
            type: "RunFailed",
            error: {
              code: mapped.code,
              message: mapped.message,
              recoverable: mapped.recoverable,
            },
          });
        }
      } finally {
        clearTimeout(idleTimer);
        signal.removeEventListener("abort", onAbort);
        try {
          // Context release joins the native processing thread and drains tasks.
          // Keep the file leased until release finishes, even if cancellation
          // removed the JS callback and the completion promise never settles.
          if (run && (!settled || canceled)) {
            if (!canceled) await cancel().catch(() => undefined);
            await cancelPromise?.catch(() => undefined);
          }
          settled = true;
          if (context) await context.release();
          await lease?.release();
          resolveDrained();
          active.delete(activeRun);
        } catch (error) {
          rejectDrained(error);
          throw error;
        }
      }
    },
    async dispose() {
      disposed = true;
      const runs = [...active];
      await Promise.all(
        runs.map((item) => item.cancel().catch(() => undefined)),
      );
      await Promise.all(runs.map((item) => item.resourcesDrained));
    },
  };
}

function parseManagedModel(modelId: string): ManagedModelFile {
  const id = modelId.startsWith("blob:") ? modelId.slice(5) : modelId;
  if (!/^[\da-f]{8}-[\da-f-]{27,}$/i.test(id))
    throw typedError(
      "missing-model",
      "GGUF model must be referenced by a managed blob ID",
    );
  return { blobId: id };
}

export function createBlobManagedModelFiles(
  blobs: Pick<BlobStore, "read" | "acquireLease" | "releaseLease"> &
    Partial<Pick<BlobStore, "list">>,
  files: {
    /** Legacy/injected byte staging; native callers should use stageMetadata. */
    stage?(blobId: string, bytes: Uint8Array): Promise<string>;
    /** Verify and open/copy the app-owned file without reading all weights into JS. */
    stageMetadata?(
      metadata: BlobMetadata,
      leaseToken: string,
      signal?: AbortSignal,
    ): Promise<string>;
    release(path: string): Promise<void>;
  },
): ManagedModelFiles {
  return {
    async acquire(model, signal) {
      signal?.throwIfAborted();
      const blobLease = await blobs.acquireLease(
        model.blobId,
        "gguf-inference",
      );
      let path: string | undefined;
      try {
        signal?.throwIfAborted();
        if (files.stageMetadata) {
          if (!blobs.list)
            throw typedError(
              "malformed",
              "Managed model metadata lookup is unavailable",
            );
          const metadata = (await blobs.list()).find(
            (item) => item.id === model.blobId,
          );
          if (!metadata)
            throw typedError(
              "missing-model",
              "Managed GGUF is missing from the blob catalog",
            );
          validateManagedMetadata(metadata, model.blobId);
          path = await files.stageMetadata(metadata, blobLease.token, signal);
        } else {
          if (!files.stage)
            throw typedError(
              "malformed",
              "Managed model staging is unavailable",
            );
          const { metadata, bytes } = await blobs.read(model.blobId);
          validateManagedMetadata(metadata, model.blobId);
          if (metadata.byteLength !== bytes.byteLength)
            throw typedError(
              "malformed",
              "Managed GGUF byte length is invalid",
            );
          if (!hasGgufSignature(bytes))
            throw typedError(
              "malformed",
              "Managed model does not have a GGUF file signature",
            );
          signal?.throwIfAborted();
          path = await files.stage(model.blobId, bytes);
        }
        signal?.throwIfAborted();
        if (!path.startsWith("file://"))
          throw typedError(
            "permission",
            "Runtime model staging must return an app-private file URI",
          );
        return {
          uri: path,
          async release() {
            await files.release(path!);
            await blobs.releaseLease(blobLease.token);
          },
        };
      } catch (error) {
        if (path) await files.release(path).catch(() => undefined);
        await blobs.releaseLease(blobLease.token);
        throw error;
      }
    },
  };
}

function validateManagedMetadata(metadata: BlobMetadata, blobId: string): void {
  if (
    metadata.id !== blobId ||
    !metadata.managedPath ||
    !Number.isSafeInteger(metadata.byteLength) ||
    metadata.byteLength < 4 ||
    !/^[\da-f]{64}$/i.test(metadata.sha256)
  )
    throw typedError("malformed", "Managed GGUF metadata is invalid");
}

function hasGgufSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x47 &&
    bytes[2] === 0x55 &&
    bytes[3] === 0x46
  );
}

async function loadRuntime(): Promise<LlamaRuntime> {
  return (await import("llama.rn")) as unknown as LlamaRuntime;
}

function event(
  request: RunRequest,
  sequence: number,
  fields: RunEventFields,
): RunEvent {
  return {
    ...fields,
    runId: request.runId,
    sequence,
    timestamp: new Date().toISOString(),
  } as RunEvent;
}
function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    value &&
    typeof value === "object" &&
    "text" in value &&
    typeof value.text === "string"
  )
    return value.text;
  return "";
}
function boundedInteger(
  value: unknown,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  const number =
    typeof value === "number" && Number.isFinite(value)
      ? Math.trunc(value)
      : fallback;
  return Math.max(minimum, Math.min(maximum, number));
}
function boundedNumber(
  value: unknown,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  const number =
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.max(minimum, Math.min(maximum, number));
}
function typedError(
  code: string,
  message: string,
): Error & { code: string; recoverable: boolean } {
  return Object.assign(new Error(message), {
    code,
    recoverable: code !== "malformed",
  });
}
function mapError(error: unknown): {
  code: string;
  message: string;
  recoverable: boolean;
} {
  const message =
    error instanceof Error ? error.message : "GGUF inference failed";
  const code =
    error && typeof error === "object" && "code" in error
      ? String(error.code)
      : /memory|alloc/i.test(message)
        ? "quota"
        : /context/i.test(message)
          ? "context-full"
          : "malformed";
  return { code, message, recoverable: code !== "malformed" };
}

export * from "./grammar-guard";
