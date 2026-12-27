export interface ActiveRun {
  runId: string;
  stop(): Promise<void>;
}

/** Nothing is happening; something is being prepared or saved; a reply is being written. */
export type ChatPhase = "idle" | "preparing" | "streaming";

/**
 * What the open chat is in the middle of. One chat does one thing at a
 * time: a send, a switch of first-run mode, or an edit of an earlier
 * prompt takes the chat, and everything else that would change it checks
 * `busy` first.
 */
export class ChatActivity {
  private held = false;
  private current: ActiveRun | null = null;
  private wait: Promise<void> | null = null;
  private resolveWait: (() => void) | null = null;

  /** The chat is taken, or a reply is still being written. */
  get busy(): boolean {
    return this.held || this.current !== null;
  }

  get phase(): ChatPhase {
    if (this.current) return "streaming";
    return this.held ? "preparing" : "idle";
  }

  /** The reply being written, if any. */
  get run(): ActiveRun | null {
    return this.current;
  }

  /** Resolves when the send in progress has completely finished; null when none is. */
  get settled(): Promise<void> | null {
    return this.wait;
  }

  /** Takes the chat. The caller checks `busy` first and always calls `release`. */
  hold(): void {
    this.held = true;
  }

  release(): void {
    this.held = false;
  }

  /** Starts the wait that `settle` ends; a send calls this once it holds the chat. */
  expectSettle(): void {
    this.wait = new Promise<void>((resolve) => {
      this.resolveWait = resolve;
    });
  }

  /** Ends the wait started by `expectSettle`, releasing anyone waiting on `settled`. */
  settle(): void {
    this.resolveWait?.();
    this.resolveWait = null;
    this.wait = null;
  }

  runStarted(run: ActiveRun): void {
    this.current = run;
  }

  runEnded(): void {
    this.current = null;
  }

  /** Asks the reply being written to stop; does nothing when there is none. */
  async stopRun(): Promise<void> {
    await this.current?.stop();
  }
}
