/** The local preview can relay explicitly configured servers that reject browser CORS. */
import { tracedFetch } from "../features/diagnostics/trace-fetch";
import {
  abortable,
  modelRequestNeedsConsent,
  sharingFetch,
  type SharingPurpose,
} from "./network-sharing-core";
import { networkSharingPermissions } from "./network-sharing-state";
import { hasLocalPreviewOrigin } from "./preview-relay";
let previewOrigins: Promise<readonly string[]> | undefined;
async function previewProviderFetch(
  input: Parameters<typeof fetch>[0],
  init?: RequestInit,
  beforeDispatch?: () => void,
): Promise<Response> {
  const request = input instanceof Request ? input : undefined;
  const url = new URL(request?.url ?? String(input), window.location.href);
  const method = init?.method ?? request?.method ?? "GET";
  const signal = init?.signal ?? request?.signal;
  const check =
    beforeDispatch ??
    (modelRequestNeedsConsent(url, method)
      ? networkSharingPermissions.requireGranted(url.href, "ai", signal)
      : undefined);
  if (!hasLocalPreviewOrigin(window.location)) {
    check?.();
    return fetch(input, init);
  }
  previewOrigins ??= fetch("/_locallab/preview-config")
    .then(async (response) => {
      if (!response.ok) return [];
      const config: unknown = await response.json();
      if (
        !config ||
        typeof config !== "object" ||
        !("providerOrigins" in config)
      )
        return [];
      const origins = config.providerOrigins;
      return Array.isArray(origins) &&
        origins.every((origin) => typeof origin === "string")
        ? origins
        : [];
    })
    .catch(() => []);
  const origins = await (signal
    ? abortable(previewOrigins, signal)
    : previewOrigins);
  check?.();
  if (!origins.includes(url.origin)) return fetch(input, init);
  const headers = new Headers(
    input instanceof Request ? input.headers : init?.headers,
  );
  headers.set("x-locallab-preview", "1");
  const relay = new URL("/_locallab/provider", window.location.origin);
  relay.searchParams.set("url", url.toString());
  const response = await fetch(relay, { ...init, headers });
  // Redirects are rejected by the relay. Preserve the effective provider URL
  // so the app's existing cross-origin redirect guards still check that URL.
  Object.defineProperty(response, "url", { value: url.toString() });
  return response;
}
export const providerFetch = sharingFetch(
  tracedFetch(previewProviderFetch, "Model HTTP request"),
  networkSharingPermissions,
  "ai",
);

function approvedProviderFetch(
  purpose: SharingPurpose,
  operation: string,
): typeof fetch {
  return tracedFetch((input, init) => {
    const request = input instanceof Request ? input : undefined;
    const check = networkSharingPermissions.requireGranted(
      request?.url ?? String(input),
      purpose,
      init?.signal ?? request?.signal,
    );
    return previewProviderFetch(input, init, check);
  }, operation);
}

export const researchProviderFetch = approvedProviderFetch(
  "research",
  "Web research HTTP request",
);

export const mcpProviderFetch = approvedProviderFetch(
  "ai",
  "Tool server HTTP request",
);
