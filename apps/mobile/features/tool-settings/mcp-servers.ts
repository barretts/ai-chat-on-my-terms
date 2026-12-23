import type { RegisteredTool } from "@locallab/tools-engine";
import {
  McpHttpClient,
  McpTimeoutError,
  createMcpTools,
  mcpErrorResult,
  type McpDiscovery,
} from "@locallab/tools-mcp-http";
import type { SecretRef, SecretStore } from "@locallab/security-secrets";
import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import { SharingPermissionError } from "../../platform/network-sharing-core";
import { requestNetworkSharing } from "../../platform/network-sharing-state";
import { mcpProviderFetch } from "../../platform/provider-fetch";
import { TOOL_SETTINGS_CATALOG } from "./settings";

export interface McpServerRow {
  readonly id: string;
  readonly label: string;
  readonly url: string;
  /** SecretStore ref for the Authorization header, when the server needs one. */
  readonly authRef?: string;
  readonly enabled: boolean;
  /**
   * Discovered remote tools start disabled on purpose: discovering a server
   * never auto-enables anything, and the remote name stays the identity.
   */
  readonly toolEnabled: Record<string, boolean>;
}

export interface McpServerOutcome {
  readonly row: McpServerRow;
  readonly reachable: boolean;
  readonly discovered: readonly string[];
  readonly error?: string;
}

const MCP_SERVERS_SQL = `
CREATE TABLE IF NOT EXISTS mcp_servers (
  id TEXT PRIMARY KEY,
  settings TEXT NOT NULL
);
`;

const LABEL_PATTERN = /^[\p{L}\p{N} ._'\-()]{1,80}$/u;
const NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/;

function parseStoredRow(raw: string): McpServerRow {
  if (raw.length > 8192)
    throw new Error(
      "The saved MCP server entry is too large. Remove and re-add it.",
    );
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    throw new Error(
      "The saved MCP server entry is unreadable. Remove and re-add it.",
    );
  const value = parsed as Record<string, unknown>;
  if (
    typeof value.label !== "string" ||
    !LABEL_PATTERN.test(value.label) ||
    typeof value.url !== "string" ||
    typeof value.enabled !== "boolean" ||
    !value.toolEnabled ||
    typeof value.toolEnabled !== "object" ||
    Array.isArray(value.toolEnabled) ||
    Object.values(value.toolEnabled as Record<string, unknown>).some(
      (flag) => typeof flag !== "boolean",
    ) ||
    Object.keys(value.toolEnabled as Record<string, unknown>).some(
      (name) => !NAME_PATTERN.test(name),
    )
  )
    throw new Error(
      "The saved MCP server entry is unreadable. Remove and re-add it.",
    );
  const label = value.label;
  const url = validateMcpUrl(value.url);
  const row: McpServerRow = {
    id: "",
    label,
    url,
    enabled: value.enabled,
    toolEnabled: value.toolEnabled as Record<string, boolean>,
  };
  if (
    typeof value.authRef === "string" &&
    /^sec_[0-9a-f-]{36}$/i.test(value.authRef)
  )
    return { ...row, authRef: value.authRef };
  return row;
}

export function validateMcpUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Enter a complete http or https MCP server address.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:")
    throw new Error("MCP servers must use an http or https address.");
  if (parsed.username || parsed.password)
    throw new Error(
      "Put credentials in the key field, not in the server address.",
    );
  return parsed.toString();
}

export class SQLiteMcpServerStore {
  private ready: Promise<void> | undefined;
  constructor(private readonly db: SQLiteDatabasePort) {}
  private ensureSchema(): Promise<void> {
    this.ready ??= this.db.execAsync(MCP_SERVERS_SQL);
    return this.ready;
  }
  async load(): Promise<McpServerRow[]> {
    await this.ensureSchema();
    const rows = await this.db.getAllAsync<{ id: string; settings: string }>(
      "SELECT id, settings FROM mcp_servers ORDER BY rowid",
    );
    return rows.map((row) => ({ ...parseStoredRow(row.settings), id: row.id }));
  }
  async save(row: McpServerRow): Promise<void> {
    await this.ensureSchema();
    if (!/^[0-9a-f-]{36}$/i.test(row.id))
      throw new Error(
        "The MCP server id is invalid. Remove and re-add the server.",
      );
    const url = validateMcpUrl(row.url);
    if (!LABEL_PATTERN.test(row.label))
      throw new Error("Use a plain server name up to 80 characters.");
    if (
      Object.keys(row.toolEnabled).some((name) => !NAME_PATTERN.test(name)) ||
      Object.values(row.toolEnabled).some((flag) => typeof flag !== "boolean")
    )
      throw new Error(
        "A discovered tool name is invalid. Check the server again.",
      );
    if (row.authRef !== undefined && !/^sec_[0-9a-f-]{36}$/i.test(row.authRef))
      throw new Error("The saved credential reference is invalid.");
    const stored = {
      label: row.label,
      url,
      enabled: row.enabled,
      toolEnabled: row.toolEnabled,
      ...(row.authRef === undefined ? {} : { authRef: row.authRef }),
    };
    const serialized = JSON.stringify(stored);
    if (serialized.length > 8192)
      throw new Error("This MCP server entry is too large to save.");
    await this.db.runAsync(
      "INSERT INTO mcp_servers (id, settings) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET settings = excluded.settings",
      row.id,
      serialized,
    );
  }
  async remove(id: string): Promise<void> {
    await this.ensureSchema();
    await this.db.runAsync("DELETE FROM mcp_servers WHERE id = ?", id);
  }
}

/** Resolves the stored credential only for the configured origin. */
export async function resolveMcpHeaders(
  secrets: SecretStore,
  row: McpServerRow,
): Promise<Record<string, string>> {
  if (row.authRef === undefined) return {};
  const headers = await secrets.resolveHeaders(new URL(row.url).origin, [
    row.authRef as SecretRef,
  ]);
  return { ...headers };
}

export interface McpCollectResult {
  readonly tools: RegisteredTool[];
  readonly outcomes: McpServerOutcome[];
  /** Releases every still-live server client; safe to call more than once.
   * Returned tools stop working after finalize, so call it when the turn is
   * over. */
  finalize(): Promise<void>;
}

export function eligibleMcpServers(
  rows: readonly McpServerRow[],
): McpServerRow[] {
  return rows.filter(
    (row) =>
      row.enabled &&
      Object.keys(row.toolEnabled).some((name) => isEnabledMcpTool(row, name)),
  );
}

function isEnabledMcpTool(row: McpServerRow, name: string): boolean {
  return (
    row.toolEnabled[name] === true &&
    !Object.hasOwn(TOOL_SETTINGS_CATALOG, name)
  );
}

interface McpDiscoveryOptions {
  readonly authorize?: typeof requestNetworkSharing;
  readonly fetch?: typeof fetch;
}

async function waitForOperation<T>(
  work: Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  let cancel!: () => void;
  const canceled = new Promise<never>((_, reject) => {
    cancel = () => reject(signal.reason);
    signal.addEventListener("abort", cancel, { once: true });
    if (signal.aborted) cancel();
  });
  try {
    return await Promise.race([canceled, work]);
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

async function withDiscoveryDeadline<T>(
  signal: AbortSignal,
  milliseconds: number,
  discover: (discoverySignal: AbortSignal) => Promise<T>,
): Promise<T> {
  signal.throwIfAborted();
  const controller = new AbortController();
  const cancel = () => controller.abort(signal.reason);
  signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(
    () => controller.abort(new McpTimeoutError("MCP discovery timed out.")),
    milliseconds,
  );
  try {
    return await discover(controller.signal);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}

async function createMcpClient(
  row: McpServerRow,
  secrets: SecretStore,
  signal: AbortSignal,
  fetcher: typeof fetch,
): Promise<McpHttpClient> {
  const headers = await waitForOperation(
    resolveMcpHeaders(secrets, row),
    signal,
  );
  signal.throwIfAborted();
  return new McpHttpClient(
    {
      id: row.id,
      label: row.label,
      url: row.url,
      ...(Object.keys(headers).length ? { headers } : {}),
    },
    { fetch: fetcher },
  );
}

/** User-initiated checks can discover tools even on a disabled server. */
export async function checkMcpServer(
  row: McpServerRow,
  secrets: SecretStore,
  signal: AbortSignal,
  options: McpDiscoveryOptions = {},
): Promise<McpDiscovery> {
  await (options.authorize ?? requestNetworkSharing)(row.url, signal);
  let client: McpHttpClient | undefined;
  try {
    return await withDiscoveryDeadline(
      signal,
      10_000,
      async (discoverySignal) => {
        client = await createMcpClient(
          row,
          secrets,
          discoverySignal,
          options.fetch ?? mcpProviderFetch,
        );
        await waitForOperation(
          client.initialize(discoverySignal),
          discoverySignal,
        );
        return await waitForOperation(
          client.discoverTools(discoverySignal),
          discoverySignal,
        );
      },
    );
  } finally {
    await client?.dispose();
  }
}

function mcpToolServerId(id: string): string {
  // Older clients saved v4 IDs. Preserve the saved server key and adapt its
  // version nibble for the tool registry's UUIDv7-shaped identifier contract.
  const pattern =
    /^([0-9a-f]{8}-[0-9a-f]{4}-)[47]([0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
  if (!pattern.test(id))
    throw new Error("This MCP server's saved ID is invalid.");
  return id.replace(
    pattern,
    (_match, prefix: string, suffix: string) => `${prefix}7${suffix}`,
  );
}

/** Preflight one saved snapshot, then discover only tools on approved origins. */
export async function prepareMcpToolsForRun(
  rows: readonly McpServerRow[],
  secrets: SecretStore,
  signal: AbortSignal,
  options: McpDiscoveryOptions = {},
): Promise<McpCollectResult> {
  const decisions = new Map<string, boolean>();
  const approved: McpServerRow[] = [];
  for (const row of eligibleMcpServers(rows)) {
    signal.throwIfAborted();
    const origin = new URL(row.url).origin;
    if (!decisions.has(origin)) {
      try {
        await (options.authorize ?? requestNetworkSharing)(row.url, signal);
        decisions.set(origin, true);
      } catch (cause) {
        if (
          !(cause instanceof SharingPermissionError) ||
          cause.reason !== "declined"
        )
          throw cause;
        decisions.set(origin, false);
      }
    }
    if (decisions.get(origin)) approved.push(row);
  }
  signal.throwIfAborted();

  const toolsByName = new Map<string, RegisteredTool | null>();
  const outcomes: McpServerOutcome[] = [];
  const live: McpHttpClient[] = [];
  const finalize = async () => {
    await Promise.all(live.splice(0).map((client) => client.dispose()));
  };
  try {
    if (approved.length > 0)
      await withDiscoveryDeadline(signal, 15_000, async (discoverySignal) => {
        for (const row of approved) {
          if (discoverySignal.aborted) break;
          let client: McpHttpClient | undefined;
          try {
            const serverId = mcpToolServerId(row.id);
            client = await createMcpClient(
              row,
              secrets,
              discoverySignal,
              options.fetch ?? mcpProviderFetch,
            );
            live.push(client);
            const mapped = await waitForOperation(
              createMcpTools(client, { serverId, signal: discoverySignal }),
              discoverySignal,
            );
            for (const tool of mapped) {
              if (!isEnabledMcpTool(row, tool.name)) continue;
              // Conflicting names would make the turn fail or route a call
              // ambiguously. Keep neither definition in the tool registry.
              toolsByName.set(
                tool.name,
                toolsByName.has(tool.name) ? null : tool,
              );
            }
            outcomes.push({
              row,
              reachable: true,
              discovered: mapped.map((tool) => tool.name),
            });
          } catch (cause) {
            if (cause instanceof SharingPermissionError) throw cause;
            outcomes.push({
              row,
              reachable: false,
              discovered: [],
              error: mcpErrorResult(cause).error.message,
            });
            void client?.dispose();
          }
        }
      });
    signal.throwIfAborted();
  } catch (cause) {
    await finalize();
    throw cause;
  }
  return {
    tools: [...toolsByName.values()].filter((tool) => tool !== null),
    outcomes,
    finalize,
  };
}
