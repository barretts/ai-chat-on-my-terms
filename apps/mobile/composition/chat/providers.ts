import type { CapabilityMap, ProviderPort } from "@locallab/contracts/ports";
import type { RunEvent } from "@locallab/contracts/run-events";
import {
  localFailureCause,
  retainLocalFailureCause,
} from "@locallab/contracts/local-failure-details";
import type { SecretRef, SecretStore } from "@locallab/remote/secrets";
import { createHttpTransport, type FetchLike } from "@locallab/providers/http";
import { createOllamaChatProvider } from "@locallab/providers/ollama-chat";
import { createLMStudioAdapter } from "@locallab/providers/lmstudio";
import {
  enabledLmStudioIntegrationRefs,
  supportsLmStudioIntegratedMcp,
  type LmStudioIntegration,
} from "@locallab/tools/mcp-lmstudio";
import { createCompatibleLocalProvider } from "@locallab/providers/compatible-local";
import { createOpenAIAdvancedProvider } from "@locallab/providers/openai-advanced";
import { createAnthropicProvider } from "@locallab/providers/anthropic";
import { createGeminiProvider } from "@locallab/providers/gemini";
import { createMistralProvider } from "@locallab/providers/mistral";
import { createCloudCompatibleProvider } from "@locallab/providers/cloud-compatible";
import { toRecoverableChatError } from "@locallab/chat/integration";

import {
  SQLiteChatProviderRegistry,
  checkedUrl,
  type ChatProviderKind,
  type ChatProviderRegistration,
} from "../../features/connections/store";

export {
  CHAT_PROVIDER_KINDS,
  SQLiteChatProviderRegistry,
  type ChatProviderKind,
  type ChatProviderRegistration,
} from "../../features/connections/store";

export interface ChatProviderFactoryOptions {
  fetch: FetchLike;
  secrets: SecretStore;
  /** Only enabled after the selected server/model confirms function tools. */
  toolsEnabled?: boolean;
  ninferThinkingControl?: boolean;
  nativePort?: (
    registration: ChatProviderRegistration,
  ) => ProviderPort | undefined;
  /** Configured LM Studio integrated MCP names. Consulted only for LM
   * Studio registrations, and re-read per run so enablement applies to the
   * next send. */
  lmStudioIntegrations?: () => Promise<readonly LmStudioIntegration[]>;
  resolveMedia?: (id: string) => Promise<{ mimeType: string; base64: string }>;
}

/** Resolve the same effective destination used by the adapter, including provider defaults. */
export function registeredSharingEndpoint(
  registration: ChatProviderRegistration,
): string | undefined {
  if (
    ["local-gguf", "apple-fm", "mlx-ios", "mac-gguf", "mac-mlx"].includes(
      registration.kind,
    )
  )
    return undefined;
  return checkedUrl(registration.endpoint ?? defaultEndpoint(registration.kind))
    .origin;
}

/** Binds each adapter to the saved exact connection; no provider fallback is introduced. */
export function createRegisteredChatProvider(
  registration: ChatProviderRegistration,
  options: ChatProviderFactoryOptions,
): ProviderPort {
  const r = registration;
  if (
    ["local-gguf", "apple-fm", "mlx-ios", "mac-gguf", "mac-mlx"].includes(
      r.kind,
    )
  ) {
    const native = options.nativePort?.(r);
    if (!native)
      throw Object.assign(
        new Error(
          "Selected native runtime is unavailable. Start or install it before retrying.",
        ),
        { code: "host-stopped" },
      );
    return bindSelectedRegistration(native, r);
  }
  const endpoint = checkedUrl(r.endpoint ?? defaultEndpoint(r.kind));
  if (
    ["jan", "omlx", "unsloth", "compatible"].includes(r.kind) &&
    !["/", "/v1", "/v1/"].includes(endpoint.pathname)
  )
    throw new TypeError(
      "Use the compatible server origin or its /v1 API base.",
    );
  const resolve = async (id: string) => {
    if (id !== r.id)
      throw new Error(
        "Provider binding does not match the selected connection.",
      );
  };
  const credential = () => {
    if (!r.credentialRef)
      throw Object.assign(new Error("Saved provider credential is required."), {
        code: "unauthorized",
      });
    return r.credentialRef;
  };
  const transport = createHttpTransport({
    fetch: options.fetch,
    policy: {
      authorizedOrigins: [endpoint.origin],
      cleartextLanOrigins:
        endpoint.protocol === "http:" && r.cleartextAuthorized
          ? [endpoint.origin]
          : [],
    },
  });
  let port: ProviderPort;
  if (r.kind === "ollama") {
    const connection = { baseUrl: endpoint.toString() };
    const resolveOllama = async () => ({
      ...connection,
      ...(r.credentialRef || r.headerRefs?.length
        ? {
            headers: await options.secrets.resolveHeaders(endpoint.origin, [
              ...(r.credentialRef ? [r.credentialRef] : []),
              ...(r.headerRefs ?? []),
            ]),
          }
        : {}),
    });
    const adapter = createOllamaChatProvider({
      transport,
      resolveConnection: async (id) => {
        await resolve(id);
        return resolveOllama();
      },
    });
    port = {
      ...bindConnection(adapter, connection),
      listModels: async (_ignored, signal) =>
        adapter.listModels(await resolveOllama(), signal),
    };
  } else if (
    ["jan", "omlx", "unsloth", "compatible", "lmstudio"].includes(r.kind)
  ) {
    const provider =
      r.kind === "jan" || r.kind === "omlx" || r.kind === "unsloth"
        ? r.kind
        : "custom";
    const connection = {
      provider,
      origin: endpoint.origin,
      ...(r.credentialRef ? { credentialRef: r.credentialRef } : {}),
      ...(r.headerRefs?.length ? { headerRefs: r.headerRefs } : {}),
    } as const;
    const compatible = createCompatibleLocalProvider({
      ...(options.toolsEnabled ? { toolsEnabled: true } : {}),
      ...(options.ninferThinkingControl ? { ninferThinkingControl: true } : {}),
      transport,
      secretStore: options.secrets,
      resolveConnection: async (id) => {
        await resolve(id);
        return connection;
      },
    });
    const bound = bindConnection(compatible, connection);
    if (r.kind !== "lmstudio") port = bound;
    else {
      let native: ReturnType<typeof createLMStudioAdapter> | undefined;
      port = {
        ...bound,
        async *startRun(request, signal) {
          await resolve(request.providerConnectionId);
          if (!native) {
            const headers =
              r.credentialRef || r.headerRefs?.length
                ? await options.secrets.resolveHeaders(endpoint.origin, [
                    ...(r.credentialRef ? [r.credentialRef] : []),
                    ...(r.headerRefs ?? []),
                  ])
                : {};
            native = createLMStudioAdapter({
              baseUrl: endpoint.toString(),
              ...(supportsLmStudioIntegratedMcp(r.kind) &&
              options.lmStudioIntegrations
                ? {
                    integrations: async () =>
                      enabledLmStudioIntegrationRefs(
                        await options.lmStudioIntegrations!(),
                      ),
                  }
                : {}),
              http: {
                request: (url, init, policy) =>
                  transport.request(
                    url,
                    {
                      ...init,
                      headers: {
                        ...headers,
                        ...Object.fromEntries(new Headers(init?.headers)),
                      },
                    },
                    policy,
                  ),
                streamSse: (url, init, policy) =>
                  transport.streamSse(
                    url,
                    {
                      ...init,
                      headers: {
                        ...headers,
                        ...Object.fromEntries(new Headers(init?.headers)),
                      },
                    },
                    policy,
                  ),
              },
              ...(headers.authorization
                ? { token: headers.authorization.replace(/^Bearer\s+/i, "") }
                : {}),
            });
          }
          yield* native.startRun(request, signal);
        },
        dispose: () => native?.dispose(),
      };
    }
  } else if (r.kind === "openai") {
    const connection = {
      endpointUrl: endpoint.toString(),
      modelId: r.modelId,
      apiKeyRef: credential(),
    };
    port = bindConnection(
      createOpenAIAdvancedProvider({
        fetch: options.fetch,
        secrets: options.secrets,
        resolveConnection: async (id) => {
          await resolve(id);
          return connection;
        },
      }),
      connection,
    );
  } else if (r.kind === "anthropic") {
    const connection = {
      endpointUrl: endpoint.toString(),
      modelId: r.modelId,
      apiKeyRef: credential(),
    };
    port = bindConnection(
      createAnthropicProvider({
        fetch: options.fetch,
        secrets: options.secrets,
        resolveConnection: async (id) => {
          await resolve(id);
          return connection;
        },
      }),
      connection,
    );
  } else if (r.kind === "gemini" || r.kind === "mistral") {
    const connection = {
      endpointOrigin: endpoint.origin,
      modelId: r.modelId,
      apiKeyRef: credential(),
    };
    const providerOptions = {
      fetch: options.fetch,
      secrets: options.secrets,
      resolveConnection: async (id: string) => {
        await resolve(id);
        return connection;
      },
      ...(options.resolveMedia ? { resolveMedia: options.resolveMedia } : {}),
    };
    port =
      r.kind === "gemini"
        ? bindConnection(createGeminiProvider(providerOptions), connection)
        : bindConnection(createMistralProvider(providerOptions), connection);
  } else {
    const provider = r.kind === "cloud-compatible" ? "custom" : r.kind;
    if (
      !["custom", "openrouter", "deepseek", "zai", "vercel-gateway"].includes(
        provider,
      )
    )
      throw new Error("Unknown chat provider.");
    const connection = {
      provider: provider as
        | "custom"
        | "openrouter"
        | "deepseek"
        | "zai"
        | "vercel-gateway",
      endpointOrigin: endpoint.origin,
      modelId: r.modelId,
      apiKeyRef: credential(),
      allowCrossProviderRouting: r.allowCrossProviderRouting === true,
    };
    port = bindConnection(
      createCloudCompatibleProvider({
        ...(options.toolsEnabled ? { toolsEnabled: true } : {}),
        ...(options.ninferThinkingControl
          ? { ninferThinkingControl: true }
          : {}),
        fetch: options.fetch,
        secrets: options.secrets,
        resolveConnection: async (id) => {
          await resolve(id);
          return connection;
        },
      }),
      connection,
    );
  }
  return bindSelectedRegistration(port, r);
}

function bindSelectedRegistration(
  port: ProviderPort,
  registration: ChatProviderRegistration,
): ProviderPort {
  return safeChatProvider({
    ...port,
    async *startRun(request, signal) {
      if (
        request.providerConnectionId !== registration.id ||
        request.modelId !== registration.modelId
      )
        throw Object.assign(
          new Error(
            "The request does not match the selected provider and model.",
          ),
          { code: "missing-model" },
        );
      yield* port.startRun(request, signal);
    },
  });
}

function bindConnection<C>(port: ProviderPort<C>, connection: C): ProviderPort {
  return {
    listModels: (_ignored, signal) => port.listModels(connection, signal),
    getCapabilities: (_ignored, modelId, signal) =>
      port.getCapabilities(connection, modelId, signal),
    startRun: (request, signal) => port.startRun(request, signal),
    dispose: () => port.dispose?.(),
  };
}

/** Redact failures before ChatEngine persists or displays provider events. */
export function safeChatProvider(port: ProviderPort): ProviderPort {
  return {
    ...port,
    async *startRun(request, signal): AsyncIterable<RunEvent> {
      try {
        for await (const event of port.startRun(request, signal)) {
          if (event.type !== "RunFailed") {
            yield event;
            continue;
          }
          const safe = toRecoverableChatError(
            Object.assign(new Error(event.error.message), {
              code: event.error.code,
            }),
          );
          const publicFailure = {
            ...event.error,
            code: safe.code,
            message: safe.message,
          };
          retainLocalFailureCause(
            publicFailure,
            localFailureCause(event.error),
          );
          yield {
            ...event,
            error: publicFailure,
          };
        }
      } catch (error) {
        throw toRecoverableChatError(error);
      }
    },
  };
}

export async function selectedCapabilities(
  port: ProviderPort,
  modelId: string,
): Promise<CapabilityMap> {
  const result = await port.getCapabilities(undefined, modelId);
  return result.ok ? result.value : {};
}

function defaultEndpoint(kind: ChatProviderKind): string {
  const values: Partial<Record<ChatProviderKind, string>> = {
    openai: "https://api.openai.com/v1/responses",
    anthropic: "https://api.anthropic.com/v1/messages",
    gemini: "https://generativelanguage.googleapis.com",
    mistral: "https://api.mistral.ai",
    openrouter: "https://openrouter.ai/api/v1",
    deepseek: "https://api.deepseek.com/v1",
    zai: "https://open.bigmodel.cn/api/paas/v4",
    "vercel-gateway": "https://ai-gateway.vercel.sh/v1",
  };
  const value = values[kind];
  if (!value)
    throw new TypeError("An explicitly configured endpoint is required.");
  return value;
}
