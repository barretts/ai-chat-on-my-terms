import type { ProviderPort } from "@locallab/contracts/ports";
import type { RunRequest } from "@locallab/contracts/run-events";
import { SearxngClient } from "@locallab/tools-searxng";
import {
  CHAT_PROVIDER_KINDS,
  SQLiteChatProviderRegistry,
  createRegisteredChatProvider,
  type ChatProviderKind,
} from "../../composition/chat/providers";
import {
  modelConnectionKind,
  SQLiteConnectionRepository,
} from "../connections";
import { addServerSheet } from "../connections/servers";
import { resolveSearchTarget } from "../tool-settings/tool-calling";
import { SQLiteToolSettingsStore } from "../tool-settings/settings";
import { createId } from "../../platform/crypto";
import { openMobileDatabase } from "../../platform/database-open";
import { openMobileBlobStore } from "../../platform/files";
import { createLocalChatPort } from "../../platform/local-chat-provider";
import { listInstalledModels } from "../../platform/model-download";
import {
  providerFetch,
  researchProviderFetch,
} from "../../platform/provider-fetch";
import { writeClipboardMarkdown } from "../../platform/clipboard";
import { createNativeMobileSecretStore } from "../../platform/secrets";
import { mobileSpeech } from "../../platform/speech";
import { SEARCH_OFF_MESSAGE } from "./catalog";
import type {
  ShortcutModel,
  ShortcutPorts,
  ShortcutVoiceOpen,
} from "./handler";
import { writeNewsBrief } from "./news-brief";

let voiceRequest: ShortcutVoiceOpen | null = null;

export function readVoiceOpen(): ShortcutVoiceOpen | null {
  return voiceRequest;
}

const LOCAL_KINDS = new Set([
  "local-gguf",
  "apple-fm",
  "mlx-ios",
  "mac-gguf",
  "mac-mlx",
]);

export function createShortcutPorts(): ShortcutPorts {
  return {
    pickModel: (place) =>
      place === "local" ? pickLocalModel() : pickRemoteModel(),
    complete: (input) =>
      input.model.place === "local"
        ? completeLocal(input.model.id, input.prompt)
        : completeRemote(input.model, input.prompt),
    search: searchConfiguredProvider,
    searchConfigured: async () => (await configuredSearchUrl()) !== null,
    copy: (text) => writeClipboardMarkdown(text),
    speak: (text) => mobileSpeech.speak(text),
    openApp: async () => {},
    openVoice: async (input) => {
      voiceRequest = input;
    },
    publishNews: async (text) => {
      writeNewsBrief(text);
    },
  };
}

async function pickLocalModel(): Promise<ShortcutModel | null> {
  const installed = await listInstalledModels();
  const model = installed[0];
  if (!model) return null;
  return { id: model.blobId, name: model.name, place: "local" };
}

async function pickRemoteModel(): Promise<ShortcutModel | null> {
  const db = await openMobileDatabase();
  const repository = new SQLiteConnectionRepository(db);
  const connections = await repository.list();
  const active = await repository.readActiveTarget();
  const ordered = [
    ...connections.filter((item) => item.id === active),
    ...connections.filter((item) => item.id !== active),
  ];
  const registry = new SQLiteChatProviderRegistry(db);
  await registry.initialize();
  for (const connection of ordered) {
    const registration = await registry.get(connection.id);
    if (!registration?.modelId || LOCAL_KINDS.has(registration.kind)) continue;
    return {
      id: registration.modelId,
      name: registration.label || connection.name,
      place: placeFor(connection.kind, connection.host),
      connectionId: connection.id,
    };
  }
  return null;
}

async function completeLocal(blobId: string, prompt: string): Promise<string> {
  const db = await openMobileDatabase();
  const blobs = await openMobileBlobStore(db);
  const port = createLocalChatPort(blobs);
  return readAnswer(port, request(createId(), `blob:${blobId}`, prompt));
}

async function completeRemote(
  model: ShortcutModel,
  prompt: string,
): Promise<string> {
  if (!model.connectionId) {
    throw new Error("That server has no saved model.");
  }
  const db = await openMobileDatabase();
  const registry = new SQLiteChatProviderRegistry(db);
  await registry.initialize();
  const registration = await registry.get(model.connectionId);
  if (!registration || registration.modelId !== model.id) {
    throw new Error("That server has no saved model.");
  }
  const port = createRegisteredChatProvider(registration, {
    fetch: providerFetch,
    secrets: createNativeMobileSecretStore(),
  });
  return readAnswer(
    port,
    request(registration.id, registration.modelId, prompt),
  );
}

async function readAnswer(
  port: ProviderPort,
  run: RunRequest,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  let text = "";
  try {
    for await (const event of port.startRun(run, controller.signal)) {
      if (event.type === "TextDelta") text += event.text;
      if (event.type === "RunFailed") throw new Error(event.error.message);
    }
  } finally {
    clearTimeout(timer);
    await port.dispose?.();
  }
  const trimmed = text.trim();
  if (!trimmed) throw new Error("The model returned an empty answer.");
  return trimmed;
}

function request(
  connectionId: string,
  modelId: string,
  prompt: string,
): RunRequest {
  return {
    runId: createId(),
    conversationId: createId(),
    messageId: createId(),
    providerConnectionId: connectionId,
    modelId,
    context: [{ kind: "user", value: prompt }],
    parameters: {},
    permittedTools: [],
    attachmentRefs: [],
    reasoning: false,
    json: false,
  };
}

async function configuredSearchUrl(): Promise<string | null> {
  const db = await openMobileDatabase();
  const settings = await new SQLiteToolSettingsStore(db).load();
  const target = resolveSearchTarget({
    webSearch: settings.tools.web_search === true,
    searxngEnabled: settings.searxngEnabled,
    searxngUrl: settings.searxngUrl,
  });
  return target.kind === "searxng" ? target.url : null;
}

async function searchConfiguredProvider(query: string): Promise<string> {
  const url = await configuredSearchUrl();
  if (url === null) throw new Error(SEARCH_OFF_MESSAGE);
  const controller = new AbortController();
  const outcome = await new SearxngClient(
    { baseUrl: url },
    { fetch: researchProviderFetch },
  ).search(query, controller.signal);
  if (!outcome.results.length) return "No results.";
  return outcome.results
    .slice(0, 5)
    .map((hit) => (hit.text ? `${hit.title} — ${hit.text}` : hit.title))
    .join("\n\n");
}

function placeFor(kind: string, host: string): "lan" | "cloud" {
  const sheet = addServerSheet();
  const row = [...sheet.local, ...sheet.cloud].find(
    (item) => item.kind === kind || item.id === kind,
  );
  if (row?.transport === "cloud") return "cloud";
  if (row) return "lan";
  const mapped = chatKind(kind);
  if (mapped === "ollama" || mapped === "lmstudio") return "lan";
  let hostname = host;
  try {
    hostname = new URL(host).hostname;
  } catch {
    hostname = host;
  }
  if (
    hostname === "localhost" ||
    hostname.endsWith(".local") ||
    /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(hostname)
  ) {
    return "lan";
  }
  return "cloud";
}

function chatKind(kind: string): ChatProviderKind | null {
  const mapped = modelConnectionKind(kind) ?? kind;
  return (CHAT_PROVIDER_KINDS as readonly string[]).includes(mapped)
    ? (mapped as ChatProviderKind)
    : null;
}
