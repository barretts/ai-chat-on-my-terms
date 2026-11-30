export class ForegroundRunSuspendedError extends Error {
  constructor() {
    super(
      "Chat was paused while the app was inactive. Return to the chat and try again.",
    );
    this.name = "ForegroundRunSuspendedError";
  }
}

/** A foreground transition cannot revive work captured before suspension. */
export class ForegroundRunAdmission {
  private current: AbortController | null = null;

  constructor(private readonly isActive: () => boolean) {}

  suspend(): void {
    this.current?.abort(new ForegroundRunSuspendedError());
  }

  stop(): void {
    this.current?.abort();
  }

  begin() {
    const controller = new AbortController();
    this.current = controller;
    const isCurrent = () =>
      !controller.signal.aborted &&
      this.current === controller &&
      this.isActive();
    const assertActive = () => {
      controller.signal.throwIfAborted();
      if (!isCurrent()) throw new ForegroundRunSuspendedError();
    };
    return {
      signal: controller.signal,
      stop: () => controller.abort(),
      finish: () => {
        if (this.current === controller) this.current = null;
      },
      assertActive,
      admit: async <T extends { stop(): Promise<void> }>(
        start: () => Promise<T>,
      ): Promise<T> => {
        assertActive();
        const handle = await start();
        if (!isCurrent()) await handle.stop();
        return handle;
      },
    };
  }
}
