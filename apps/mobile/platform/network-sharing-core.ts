export type SharingPurpose = "ai" | "research";

export interface SharingDestination {
  origin: string;
  purpose: SharingPurpose;
}

export function sharingCancelled(): Error {
  return Object.assign(
    new Error(
      "Data sharing was not allowed. This request was not sent to the service.",
    ),
    {
      name: "AbortError",
    },
  );
}

/** Permissions are session-only, scoped to the actual destination, and never inferred from a saved key. */
export class SessionSharingPermissions {
  private readonly allowed = new Set<string>();
  private readonly pending = new Map<string, Promise<void>>();
  private queue: Promise<void> = Promise.resolve();
  private revision = 0;

  constructor(
    private readonly confirm: (
      destination: SharingDestination,
    ) => Promise<boolean>,
  ) {}

  request(endpoint: string, purpose: SharingPurpose): Promise<void> {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" && url.protocol !== "http:")
      return Promise.reject(
        new Error("Only HTTP or HTTPS sharing destinations are supported."),
      );
    const origin = url.origin;
    const key = `${purpose}:${origin}`;
    if (this.allowed.has(key)) return Promise.resolve();
    const existing = this.pending.get(key);
    if (existing) return existing;
    const revision = this.revision;
    const result = this.queue.then(async () => {
      if (revision !== this.revision) throw sharingCancelled();
      const accepted = await this.confirm({ origin, purpose });
      if (!accepted || revision !== this.revision) throw sharingCancelled();
      this.allowed.add(key);
    });
    this.pending.set(key, result);
    this.queue = result.catch(() => {});
    void result
      .finally(() => {
        if (this.pending.get(key) === result) this.pending.delete(key);
      })
      .catch(() => {});
    return result;
  }

  reset(): void {
    this.revision += 1;
    this.allowed.clear();
    this.pending.clear();
  }
}

/** No request reaches the transport until consent succeeds; cancellation remains effective while a dialog is open. */
export function sharingFetch(
  fetcher: typeof fetch,
  permissions: SessionSharingPermissions,
  purpose: SharingPurpose,
): typeof fetch {
  return async (input, init) => {
    const request =
      typeof Request !== "undefined" && input instanceof Request
        ? input
        : undefined;
    const endpoint = request ? request.url : String(input);
    const url = new URL(endpoint);
    const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
    const signal = init?.signal ?? request?.signal;
    if (signal?.aborted) throw sharingCancelled();
    if (
      purpose === "research" ||
      !["GET", "HEAD"].includes(method) ||
      url.searchParams.has("q") ||
      url.searchParams.has("query")
    )
      await permissions.request(endpoint, purpose);
    if (signal?.aborted) throw sharingCancelled();
    return fetcher(input, init);
  };
}
