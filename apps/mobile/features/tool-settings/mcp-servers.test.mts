import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { expect, it, vi } from "vitest";
import type { SecureValuePort } from "@locallab/security-secrets";
import { HostScopedSecretStore } from "@locallab/security-secrets";
import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import { ToolRegistry } from "@locallab/tools/engine";
import {
  SessionSharingPermissions,
  SharingPermissionError,
  sharingFetch,
} from "../../platform/network-sharing-core";
import {
  SQLiteMcpServerStore,
  checkMcpServer,
  eligibleMcpServers,
  prepareMcpToolsForRun,
  resolveMcpHeaders,
  validateMcpUrl,
} from "./mcp-servers";
import type { McpServerRow } from "./mcp-servers";
import { withStoreTables } from "../../platform/migrated-test-database.mts";

function memorySqlite(): SQLiteDatabasePort {
  const database = withStoreTables(new DatabaseSync(":memory:"));
  return {
    execAsync: async (sql) => {
      database.exec(sql);
    },
    runAsync: async (sql, ...values) => {
      database.prepare(sql).run(...values);
    },
    getFirstAsync: async <T,>(
      sql: string,
      ...values: (string | number | null | Uint8Array)[]
    ) => (database.prepare(sql).get(...values) as T) ?? null,
    getAllAsync: async <T,>(
      sql: string,
      ...values: (string | number | null | Uint8Array)[]
    ) => database.prepare(sql).all(...values) as T[],
    withTransactionAsync: async (work) => {
      await work();
    },
  };
}

function memorySecrets(): SecureValuePort {
  const values = new Map<string, string>();
  return {
    get: async (key) => values.get(key) ?? null,
    set: async (key, value) => {
      values.set(key, value);
    },
    delete: async (key) => {
      values.delete(key);
    },
  };
}

const sampleId = "00000000-0000-4000-8000-000000000001";
const fixtureOptions = {
  authorize: async () => {},
  fetch: (...args: Parameters<typeof fetch>) => fetch(...args),
};

it("saves, reloads and removes MCP server rows", async () => {
  const store = new SQLiteMcpServerStore(memorySqlite());
  expect(await store.load()).toEqual([]);
  await store.save({
    id: sampleId,
    label: "Local tools",
    url: "http://127.0.0.1:39111/mcp",
    enabled: true,
    toolEnabled: { echo: true },
  });
  expect(await new SQLiteMcpServerStore(memorySqlite()).load()).toEqual([]);
  const rows = await store.load();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    id: sampleId,
    label: "Local tools",
    enabled: true,
    toolEnabled: { echo: true },
  });
  await store.remove(sampleId);
  expect(await store.load()).toEqual([]);
});

it("rejects malformed rows and addresses honestly", async () => {
  const store = new SQLiteMcpServerStore(memorySqlite());
  const base = {
    id: sampleId,
    label: "Server",
    enabled: false,
    toolEnabled: {},
  };
  await expect(store.save({ ...base, url: "not a url" })).rejects.toThrow(
    "Enter a complete http or https MCP server address.",
  );
  await expect(
    store.save({ ...base, url: "ftp://127.0.0.1/mcp" }),
  ).rejects.toThrow("http or https");
  await expect(
    store.save({ ...base, url: "http://user:pw@127.0.0.1/mcp" }),
  ).rejects.toThrow("key field, not in the server address");
  await expect(
    store.save({ ...base, url: "http://127.0.0.1/mcp", label: "bad\x00name" }),
  ).rejects.toThrow("plain server name");
  await expect(
    store.save({
      ...base,
      url: "http://127.0.0.1/mcp",
      toolEnabled: { "9bad name!": true },
    }),
  ).rejects.toThrow("tool name is invalid");
  expect(() => validateMcpUrl("https://host.example/mcp")).not.toThrow();
});

it("resolves the stored key only against the configured origin", async () => {
  const secrets = new HostScopedSecretStore(memorySecrets(), "mcp-test");
  const saved = await secrets.put(
    "http://127.0.0.1:39111",
    "authorization",
    "Bearer tok",
  );
  const row: McpServerRow = {
    id: sampleId,
    label: "Server",
    url: "http://127.0.0.1:39111/mcp",
    authRef: saved.ref,
    enabled: true,
    toolEnabled: {},
  };
  expect(await resolveMcpHeaders(secrets, row)).toEqual({
    authorization: "Bearer tok",
  });
  await expect(
    resolveMcpHeaders(secrets, {
      ...row,
      url: "http://127.0.0.1:39999/mcp",
    }),
  ).rejects.toThrow("different server");
  expect(
    await resolveMcpHeaders(secrets, { ...row, authRef: undefined }),
  ).toEqual({});
});

// A minimal JSON-RPC MCP fixture with an observable request log.
interface Fixture {
  origin: string;
  requests: string[];
  close(): Promise<void>;
}

async function startFixture(authHeader: string | null): Promise<Fixture> {
  const requests: string[] = [];
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      requests.push(req.url ?? "");
      if (authHeader !== null && req.headers.authorization !== authHeader) {
        res.writeHead(401, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "unauthorized" }));
        return;
      }
      const body: { jsonrpc?: string; id?: number; method?: string } =
        JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      const respond = (value: unknown) => {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({ jsonrpc: "2.0", id: body.id ?? 0, result: value }),
        );
      };
      if (body.method === "initialize")
        return respond({
          protocolVersion: "2025-03-26",
          capabilities: { tools: {} },
          serverInfo: { name: "fixture", version: "1.0.0" },
        });
      if (body.method === "notifications/initialized") {
        res.writeHead(202);
        return res.end();
      }
      if (body.method === "tools/list")
        return respond({
          tools: [
            {
              name: "echo",
              description: "Echoes text back.",
              inputSchema: {
                type: "object",
                properties: { text: { type: "string" } },
                required: ["text"],
              },
            },
          ],
        });
      if (body.method === "tools/call")
        return respond({
          content: [{ type: "text", text: "echoed" }],
          isError: false,
        });
      res.writeHead(404, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          id: body.id ?? 0,
          error: { code: -32601, message: "unknown method" },
        }),
      );
    });
  });
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("fixture did not bind");
  return {
    origin: `http://127.0.0.1:${address.port}`,
    requests,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((cause) => (cause ? reject(cause) : resolve())),
      ),
  };
}

it("makes zero calls for disabled servers and keeps discovery non-automatic", async () => {
  const fixture = await startFixture(null);
  try {
    const store = new SQLiteMcpServerStore(memorySqlite());
    await store.save({
      id: sampleId,
      label: "Fixture",
      url: `${fixture.origin}/mcp`,
      enabled: false,
      toolEnabled: {},
    });
    const secrets = new HostScopedSecretStore(memorySecrets(), "mcp-test");
    const result = await prepareMcpToolsForRun(
      await store.load(),
      secrets,
      new AbortController().signal,
      fixtureOptions,
    );
    expect(result.tools).toHaveLength(0);
    expect(result.outcomes).toEqual([]);
    expect(fixture.requests).toEqual([]);
    await store.save({
      id: sampleId,
      label: "Fixture",
      url: `${fixture.origin}/mcp`,
      enabled: true,
      toolEnabled: {},
    });
    const discovered = await prepareMcpToolsForRun(
      await store.load(),
      secrets,
      new AbortController().signal,
      fixtureOptions,
    );
    expect(discovered.tools).toHaveLength(0);
    expect(discovered.outcomes).toEqual([]);
    expect(fixture.requests).toEqual([]);
    await discovered.finalize();
    const [row] = await store.load();
    const manual = await checkMcpServer(
      { ...row!, enabled: false },
      secrets,
      new AbortController().signal,
      fixtureOptions,
    );
    expect(manual.tools.map((tool) => tool.name)).toEqual(["echo"]);
  } finally {
    await fixture.close();
  }
});

it("exposes only explicitly enabled tools and executes them", async () => {
  const fixture = await startFixture(null);
  try {
    const store = new SQLiteMcpServerStore(memorySqlite());
    await store.save({
      id: sampleId,
      label: "Fixture",
      url: `${fixture.origin}/mcp`,
      enabled: true,
      toolEnabled: { echo: true },
    });
    const secrets = new HostScopedSecretStore(memorySecrets(), "mcp-test");
    const result = await prepareMcpToolsForRun(
      await store.load(),
      secrets,
      new AbortController().signal,
      fixtureOptions,
    );
    expect(result.tools.map((tool) => tool.name)).toEqual(["echo"]);
    const tool = result.tools[0];
    if (!tool) throw new Error("missing echo tool");
    expect(tool.serverId).toBe("00000000-0000-7000-8000-000000000001");
    expect(() => new ToolRegistry().register(tool)).not.toThrow();
    expect(tool.parameters).toMatchObject({ type: "object" });
    expect(() => tool.parseInput({ nope: 1 })).toThrow();
    const outcome = await tool.execute(
      { text: "hi" },
      {
        invocationId: "i1",
        conversationId: "c1",
        runId: "r1",
        signal: new AbortController().signal,
      },
    );
    expect(outcome, JSON.stringify(outcome)).toMatchObject({ ok: true });
    if (outcome.ok) {
      const value = outcome.value as { text?: string };
      expect(value.text).toBe("echoed");
    }
    await result.finalize();
  } finally {
    await fixture.close();
  }
});

it("reports unreachable servers honestly without changing enablement", async () => {
  const store = new SQLiteMcpServerStore(memorySqlite());
  await store.save({
    id: sampleId,
    label: "Gone",
    url: "http://127.0.0.1:39112/mcp",
    enabled: true,
    toolEnabled: { echo: true },
  });
  const secrets = new HostScopedSecretStore(memorySecrets(), "mcp-test");
  const result = await prepareMcpToolsForRun(
    await store.load(),
    secrets,
    new AbortController().signal,
    fixtureOptions,
  );
  expect(result.tools).toHaveLength(0);
  expect(result.outcomes).toHaveLength(1);
  expect(result.outcomes[0]?.reachable).toBe(false);
  expect(result.outcomes[0]?.error).toBeTruthy();
  const rows = await store.load();
  expect(rows[0]?.enabled).toBe(true);
});

function serverRow(
  index: number,
  url: string,
  options: Partial<McpServerRow> = {},
): McpServerRow {
  return {
    id: `0193f2a0-1234-7abc-8def-${String(index).padStart(12, "0")}`,
    label: `Fixture ${index}`,
    url,
    enabled: true,
    toolEnabled: { echo: true },
    ...options,
  };
}

function mockMcpFetch(names: readonly string[] = ["echo"]) {
  return vi.fn<typeof fetch>(async (_input, init) => {
    if (init?.method === "DELETE") return new Response(null, { status: 204 });
    const { id, method } = JSON.parse(String(init?.body)) as {
      id: number;
      method: string;
    };
    if (method === "notifications/initialized")
      return new Response(null, { status: 202 });
    const result =
      method === "initialize"
        ? { protocolVersion: "2025-03-26" }
        : { tools: names.map((name) => ({ name })) };
    return Response.json(
      { jsonrpc: "2.0", id, result },
      { headers: { "mcp-session-id": "fixture-session" } },
    );
  });
}

it("asks once per origin and isolates declined servers and missing credentials", async () => {
  const declined = serverRow(1, "https://declined.example.invalid/mcp");
  const disabled = serverRow(2, "https://disabled.example.invalid/mcp", {
    enabled: false,
  });
  const empty = serverRow(3, "https://empty.example.invalid/mcp", {
    toolEnabled: { echo: false },
  });
  const staleCredential = serverRow(
    4,
    "https://allowed.example.invalid/stale",
    {
      authRef: `sec_${sampleId}`,
    },
  );
  const allowed = serverRow(5, "https://allowed.example.invalid/mcp", {
    toolEnabled: { echo: true, web_search: true },
  });
  const sibling = serverRow(6, "https://declined.example.invalid/sibling");
  const reserved = serverRow(7, "https://reserved.example.invalid/mcp", {
    toolEnabled: { web_search: true },
  });
  const secrets = new HostScopedSecretStore(memorySecrets(), "mcp-test");
  const authorize = vi.fn(async (url: string) => {
    if (url === declined.url) throw new SharingPermissionError("declined");
  });
  const fetcher = mockMcpFetch(["echo", "web_search"]);
  const rows = [
    declined,
    disabled,
    empty,
    staleCredential,
    allowed,
    sibling,
    reserved,
  ];
  expect(eligibleMcpServers(rows)).toEqual([
    declined,
    staleCredential,
    allowed,
    sibling,
  ]);

  const result = await prepareMcpToolsForRun(
    rows,
    secrets,
    new AbortController().signal,
    {
      authorize,
      fetch: fetcher,
    },
  );
  expect(authorize.mock.calls.map(([url]) => url)).toEqual([
    declined.url,
    staleCredential.url,
  ]);
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual(
    Array(3).fill(allowed.url),
  );
  expect(
    result.outcomes.map(({ row, reachable }) => [row.id, reachable]),
  ).toEqual([
    [staleCredential.id, false],
    [allowed.id, true],
  ]);
  expect(result.tools.map(({ name }) => name)).toEqual(["echo"]);
  const tool = result.tools[0];
  expect(tool?.serverId).toBe(allowed.id);
  expect(tool?.parameters).toEqual({ type: "object" });
  expect(() => new ToolRegistry().register(tool!)).not.toThrow();
  await result.finalize();
});

it("omits conflicting remote tool names without failing discovery", async () => {
  const rows = [
    serverRow(1, "https://tools.example.invalid/first"),
    serverRow(2, "https://tools.example.invalid/second"),
  ];
  const result = await prepareMcpToolsForRun(
    rows,
    new HostScopedSecretStore(memorySecrets(), "mcp-test"),
    new AbortController().signal,
    { authorize: async () => {}, fetch: mockMcpFetch() },
  );
  expect(result.outcomes.map(({ reachable }) => reachable)).toEqual([
    true,
    true,
  ]);
  expect(result.tools).toEqual([]);
  await result.finalize();
});

it("can cancel discovery setup while waiting for consent", async () => {
  const prompting = Promise.withResolvers<void>();
  const controller = new AbortController();
  const row = serverRow(1, "https://tools.example.invalid/mcp");
  const permissions = new SessionSharingPermissions(() => {
    prompting.resolve();
    return new Promise<boolean>(() => {});
  });
  const fetcher = mockMcpFetch();
  const pending = prepareMcpToolsForRun(
    [row],
    new HostScopedSecretStore(memorySecrets(), "mcp-test"),
    controller.signal,
    {
      authorize: (endpoint, signal) =>
        permissions.request(endpoint, "ai", signal),
      fetch: fetcher,
    },
  );
  const rejected = expect(pending).rejects.toMatchObject({ reason: "aborted" });
  await prompting.promise;
  controller.abort();
  await rejected;
  expect(fetcher).not.toHaveBeenCalled();
});

it("uses a single discovery deadline that starts after consent", async () => {
  vi.useFakeTimers();
  try {
    const started = Promise.withResolvers<void>();
    const consent = Promise.withResolvers<void>();
    const row = serverRow(1, "https://tools.example.invalid/mcp");
    const fetcher = vi.fn<typeof fetch>(async () => {
      started.resolve();
      return new Promise<Response>(() => {});
    });
    const pending = prepareMcpToolsForRun(
      [row],
      new HostScopedSecretStore(memorySecrets(), "mcp-test"),
      new AbortController().signal,
      { authorize: () => consent.promise, fetch: fetcher },
    );
    await vi.advanceTimersByTimeAsync(20_000);
    expect(fetcher).not.toHaveBeenCalled();
    consent.resolve();
    await started.promise;
    await vi.advanceTimersByTimeAsync(15_000);
    const result = await pending;
    expect(result.tools).toEqual([]);
    expect(result.outcomes[0]?.error).toBe("MCP discovery timed out.");
    await result.finalize();
  } finally {
    vi.useRealTimers();
  }
});

it("cancels an in-flight discovery and does not try the next server", async () => {
  const started = Promise.withResolvers<AbortSignal>();
  const controller = new AbortController();
  const fetcher = vi.fn<typeof fetch>(async (_input, init) => {
    started.resolve(init!.signal!);
    return new Promise<Response>(() => {});
  });
  const pending = prepareMcpToolsForRun(
    [
      serverRow(1, "https://tools.example.invalid/first"),
      serverRow(2, "https://tools.example.invalid/second"),
    ],
    new HostScopedSecretStore(memorySecrets(), "mcp-test"),
    controller.signal,
    { authorize: async () => {}, fetch: fetcher },
  );
  const canceled = expect(pending).rejects.toMatchObject({
    name: "AbortError",
  });
  const discoverySignal = await started.promise;
  controller.abort();
  await canceled;
  expect(discoverySignal.aborted).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it("finishes session cleanup without dispatching or prompting after a reset", async () => {
  const row = serverRow(1, "https://tools.example.invalid/mcp");
  const confirm = vi.fn(async () => true);
  const permissions = new SessionSharingPermissions(confirm);
  const fetcher = mockMcpFetch();
  const result = await prepareMcpToolsForRun(
    [row],
    new HostScopedSecretStore(memorySecrets(), "mcp-test"),
    new AbortController().signal,
    {
      authorize: (endpoint, signal) =>
        permissions.request(endpoint, "ai", signal),
      fetch: sharingFetch(fetcher, permissions, "ai", {
        prompt: false,
        allMethods: true,
      }),
    },
  );
  expect(result.tools).toHaveLength(1);
  permissions.reset();
  await Promise.all([result.finalize(), result.finalize()]);
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls.map(([, init]) => init?.method)).toEqual([
    "POST",
    "POST",
    "POST",
  ]);
});
