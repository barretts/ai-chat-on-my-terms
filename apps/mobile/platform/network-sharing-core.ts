export type SharingPurpose = "ai" | "research";

export interface SharingDestination {
  origin: string;
  purpose: SharingPurpose;
}

export class SharingPermissionError extends Error {
  constructor(readonly reason: "declined" | "aborted" | "reset") {
    super(
      reason === "declined"
        ? "Data sharing was declined. The request was not sent to this service."
        : reason === "reset"
          ? "Sharing permission is no longer available. Try again to review the destination."
          : "The sharing request was canceled.",
    );
    this.name = "AbortError";
  }
}

export function abortable<T>(
  result: Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    void result.then(
      (value) => {
        signal.removeEventListener("abort", abort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", abort);
        reject(error);
      },
    );
  });
}

function sharingOrigin(endpoint: string): string {
  const url = new URL(endpoint);
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new Error("Only HTTP or HTTPS sharing destinations are supported.");
  return url.origin;
}

interface PromptRequest {
  controller: AbortController;
  result: Promise<void>;
  waiters: number;
}

/** Permissions last for the session and apply to one destination and purpose. */
export class SessionSharingPermissions {
  private readonly allowed = new Set<string>();
  private readonly pending = new Map<string, PromptRequest>();
  private queue: Promise<void> = Promise.resolve();
  private revision = 0;

  constructor(
    private readonly confirm: (
      destination: SharingDestination,
      signal: AbortSignal,
    ) => Promise<boolean>,
  ) {}

  async request(
    endpoint: string,
    purpose: SharingPurpose,
    signal?: AbortSignal,
  ): Promise<void> {
    if (signal?.aborted) throw new SharingPermissionError("aborted");
    const origin = sharingOrigin(endpoint);
    const key = `${purpose}:${origin}`;
    if (this.allowed.has(key)) return;

    let pending = this.pending.get(key);
    if (!pending) {
      const controller = new AbortController();
      const result = this.queue.then(async () => {
        const { signal } = controller;
        if (signal.aborted) throw signal.reason;
        const accepted = await abortable(
          this.confirm({ origin, purpose }, signal),
          signal,
        );
        if (signal.aborted) throw signal.reason;
        if (!accepted) throw new SharingPermissionError("declined");
        this.allowed.add(key);
      });
      pending = { controller, result, waiters: 0 };
      this.pending.set(key, pending);
      this.queue = result.catch(() => {});
    }

    const prompt = pending;
    prompt.waiters++;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      if (--prompt.waiters === 0) {
        if (this.pending.get(key) === prompt) this.pending.delete(key);
        prompt.controller.abort(new SharingPermissionError("aborted"));
      }
    };
    const caller = signal ? new AbortController() : undefined;
    const cancel = () => {
      caller?.abort(new SharingPermissionError("aborted"));
      release();
    };
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      // Wait for this caller only. The shared prompt stays open for other callers.
      await (caller ? abortable(prompt.result, caller.signal) : prompt.result);
    } finally {
      signal?.removeEventListener("abort", cancel);
      release();
    }
  }

  /** Capture the current approval for transports that perform setup before dispatch. */
  requireGranted(
    endpoint: string,
    purpose: SharingPurpose,
    signal?: AbortSignal | null,
  ): () => void {
    const key = `${purpose}:${sharingOrigin(endpoint)}`;
    const revision = this.revision;
    const check = () => {
      if (signal?.aborted) throw new SharingPermissionError("aborted");
      if (revision !== this.revision || !this.allowed.has(key))
        throw new SharingPermissionError("reset");
    };
    check();
    return check;
  }

  reset(): void {
    this.revision++;
    this.allowed.clear();
    for (const prompt of this.pending.values())
      prompt.controller.abort(new SharingPermissionError("reset"));
    this.pending.clear();
  }
}

export function modelRequestNeedsConsent(url: URL, method: string): boolean {
  return (
    !["GET", "HEAD"].includes(method.toUpperCase()) ||
    url.searchParams.has("q") ||
    url.searchParams.has("query")
  );
}

/** Resolve the real destination before a transport can rewrite it to a local relay. */
export function sharingFetch(
  fetcher: typeof fetch,
  permissions: SessionSharingPermissions,
  purpose: SharingPurpose,
  options: { prompt?: boolean; allMethods?: boolean } = {},
): typeof fetch {
  return async (input, init) => {
    const request =
      typeof Request !== "undefined" && input instanceof Request
        ? input
        : undefined;
    const endpoint = request ? request.url : String(input);
    const url = new URL(endpoint);
    const method = init?.method ?? request?.method ?? "GET";
    const signal = init?.signal ?? request?.signal;
    if (signal?.aborted) throw new SharingPermissionError("aborted");
    if (
      options.allMethods ||
      purpose === "research" ||
      modelRequestNeedsConsent(url, method)
    ) {
      if (options.prompt !== false)
        await permissions.request(endpoint, purpose, signal ?? undefined);
      permissions.requireGranted(endpoint, purpose, signal);
    }
    return fetcher(input, init);
  };
}
