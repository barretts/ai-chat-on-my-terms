/** The run events a reply timer looks at; other events are ignored. */
export interface ReplyTimingEvent {
  type: string;
  outputTokens?: number | undefined;
}

export interface ReplyTiming {
  /** From the start of the request to the first text the model produced. */
  firstTokenMs: number;
  /** Output tokens over the time spent generating after the first one. */
  tokensPerSecond: number;
}

/**
 * Times one reply from its run events. `sample()` gives a result only for a
 * reply that completed, produced text, and reported how many tokens it
 * wrote; a stopped, failed or uncounted reply gives null rather than a
 * made-up number.
 */
export function createReplyTimer(now: () => number = () => Date.now()): {
  observe(event: ReplyTimingEvent): void;
  sample(): ReplyTiming | null;
} {
  let startedAt = now();
  let sawStart = false;
  let firstTokenAt: number | null = null;
  let completedAt: number | null = null;
  let outputTokens: number | null = null;
  let ended = false;
  return {
    observe(event) {
      if (ended) return;
      if (event.type === "RunStarted" && !sawStart) {
        sawStart = true;
        startedAt = now();
      } else if (
        (event.type === "TextDelta" || event.type === "ReasoningDelta") &&
        firstTokenAt === null
      ) {
        firstTokenAt = now();
      } else if (event.type === "Usage") {
        if (
          typeof event.outputTokens === "number" &&
          Number.isFinite(event.outputTokens)
        )
          outputTokens = event.outputTokens;
      } else if (event.type === "RunCompleted") {
        completedAt = now();
        ended = true;
      } else if (event.type === "RunCanceled" || event.type === "RunFailed") {
        ended = true;
      }
    },
    sample() {
      if (firstTokenAt === null || completedAt === null) return null;
      if (outputTokens === null || outputTokens <= 0) return null;
      const generatingMs = completedAt - firstTokenAt;
      if (generatingMs <= 0) return null;
      return {
        firstTokenMs: Math.max(0, firstTokenAt - startedAt),
        tokensPerSecond: outputTokens / (generatingMs / 1000),
      };
    },
  };
}
