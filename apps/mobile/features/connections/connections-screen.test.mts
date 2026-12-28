import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { CLOUD_COMPATIBLE_PRESETS } from "@locallab/providers/cloud-compatible";
import { COMPATIBLE_LOCAL_PRESETS } from "@locallab/providers/compatible-local";
import { GEMINI_ORIGIN } from "@locallab/providers/gemini";
import { MISTRAL_ORIGIN } from "@locallab/providers/mistral";
import { DEFAULT_RESPONSES_ENDPOINT } from "@locallab/providers/openai-first-run";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage/sqlite-core";
import {
  CLOUD_CONNECTION_KINDS,
  SQLiteConnectionRepository,
  chatConnectionKind,
  chatEndpoint,
  cloudConnectionKind,
  modelConnectionKind,
} from "./index";
import {
  IDLE_TTL_VALUE,
  defaultAdvancedKnobs,
  embeddingModelChoices,
  idleTtlChoices,
  openIdleTtlMenu,
  openRemoteAccess,
  pairingStateLabel,
  setArenaSharing,
  setEmbeddingModel,
  setSemanticSearch,
  shareArenaSpeedResults,
} from "./remote-knobs";
import {
  NO_DEVICE_LINK,
  ON_DEVICE_TARGET,
  addServerSheet,
  applyServerTests,
  canAnswerChats,
  deleteServerConfirmation,
  draftForSheetRow,
  hostEditedByPencil,
  newMessageStatus,
  newMessageTargetLabel,
  savedServerNextStep,
  sendBlockedReason,
  serverForNewMessage,
} from "./servers";
import {
  ADVANCED_DEFAULT,
  PRODUCT_DESCRIPTION,
  PRODUCT_NAME,
  PRODUCT_VERSION,
  closedLinkMessage,
  settingsPageTitle,
  settingsRows,
  settingsSectionHeaders,
  type SettingsModelInput,
} from "./settings-root";
import { withStoreTables } from "../../platform/migrated-test-database.mts";

const ROOT_IDS = [
  "guest",
  "server-header",
  "server-status",
  "test-servers",
  "on-device",
  "more-servers",
  "add-server",
  "remote-header",
  "remote-access",
  "models-header",
  "model-selection",
  "model-parameters",
  "personas",
  "appearance",
  "image-generation",
  "voice",
  "transcription",
  "platform-header",
  "siri",
  "language",
  "data-header",
  "analytics",
  "about-you",
  "memories",
  "app-lock",
  "storage",
  "export-chats",
  "import-chats",
  "legal-header",
  "documentation",
  "privacy",
  "terms",
  "changelog",
  "rate",
  "support-header",
  "support",
  "footer-name",
  "footer-version",
  "footer-description",
] as const;

const ADVANCED_IDS = [
  "advanced-header",
  "arena-share",
  "live-activity",
  "idle-ttl",
  "tool-calling",
] as const;

function baseInput(
  advanced: boolean,
  knobs = defaultAdvancedKnobs(),
): SettingsModelInput {
  return {
    advanced,
    status: "Ready",
    connections: [],
    checkedTarget: ON_DEVICE_TARGET,
    knobs,
  };
}

function texts(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(texts);
  if (value && typeof value === "object")
    return Object.values(value).flatMap(texts);
  return [];
}

function sqlitePort(db: DatabaseSync): SQLiteDatabasePort {
  return {
    execAsync: async (sql) => {
      db.exec(sql);
    },
    runAsync: async (sql, ...params: SqliteBindValue[]) =>
      db.prepare(sql).run(...params),
    getFirstAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
      (db.prepare(sql).get(...params) as T | undefined) ?? null,
    getAllAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
      db.prepare(sql).all(...params) as T[],
    withTransactionAsync: async (work) => {
      db.exec("BEGIN IMMEDIATE");
      try {
        await work();
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

function id(n: number): string {
  return `0197f000-0000-7000-8000-${n.toString(16).padStart(12, "0")}`;
}

describe("settings root", () => {
  it("snapshots section order with Advanced off and on, and shows no price", () => {
    expect(ADVANCED_DEFAULT).toBe(false);
    expect(settingsSectionHeaders(false)).toEqual([
      "SERVER",
      "REMOTE ACCESS",
      "MODELS",
      "PLATFORM",
      "DATA",
      "LEGAL",
      "SUPPORT",
    ]);
    expect(settingsSectionHeaders(true)).toEqual([
      "SERVER",
      "REMOTE ACCESS",
      "MODELS",
      "PLATFORM",
      "DATA",
      "ADVANCED FEATURES",
      "LEGAL",
      "SUPPORT",
    ]);
    const off = settingsRows(baseInput(false)).map((row) => row.id);
    const on = settingsRows(baseInput(true)).map((row) => row.id);
    expect(off).toEqual([...ROOT_IDS]);
    const legal = ROOT_IDS.indexOf("legal-header");
    expect(on).toEqual([
      ...ROOT_IDS.slice(0, legal),
      ...ADVANCED_IDS,
      ...ROOT_IDS.slice(legal),
    ]);
    const dumped = [
      ...texts(settingsRows(baseInput(false))),
      ...texts(settingsRows(baseInput(true))),
    ].join("\n");
    expect(dumped).not.toMatch(
      /\$|FREE|Get Pro|paywall|fllama|lmmini:\/\/|LM Mini/,
    );
    expect(dumped).not.toMatch(
      /Sign in with Apple|Sign in with Google|Continue with Email/,
    );
    expect(off).not.toEqual(expect.arrayContaining([...ADVANCED_IDS]));
    const image = settingsRows(baseInput(false)).find(
      (row) => row.id === "image-generation",
    );
    expect(image?.value).toBe("Disabled");
    const language = settingsRows(baseInput(false)).find(
      (row) => row.id === "language",
    );
    expect(language?.value).toBe("System Default");
    expect(
      settingsRows(baseInput(false)).find((row) => row.id === "siri")?.subtitle,
    ).toContain("locallab://");
    const support = settingsRows(baseInput(false)).find(
      (row) => row.id === "support",
    );
    expect(support?.href).toBe("mailto:barrett@sosuke.com");
    expect(support?.subtitle?.toLowerCase()).not.toContain("vote");
    expect(closedLinkMessage("terms")).not.toMatch(/https?:/);
    expect(closedLinkMessage("rate")).not.toMatch(/apps\.apple\.com|itms-apps/);
    const footer = settingsRows(baseInput(false)).filter(
      (row) => row.section === "footer",
    );
    expect(footer.map((row) => row.title)).toEqual([
      PRODUCT_NAME,
      PRODUCT_VERSION,
      PRODUCT_DESCRIPTION,
    ]);
    expect(
      settingsRows(baseInput(false)).find((row) => row.id === "app-lock")
        ?.subtitle,
    ).not.toMatch(/Pro|paywall|\$/);
  });
});

describe("servers", () => {
  it("uses the checked host for a new message and keeps the check when a test fails", async () => {
    const directory = await mkdtemp(join(tmpdir(), "locallab-server-check-"));
    const path = join(directory, "connections.sqlite");
    const home = id(1);
    const office = id(2);
    const db = withStoreTables(new DatabaseSync(path));
    try {
      const repo = new SQLiteConnectionRepository(sqlitePort(db));
      await repo.save({
        id: home,
        name: "Home",
        kind: "lm-studio",
        host: "http://192.0.2.10:1234",
      });
      await repo.save({
        id: office,
        name: "Office",
        kind: "ollama",
        host: "http://192.0.2.11:11434",
      });
      await repo.writeActiveTarget(home);
      const saved = await repo.list();
      const checked = await repo.readActiveTarget();
      expect(serverForNewMessage(saved, checked)).toEqual({
        route: "server",
        id: home,
      });
      expect(newMessageTargetLabel(saved, checked)).toBe(
        "New messages use Home.",
      );
      expect(serverForNewMessage(saved, office)).toEqual({
        route: "server",
        id: office,
      });
      const failed = applyServerTests({
        checkedTarget: checked,
        results: [{ id: home, ok: false }],
      });
      expect(failed).toEqual({
        checkedTarget: home,
        status: "Action Required",
      });
      expect(await repo.readActiveTarget()).toBe(home);
      expect(hostEditedByPencil(saved, home)).toBe("http://192.0.2.10:1234");
      expect(hostEditedByPencil(saved, home)).not.toBe(
        hostEditedByPencil(saved, office),
      );
      db.close();
      const reopenedDb = withStoreTables(new DatabaseSync(path));
      try {
        const reopened = new SQLiteConnectionRepository(sqlitePort(reopenedDb));
        expect(await reopened.readActiveTarget()).toBe(home);
      } finally {
        reopenedDb.close();
      }
    } finally {
      try {
        db.close();
      } catch {
        // The success path already closed this handle before reopening the file.
      }
      await rm(directory, { recursive: true, force: true });
    }
  });
});

describe("next step after saving a server", () => {
  const readiness = { withoutServer: "none", serverModels: {} } as const;
  const local = {
    id: id(1),
    name: "Home",
    kind: "lm-studio",
    key: "none",
  } as const;
  const cloud = {
    id: id(2),
    name: "OpenRouter",
    kind: "openrouter",
    key: "saved",
  } as const;

  it("offers the model choice for a server that has none", () => {
    expect(savedServerNextStep({ connection: local, readiness })).toEqual({
      sentence: "One step left: choose a model for Home.",
      action: "Choose a model",
    });
    expect(savedServerNextStep({ connection: cloud, readiness })?.action).toBe(
      "Choose a model",
    );
  });

  it("offers nothing once a model is chosen, or when it cannot be known", () => {
    expect(
      savedServerNextStep({
        connection: local,
        readiness: { ...readiness, serverModels: { [local.id]: "qwen" } },
      }),
    ).toBeNull();
    expect(
      savedServerNextStep({ connection: local, readiness: undefined }),
    ).toBeNull();
  });

  it("leaves a cloud provider without a readable key to the key message", () => {
    for (const key of ["none", "unreadable"] as const)
      expect(
        savedServerNextStep({ connection: { ...cloud, key }, readiness }),
      ).toBeNull();
  });
});

describe("why the composer cannot send", () => {
  const home = { id: id(1), name: "Home", kind: "lm-studio" };
  const none = { withoutServer: "none", serverModels: {} } as const;

  it("uses the Settings status wording, pointed at Settings", () => {
    expect(
      sendBlockedReason({
        connections: [],
        checkedTarget: ON_DEVICE_TARGET,
        readiness: none,
      }),
    ).toBe(
      "Nothing can answer yet. Download a model in Model Selection, or add a server.",
    );
    expect(
      sendBlockedReason({
        connections: [home],
        checkedTarget: ON_DEVICE_TARGET,
        readiness: none,
      }),
    ).toBe(
      "Nothing can answer yet. Download a model in Model Selection, or check a server in Settings.",
    );
    expect(
      sendBlockedReason({
        connections: [home],
        checkedTarget: home.id,
        readiness: none,
      }),
    ).toBe("Choose a model for Home in Model Selection.");
    expect(
      sendBlockedReason({
        connections: [{ ...home, kind: "openrouter", key: "none" }],
        checkedTarget: home.id,
        readiness: none,
      }),
    ).toBe("Home needs an API key. Enter it in Settings.");
  });

  it("says nothing when something can answer", () => {
    expect(
      sendBlockedReason({
        connections: [home],
        checkedTarget: home.id,
        readiness: { withoutServer: "none", serverModels: { [home.id]: "m" } },
      }),
    ).toBeNull();
    expect(
      sendBlockedReason({
        connections: [],
        checkedTarget: ON_DEVICE_TARGET,
        readiness: { withoutServer: "device", serverModels: {} },
      }),
    ).toBeNull();
  });
});

describe("delete server confirmation", () => {
  it("names the server and lists only what it has saved", () => {
    expect(
      deleteServerConfirmation({
        name: "OpenRouter",
        hasKey: true,
        hasHeaders: false,
        modelId: "qwen/qwen3",
      }),
    ).toEqual({
      title: "Delete OpenRouter?",
      body: "This removes OpenRouter from this device, along with its saved API key and the model chosen for it (qwen/qwen3). Your chats are kept. This cannot be undone.",
    });
    expect(
      deleteServerConfirmation({
        name: "Home",
        hasKey: true,
        hasHeaders: true,
      }).body,
    ).toBe(
      "This removes Home from this device, along with its saved API key, its custom header values and any model chosen for it. Your chats are kept. This cannot be undone.",
    );
  });

  it("still reads as a sentence for a server with nothing else saved", () => {
    expect(
      deleteServerConfirmation({ name: " ", hasKey: false, hasHeaders: false }),
    ).toEqual({
      title: "Delete this server?",
      body: "This removes this server from this device, along with any model chosen for it. Your chats are kept. This cannot be undone.",
    });
  });
});

describe("server status line", () => {
  const home = { id: id(1), name: "Home", host: "http://192.0.2.10:1234" };
  const nothing = { withoutServer: "none", serverModels: {} } as const;

  it("does not claim readiness on a fresh install with no model", () => {
    expect(
      newMessageStatus({
        tested: "Ready",
        connections: [],
        checkedTarget: ON_DEVICE_TARGET,
        readiness: nothing,
      }),
    ).toEqual({
      status: "Action Required",
      detail:
        "Nothing can answer yet. Download a model in Model Selection, or add a server.",
    });
    const row = settingsRows({ ...baseInput(false), readiness: nothing }).find(
      (item) => item.id === "server-status",
    );
    expect(row?.title).toBe("Action Required");
    expect(row?.subtitle).toMatch(/^Nothing can answer yet\./);
    expect(row?.subtitle).not.toMatch(/New messages use/);
  });

  it("points at a saved server when one exists but this device is checked", () => {
    expect(
      newMessageStatus({
        tested: "Ready",
        connections: [home],
        checkedTarget: ON_DEVICE_TARGET,
        readiness: nothing,
      }).detail,
    ).toBe(
      "Nothing can answer yet. Download a model in Model Selection, or check a server below.",
    );
  });

  it("asks for a model when the checked server has none chosen", () => {
    expect(
      newMessageStatus({
        tested: "Ready",
        connections: [home],
        checkedTarget: home.id,
        readiness: { withoutServer: "device", serverModels: {} },
      }),
    ).toEqual({
      status: "Action Required",
      detail: "Choose a model for Home in Model Selection.",
    });
  });

  it("asks a checked cloud server for its key, then its model, and says when a kind cannot answer", () => {
    const cloud = { ...home, name: "OpenRouter", kind: "openrouter" };
    const status = (
      key: "saved" | "none" | "unreadable",
      serverModels: Record<string, string> = {},
    ) =>
      newMessageStatus({
        tested: "Ready",
        connections: [{ ...cloud, key }],
        checkedTarget: cloud.id,
        readiness: { withoutServer: "device", serverModels },
      });
    expect(status("none")).toEqual({
      status: "Action Required",
      detail: "OpenRouter needs an API key. Tap Edit to enter it.",
    });
    // A model chosen earlier does not help while the key cannot be read.
    expect(status("unreadable", { [cloud.id]: "vendor/model:free" })).toEqual({
      status: "Action Required",
      detail:
        "The API key for OpenRouter is not available. Tap Edit to enter it again.",
    });
    expect(status("saved")).toEqual({
      status: "Action Required",
      detail: "Choose a model for OpenRouter in Model Selection.",
    });
    expect(status("saved", { [cloud.id]: "vendor/model:free" })).toEqual({
      status: "Ready",
      detail: "New messages use OpenRouter.",
    });
    // A local server is never asked for a key.
    expect(
      newMessageStatus({
        tested: "Ready",
        connections: [{ ...home, kind: "lm-studio", key: "none" }],
        checkedTarget: home.id,
        readiness: { withoutServer: "device", serverModels: {} },
      }).detail,
    ).toBe("Choose a model for Home in Model Selection.");
    expect(
      newMessageStatus({
        tested: "Ready",
        connections: [{ ...home, name: "Mystery", kind: "elevenlabs" }],
        checkedTarget: home.id,
        readiness: { withoutServer: "device", serverModels: {} },
      }).detail,
    ).toBe(
      "Mystery cannot answer chats in this version. Check another server or this device.",
    );
    const row = settingsRows({
      ...baseInput(false),
      connections: [
        { ...cloud, host: "https://openrouter.ai", key: "none" as const },
      ],
      checkedTarget: cloud.id,
      readiness: { withoutServer: "device", serverModels: {} },
    }).find((item) => item.id === "server-status");
    expect(row?.subtitle).toMatch(/^OpenRouter needs an API key/);
  });

  it("is ready once the checked server has a model, and keeps a failed test visible", () => {
    const readiness = {
      withoutServer: "none",
      serverModels: { [home.id]: "fake-fast" },
    } as const;
    expect(
      newMessageStatus({
        tested: "Ready",
        connections: [home],
        checkedTarget: home.id,
        readiness,
      }),
    ).toEqual({ status: "Ready", detail: "New messages use Home." });
    expect(
      newMessageStatus({
        tested: "Action Required",
        connections: [home],
        checkedTarget: home.id,
        readiness,
      }),
    ).toEqual({ status: "Action Required", detail: "New messages use Home." });
  });

  it("names what answers when no server is checked", () => {
    expect(
      newMessageStatus({
        tested: "Ready",
        connections: [home],
        checkedTarget: ON_DEVICE_TARGET,
        readiness: { withoutServer: "device", serverModels: {} },
      }),
    ).toEqual({ status: "Ready", detail: "New messages use this device." });
    expect(
      newMessageStatus({
        tested: "Ready",
        connections: [home],
        checkedTarget: ON_DEVICE_TARGET,
        readiness: {
          withoutServer: "chat",
          chatModelName: "Home",
          serverModels: { [home.id]: "fake-fast" },
        },
      }),
    ).toEqual({ status: "Ready", detail: "This chat uses Home." });
  });

  it("treats a checked server that was deleted as this device", () => {
    expect(
      newMessageStatus({
        tested: "Ready",
        connections: [],
        checkedTarget: home.id,
        readiness: { withoutServer: "none", serverModels: { [home.id]: "m" } },
      }).status,
    ).toBe("Action Required");
  });
});

describe("cloud provider kinds and endpoints", () => {
  it("maps each saved kind to the adapter that answers it", () => {
    for (const kind of CLOUD_CONNECTION_KINDS) {
      expect(cloudConnectionKind(kind)).toBe(kind);
      expect(chatConnectionKind(` ${kind.toUpperCase()} `)).toBe(kind);
      // Cloud kinds stay out of the local model inventory mapping.
      expect(modelConnectionKind(kind)).toBeUndefined();
    }
    expect(chatConnectionKind("lm-studio")).toBe("lmstudio");
    expect(chatConnectionKind("llama.cpp")).toBe("compatible");
    expect(cloudConnectionKind("ollama")).toBeUndefined();
    expect(chatConnectionKind("elevenlabs")).toBeUndefined();
    expect(chatConnectionKind("")).toBeUndefined();
  });

  it("derives the adapter's endpoint from the saved origin and refuses http", () => {
    expect(chatEndpoint("openai", "https://api.openai.com")).toBe(
      "https://api.openai.com/v1/responses",
    );
    expect(chatEndpoint("anthropic", "https://api.anthropic.com")).toBe(
      "https://api.anthropic.com/v1/messages",
    );
    expect(
      chatEndpoint("gemini", "https://generativelanguage.googleapis.com"),
    ).toBe("https://generativelanguage.googleapis.com");
    expect(chatEndpoint("mistral", "https://api.mistral.ai")).toBe(
      "https://api.mistral.ai",
    );
    expect(chatEndpoint("openrouter", "https://openrouter.ai")).toBe(
      "https://openrouter.ai/api/v1",
    );
    for (const [kind, base] of Object.entries(CLOUD_COMPATIBLE_PRESETS))
      expect(chatEndpoint(kind, new URL(base).origin)).toBe(base);
    // Local kinds keep the address as saved, http included.
    expect(chatEndpoint("lm-studio", "http://192.0.2.10:1234")).toBe(
      "http://192.0.2.10:1234",
    );
    for (const kind of CLOUD_CONNECTION_KINDS) {
      const host = draftForSheetRow(kind).host;
      expect(new URL(chatEndpoint(kind, host)).origin).toBe(host);
      expect(() => chatEndpoint(kind, host.replace("https:", "http:"))).toThrow(
        /https/,
      );
    }
    // A provider with a fixed address cannot be pointed somewhere else.
    for (const kind of ["openrouter", "deepseek", "zai", "vercel-gateway"])
      expect(() => chatEndpoint(kind, "https://example.com")).toThrow(
        /only reached at/,
      );
  });

  it("refuses to save a cloud provider over http", async () => {
    const directory = await mkdtemp(join(tmpdir(), "locallab-cloud-save-"));
    const db = withStoreTables(
      new DatabaseSync(join(directory, "connections.sqlite")),
    );
    try {
      const repo = new SQLiteConnectionRepository(sqlitePort(db));
      await expect(
        repo.save({ name: "OpenAI", kind: "openai", host: "http://192.0.2.9" }),
      ).rejects.toThrow(/https/);
      await expect(
        repo.save({
          name: "OpenRouter",
          kind: "openrouter",
          host: "https://example.com",
        }),
      ).rejects.toThrow(/only reached at/);
      expect(await repo.list()).toEqual([]);
    } finally {
      db.close();
      await rm(directory, { recursive: true, force: true });
    }
  });
});

describe("page titles", () => {
  it("names the page the person is on", () => {
    expect(settingsPageTitle("root", false)).toBe("Settings");
    expect(settingsPageTitle("add", false)).toBe("Add Server");
    expect(settingsPageTitle("edit", false)).toBe("New connection");
    expect(settingsPageTitle("edit", true)).toBe("Edit connection");
    expect(settingsPageTitle("more", false)).toBe("More servers");
    expect(settingsPageTitle("pairing", false)).toBe("Remote Access");
  });
});

describe("add server", () => {
  it("creates each addressable local kind and each registered cloud kind, and no new provider", async () => {
    const sheet = addServerSheet(NO_DEVICE_LINK);
    expect(sheet.local.map((row) => row.id)).toEqual([
      "lm-studio",
      "lm-studio-usb",
      "ollama",
      "omlx",
      "jan",
      "unsloth",
    ]);
    expect(sheet.local.map((row) => row.kind)).toEqual([
      "lm-studio",
      "lm-studio",
      "ollama",
      "omlx",
      "jan",
      "unsloth",
    ]);
    expect(sheet.cloud.map((row) => row.kind)).toEqual([
      "openai",
      "anthropic",
      "gemini",
      "mistral",
      "openrouter",
      "deepseek",
      "zai",
      "vercel-gateway",
    ]);
    expect(sheet.local.at(-1)?.id).toBe("unsloth");
    expect(sheet.cloud[0]?.kind).toBe("openai");
    // Every row on the sheet is a kind that has a chat adapter.
    for (const row of [...sheet.local, ...sheet.cloud])
      expect(canAnswerChats(row.kind)).toBe(true);
    expect(sheet.cloud.map((row) => row.kind)).toEqual([
      ...CLOUD_CONNECTION_KINDS,
    ]);
    expect(sheet.title).toBe("Local Wi-Fi, USB, or a cloud provider.");
    expect(sheet.usbExplanation).toMatch(/Cable to a Mac/);
    expect(sheet.remoteExplanation).toMatch(/AI Chat Connect/);
    expect(sheet.remoteExplanation).not.toMatch(/Get Pro|\$|Blocked/);
    const both = addServerSheet({
      cablePresent: true,
      relayPresent: true,
      active: "usb",
    });
    expect(both.activeLink).toMatch(/USB cable is active/);
    expect(
      addServerSheet({
        cablePresent: true,
        relayPresent: true,
        active: "relay",
      }).activeLink,
    ).toMatch(/Remote relay is active/);
    expect(
      addServerSheet({
        cablePresent: true,
        relayPresent: false,
        active: "usb",
      }).activeLink,
    ).toBeNull();

    const cloudHost = (kind: string) =>
      sheet.cloud.find((row) => row.kind === kind)?.host;
    expect(cloudHost("openai")).toBe(
      new URL(DEFAULT_RESPONSES_ENDPOINT).origin,
    );
    expect(cloudHost("gemini")).toBe(new URL(GEMINI_ORIGIN).origin);
    expect(cloudHost("mistral")).toBe(new URL(MISTRAL_ORIGIN).origin);
    expect(cloudHost("anthropic")).toBe("https://api.anthropic.com");
    for (const [kind, endpoint] of Object.entries(CLOUD_COMPATIBLE_PRESETS))
      expect(cloudHost(kind)).toBe(new URL(endpoint).origin);
    expect(Object.keys(CLOUD_COMPATIBLE_PRESETS).sort()).toEqual([
      "deepseek",
      "openrouter",
      "vercel-gateway",
      "zai",
    ]);
    expect(COMPATIBLE_LOCAL_PRESETS.jan.id).toBe("jan");
    expect(COMPATIBLE_LOCAL_PRESETS.omlx.id).toBe("omlx");
    expect(COMPATIBLE_LOCAL_PRESETS.unsloth.id).toBe("unsloth");
    expect(sheet.local.some((row) => row.kind === "custom")).toBe(false);
    expect(sheet.cloud.some((row) => row.kind === "custom")).toBe(false);
    expect(texts(sheet).join("\n")).not.toMatch(
      /\$|FREE|Get Pro|paywall|Mistral, DeepSeek & more/,
    );

    const directory = await mkdtemp(join(tmpdir(), "locallab-add-server-"));
    const db = withStoreTables(
      new DatabaseSync(join(directory, "connections.sqlite")),
    );
    try {
      const repo = new SQLiteConnectionRepository(sqlitePort(db));
      const created = new Set<string>();
      let n = 10;
      for (const row of sheet.local) {
        const draft = draftForSheetRow(row.id, "http://192.0.2.20:1234");
        expect(draft.kind).not.toBe("usb");
        expect(draft.kind).not.toBe("lm-studio-usb");
        if (row.transport === "usb") {
          expect(draft.kind).toBe("lm-studio");
          expect(modelConnectionKind(draft.kind)).toBe("lmstudio");
          continue;
        }
        expect(modelConnectionKind(draft.kind)).toBeTruthy();
        await repo.save({
          id: id(n++),
          name: draft.name,
          kind: draft.kind,
          host: draft.host,
        });
        created.add(draft.kind);
      }
      for (const row of sheet.cloud) {
        const draft = draftForSheetRow(row.id);
        await repo.save({
          id: id(n++),
          name: draft.name,
          kind: draft.kind,
          host: draft.host,
        });
        created.add(draft.kind);
      }
      await repo.save({
        id: id(n++),
        name: "llama.cpp",
        kind: "llama.cpp",
        host: "http://192.0.2.21:8080",
      });
      expect(modelConnectionKind("llama.cpp")).toBe("compatible");
      expect(
        sheet.local.some(
          (row) =>
            row.kind === "llama.cpp" ||
            row.kind === "compatible" ||
            row.kind === "custom",
        ),
      ).toBe(false);
      created.add("llama.cpp");
      const saved = await repo.list();
      expect(saved.map((item) => item.kind).sort()).toEqual(
        [...created].sort(),
      );
      expect(saved.some((item) => item.kind === "usb")).toBe(false);
    } finally {
      db.close();
      await rm(directory, { recursive: true, force: true });
    }
  });
});

describe("remote and advanced knobs", () => {
  it("opens pairing without a paywall, keeps semantic search off until an embedding model, and sends no arena data", () => {
    const unpaired = openRemoteAccess({
      paired: false,
      relayReachable: false,
    });
    expect(unpaired.paywall).toBe(false);
    expect(unpaired.actions).toEqual(["Pair", "Not now"]);
    expect(unpaired.diagram).toEqual(["Phone", "Secure relay", "Home Server"]);
    expect(pairingStateLabel(unpaired.state)).toBe("Unpaired");
    expect(
      pairingStateLabel(
        openRemoteAccess({ paired: true, relayReachable: true }).state,
      ),
    ).toBe("Paired");
    expect(
      pairingStateLabel(
        openRemoteAccess({ paired: true, relayReachable: false }).state,
      ),
    ).toBe("Relay unreachable");
    expect(texts(unpaired).join("\n")).not.toMatch(
      /\$|Get Pro|FREE|paywall|Blocked/,
    );
    expect(
      settingsRows(baseInput(false)).some((row) => row.id === "remote-access"),
    ).toBe(true);

    expect(idleTtlChoices()).toEqual([IDLE_TTL_VALUE]);
    expect(openIdleTtlMenu()).toBeNull();
    const idle = settingsRows(baseInput(true)).find(
      (row) => row.id === "idle-ttl",
    );
    expect(idle?.value).toBe(IDLE_TTL_VALUE);
    expect(idle?.role).toBe("value");

    const blocked = setSemanticSearch(defaultAdvancedKnobs(), true);
    expect(blocked.semanticSearch).toBe(false);
    // No embedding model can be chosen yet, so neither row is listed.
    for (const id of ["semantic-search", "embedding-model", "runtime-info"])
      expect(
        settingsRows(baseInput(true, blocked)).some((row) => row.id === id),
      ).toBe(false);
    const chosen = setSemanticSearch(
      setEmbeddingModel(defaultAdvancedKnobs(), "fixture-embed"),
      true,
    );
    expect(chosen.semanticSearch).toBe(true);
    expect(embeddingModelChoices(defaultAdvancedKnobs())).toEqual(["None"]);
    expect(
      settingsRows(baseInput(false, chosen)).some(
        (row) => row.id === "semantic-search",
      ),
    ).toBe(false);
    expect(setEmbeddingModel(chosen, null).semanticSearch).toBe(false);

    const arena = setArenaSharing(defaultAdvancedKnobs(), true);
    expect(arena.knobs.shareArenaResults).toBe(true);
    expect(arena.sent).toBeNull();
    expect(shareArenaSpeedResults(arena.knobs)).toBeNull();
    expect(
      settingsRows(baseInput(true)).find((row) => row.id === "arena-share"),
    ).toMatchObject({ switchOn: false, switchDisabled: false });
    expect(
      settingsRows(baseInput(true, arena.knobs)).find(
        (row) => row.id === "arena-share",
      ),
    ).toMatchObject({ switchOn: true, switchDisabled: false });
  });
});
