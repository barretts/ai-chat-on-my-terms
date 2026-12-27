import type { ProviderPort } from "@locallab/contracts/ports";
import type { SecretRef } from "@locallab/security-secrets";
import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import { describeError } from "../../../features/diagnostics/errors";
import type { FirstRunMode } from "../../first-run-chat";
import type { ChatProviderRegistration } from "../providers";

/** A send that cannot start, with what the screen should do about it. */
export class ChatSendBlocked extends Error {
  constructor(
    message: string,
    /** Show the message in the chat's error line as well as on the composer. */
    readonly announce: boolean,
    /** Open the OpenAI endpoint setup form. */
    readonly openSetup = false,
  ) {
    super(message);
  }
}

export interface ChatTarget {
  modelId: string;
  /** Row id in `models` for this provider and model name. */
  modelRecordId: string;
  providerId: string;
  connectionId: string;
  port: ProviderPort<any>;
}

export interface ChatTargetDeps {
  db: SQLiteDatabasePort;
  createId(): string;
  /** Throws when a saved key or header for this origin cannot be read. */
  resolveHeaders(origin: string, refs: readonly SecretRef[]): Promise<unknown>;
  /** The saved OpenAI endpoint for a connection id, when one was set up. */
  savedEndpoint(
    connectionId: string,
  ): Promise<{ endpointUrl: string; modelId: string } | null | undefined>;
  /** Asks the person before chat text leaves for this address; throws when refused. */
  requestSharing(endpoint: string): Promise<void>;
  /** Throws when the send was stopped or the app left the foreground. */
  assertActive(): void;
  /** Ports already built this session, by connection and options. */
  portCache: Map<string, ProviderPort<any>>;
  ports: {
    registered(
      registration: ChatProviderRegistration,
      options: { toolsEnabled: boolean; ninferThinkingControl: boolean },
    ): ProviderPort<any>;
    onDevice(): ProviderPort<any>;
    openAIEndpoint(modelId: string): ProviderPort<any>;
  };
}

export interface ChatTargetInput {
  /** The saved connection that answers, from chooseChatConnection. */
  selected: ChatProviderRegistration | undefined;
  sendOnDevice: boolean;
  /** The first-run mode of this chat: on-device or the OpenAI endpoint. */
  mode: FirstRunMode;
  /** The installed GGUF chosen for on-device chat, as a blob id. */
  selectedModel: string | null | undefined;
  conversationId: string;
  /** The first-run connection id and model the chat falls back to. */
  fallbackConnectionId: string;
  fallbackModelId: string | null;
  toolsEnabled: boolean;
  ninferThinkingControl: boolean;
}

const ON_DEVICE_PROVIDER = "00000000-0000-7000-8000-000000000026";
const OPENAI_ENDPOINT_PROVIDER = "00000000-0000-7000-8000-000000000021";

/** The `models` row for a provider and model name, created on first use. */
export async function ensureModel(
  db: SQLiteDatabasePort,
  createId: () => string,
  providerId: string,
  providerName: string,
  modelId: string,
  runtime: string,
  format: string,
) {
  await db.runAsync(
    "INSERT INTO providers(id,kind,name,config_json,created_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
    providerId,
    providerName,
    providerName,
    "{}",
    new Date().toISOString(),
  );
  const existing = await db.getFirstAsync<{ id: string }>(
    "SELECT id FROM models WHERE provider_id=? AND name=?",
    providerId,
    modelId,
  );
  if (existing) return existing.id;
  const id = createId();
  await db.runAsync(
    "INSERT INTO models(id,provider_id,name,runtime,format,capabilities_json,created_at) VALUES(?,?,?,?,?,?,?)",
    id,
    providerId,
    modelId,
    runtime,
    format,
    JSON.stringify({ streaming: true }),
    new Date().toISOString(),
  );
  return id;
}

async function rememberFirstRunChoice(
  db: SQLiteDatabasePort,
  mode: FirstRunMode,
  conversationId: string,
  target: Pick<ChatTarget, "modelId" | "modelRecordId" | "connectionId">,
) {
  await db.runAsync(
    "INSERT INTO first_run_chat_settings(mode,conversation_id,model_id,model_record_id,connection_id) VALUES(?,?,?,?,?) ON CONFLICT(mode) DO UPDATE SET conversation_id=excluded.conversation_id,model_id=excluded.model_id,model_record_id=excluded.model_record_id,connection_id=excluded.connection_id,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')",
    mode,
    conversationId,
    target.modelId,
    target.modelRecordId,
    target.connectionId,
  );
}

/**
 * Turns the chosen connection into something that can run: a provider
 * port, and the model's row for the run record. One of three routes: a
 * saved connection, a GGUF on this device, or the first-run OpenAI
 * endpoint.
 */
export async function openChatTarget(
  deps: ChatTargetDeps,
  input: ChatTargetInput,
): Promise<ChatTarget> {
  const { selected, mode } = input;
  if (selected) {
    if (selected.modelId === "model-discovery")
      throw new ChatSendBlocked(
        "Choose a model in Connections before sending.",
        true,
      );
    const refs = [
      ...(selected.credentialRef ? [selected.credentialRef] : []),
      ...(selected.headerRefs ?? []),
    ];
    if (selected.endpoint && refs.length) {
      try {
        await deps.resolveHeaders(new URL(selected.endpoint).origin, refs);
      } catch (cause) {
        throw new ChatSendBlocked(
          describeError(cause, {
            operation: "Read connection credentials",
            recovery:
              "Open Connections and enter the key again. Your draft is still here.",
          }),
          true,
        );
      }
    }
    const options = {
      toolsEnabled: input.toolsEnabled,
      ninferThinkingControl: input.ninferThinkingControl,
    };
    const cacheKey = JSON.stringify([
      selected,
      options.toolsEnabled,
      options.ninferThinkingControl,
    ]);
    const port =
      deps.portCache.get(cacheKey) ?? deps.ports.registered(selected, options);
    deps.portCache.set(cacheKey, port);
    const modelRecordId = await ensureModel(
      deps.db,
      deps.createId,
      selected.id,
      `chat:${selected.id}`,
      selected.modelId,
      selected.kind === "local-gguf"
        ? "llama.rn"
        : selected.kind === "apple-fm"
          ? "foundation-models"
          : "remote",
      selected.kind,
    );
    return {
      modelId: selected.modelId,
      modelRecordId,
      providerId: selected.id,
      connectionId: selected.id,
      port,
    };
  }
  if (mode === "local" || input.sendOnDevice) {
    if (!input.selectedModel)
      throw new ChatSendBlocked(
        "Install a compatible GGUF from Models before starting offline chat.",
        false,
      );
    const modelId = `blob:${input.selectedModel}`;
    const port = deps.ports.onDevice();
    const modelRecordId = await ensureModel(
      deps.db,
      deps.createId,
      ON_DEVICE_PROVIDER,
      "local-gguf",
      modelId,
      "llama.rn",
      "gguf",
    );
    const target = {
      modelId,
      modelRecordId,
      providerId: ON_DEVICE_PROVIDER,
      connectionId: ON_DEVICE_PROVIDER,
      port,
    };
    await rememberFirstRunChoice(deps.db, mode, input.conversationId, target);
    return target;
  }
  const saved = await deps.savedEndpoint(input.fallbackConnectionId);
  if (!saved)
    throw new ChatSendBlocked(
      "Set up your OpenAI endpoint before sending.",
      false,
      true,
    );
  await deps.requestSharing(saved.endpointUrl);
  deps.assertActive();
  const modelId = input.fallbackModelId ?? saved.modelId;
  const port = deps.ports.openAIEndpoint(modelId);
  const modelRecordId = await ensureModel(
    deps.db,
    deps.createId,
    OPENAI_ENDPOINT_PROVIDER,
    "OpenAI Responses",
    modelId,
    "cloud",
    "openai-responses",
  );
  const target = {
    modelId,
    modelRecordId,
    providerId: OPENAI_ENDPOINT_PROVIDER,
    connectionId: input.fallbackConnectionId,
    port,
  };
  await rememberFirstRunChoice(deps.db, mode, input.conversationId, target);
  return target;
}
