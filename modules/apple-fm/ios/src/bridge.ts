import type { AppleModelAvailability, AppleModelNative } from "./index";

interface Subscription {
  remove(): void;
}
export interface NativeAppleSystemModel {
  availability(): Promise<AppleModelAvailability>;
  start(
    runId: string,
    messages: readonly { role: string; content: string }[],
    options: { temperature?: number; maxTokens?: number },
  ): void;
  cancel(runId: string): void;
  addListener(
    event: "onChunk",
    listener: (event: { runId: string; text: string }) => void,
  ): Subscription;
  addListener(
    event: "onEnd",
    listener: (event: { runId: string }) => void,
  ): Subscription;
  addListener(
    event: "onFail",
    listener: (event: { runId: string; code: string; message: string }) => void,
  ): Subscription;
}

let counter = 0;

/** Turns the native start/cancel calls and events into one async stream. */
export function bridgeAppleModel(
  module: NativeAppleSystemModel,
): AppleModelNative {
  return {
    availability: () => module.availability(),
    async *run(input) {
      const runId = `apple-${Date.now()}-${counter++}`;
      const queue: string[] = [];
      let finished = false;
      let failure: Error | null = null;
      let wake: (() => void) | null = null;
      const notify = () => {
        wake?.();
        wake = null;
      };
      const subscriptions = [
        module.addListener("onChunk", (event) => {
          if (event.runId !== runId) return;
          queue.push(event.text);
          notify();
        }),
        module.addListener("onEnd", (event) => {
          if (event.runId !== runId) return;
          finished = true;
          notify();
        }),
        module.addListener("onFail", (event) => {
          if (event.runId !== runId) return;
          failure = Object.assign(new Error(event.message), {
            code: event.code,
          });
          finished = true;
          notify();
        }),
      ];
      const abort = () => {
        module.cancel(runId);
        finished = true;
        notify();
      };
      input.signal.addEventListener("abort", abort, { once: true });
      try {
        module.start(runId, input.messages, {
          ...(input.temperature === undefined
            ? {}
            : { temperature: input.temperature }),
          ...(input.maxTokens === undefined
            ? {}
            : { maxTokens: input.maxTokens }),
        });
        for (;;) {
          while (queue.length) yield queue.shift()!;
          if (failure) throw failure;
          if (finished) return;
          await new Promise<void>((resolve) => {
            wake = resolve;
          });
        }
      } finally {
        input.signal.removeEventListener("abort", abort);
        for (const subscription of subscriptions) subscription.remove();
        if (!finished) module.cancel(runId);
      }
    },
  };
}
