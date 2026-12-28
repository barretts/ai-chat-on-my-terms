import type { SecretRef, SecretStore } from "@locallab/remote/secrets";
import { CLOUD_COMPATIBLE_PRESETS } from "@locallab/providers/cloud-compatible";
import { normalizeHost } from "@locallab/remote/secrets";
import type {
  LanDiscoveryPermissionPort,
  LanProbePort,
  ProbeResult,
} from "@locallab/lan-discovery";
import {
  discoverLanServers,
  normalizeManualHost,
} from "@locallab/lan-discovery";

export function modelConnectionKind(
  kind: string,
):
  | "ollama"
  | "compatible"
  | "jan"
  | "omlx"
  | "unsloth"
  | "lmstudio"
  | undefined {
  const normalized = kind.trim().toLowerCase();
  if (["ollama", "jan", "omlx", "unsloth", "lmstudio"].includes(normalized))
    return normalized as "ollama" | "jan" | "omlx" | "unsloth" | "lmstudio";
  if (normalized === "lm-studio") return "lmstudio";
  if (
    [
      "compatible",
      "openai-compatible",
      "llama.cpp",
      "llamacpp",
      "custom",
    ].includes(normalized)
  )
    return "compatible";
  return undefined;
}

export const CLOUD_CONNECTION_KINDS = [
  "openai",
  "anthropic",
  "gemini",
  "mistral",
  "openrouter",
  "deepseek",
  "zai",
  "vercel-gateway",
] as const;
export type CloudConnectionKind = (typeof CLOUD_CONNECTION_KINDS)[number];

export function cloudConnectionKind(
  kind: string,
): CloudConnectionKind | undefined {
  const normalized = kind.trim().toLowerCase();
  return CLOUD_CONNECTION_KINDS.find((value) => value === normalized);
}

/** The chat adapter a saved server is answered by, local or cloud. */
export function chatConnectionKind(kind: string) {
  return modelConnectionKind(kind) ?? cloudConnectionKind(kind);
}

/**
 * The endpoint the chat adapter expects, from the origin saved in Settings.
 * A cloud provider must be https, and one with a fixed address must keep it:
 * its adapter ignores any other host, and the key is bound to the saved one.
 */
export function chatEndpoint(kind: string, host: string): string {
  const cloud = cloudConnectionKind(kind);
  if (!cloud) return host;
  const url = new URL(host);
  if (url.protocol !== "https:")
    throw new Error("A cloud provider needs an https:// address.");
  if (cloud === "openai") return `${url.origin}/v1/responses`;
  if (cloud === "anthropic") return `${url.origin}/v1/messages`;
  if (cloud === "gemini" || cloud === "mistral") return url.origin;
  // The rest have one API base, path included (OpenRouter's is /api/v1).
  const base = CLOUD_COMPATIBLE_PRESETS[cloud];
  const fixed = new URL(base).origin;
  if (url.origin !== fixed)
    throw new Error(`This provider is only reached at ${fixed}.`);
  return base;
}

export interface SavedConnection {
  id: string;
  name: string;
  kind: string;
  host: string;
  /** Only opaque OS-secret-store references belong in the database. */
  credentialRef: string | null;
  headerRefs: readonly string[];
  customHeadersEnabled: boolean;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface SaveConnectionInput {
  id?: string;
  name: string;
  kind: string;
  host: string;
  credentialRef?: string | null;
  headerRefs?: readonly string[];
  customHeadersEnabled?: boolean;
}

export interface ConnectionRepository {
  list(): Promise<SavedConnection[]>;
  save(input: SaveConnectionInput): Promise<SavedConnection>;
  reorder(ids: readonly string[]): Promise<void>;
  delete(id: string): Promise<void>;
  /** "on-device" or a saved connection id. A failed server test does not change it. */
  readActiveTarget(): Promise<string>;
  writeActiveTarget(target: string): Promise<void>;
}

export {
  SQLiteConnectionRepository,
  SQLiteConnectionStore,
  savedConnectionRegistration,
} from "./store";

export function normalizeConnectionHost(value: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    const url = new URL(trimmed);
    if (
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      throw new Error("Connection URL must contain only scheme and host");
    return normalizeHost(url.origin);
  }
  const host = normalizeManualHost(trimmed);
  return normalizeHost(`http://${host}`);
}

export function validateSecretRef(ref: string): asserts ref is SecretRef {
  if (!/^sec_[0-9a-f-]{36}$/i.test(ref))
    throw new Error("Credentials must be stored as an opaque secret reference");
}

export function uuidv7(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  const timestamp = Date.now();
  let remaining = BigInt(timestamp);
  for (let index = 5; index >= 0; index--) {
    bytes[index] = Number(remaining & 0xffn);
    remaining >>= 8n;
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x70;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export interface ConnectionRequestPort {
  /** Implementations must use manual redirect handling and never replay headers on a redirect. */
  request(
    url: string,
    headers: Readonly<Record<string, string>>,
    signal?: AbortSignal,
  ): Promise<{ status: number; finalUrl: string }>;
}

/** A fetch adapter with redirects disabled, so credentials cannot follow a server supplied Location. */
export function createManualRedirectConnectionRequest(
  fetcher: typeof fetch,
): ConnectionRequestPort {
  return {
    async request(url, headers, signal) {
      const response = await fetcher(url, {
        method: "GET",
        headers,
        ...(signal ? { signal } : {}),
        redirect: "manual",
      });
      const location = response.headers.get("location");
      return {
        status: response.status,
        finalUrl: location
          ? new URL(location, url).toString()
          : response.url || url,
      };
    },
  };
}

/** Resolves secrets only at explicit connect/test time and blocks cross-origin redirects. */
export async function testConnection(input: {
  connection: SavedConnection;
  secrets: SecretStore;
  request: ConnectionRequestPort;
}): Promise<"connected" | "auth-required" | "failed"> {
  const origin = normalizeHost(input.connection.host);
  let headers: Readonly<Record<string, string>> = Object.freeze({});
  if (
    input.connection.customHeadersEnabled &&
    input.connection.headerRefs.length
  )
    headers = await input.secrets.resolveHeaders(
      origin,
      input.connection.headerRefs as SecretRef[],
    );
  if (input.connection.credentialRef) {
    const credentialHeaders = await input.secrets.resolveHeaders(origin, [
      input.connection.credentialRef as SecretRef,
    ]);
    headers = Object.freeze({ ...headers, ...credentialHeaders });
  }
  const response = await input.request.request(`${origin}/v1/models`, headers);
  try {
    const finalUrl = new URL(response.finalUrl);
    if (
      (finalUrl.protocol !== "http:" && finalUrl.protocol !== "https:") ||
      finalUrl.username ||
      finalUrl.password ||
      finalUrl.origin !== origin
    )
      return "failed";
  } catch {
    return "failed";
  }
  if (response.status === 401 || response.status === 403)
    return "auth-required";
  return response.status >= 200 && response.status < 300
    ? "connected"
    : "failed";
}

export interface ConnectionHelp {
  title: string;
  steps: readonly string[];
}

const PROVIDER_HELP: Readonly<Record<string, ConnectionHelp>> = Object.freeze({
  "llama.cpp": {
    title: "llama.cpp server",
    steps: [
      "Start the model server with its HTTP API enabled.",
      "Enter the server origin, for example http://127.0.0.1:35961, without /v1.",
      "Use Models to choose an exact model ID returned by /v1/models, then choose the saved provider in chat.",
      "On an iPhone, use the computer's LAN address. localhost and 127.0.0.1 refer to the phone itself.",
    ],
  },
  "lm-studio": {
    title: "LM Studio on your local network",
    steps: [
      "Enable the local server in LM Studio.",
      "Allow LAN access in the server settings.",
      "Enter the computer’s LAN IP and server port, then use discovery or test the connection.",
    ],
  },
  ollama: {
    title: "Ollama",
    steps: [
      "Start Ollama on the computer.",
      "Allow access from your local network in its server configuration.",
      "Enter the computer’s LAN IP and port 11434.",
    ],
  },
  openai: {
    title: "OpenAI",
    steps: [
      "Create an API key in your OpenAI account.",
      "Store it in the device secure store when adding the connection.",
      "Choose the model ID exposed by your account.",
    ],
  },
  anthropic: {
    title: "Anthropic",
    steps: [
      "Create an API key in your Anthropic account.",
      "Store the key in the device secure store.",
      "Choose a model available to your account.",
    ],
  },
  jan: {
    title: "JAN AI",
    steps: [
      "Start the JAN AI app on the computer and enable its local server.",
      "Enter the computer’s LAN origin, without a path or credentials.",
      "Use Models to choose a model id the server lists.",
    ],
  },
  omlx: {
    title: "oMLX",
    steps: [
      "Start the oMLX server on an Apple Silicon Mac.",
      "Enter the computer’s LAN origin.",
      "Use Models to choose a model id the server lists.",
    ],
  },
  unsloth: {
    title: "Unsloth",
    steps: [
      "Start Unsloth Desktop on the computer and enable its server.",
      "Enter the computer’s LAN origin.",
      "Use Models to choose a model id the server lists.",
    ],
  },
  gemini: {
    title: "Gemini",
    steps: [
      "Create an API key in your Google AI account.",
      "Store the key in the device secure store.",
      "Choose a model available to that key.",
    ],
  },
  mistral: {
    title: "Mistral",
    steps: [
      "Create an API key in your Mistral account.",
      "Store the key in the device secure store.",
      "Choose a model available to that key.",
    ],
  },
  openrouter: {
    title: "OpenRouter",
    steps: [
      "Create an API key in your OpenRouter account.",
      "Store the key in the device secure store.",
      "Choose a model id your account can call.",
    ],
  },
  deepseek: {
    title: "DeepSeek",
    steps: [
      "Create an API key in your DeepSeek account.",
      "Store the key in the device secure store.",
      "Choose a model available to that key.",
    ],
  },
  zai: {
    title: "Z.ai",
    steps: [
      "Create an API key in your Z.ai account.",
      "Store the key in the device secure store.",
      "Choose a model available to that key.",
    ],
  },
  "vercel-gateway": {
    title: "Vercel Gateway",
    steps: [
      "Create an API key for your Vercel AI Gateway.",
      "Store the key in the device secure store.",
      "Choose a model id the gateway exposes.",
    ],
  },
});

export function getProviderHelp(kind: string): ConnectionHelp {
  return (
    PROVIDER_HELP[kind.toLowerCase()] ?? {
      title: "OpenAI-compatible server",
      steps: [
        "Enable the server API.",
        "Enter the full server origin without a path or credentials.",
        "Add any required auth header in secure storage and enable custom headers only when ready.",
      ],
    }
  );
}

export interface ConnectionFeatureDependencies {
  repository: ConnectionRepository;
  secrets: SecretStore;
  permission: LanDiscoveryPermissionPort;
  probe: LanProbePort;
  connectivity: ConnectionRequestPort;
  discoveryAvailable?: boolean;
}

export async function discoverConnections(
  hosts: readonly string[],
  permission: LanDiscoveryPermissionPort,
  probe: LanProbePort,
  signal?: AbortSignal,
): Promise<ProbeResult[]> {
  return discoverLanServers({
    hosts,
    permission,
    probe,
    ...(signal ? { signal } : {}),
  });
}
