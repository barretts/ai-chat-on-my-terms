// One store for everything that can answer a chat: servers saved in
// Settings, on-device models and the connections the app makes for itself.
// One row per id in `connections` (migration 0012); which connection a chat
// uses is in `connection_selections`. No other file writes these tables,
// except `platform/model-storage.ts`, which removes a deleted model's rows.
//
// A row has two halves. The saved half (name, kind, host, credentials,
// position) is what Settings > Servers edits. The chat half (chat_kind,
// endpoint, model_id and the grants) is what a chat reads, as a
// `ChatProviderRegistration`. Before 0012 these were two tables and code
// copied one into the other.
import { EntityIdSchema } from "@locallab/contracts/identity";
import type { SecretRef } from "@locallab/remote/secrets";
import type { SQLiteDatabasePort } from "@locallab/storage/sqlite-core";
import {
  chatConnectionKind,
  chatEndpoint,
  normalizeConnectionHost,
  uuidv7,
  validateSecretRef,
  type ConnectionRepository,
  type SaveConnectionInput,
  type SavedConnection,
} from "./index";

export const CHAT_PROVIDER_KINDS = [
  "local-gguf",
  "apple-fm",
  "mlx-ios",
  "mac-gguf",
  "mac-mlx",
  "ollama",
  "lmstudio",
  "jan",
  "omlx",
  "unsloth",
  "compatible",
  "openai",
  "anthropic",
  "gemini",
  "mistral",
  "openrouter",
  "deepseek",
  "zai",
  "vercel-gateway",
  "cloud-compatible",
] as const;
export type ChatProviderKind = (typeof CHAT_PROVIDER_KINDS)[number];

export interface ChatProviderRegistration {
  id: string;
  label: string;
  kind: ChatProviderKind;
  modelId: string;
  endpoint?: string;
  credentialRef?: SecretRef;
  headerRefs?: readonly SecretRef[];
  /** Saving an HTTP endpoint does not itself authorize cleartext LAN traffic. */
  cleartextAuthorized?: boolean;
  allowCrossProviderRouting?: boolean;
  favorite?: boolean;
}

/** An HTTP(S) address with no credentials, query or fragment in it. */
export function checkedUrl(value: string) {
  const url = new URL(value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new TypeError(
      "Use an HTTP(S) endpoint without credentials, query, or fragment.",
    );
  return url;
}

/**
 * The chat registration for a server saved in Settings, or undefined when its
 * kind has no chat adapter or its address is not one that adapter accepts.
 * Unencrypted HTTP is never allowed here; Models grants it for local servers.
 */
export function savedConnectionRegistration(
  connection: SavedConnection,
  modelId: string,
): ChatProviderRegistration | undefined {
  const kind = chatConnectionKind(connection.kind);
  if (!kind) return undefined;
  let endpoint: string;
  try {
    endpoint = chatEndpoint(connection.kind, connection.host);
  } catch {
    return undefined;
  }
  return {
    id: connection.id,
    label: connection.name,
    kind,
    endpoint,
    modelId,
    ...(connection.credentialRef
      ? { credentialRef: connection.credentialRef as SecretRef }
      : {}),
    ...(connection.customHeadersEnabled && connection.headerRefs.length
      ? { headerRefs: connection.headerRefs as SecretRef[] }
      : {}),
    cleartextAuthorized: false,
    allowCrossProviderRouting: false,
  };
}

type Row = {
  id: string;
  name: string;
  saved: number;
  kind: string | null;
  host: string | null;
  position: number | null;
  credential_ref: string | null;
  header_refs_json: string;
  custom_headers_enabled: number;
  chat_kind: string | null;
  endpoint: string | null;
  model_id: string | null;
  cleartext_authorized: number;
  cross_provider_routing: number;
  favorite: number;
  chat_offered: number;
  created_at: string;
  updated_at: string;
};

function headerRefs(row: Row): string[] {
  const refs = JSON.parse(row.header_refs_json) as unknown;
  if (!Array.isArray(refs) || refs.some((ref) => typeof ref !== "string"))
    throw new Error("Saved connection header references are malformed");
  return refs as string[];
}

function savedConnection(row: Row): SavedConnection {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind ?? "",
    host: row.host ?? "",
    credentialRef: row.credential_ref,
    headerRefs: headerRefs(row),
    customHeadersEnabled: row.custom_headers_enabled === 1,
    position: row.position ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function registration(row: Row): ChatProviderRegistration | undefined {
  if (!row.chat_kind || !row.model_id) return undefined;
  const refs = row.custom_headers_enabled === 1 ? headerRefs(row) : [];
  return {
    id: row.id,
    label: row.name,
    kind: row.chat_kind as ChatProviderKind,
    modelId: row.model_id,
    ...(row.endpoint ? { endpoint: row.endpoint } : {}),
    ...(row.credential_ref
      ? { credentialRef: row.credential_ref as SecretRef }
      : {}),
    ...(refs.length ? { headerRefs: refs as SecretRef[] } : {}),
    cleartextAuthorized: row.cleartext_authorized === 1,
    allowCrossProviderRouting: row.cross_provider_routing === 1,
    favorite: row.favorite === 1,
  };
}

const CLEAR_CHAT_HALF =
  "UPDATE connections SET chat_kind=NULL,endpoint=NULL,model_id=NULL,cleartext_authorized=0,cross_provider_routing=0,favorite=0 WHERE id=?";

export class SQLiteConnectionStore {
  constructor(
    private readonly db: SQLiteDatabasePort,
    private readonly createId: () => string = uuidv7,
  ) {}

  private row(id: string, db = this.db): Promise<Row | null> {
    return db.getFirstAsync<Row>("SELECT * FROM connections WHERE id=?", id);
  }

  // ---- Servers saved in Settings -----------------------------------------

  async servers(): Promise<SavedConnection[]> {
    const rows = await this.db.getAllAsync<Row>(
      "SELECT * FROM connections WHERE saved=1 ORDER BY position, created_at, id",
    );
    return rows.map(savedConnection);
  }

  async saveServer(input: SaveConnectionInput): Promise<SavedConnection> {
    const id = input.id ?? this.createId();
    EntityIdSchema.parse(id);
    const name = input.name.trim();
    const kind = input.kind.trim();
    if (!name || !kind)
      throw new Error("Connection name and provider are required");
    const host = normalizeConnectionHost(input.host);
    // Refuses a cloud provider over http or away from its fixed address.
    chatEndpoint(kind, host);
    let result: SavedConnection | null = null;
    await this.db.withTransactionAsync(async (transaction) => {
      const db = transaction ?? this.db;
      const existing = input.id ? await this.row(input.id, db) : null;
      const current = existing?.saved === 1 ? existing : null;
      const refs = [
        ...(input.headerRefs ?? (current ? headerRefs(current) : [])),
      ];
      const credentialRef =
        input.credentialRef === undefined
          ? (current?.credential_ref ?? null)
          : input.credentialRef;
      const enabled =
        input.customHeadersEnabled ?? current?.custom_headers_enabled === 1;
      if (credentialRef) validateSecretRef(credentialRef);
      refs.forEach(validateSecretRef);
      if (current && current.host !== host && (refs.length || credentialRef))
        throw new Error(
          "Remove saved credentials before changing the server host. Credentials are bound to their original host.",
        );
      const timestamp = new Date().toISOString();
      const maxRow = await db.getFirstAsync<{ max_position: number | null }>(
        "SELECT MAX(position) AS max_position FROM connections WHERE saved=1",
      );
      const position = current?.position ?? (maxRow?.max_position ?? -1) + 1;
      if (existing)
        await db.runAsync(
          "UPDATE connections SET name=?,saved=1,kind=?,host=?,position=?,credential_ref=?,header_refs_json=?,custom_headers_enabled=?,updated_at=? WHERE id=?",
          name,
          kind,
          host,
          position,
          credentialRef,
          JSON.stringify(refs),
          enabled ? 1 : 0,
          timestamp,
          id,
        );
      else
        await db.runAsync(
          "INSERT INTO connections (id,name,saved,kind,host,position,credential_ref,header_refs_json,custom_headers_enabled,created_at,updated_at) VALUES (?,?,1,?,?,?,?,?,?,?,?)",
          id,
          name,
          kind,
          host,
          position,
          credentialRef,
          JSON.stringify(refs),
          enabled ? 1 : 0,
          timestamp,
          timestamp,
        );
      await this.alignChatHalf(db, id, kind, host, current?.host ?? undefined);
      const saved = await this.row(id, db);
      if (!saved) throw new Error("Saved connection could not be read.");
      result = savedConnection(saved);
    });
    return result!;
  }

  /**
   * After a server is edited its chat half follows: a kind with a different
   * chat adapter (or none) unlinks it, a changed host withdraws the
   * unencrypted-HTTP grant, and the endpoint is recomputed.
   */
  private async alignChatHalf(
    db: SQLiteDatabasePort,
    id: string,
    kind: string,
    host: string,
    previousHost: string | undefined,
  ): Promise<void> {
    const row = await this.row(id, db);
    if (!row?.chat_kind) return;
    const chatKind = chatConnectionKind(kind);
    if (!chatKind || chatKind !== row.chat_kind) {
      await db.runAsync(
        "DELETE FROM connection_selections WHERE connection_id=?",
        id,
      );
      await db.runAsync(CLEAR_CHAT_HALF, id);
      await db.runAsync(
        "UPDATE model_manager_selections_local SET model_id=NULL WHERE connection_id=?",
        id,
      );
      return;
    }
    if (!row.model_id?.trim())
      throw new Error(
        "The linked chat model is malformed. Choose a model again in Models.",
      );
    await db.runAsync(
      "UPDATE connections SET endpoint=?,cleartext_authorized=? WHERE id=?",
      chatEndpoint(kind, host),
      host === previousHost && row.cleartext_authorized === 1 ? 1 : 0,
      id,
    );
  }

  async reorderServers(ids: readonly string[]): Promise<void> {
    const existing = (await this.servers()).map((item) => item.id);
    if (
      ids.length !== existing.length ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !existing.includes(id))
    )
      throw new Error(
        "Reorder must include every saved connection exactly once",
      );
    await this.db.withTransactionAsync(async (transaction) => {
      const scopedDb = transaction ?? this.db;
      // updated_at is left alone: it orders the chat picker, and moving a
      // server in Settings never changed that order.
      for (const [position, id] of ids.entries())
        await scopedDb.runAsync(
          "UPDATE connections SET position=? WHERE id=?",
          position,
          id,
        );
    });
  }

  async deleteServer(id: string): Promise<void> {
    await this.db.withTransactionAsync(async (transaction) => {
      const db = transaction ?? this.db;
      await db.runAsync(
        "DELETE FROM connection_selections WHERE connection_id=?",
        id,
      );
      await db.runAsync(
        "DELETE FROM model_manager_selections_local WHERE connection_id=?",
        id,
      );
      await db.runAsync("DELETE FROM connections WHERE id=?", id);
    });
  }

  async readActiveTarget(): Promise<string> {
    const row = await this.db.getFirstAsync<{ target: string }>(
      "SELECT target FROM connection_active_target_local WHERE singleton = 1",
    );
    return row?.target ?? "on-device";
  }

  async writeActiveTarget(target: string): Promise<void> {
    const trimmed = target.trim();
    if (!trimmed) throw new Error("Choose on-device or a saved server.");
    await this.db.runAsync(
      `INSERT INTO connection_active_target_local (singleton, target) VALUES (1, ?)
       ON CONFLICT(singleton) DO UPDATE SET target = excluded.target`,
      trimmed,
    );
  }

  /**
   * Gives each saved server that a chat adapter can answer its chat half,
   * once. A chat half the user later removes is not added again.
   * `modelFor` is the model already chosen for the server in Models, if any.
   */
  async offerChatToSavedServers(
    modelFor: (
      connectionId: string,
      db: SQLiteDatabasePort,
    ) => Promise<string | null>,
  ): Promise<void> {
    const pending = await this.db.getAllAsync<Row>(
      "SELECT * FROM connections WHERE saved=1 AND chat_offered=0 ORDER BY position, created_at, id",
    );
    for (const candidate of pending) {
      if (
        !savedConnectionRegistration(
          savedConnection(candidate),
          "model-discovery",
        )
      )
        continue;
      await this.db.withTransactionAsync(async (transaction) => {
        const db = transaction ?? this.db;
        const row = await this.row(candidate.id, db);
        if (!row || row.saved !== 1 || row.chat_offered === 1) return;
        if (!row.chat_kind) {
          const offered = savedConnectionRegistration(
            savedConnection(row),
            (await modelFor(row.id, db)) ?? "model-discovery",
          )!;
          await db.runAsync(
            "UPDATE connections SET chat_kind=?,endpoint=?,model_id=?,cleartext_authorized=0,cross_provider_routing=0,favorite=0,updated_at=? WHERE id=?",
            offered.kind,
            offered.endpoint ?? null,
            offered.modelId,
            new Date().toISOString(),
            row.id,
          );
        }
        await db.runAsync(
          "UPDATE connections SET chat_offered=1 WHERE id=?",
          row.id,
        );
      });
    }
  }

  // ---- What a chat can use ------------------------------------------------

  async saveRegistration(input: ChatProviderRegistration): Promise<void> {
    EntityIdSchema.parse(input.id);
    if (
      [input.credentialRef, ...(input.headerRefs ?? [])].some(
        (ref) =>
          ref &&
          !/^sec_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            ref,
          ),
      )
    )
      throw new TypeError("Use an opaque secure-store credential reference.");
    if (
      !input.id.trim() ||
      !input.label.trim() ||
      !input.modelId.trim() ||
      !CHAT_PROVIDER_KINDS.includes(input.kind)
    )
      throw new TypeError("A provider, label and exact model ID are required.");
    if (input.endpoint) checkedUrl(input.endpoint);
    const timestamp = new Date().toISOString();
    const chat = [
      input.kind,
      input.endpoint ?? null,
      input.modelId,
      input.cleartextAuthorized === true ? 1 : 0,
      input.allowCrossProviderRouting === true ? 1 : 0,
      input.favorite === true ? 1 : 0,
    ] as const;
    const refs = [...(input.headerRefs ?? [])];
    const existing = await this.row(input.id);
    if (!existing)
      // Only these fields are stored; a caller-supplied secret cannot enter SQLite.
      await this.db.runAsync(
        "INSERT INTO connections (id,name,saved,credential_ref,header_refs_json,custom_headers_enabled,chat_kind,endpoint,model_id,cleartext_authorized,cross_provider_routing,favorite,chat_offered,created_at,updated_at) VALUES (?,?,0,?,?,?,?,?,?,?,?,?,1,?,?) ON CONFLICT(id) DO NOTHING",
        input.id,
        input.label,
        input.credentialRef ?? null,
        JSON.stringify(refs),
        refs.length ? 1 : 0,
        ...chat,
        timestamp,
        timestamp,
      );
    else if (existing.saved === 1)
      // The name, address and credentials of a saved server belong to
      // Settings; a registration changes only what the chat adds.
      await this.db.runAsync(
        "UPDATE connections SET chat_kind=?,endpoint=?,model_id=?,cleartext_authorized=?,cross_provider_routing=?,favorite=?,chat_offered=1,updated_at=? WHERE id=?",
        ...chat,
        timestamp,
        input.id,
      );
    else
      await this.db.runAsync(
        "UPDATE connections SET name=?,credential_ref=?,header_refs_json=?,custom_headers_enabled=?,chat_kind=?,endpoint=?,model_id=?,cleartext_authorized=?,cross_provider_routing=?,favorite=?,chat_offered=1,updated_at=? WHERE id=?",
        input.label,
        input.credentialRef ?? null,
        JSON.stringify(refs),
        refs.length ? 1 : 0,
        ...chat,
        timestamp,
        input.id,
      );
  }

  async registrations(): Promise<ChatProviderRegistration[]> {
    const rows = await this.db.getAllAsync<Row>(
      "SELECT * FROM connections WHERE chat_kind IS NOT NULL ORDER BY favorite DESC, updated_at DESC",
    );
    return rows.flatMap((row) => registration(row) ?? []);
  }

  async registration(
    id: string,
  ): Promise<ChatProviderRegistration | undefined> {
    const row = await this.row(id);
    return row ? registration(row) : undefined;
  }

  async select(conversationId: string, connectionId: string): Promise<void> {
    if (!(await this.registration(connectionId)))
      throw new Error("Provider connection is unavailable.");
    await this.db.runAsync(
      "INSERT INTO connection_selections(conversation_id,connection_id) VALUES(?,?) ON CONFLICT(conversation_id) DO UPDATE SET connection_id=excluded.connection_id",
      conversationId,
      connectionId,
    );
  }

  async selected(conversationId: string) {
    const row = await this.db.getFirstAsync<{ connection_id: string }>(
      "SELECT connection_id FROM connection_selections WHERE conversation_id=?",
      conversationId,
    );
    return row ? this.registration(row.connection_id) : undefined;
  }

  async clearSelection(conversationId: string): Promise<void> {
    await this.db.runAsync(
      "DELETE FROM connection_selections WHERE conversation_id=?",
      conversationId,
    );
  }

  /**
   * Stops chats using a connection; conversation history survives. A saved
   * server stays in Settings without its chat half; anything else is deleted.
   */
  async removeRegistration(
    id: string,
    currentConversationId: string,
  ): Promise<void> {
    await this.db.withTransactionAsync(async (transaction) => {
      const db = transaction ?? this.db;
      const active = await db.getFirstAsync<{ connection_id: string }>(
        "SELECT connection_id FROM connection_selections WHERE conversation_id=?",
        currentConversationId,
      );
      if (active?.connection_id === id)
        throw new Error(
          "Choose another provider in this chat before removing this one.",
        );
      await db.runAsync(
        "DELETE FROM connection_selections WHERE connection_id=?",
        id,
      );
      const row = await this.row(id, db);
      if (row?.saved === 1) await db.runAsync(CLEAR_CHAT_HALF, id);
      else await db.runAsync("DELETE FROM connections WHERE id=?", id);
    });
  }
}

/** The Settings view of the store, under the name its screens already use. */
export class SQLiteConnectionRepository implements ConnectionRepository {
  private readonly store: SQLiteConnectionStore;
  constructor(db: SQLiteDatabasePort, createId: () => string = uuidv7) {
    this.store = new SQLiteConnectionStore(db, createId);
  }
  list = () => this.store.servers();
  save = (input: SaveConnectionInput) => this.store.saveServer(input);
  reorder = (ids: readonly string[]) => this.store.reorderServers(ids);
  delete = (id: string) => this.store.deleteServer(id);
  readActiveTarget = () => this.store.readActiveTarget();
  writeActiveTarget = (target: string) => this.store.writeActiveTarget(target);
}

/** The chat view of the store, under the name the chat code already uses. */
export class SQLiteChatProviderRegistry {
  private readonly store: SQLiteConnectionStore;
  constructor(db: SQLiteDatabasePort) {
    this.store = new SQLiteConnectionStore(db);
  }
  save = (input: ChatProviderRegistration) =>
    this.store.saveRegistration(input);
  list = () => this.store.registrations();
  get = (id: string) => this.store.registration(id);
  select = (conversationId: string, connectionId: string) =>
    this.store.select(conversationId, connectionId);
  selected = (conversationId: string) => this.store.selected(conversationId);
  clearSelection = (conversationId: string) =>
    this.store.clearSelection(conversationId);
  remove = (id: string, currentConversationId: string) =>
    this.store.removeRegistration(id, currentConversationId);
}
