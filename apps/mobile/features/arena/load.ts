import type { ProviderPort } from "@locallab/contracts/ports";
import type { SecretRef } from "@locallab/security-secrets";
import type { ArenaBinding } from "../../../../packages/arena/engine/src/index";
import {
  CHAT_PROVIDER_KINDS,
  SQLiteChatProviderRegistry,
  createRegisteredChatProvider,
  type ChatProviderKind,
  type ChatProviderRegistration,
} from "../../composition/chat/providers";
import {
  SQLiteConnectionRepository,
  modelConnectionKind,
  type SavedConnection,
} from "../connections";
import { createId } from "../../platform/crypto";
import { openMobileDatabase } from "../../platform/database-open";
import { openMobileBlobStore } from "../../platform/files";
import { createLocalChatPort } from "../../platform/local-chat-provider";
import { listInstalledModels } from "../../platform/model-download";
import { providerFetch } from "../../platform/provider-fetch";
import { createNativeMobileSecretStore } from "../../platform/secrets";
import { EntityIdSchema } from "@locallab/contracts/identity";
import {
  arenaPlaces,
  contestantLabel,
  type ArenaPlace,
  type ArenaBackendSource,
  type LaneModel,
} from "./board";

const PHONE_KINDS = new Set(["local-gguf", "mlx-ios"]);
const SECRET =
  /^sec_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function asChatKind(kind: string): ChatProviderKind | null {
  const mapped = modelConnectionKind(kind) ?? kind.trim().toLowerCase();
  return (CHAT_PROVIDER_KINDS as readonly string[]).includes(mapped)
    ? (mapped as ChatProviderKind)
    : null;
}

function secretRef(value: string | null | undefined): SecretRef | null {
  if (!value || !SECRET.test(value)) return null;
  return value as SecretRef;
}

async function listedModels(port: ProviderPort): Promise<readonly string[]> {
  const signal = new AbortController();
  const timer = setTimeout(() => signal.abort(), 4_000);
  try {
    const result = await port.listModels(undefined, signal.signal);
    if (!result.ok) return [];
    return result.value;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
    await Promise.resolve(port.dispose?.()).catch(() => undefined);
  }
}

async function modelsFor(
  registration: ChatProviderRegistration,
): Promise<{ modelId: string; label: string }[]> {
  if (PHONE_KINDS.has(registration.kind)) return [];
  try {
    const port = createRegisteredChatProvider(registration, {
      fetch: providerFetch,
      secrets: createNativeMobileSecretStore(),
    });
    const ids = [
      ...new Set(
        (await listedModels(port))
          .map((id) => id.trim())
          .filter((id) => id.length > 0),
      ),
    ];
    if (ids.length)
      return ids.map((modelId) => ({ modelId, label: modelId }));
  } catch {
    // Keep the model this connection was saved with.
  }
  if (
    registration.modelId.trim() &&
    registration.modelId !== "pending"
  ) {
    return [
      {
        modelId: registration.modelId,
        label: registration.label || registration.modelId,
      },
    ];
  }
  return [];
}

function registrationFromConnection(
  connection: SavedConnection,
  modelId: string,
  label: string,
): ChatProviderRegistration | null {
  const kind = asChatKind(connection.kind);
  const endpoint = connection.host.trim();
  if (!kind || PHONE_KINDS.has(kind) || !endpoint) return null;
  const credentialRef = secretRef(connection.credentialRef);
  const headerRefs = connection.headerRefs.flatMap((ref) => {
    const secret = secretRef(ref);
    return secret ? [secret] : [];
  });
  return {
    id: connection.id,
    label,
    kind,
    modelId,
    endpoint,
    cleartextAuthorized: endpoint.startsWith("http:"),
    ...(credentialRef ? { credentialRef } : {}),
    ...(headerRefs.length ? { headerRefs } : {}),
  };
}

async function loadBackends(): Promise<ArenaBackendSource[]> {
  const db = await openMobileDatabase();
  const registry = new SQLiteChatProviderRegistry(db);
  await registry.initialize();
  const registrations = await registry.list();
  const connections = await new SQLiteConnectionRepository(db).list();
  const backends: ArenaBackendSource[] = [];
  const seen = new Set<string>();

  for (const registration of registrations) {
    if (PHONE_KINDS.has(registration.kind)) continue;
    seen.add(registration.id);
    const models = await modelsFor(registration);
    backends.push({
      id: registration.id,
      title: registration.label,
      kind: registration.kind,
      connected: models.length > 0,
      models,
    });
  }

  for (const connection of connections) {
    if (seen.has(connection.id)) continue;
    seen.add(connection.id);
    const kind = asChatKind(connection.kind);
    if (kind && PHONE_KINDS.has(kind)) continue;
    const probe = registrationFromConnection(
      connection,
      "pending",
      connection.name || connection.kind,
    );
    const models = probe ? await modelsFor(probe) : [];
    backends.push({
      id: connection.id,
      title: connection.name || connection.kind,
      kind: connection.kind,
      connected: models.length > 0,
      models,
    });
  }
  return backends;
}

export async function loadArenaCatalog(): Promise<ArenaPlace[]> {
  let phoneModels: {
    connectionId: string;
    modelId: string;
    label: string;
  }[] = [];
  try {
    const installed = await listInstalledModels();
    phoneModels = installed.flatMap((model) => {
      if (!EntityIdSchema.safeParse(model.blobId).success) return [];
      const label = model.name.trim();
      if (!label) return [];
      return [
        {
          connectionId: model.blobId,
          modelId: `blob:${model.blobId}`,
          label,
        },
      ];
    });
  } catch {
    phoneModels = [];
  }
  let backends: ArenaBackendSource[] = [];
  try {
    backends = await loadBackends();
  } catch {
    backends = [];
  }
  return arenaPlaces({ phoneModels, backends });
}

export async function bindingForLane(lane: LaneModel): Promise<ArenaBinding> {
  const label = contestantLabel(lane);
  if (lane.side === "phone") {
    const db = await openMobileDatabase();
    const blobs = await openMobileBlobStore(db);
    return {
      providerConnectionId: lane.connectionId,
      modelId: lane.modelId,
      label,
      port: createLocalChatPort(blobs),
    };
  }
  const db = await openMobileDatabase();
  const registry = new SQLiteChatProviderRegistry(db);
  await registry.initialize();
  const saved = await registry.get(lane.connectionId);
  const connection = saved
    ? null
    : (await new SQLiteConnectionRepository(db).list()).find(
        (item) => item.id === lane.connectionId,
      );
  const registration = saved
    ? { ...saved, modelId: lane.modelId, label }
    : connection
      ? registrationFromConnection(connection, lane.modelId, label)
      : null;
  if (!registration) throw new Error("That server is not connected.");
  return {
    providerConnectionId: registration.id,
    modelId: lane.modelId,
    label,
    port: createRegisteredChatProvider(registration, {
      fetch: providerFetch,
      secrets: createNativeMobileSecretStore(),
    }),
  };
}

export function arenaDeviceId(): string {
  return createId();
}
