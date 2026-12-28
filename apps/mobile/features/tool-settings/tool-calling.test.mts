import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi } from "vitest";
import { reasoningStorage } from "@locallab/chat/parameters";
import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import {
  DEFAULT_TOOL_GLOBAL_SETTINGS,
  SQLiteToolSettingsStore,
} from "./settings";
import {
  TOOL_CALLING_TEXT,
  TOOL_CALLING_TITLE,
  addEphemeralServer,
  addIntegratedServer,
  importMcpJson,
  listEphemeralServers,
  listIntegratedServers,
  removeIntegratedServer,
  readGlobalPreset,
  reasoningModeFromPreset,
  removeEphemeralServer,
  runConfiguredSearch,
  runStoppableToolLoop,
  searchPillCopy,
  structuredOutputFailure,
  structuredOutputRequest,
  toolCallLimitChoice,
  toolCallingDocument,
  toolCallingSections,
  writeGlobalPresetPatch,
  writeSharedReasoning,
  writeStructuredOutputFlag,
} from "./tool-calling";
import { withStoreTables } from "../../platform/migrated-test-database.mts";

function sqlitePort(database: DatabaseSync): SQLiteDatabasePort {
  return {
    execAsync: async (sql) => {
      database.exec(sql);
    },
    runAsync: async (sql, ...values) => database.prepare(sql).run(...values),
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

describe("tool calling page", () => {
  it("names the sections and does not sell search, a board, or a directory", () => {
    expect(TOOL_CALLING_TITLE).toBe("Tool calling");
    expect(toolCallingSections().map((section) => section.title)).toEqual([
      "Enable Tool Calling & MCPs",
      "Web Search",
      "SearXNG",
      "Integrated MCPs",
      "Ephemeral MCPs",
      "Unlimited Tool Calls",
      "Structured Output",
      "Reasoning Mode",
    ]);
    expect(
      toolCallingSections().find((section) => section.id === "web-search")
        ?.detail,
    ).toBe(
      "The model cannot run web searches on its own. The Search button in a chat follows the Web research setting.",
    );
    // Neither state may claim to switch chat search off or to pick its provider.
    expect(TOOL_CALLING_TEXT.webSearchOff).not.toMatch(
      /disabled for all chats/i,
    );
    expect(TOOL_CALLING_TEXT.webSearchOn).toMatch(/Automatic/);
    expect(TOOL_CALLING_TEXT.searxngOn).toMatch(/^Shortcuts searches/);
    expect(
      toolCallingSections().find((section) => section.id === "searxng")?.detail,
    ).toBe("Add a SearXNG URL to enable");
    const copy = [
      TOOL_CALLING_TITLE,
      ...Object.values(TOOL_CALLING_TEXT),
      ...(["examples", "tools", "searxng"] as const).flatMap((id) => {
        const doc = toolCallingDocument(id);
        expect(doc.installs).toBe(false);
        expect(doc.marketplace).toBe(false);
        return [doc.title, doc.body];
      }),
    ].join("\n");
    expect(copy).not.toMatch(
      /\bPro\b|FREE|\$\d|feature request|\bvotes?\b|marketplace/i,
    );
    expect(toolCallingDocument("examples").body).toMatch(
      /does not add a server/,
    );
  });

  it("asks for a number when unlimited tool calls are turned off", () => {
    expect(toolCallLimitChoice({ unlimited: true, raw: "" })).toEqual({
      unlimited: true,
      roundLimit: null,
    });
    expect(toolCallLimitChoice({ unlimited: false, raw: "" })).toEqual({
      unlimited: false,
      ask: "Enter a number of tool calls.",
    });
    expect(toolCallLimitChoice({ unlimited: false, raw: "4" })).toEqual({
      unlimited: false,
      roundLimit: 4,
    });
  });

  it("keeps the Search pill from claiming a search while web search is off", () => {
    const off = searchPillCopy({ webSearch: false, searxng: false });
    expect(off.sendsSearch).toBe(false);
    expect(off.text).toMatch(/Turn on web search or SearXNG/);
    expect(off.text).not.toMatch(
      /will run|sends this message|find fresh|Pro search|premium/i,
    );
    expect(
      searchPillCopy({ webSearch: false, searxng: true }).sendsSearch,
    ).toBe(true);
  });
});

describe("SearXNG search", () => {
  it("uses the configured URL and no other server", async () => {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      calls.push(
        typeof url === "string" ? url : url instanceof URL ? url.href : url.url,
      );
      return new Response(
        JSON.stringify({
          results: [
            {
              title: "Owls",
              url: "https://example.com/owls",
              content: "local",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    const result = await runConfiguredSearch({
      webSearch: true,
      searxngEnabled: true,
      searxngUrl: "http://127.0.0.1:8080",
      query: "owls",
      fetch: fetchImpl,
    });
    expect(result.hits).toBe(1);
    expect(calls.length).toBeGreaterThan(0);
    expect(
      calls.every((url) => new URL(url).origin === "http://127.0.0.1:8080"),
    ).toBe(true);
    expect(calls.join(" ")).not.toMatch(/duckduckgo|brave|bing/i);

    const idle = vi.fn(fetchImpl);
    await expect(
      runConfiguredSearch({
        webSearch: true,
        searxngEnabled: false,
        searxngUrl: "",
        query: "owls",
        fetch: idle,
      }),
    ).rejects.toThrow(/no SearXNG server/);
    expect(idle).not.toHaveBeenCalled();
    await expect(
      runConfiguredSearch({
        webSearch: false,
        searxngEnabled: false,
        searxngUrl: "https://search.example",
        query: "owls",
        fetch: idle,
      }),
    ).rejects.toThrow(/Web search is off/);
    expect(idle).not.toHaveBeenCalled();
  });
});

describe("integrated and ephemeral MCP servers", () => {
  it("imports mcp.json and lets an ephemeral server come and go", async () => {
    const database = withStoreTables(new DatabaseSync(":memory:"));
    try {
      const port = sqlitePort(database);
      const store = new SQLiteToolSettingsStore(port);
      await store.load();
      const added = await importMcpJson(
        port,
        JSON.stringify({
          mcpServers: {
            playwright: { command: "npx", args: ["@playwright/mcp"] },
            notes: {
              url: "http://127.0.0.1:3000/mcp",
              headers: { Authorization: "Bearer secret" },
            },
          },
        }),
      );
      expect(added.map((row) => row.name).sort()).toEqual([
        "notes",
        "playwright",
      ]);
      expect(added.every((row) => row.source === "import")).toBe(true);
      expect(added.find((row) => row.name === "notes")?.url).toBe(
        "http://127.0.0.1:3000/mcp",
      );
      const manual = await addIntegratedServer(port, {
        name: "Desk",
        url: "http://127.0.0.1:4000/mcp",
      });
      const ephemeral = await addEphemeralServer(port, {
        name: "Scratch",
        url: "http://127.0.0.1:3999/mcp",
        headers: { Authorization: "Bearer scratch" },
      });
      expect(ephemeral.headers).toEqual({ Authorization: "Bearer scratch" });
      await removeEphemeralServer(port, ephemeral.id);
      expect(await listEphemeralServers(port)).toEqual([]);
      expect(
        (await listIntegratedServers(port)).map((row) => row.name).sort(),
      ).toEqual(["Desk", "notes", "playwright"]);
      expect(
        (await listIntegratedServers(port)).find((row) => row.id === manual.id)
          ?.source,
      ).toBe("manual");
      const imported = added.find((row) => row.name === "playwright");
      if (!imported) throw new Error("missing imported server");
      await removeIntegratedServer(port, imported.id);
      expect(await listEphemeralServers(port)).toEqual([]);
      expect(
        (await listIntegratedServers(port)).map((row) => row.name).sort(),
      ).toEqual(["Desk", "notes"]);
    } finally {
      database.close();
    }
  });
});

describe("shared reasoning and structured output", () => {
  it("writes reasoning into the parameter preset and fails a non-JSON reply", async () => {
    const database = withStoreTables(new DatabaseSync(":memory:"));
    try {
      const port = sqlitePort(database);
      const store = new SQLiteToolSettingsStore(port);
      await store.save(DEFAULT_TOOL_GLOBAL_SETTINGS);
      await writeGlobalPresetPatch(port, { temperature: 0.2 });
      const high = await writeSharedReasoning(port, "high");
      expect(high).toMatchObject({
        temperature: 0.2,
        ...reasoningStorage("high"),
      });
      expect(reasoningModeFromPreset(high)).toBe("high");
      const off = await writeSharedReasoning(port, "off");
      expect(off.temperature).toBe(0.2);
      expect(off).toMatchObject(reasoningStorage("off"));
      const withJson = await writeStructuredOutputFlag(port, true);
      expect(withJson.json_mode).toBe(true);
      expect(withJson.reasoningMode).toBe("off");
      expect(withJson.temperature).toBe(0.2);
      expect(reasoningModeFromPreset(await readGlobalPreset(port))).toBe("off");
      const saved = await port.getFirstAsync<{ settings: string }>(
        "SELECT settings FROM tool_settings WHERE singleton=1",
      );
      expect(saved?.settings ?? "").not.toMatch(/reasoningMode|json_mode/);
      const extra = await port.getAllAsync<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='tool_reasoning'",
      );
      expect(extra).toEqual([]);
      const request = structuredOutputRequest(true);
      expect(request.json).toBe(true);
      expect(request.instruction).toMatch(/JSON/);
      expect(structuredOutputRequest(false)).toEqual({
        json: false,
        instruction: "",
      });
      expect(structuredOutputFailure("Sure, here is the answer")).toEqual({
        ok: false,
        failure: "The reply was not JSON.",
      });
      expect(structuredOutputFailure('{"ok":true}')).toEqual({
        ok: true,
        value: { ok: true },
      });
    } finally {
      database.close();
    }
  });
});

describe("unlimited tool loop", () => {
  it("stops when Stop aborts the run, even with no round cap", async () => {
    const controller = new AbortController();
    const result = await runStoppableToolLoop({
      signal: controller.signal,
      onToolStart: () => controller.abort(),
    });
    expect(result.terminal).toBe("canceled");
    expect(result.toolStarts).toBe(1);
  });
});
