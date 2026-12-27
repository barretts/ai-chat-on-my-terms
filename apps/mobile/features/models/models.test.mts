import { describe, expect, it } from "vitest";
import { MemoryJobStore } from "@locallab/jobs/memory-store";
import { ModelLifecycleRegistry } from "@locallab/models-imports";
import {
  appleIntelligenceCard,
  modelSelectionLabel,
} from "@locallab/models-catalog";
import { applyModelSelection, modelStatus } from "./index";
import { LANGUAGE_CHOICES, presentModelsLanguage } from "./language";
import {
  chooseModelSelection,
  currentModelSelection,
  resetModelSelection,
} from "./model-selection";
import { cancelPastedLink, queuePastedLink } from "./paste-link";
import { DatabaseSync } from "node:sqlite";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage-sqlite-core";
import { SQLiteConnectionRepository } from "../connections";
import { SQLiteChatProviderRegistry } from "../../composition/chat/providers";
import { SQLiteModelSelectionRepository } from "./selection";
import { createConnectionModels } from "./connections";
import type { SecretStore } from "@locallab/security-secrets";
import { withStoreTables } from "../../platform/migrated-test-database.mts";

describe("model manager actions", () => {
  it("moves selection and retains downloaded/loaded server states", () => {
    const registry = new ModelLifecycleRegistry();
    applyModelSelection(registry, "old-model", {
      id: "old-model",
      installed: true,
      loaded: true,
      selected: true,
    });
    applyModelSelection(registry, "new-model", {
      id: "new-model",
      installed: true,
      loaded: false,
      selected: false,
    });
    expect(registry.get("old-model")?.selected).toBe(false);
    expect(registry.get("new-model")).toMatchObject({
      selected: true,
      downloaded: true,
      loaded: false,
    });
  });
  it("renders catalog and remote lifecycle states", () => {
    expect(modelStatus({})).toEqual(["Catalog"]);
    expect(modelStatus({ imported: true })).toEqual(["Imported"]);
    expect(
      modelStatus({ installed: true, loaded: true, selected: true }),
    ).toEqual(["Downloaded", "Loaded", "Selected"]);
  });
});

function sqlitePort(database: DatabaseSync): SQLiteDatabasePort {
  const port: SQLiteDatabasePort = {
    execAsync: async (sql) => {
      database.exec(sql);
    },
    runAsync: async (sql, ...params: SqliteBindValue[]) =>
      database.prepare(sql).run(...params),
    getAllAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
      database.prepare(sql).all(...params) as T[],
    getFirstAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
      (database.prepare(sql).get(...params) as T | undefined) ?? null,
    withTransactionAsync: async (work) => {
      database.exec("BEGIN IMMEDIATE");
      try {
        await work(port);
        database.exec("COMMIT");
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return port;
}

describe("durable exact server/model binding", () => {
  it("updates linked chat settings, rejects moving credentials, invalidates changed kinds and deletes selections atomically", async () => {
    const database = withStoreTables(new DatabaseSync(":memory:"));
    database.exec(
      "PRAGMA foreign_keys=ON; CREATE TABLE conversations(id TEXT PRIMARY KEY); INSERT INTO conversations VALUES('chat')",
    );
    try {
      const db = sqlitePort(database);
      const connections = new SQLiteConnectionRepository(
        db,
        () => "00000000-0000-7000-8000-000000000071",
      );
      const registry = new SQLiteChatProviderRegistry(db);
      const selection = new SQLiteModelSelectionRepository(db);
      await registry.initialize();
      await selection.initialize();
      const ref = "sec_00000000-0000-4000-8000-000000000001" as never;
      const saved = await connections.save({
        name: "Original",
        kind: "llama.cpp",
        host: "https://old.test",
        headerRefs: [ref],
        customHeadersEnabled: true,
      });
      await registry.save({
        id: saved.id,
        label: saved.name,
        kind: "compatible",
        endpoint: saved.host,
        modelId: "Exact/Case:tag",
        headerRefs: [ref],
      });
      await registry.select("chat", saved.id);
      await selection.chooseConnection(saved.id);
      await selection.selectModel(saved.id, "Exact/Case:tag");
      await expect(
        connections.save({
          id: saved.id,
          name: "Forbidden",
          kind: "llama.cpp",
          host: "https://new.test",
        }),
      ).rejects.toThrow("Credentials are bound");
      expect((await registry.selected("chat"))?.endpoint).toBe(
        "https://old.test",
      );
      await connections.save({
        id: saved.id,
        name: "Renamed",
        kind: "compatible",
        host: "https://old.test",
        headerRefs: [],
        customHeadersEnabled: false,
      });
      expect(await registry.selected("chat")).toMatchObject({
        label: "Renamed",
        modelId: "Exact/Case:tag",
      });
      expect((await registry.selected("chat"))?.headerRefs).toBeUndefined();
      await connections.save({
        id: saved.id,
        name: "Renamed",
        kind: "compatible",
        host: "https://new.test",
      });
      expect((await registry.selected("chat"))?.endpoint).toBe(
        "https://new.test",
      );
      expect((await selection.active())?.modelId).toBe("Exact/Case:tag");
      await connections.save({
        id: saved.id,
        name: "Ollama",
        kind: "ollama",
        host: "https://new.test",
      });
      expect(await registry.selected("chat")).toBeUndefined();
      expect(await registry.get(saved.id)).toBeUndefined();
      expect((await selection.active())?.modelId).toBeNull();
      await registry.save({
        id: saved.id,
        label: "Ollama",
        kind: "ollama",
        endpoint: "https://new.test",
        modelId: "new:tag",
      });
      await registry.select("chat", saved.id);
      await selection.selectModel(saved.id, "new:tag");
      await connections.delete(saved.id);
      expect(await registry.selected("chat")).toBeUndefined();
      expect(await registry.get(saved.id)).toBeUndefined();
      expect(await selection.active()).toBeNull();
      expect(await connections.list()).toEqual([]);
    } finally {
      database.close();
    }
  });

  it("rolls back both connection and linked registration when a registry update fails", async () => {
    const database = withStoreTables(new DatabaseSync(":memory:"));
    try {
      const db = sqlitePort(database);
      const connections = new SQLiteConnectionRepository(
        db,
        () => "00000000-0000-7000-8000-000000000072",
      );
      const registry = new SQLiteChatProviderRegistry(db);
      await registry.initialize();
      const saved = await connections.save({
        name: "Original",
        kind: "llama.cpp",
        host: "https://old.test",
      });
      await registry.save({
        id: saved.id,
        label: "Original",
        kind: "compatible",
        endpoint: saved.host,
        modelId: "exact",
      });
      database.exec(
        "CREATE TRIGGER reject_linked_update BEFORE UPDATE ON chat_provider_connections BEGIN SELECT RAISE(ABORT,'fixture registry refusal'); END",
      );
      await expect(
        connections.save({
          id: saved.id,
          name: "Blocked edit",
          kind: "llama.cpp",
          host: "https://new.test",
        }),
      ).rejects.toThrow("fixture registry refusal");
      expect((await connections.list())[0]).toMatchObject({
        name: "Original",
        host: "https://old.test",
      });
      expect(await registry.get(saved.id)).toMatchObject({
        label: "Original",
        endpoint: "https://old.test",
        modelId: "exact",
      });
    } finally {
      database.close();
    }
  });

  it("lists exact compatible IDs without inferring installed or loaded state and rejects mismatched connections", async () => {
    const requests: string[] = [];
    const secrets: SecretStore = {
      put: async () => {
        throw new Error("unused");
      },
      remove: async () => {},
      resolveHeaders: async () => ({}),
    };
    const port = createConnectionModels(
      {
        id: "server",
        name: "Server",
        kind: "llama.cpp",
        host: "https://server.test",
        credentialRef: null,
        headerRefs: [],
        customHeadersEnabled: false,
        position: 0,
        createdAt: "now",
        updatedAt: "now",
      },
      secrets,
      async (input) => {
        requests.push(String(input));
        return new Response(
          JSON.stringify({ data: [{ id: "Exact/Case:tag" }] }),
          { headers: { "content-type": "application/json" } },
        );
      },
    );
    expect(await port.inventory("server", "Exact/Case:tag")).toEqual([
      { id: "Exact/Case:tag", available: true, selected: true },
    ]);
    expect(port.pull).toBeUndefined();
    expect(port.delete).toBeUndefined();
    await expect(port.inventory("wrong-server")).rejects.toThrow(
      "does not match",
    );
    expect(requests).toEqual(["https://server.test/v1/models"]);
  });
});

describe("catalog language and pasted downloads", () => {
  it("pastes a fixture Hugging Face URL and cancels the download", async () => {
    const jobs = new MemoryJobStore();
    const fixture =
      "https://huggingface.co/fixture-owner/fixture-model/resolve/main/fixture.gguf";
    const queued = await queuePastedLink(fixture, jobs, {
      now: "2026-01-01T00:00:00.000Z",
      id: "018f0b1a-7b3c-7abc-8def-123456789abd",
      revision: {
        wallMs: 1_750_000_000_000,
        counter: 0,
        deviceId: "018f0b1a-7b3c-7abc-8def-123456789abc",
      },
      idempotencyKey: "paste-fixture",
    });
    expect(queued.descriptor.file).toBe("fixture.gguf");
    expect(queued.descriptor.credentialRef).toBeUndefined();
    expect(JSON.stringify(queued.descriptor)).not.toMatch(/token|api[_-]?key/i);
    const canceled = await cancelPastedLink(
      jobs,
      queued.jobId,
      "2026-01-01T00:00:01.000Z",
    );
    expect(canceled.state).toBe("canceled");
    expect((await jobs.get(queued.jobId))?.state).toBe("canceled");
  });

  it("switches a chrome string to Deutsch and leaves the persona prompt unchanged", () => {
    const prompt =
      "You are a careful librarian. Speak only about the books in front of you.";
    expect(LANGUAGE_CHOICES.map((choice) => choice.label)).toEqual([
      "System Default",
      "English",
      "Español",
      "Deutsch",
      "Français",
      "Русский",
      "中文",
    ]);
    const deutsch = presentModelsLanguage({
      choice: "de",
      systemLocale: "en-US",
      personaPrompt: prompt,
    });
    expect(deutsch.chrome.title).toBe("Modelle");
    expect(deutsch.personaPrompt).toBe(prompt);
    const followed = presentModelsLanguage({
      choice: "system",
      systemLocale: "de-DE",
      personaPrompt: prompt,
    });
    expect(followed.locale).toBe("de");
    expect(followed.chrome.title).toBe("Modelle");
    expect(followed.personaPrompt).toBe(prompt);
    expect(
      presentModelsLanguage({
        choice: "system",
        systemLocale: "en-US",
        personaPrompt: prompt,
      }).chrome.title,
    ).toBe("Models");
    resetModelSelection();
    expect(appleIntelligenceCard(false)).toBeNull();
    expect(
      chooseModelSelection(
        modelSelectionLabel(appleIntelligenceCard(true), ""),
      ),
    ).toBe("Apple Intelligence");
    expect(currentModelSelection()).toBe("Apple Intelligence");
    resetModelSelection();
  });
});
