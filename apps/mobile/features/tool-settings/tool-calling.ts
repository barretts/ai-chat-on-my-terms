import type { ProviderPort } from "@locallab/contracts/ports";
import type { RunEvent, RunRequest } from "@locallab/contracts/run-events";
import { reasoningStorage, type ReasoningMode } from "@locallab/parameters";
import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import {
  SearxngClient,
  normalizeSearxngBaseUrl,
} from "@locallab/tools-searxng";
import {
  ToolLoopEngine,
  ToolRegistry,
  type RegisteredTool,
  type ToolRunPolicy,
} from "@locallab/tools-engine";

/**
 * Copy the tools page renders. Reasoning is not in this list: it is the
 * parameter preset's reasoningMode, written with reasoningStorage.
 */
export const TOOL_CALLING_TITLE = "Tool calling";

export const TOOL_CALLING_TEXT = {
  enableTitle: "Enable Tool Calling & MCPs",
  enableBody: "Allow AI to search web and call MCPs.",
  builtin: "Built-in tools",
  webSearch: "Web Search",
  // This switch only decides whether the model may call the web_search tool
  // itself. The Search button in a chat is governed by the Web research mode.
  webSearchOff:
    "The model cannot run web searches on its own. The Search button in a chat follows the Web research setting.",
  webSearchOn:
    "With Web research set to Automatic, the model can run web searches on its own.",
  searxng: "SearXNG",
  searxngOff: "Add a SearXNG URL to enable",
  // Read by Shortcuts searches only; chat search uses the Web research provider.
  searxngOn:
    "Shortcuts searches use this SearXNG URL and no other. Chat search uses the provider chosen in Web research.",
  integrated: "Integrated MCPs",
  integratedEmpty: "No integrated MCPs configured.",
  addManual: "+ Add Manually",
  importJson: "Import mcp.json",
  ephemeral: "Ephemeral MCPs",
  ephemeralEmpty: "No ephemeral MCPs configured.",
  addHttp: "+ Add HTTP MCP Server",
  browse: "Browse Example MCP Servers",
  unlimited: "Unlimited Tool Calls",
  unlimitedBody: "No limit on MCP tool call iterations.",
  stop: "Stop",
  stopBody: "Stop ends the tool loop even when unlimited tool calls are on.",
  askLimit: "Enter a number of tool calls.",
  structured: "Structured Output",
  structuredBody: "Force JSON response format.",
  reasoning: "Reasoning Mode",
  reasoningOff: "No reasoning traces.",
  toolGuide: "Tool Calling Guide",
  searxngGuide: "SearXNG Setup Guide",
} as const;

export function toolCallingSections(): readonly {
  id: string;
  title: string;
  detail: string;
}[] {
  const text = TOOL_CALLING_TEXT;
  return [
    { id: "enable", title: text.enableTitle, detail: text.enableBody },
    { id: "web-search", title: text.webSearch, detail: text.webSearchOff },
    { id: "searxng", title: text.searxng, detail: text.searxngOff },
    { id: "integrated", title: text.integrated, detail: text.integratedEmpty },
    { id: "ephemeral", title: text.ephemeral, detail: text.ephemeralEmpty },
    { id: "limit", title: text.unlimited, detail: text.unlimitedBody },
    { id: "structured", title: text.structured, detail: text.structuredBody },
    { id: "reasoning", title: text.reasoning, detail: text.reasoningOff },
  ];
}

export function toolCallingDocument(which: "examples" | "tools" | "searxng"): {
  title: string;
  body: string;
  installs: false;
  marketplace: false;
} {
  if (which === "examples") {
    return {
      title: "Example MCP servers",
      installs: false,
      marketplace: false,
      body: "A local HTTP server can be named Notes with the URL http://127.0.0.1:3000/mcp. Type that name and URL into Add HTTP MCP Server yourself. This page does not add a server, and it is not a directory of servers.",
    };
  }
  if (which === "tools") {
    return {
      title: "Tool calling guide",
      installs: false,
      marketplace: false,
      body: "Tool calling lets a reply use search and MCP servers. Unlimited tool calls still end when Stop is used. Structured output asks the model for JSON.",
    };
  }
  return {
    title: "SearXNG setup",
    installs: false,
    marketplace: false,
    body: "Run your own SearXNG server, then paste its URL here and turn SearXNG on. A search goes to that URL and nowhere else.",
  };
}

export function searchPillCopy(input: {
  webSearch: boolean;
  searxng: boolean;
}): {
  label: "Search";
  sendsSearch: boolean;
  explanation?: string;
  text: string;
} {
  if (input.webSearch || input.searxng) {
    return { label: "Search", sendsSearch: true, text: "Search" };
  }
  const explanation =
    "Turn on web search or SearXNG before this turn can search.";
  return {
    label: "Search",
    sendsSearch: false,
    explanation,
    text: `Search — ${explanation}`,
  };
}

const TOOL_CALLING_SQL = `
CREATE TABLE IF NOT EXISTS tool_integrated_mcp (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('manual', 'import'))
);
CREATE TABLE IF NOT EXISTS tool_ephemeral_mcp (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  headers_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chat_parameter_presets (
  scope TEXT NOT NULL CHECK(scope IN ('global','model','persona','chat')),
  model_id TEXT NOT NULL DEFAULT '',
  persona_id TEXT NOT NULL DEFAULT '',
  conversation_id TEXT NOT NULL DEFAULT '',
  values_json TEXT NOT NULL CHECK(json_valid(values_json)),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(scope,model_id,persona_id,conversation_id)
);
`;

export function ensureToolCallingTables(db: SQLiteDatabasePort): Promise<void> {
  return db.execAsync(TOOL_CALLING_SQL).then(() => {});
}

const NAME_PATTERN = /^[\p{L}\p{N} ._'\-/]{1,80}$/u;

export interface IntegratedMcpServer {
  id: string;
  name: string;
  url: string;
  source: "manual" | "import";
}

export interface EphemeralHttpServer {
  id: string;
  name: string;
  url: string;
  headers: Record<string, string>;
}

function newId(): string {
  return globalThis.crypto.randomUUID();
}

export function validateServerName(name: string): string {
  const trimmed = name.trim();
  if (
    !NAME_PATTERN.test(trimmed) ||
    trimmed.includes("..") ||
    trimmed.includes("://")
  ) {
    throw new Error("Use a plain server name up to 80 characters.");
  }
  return trimmed;
}

export function validateHttpServerUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    throw new Error("Enter a complete http or https server address.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Server addresses must use http or https.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Put credentials in headers, not in the server address.");
  }
  return parsed.toString();
}

function parseHeaders(value: unknown): Record<string, string> {
  if (value === undefined) return {};
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Optional headers must be a name and value list.");
  }
  const headers: Record<string, string> = {};
  for (const [name, headerValue] of Object.entries(value)) {
    if (!/^[!#$%&'*+\-.^_`|~0-9A-Za-z]{1,64}$/.test(name)) {
      throw new Error("A header name is not valid.");
    }
    if (
      typeof headerValue !== "string" ||
      headerValue.length > 500 ||
      /[\r\n]/.test(headerValue)
    ) {
      throw new Error("A header value is not valid.");
    }
    headers[name] = headerValue;
  }
  return headers;
}

/** One optional field: blank, or lines of `Name: value`. */
export function parseOptionalHeaders(text: string): Record<string, string> {
  const trimmed = text.trim();
  if (!trimmed) return {};
  const headers: Record<string, string> = {};
  for (const line of trimmed.split(/\n/)) {
    const raw = line.trim();
    if (!raw) continue;
    const split = raw.indexOf(":");
    if (split <= 0)
      throw new Error("Write each optional header as Name: value.");
    const name = raw.slice(0, split).trim();
    const value = raw.slice(split + 1).trim();
    Object.assign(headers, parseHeaders({ [name]: value }));
  }
  return headers;
}

export async function listIntegratedServers(
  db: SQLiteDatabasePort,
): Promise<IntegratedMcpServer[]> {
  await ensureToolCallingTables(db);
  const rows = await db.getAllAsync<{
    id: string;
    name: string;
    url: string;
    source: "manual" | "import";
  }>("SELECT id, name, url, source FROM tool_integrated_mcp ORDER BY rowid");
  return rows;
}

export async function addIntegratedServer(
  db: SQLiteDatabasePort,
  input: { name: string; url: string },
): Promise<IntegratedMcpServer> {
  await ensureToolCallingTables(db);
  const row: IntegratedMcpServer = {
    id: newId(),
    name: validateServerName(input.name),
    url: validateHttpServerUrl(input.url),
    source: "manual",
  };
  await db.runAsync(
    "INSERT INTO tool_integrated_mcp (id, name, url, source) VALUES (?, ?, ?, ?)",
    row.id,
    row.name,
    row.url,
    row.source,
  );
  return row;
}

export function serversFromMcpJson(
  text: string,
): { name: string; url: string }[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("mcp.json is not valid JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("mcp.json must contain an mcpServers object.");
  }
  const servers = (parsed as { mcpServers?: unknown }).mcpServers;
  if (!servers || typeof servers !== "object" || Array.isArray(servers)) {
    throw new Error("mcp.json must contain an mcpServers object.");
  }
  const rows: { name: string; url: string }[] = [];
  for (const [key, value] of Object.entries(servers)) {
    let name: string;
    try {
      name = validateServerName(key);
    } catch {
      throw new Error(`mcp.json server "${key}" could not be added.`);
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error(`mcp.json server "${name}" could not be added.`);
    }
    const urlValue = (value as { url?: unknown }).url;
    let url = "";
    if (urlValue !== undefined && urlValue !== "") {
      if (typeof urlValue !== "string") {
        throw new Error(`mcp.json server "${name}" could not be added.`);
      }
      try {
        url = validateHttpServerUrl(urlValue);
      } catch {
        throw new Error(`mcp.json server "${name}" could not be added.`);
      }
    }
    rows.push({ name, url });
  }
  if (rows.length === 0) throw new Error("mcp.json did not name any servers.");
  return rows;
}

export async function importMcpJson(
  db: SQLiteDatabasePort,
  text: string,
): Promise<IntegratedMcpServer[]> {
  const incoming = serversFromMcpJson(text);
  const existing = await listIntegratedServers(db);
  const have = new Set(existing.map((row) => row.name));
  const added: IntegratedMcpServer[] = [];
  for (const row of incoming) {
    if (have.has(row.name)) continue;
    const saved: IntegratedMcpServer = {
      id: newId(),
      name: row.name,
      url: row.url,
      source: "import",
    };
    await db.runAsync(
      "INSERT INTO tool_integrated_mcp (id, name, url, source) VALUES (?, ?, ?, ?)",
      saved.id,
      saved.name,
      saved.url,
      saved.source,
    );
    have.add(saved.name);
    added.push(saved);
  }
  return added;
}

export async function removeIntegratedServer(
  db: SQLiteDatabasePort,
  id: string,
): Promise<void> {
  await ensureToolCallingTables(db);
  await db.runAsync("DELETE FROM tool_integrated_mcp WHERE id = ?", id);
}

export async function listEphemeralServers(
  db: SQLiteDatabasePort,
): Promise<EphemeralHttpServer[]> {
  await ensureToolCallingTables(db);
  const rows = await db.getAllAsync<{
    id: string;
    name: string;
    url: string;
    headers_json: string;
  }>(
    "SELECT id, name, url, headers_json FROM tool_ephemeral_mcp ORDER BY rowid",
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    url: row.url,
    headers: parseHeaders(JSON.parse(row.headers_json) as unknown),
  }));
}

export async function addEphemeralServer(
  db: SQLiteDatabasePort,
  input: { name: string; url: string; headers?: Record<string, string> },
): Promise<EphemeralHttpServer> {
  await ensureToolCallingTables(db);
  const row: EphemeralHttpServer = {
    id: newId(),
    name: validateServerName(input.name),
    url: validateHttpServerUrl(input.url),
    headers: parseHeaders(input.headers ?? {}),
  };
  await db.runAsync(
    "INSERT INTO tool_ephemeral_mcp (id, name, url, headers_json) VALUES (?, ?, ?, ?)",
    row.id,
    row.name,
    row.url,
    JSON.stringify(row.headers),
  );
  return row;
}

export async function removeEphemeralServer(
  db: SQLiteDatabasePort,
  id: string,
): Promise<void> {
  await ensureToolCallingTables(db);
  await db.runAsync("DELETE FROM tool_ephemeral_mcp WHERE id = ?", id);
}

export function resolveSearchTarget(input: {
  webSearch: boolean;
  searxngEnabled: boolean;
  searxngUrl: string;
}): { kind: "none" } | { kind: "searxng"; url: string } {
  if (!input.searxngEnabled || input.searxngUrl.trim() === "")
    return { kind: "none" };
  return { kind: "searxng", url: normalizeSearxngBaseUrl(input.searxngUrl) };
}

export async function runConfiguredSearch(input: {
  webSearch: boolean;
  searxngEnabled: boolean;
  searxngUrl: string;
  query: string;
  fetch: typeof fetch;
  signal?: AbortSignal;
}): Promise<{ target: string; hits: number }> {
  const target = resolveSearchTarget(input);
  if (target.kind === "none") {
    throw new Error(
      input.searxngEnabled
        ? "Add a SearXNG URL to enable."
        : "Web search is off, and no SearXNG server is configured.",
    );
  }
  const allowed = new URL(target.url).origin;
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (url, init) => {
    const href =
      typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
    if (new URL(href).origin !== allowed) {
      throw new Error(
        `Refusing ${new URL(href).origin}. Search uses ${allowed} only.`,
      );
    }
    calls.push(href);
    return input.fetch(url, init);
  };
  const outcome = await new SearxngClient(
    { baseUrl: target.url },
    { fetch: fetchImpl },
  ).search(input.query, input.signal ?? new AbortController().signal);
  if (
    calls.length === 0 ||
    calls.some((href) => new URL(href).origin !== allowed)
  ) {
    throw new Error("Search contacted another server.");
  }
  return { target: calls[0] ?? target.url, hits: outcome.results.length };
}

export function toolCallLimitChoice(input: {
  unlimited: boolean;
  raw: string;
}):
  | { unlimited: true; roundLimit: null }
  | { unlimited: false; roundLimit: number }
  | { unlimited: false; ask: string } {
  if (input.unlimited) return { unlimited: true, roundLimit: null };
  const trimmed = input.raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return { unlimited: false, ask: TOOL_CALLING_TEXT.askLimit };
  }
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < 1 || value > 50) {
    return { unlimited: false, ask: TOOL_CALLING_TEXT.askLimit };
  }
  return { unlimited: false, roundLimit: value };
}

export function structuredOutputRequest(enabled: boolean): {
  json: boolean;
  instruction: string;
} {
  if (!enabled) return { json: false, instruction: "" };
  return {
    json: true,
    instruction: "Reply with one JSON value and no other text.",
  };
}

export function structuredOutputFailure(
  reply: string,
): { ok: true; value: unknown } | { ok: false; failure: string } {
  try {
    return { ok: true, value: JSON.parse(reply.trim()) as unknown };
  } catch {
    return { ok: false, failure: "The reply was not JSON." };
  }
}

const GLOBAL_PRESET_SQL =
  "SELECT values_json FROM chat_parameter_presets WHERE scope='global' AND model_id='' AND persona_id='' AND conversation_id=''";

export async function readGlobalPreset(
  db: SQLiteDatabasePort,
): Promise<Record<string, unknown>> {
  await ensureToolCallingTables(db);
  const row = await db.getFirstAsync<{ values_json: string }>(
    GLOBAL_PRESET_SQL,
  );
  if (!row) return {};
  const parsed: unknown = JSON.parse(row.values_json);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  return parsed as Record<string, unknown>;
}

export async function writeGlobalPresetPatch(
  db: SQLiteDatabasePort,
  patch: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const existing = await readGlobalPreset(db);
  const next = { ...existing, ...patch };
  await db.runAsync(
    `INSERT INTO chat_parameter_presets(scope,model_id,persona_id,conversation_id,values_json,updated_at)
     VALUES('global','','','',?,?)
     ON CONFLICT(scope,model_id,persona_id,conversation_id) DO UPDATE SET
     values_json=excluded.values_json, updated_at=excluded.updated_at`,
    JSON.stringify(next),
    new Date().toISOString(),
  );
  return next;
}

export function reasoningModeFromPreset(
  values: Record<string, unknown>,
): ReasoningMode {
  const mode = values.reasoningMode;
  if (
    mode === "off" ||
    mode === "low" ||
    mode === "medium" ||
    mode === "high" ||
    mode === "on"
  ) {
    return mode;
  }
  return "off";
}

/** Writes the parameter preset. Does not create a tool-settings reasoning row. */
export function writeSharedReasoning(
  db: SQLiteDatabasePort,
  mode: ReasoningMode,
): Promise<Record<string, unknown>> {
  return writeGlobalPresetPatch(db, { ...reasoningStorage(mode) });
}

export function writeStructuredOutputFlag(
  db: SQLiteDatabasePort,
  enabled: boolean,
): Promise<Record<string, unknown>> {
  return writeGlobalPresetPatch(db, { json_mode: enabled });
}

const LOOP_IDS = {
  run: "0193f2a0-1234-7abc-8def-000000000001",
  conversation: "0193f2a0-1234-7abc-8def-000000000002",
  message: "0193f2a0-1234-7abc-8def-000000000003",
  connection: "0193f2a0-1234-7abc-8def-000000000004",
  server: "0193f2a0-1234-7abc-8def-000000000010",
} as const;

/**
 * Runs a tool loop with no round cap. Stop aborts `signal` and the loop ends
 * even though unlimited is on.
 */
export async function runStoppableToolLoop(input: {
  signal: AbortSignal;
  onToolStart: () => void;
}): Promise<{
  terminal: "canceled" | "completed" | "failed";
  toolStarts: number;
}> {
  let toolStarts = 0;
  const registry = new ToolRegistry();
  const tool: RegisteredTool = {
    name: "echo",
    serverId: LOOP_IDS.server,
    description: "Echo",
    enabled: true,
    parameters: { type: "object", additionalProperties: true },
    parseInput: (value) => value,
    execute: (_value, context) =>
      new Promise((resolve, reject) => {
        toolStarts += 1;
        const fail = () =>
          reject(context.signal.reason ?? new Error("aborted"));
        if (context.signal.aborted) {
          fail();
          return;
        }
        context.signal.addEventListener("abort", fail, { once: true });
        input.onToolStart();
      }),
  };
  registry.register(tool);
  const request: RunRequest = {
    runId: LOOP_IDS.run,
    conversationId: LOOP_IDS.conversation,
    messageId: LOOP_IDS.message,
    providerConnectionId: LOOP_IDS.connection,
    modelId: "fixture-model",
    context: [{ kind: "user", value: "Use the tool." }],
    parameters: {},
    permittedTools: ["echo"],
    attachmentRefs: [],
    reasoning: false,
    json: false,
  };
  const policy: ToolRunPolicy = {
    globalEnabled: true,
    capabilities: { tools: "yes" },
    roundLimit: null,
    deadlineMs: 15_000,
    maxToolCalls: 32,
  };
  const timestamp = "2026-09-26T12:00:00.000Z";
  const provider: Pick<ProviderPort, "startRun"> = {
    async *startRun(child) {
      const events: RunEvent[] = [
        { type: "RunStarted", runId: child.runId, sequence: 0, timestamp },
        {
          type: "ToolCall",
          runId: child.runId,
          sequence: 1,
          timestamp,
          invocationId: child.runId,
          name: "echo",
          input: {},
        },
        { type: "RunCompleted", runId: child.runId, sequence: 2, timestamp },
      ];
      for (const event of events) yield event;
    },
  };
  let terminal: "canceled" | "completed" | "failed" = "failed";
  for await (const event of new ToolLoopEngine({ registry }).startRun(
    request,
    provider,
    policy,
    input.signal,
  )) {
    if (event.type === "RunCanceled") terminal = "canceled";
    else if (event.type === "RunCompleted") terminal = "completed";
    else if (event.type === "RunFailed") terminal = "failed";
  }
  return { terminal, toolStarts };
}
