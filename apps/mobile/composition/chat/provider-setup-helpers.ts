import type {
  SecretDescriptor,
  SecretRef,
  SecretStore,
} from "@locallab/security-secrets";
import type { ChatProviderKind } from "./providers";
import {
  createHttpTransport,
  HttpTransportError,
  errorDetails,
  type FetchLike,
} from "@locallab/network-http";
import { CLOUD_COMPATIBLE_PRESETS } from "@locallab/providers/cloud-compatible";

/** Store an entered API key in the shape consumed by the selected adapter. */
export function putProviderCredential(
  secrets: SecretStore,
  kind: ChatProviderKind,
  origin: string,
  apiKey: string,
): Promise<SecretDescriptor> {
  const key = apiKey.trim().replace(/^(?:Bearer(?:\s+|$))+/i, "");
  if (!key || /[\r\n]/.test(apiKey))
    throw new TypeError("Enter a valid provider API key.");
  if (kind === "anthropic") return secrets.put(origin, "x-api-key", key);
  if (kind === "gemini") return secrets.put(origin, "x-goog-api-key", key);
  if (kind === "openai") return secrets.put(origin, "authorization", key);
  return secrets.put(origin, "authorization", `Bearer ${key}`);
}

/** OpenRouter's public catalog does not prove that a supplied key is valid. */
export async function verifyOpenRouterCredential(
  secrets: SecretStore,
  ref: SecretRef,
  fetch: FetchLike,
  signal?: AbortSignal,
): Promise<void> {
  const origin = new URL(CLOUD_COMPATIBLE_PRESETS.openrouter).origin;
  try {
    const headers = await secrets.resolveHeaders(origin, [ref]);
    const transport = createHttpTransport({
      fetch,
      policy: { authorizedOrigins: [origin] },
    });
    const response = await transport.request(
      `${CLOUD_COMPATIBLE_PRESETS.openrouter}/key`,
      { headers, ...(signal ? { signal } : {}) },
    );
    const raw = await response.text();
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch (cause) {
      throw new Error(
        `OpenRouter returned an unreadable key-check response (HTTP ${response.status} ${response.statusText}).\n${errorDetails(cause)}\nResponse body:\n${raw}`,
        { cause },
      );
    }
    if (
      !payload ||
      typeof payload !== "object" ||
      !("data" in payload) ||
      !payload.data ||
      typeof payload.data !== "object" ||
      Array.isArray(payload.data)
    )
      throw new Error(
        `OpenRouter returned an invalid key-check response (HTTP ${response.status} ${response.statusText}).\nResponse body:\n${raw}`,
      );
  } catch (error) {
    if (
      error instanceof HttpTransportError &&
      [401, 403].includes(error.status ?? 0)
    )
      throw new Error(
        `OpenRouter rejected this API key (HTTP ${error.status} from ${CLOUD_COMPATIBLE_PRESETS.openrouter}/key). Check the key and try again.\n${errorDetails(error)}`,
        { cause: error },
      );
    if (error instanceof HttpTransportError && error.status === 429)
      throw new Error(
        `OpenRouter is rate limiting key checks (HTTP 429 from ${CLOUD_COMPATIBLE_PRESETS.openrouter}/key). Try again shortly.\n${errorDetails(error)}`,
        { cause: error },
      );
    throw new Error(
      `OpenRouter key validation could not be completed at ${CLOUD_COMPATIBLE_PRESETS.openrouter}/key. Try again.\n${errorDetails(error)}`,
      { cause: error },
    );
  }
}
