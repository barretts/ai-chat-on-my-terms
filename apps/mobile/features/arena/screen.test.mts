import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type { ProviderPort } from "@locallab/contracts/ports";
import type { RunRequest } from "@locallab/contracts/run-events";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage-sqlite-core";
import {
  CONNECT_SETTINGS,
  FULL_SUITE,
  MISSING_DESKTOP,
  MISSING_PHONE,
  NO_DOWNLOADS,
  PROMPT_CHIPS,
  QUICK_RACE_PROMPT,
  THIS_PHONE,
  arenaPlaces,
  assignLane,
  canStart,
  deviceFitLine,
  emptyBoard,
  fillPrompt,
  promptFor,
  selectLength,
  selectMode,
  setInfo,
  startButtonLabel,
  suggestPhoneDesktop,
  type LaneModel,
} from "./board";
import {
  historyFromResult,
  historyLines,
  loadArenaHistory,
  openArenaStore,
  runArena,
} from "./race";
import {
  deliverArenaShare,
  loadArenaSharing,
  publishArenaShares,
  saveArenaSharing,
} from "./share";
import { withStoreTables } from "../../platform/migrated-test-database.mts";

const id = (value: number) =>
  `019a0000-0000-7000-8000-${String(value).padStart(12, "0")}`;

function database(): SQLiteDatabasePort {
  const native = withStoreTables(new DatabaseSync(":memory:"));
  native.exec("PRAGMA foreign_keys=ON");
  return {
    execAsync: async (sql) => {
      native.exec(sql);
    },
    runAsync: async (sql, ...params: SqliteBindValue[]) =>
      native.prepare(sql).run(...params),
    getFirstAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
      (native.prepare(sql).get(...params) as T | undefined) ?? null,
    getAllAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
      native.prepare(sql).all(...params) as T[],
    withTransactionAsync: async (work) => {
      native.exec("BEGIN IMMEDIATE");
      try {
        await work();
        native.exec("COMMIT");
      } catch (error) {
        native.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

function lane(input: Omit<LaneModel, "runnable">): LaneModel {
  return { ...input, runnable: true };
}

function places() {
  return arenaPlaces({
    phoneModels: [
      {
        connectionId: id(1),
        modelId: "blob:phone",
        label: "Gemma",
      },
    ],
    backends: [
      {
        id: id(2),
        title: "Ollama",
        kind: "ollama",
        connected: true,
        models: [{ modelId: "llama", label: "Llama" }],
      },
      {
        id: id(3),
        title: "OpenAI",
        kind: "openai",
        connected: true,
        models: [{ modelId: "gpt", label: "GPT" }],
      },
    ],
  });
}

describe("arena screen", () => {
  it("keeps Start off until two runnable models and blocks Full suite", () => {
    const catalog = places();
    expect(catalog.map((place) => place.title)).toEqual([
      THIS_PHONE,
      "Ollama",
      "OpenAI",
    ]);
    expect(catalog.map((place) => place.title)).not.toContain("LM Studio");
    expect(arenaPlaces({ phoneModels: [], backends: [] })[0]).toMatchObject({
      title: THIS_PHONE,
      enabled: false,
      detail: NO_DOWNLOADS,
    });
    expect(
      arenaPlaces({
        phoneModels: [],
        backends: [
          {
            id: id(4),
            title: "LM Studio",
            kind: "lmstudio",
            connected: false,
            models: [],
          },
        ],
      })[1],
    ).toMatchObject({ enabled: false, detail: CONNECT_SETTINGS });

    let board = selectMode(emptyBoard(), "prompt");
    board = assignLane(
      board,
      "A",
      lane({
        connectionId: id(1),
        modelId: "blob:phone",
        label: "Gemma",
        placeTitle: THIS_PHONE,
        side: "phone",
      }),
    );
    expect(canStart(board)).toBe(false);
    board = assignLane(
      board,
      "B",
      lane({
        connectionId: id(2),
        modelId: "llama",
        label: "Llama",
        placeTitle: "Ollama",
        side: "desktop",
      }),
    );
    expect(canStart(board)).toBe(false);
    expect(startButtonLabel(board.mode)).toBe("Start compare");
    for (const sentence of PROMPT_CHIPS)
      expect(fillPrompt(board, sentence).prompt).toBe(sentence);
    board = fillPrompt(board, PROMPT_CHIPS[0]);
    expect(canStart(board)).toBe(true);
    expect(canStart(setInfo(board, true))).toBe(false);
    expect(promptFor(board)).toBe(QUICK_RACE_PROMPT);

    const speed = selectMode(board, "speed");
    expect(startButtonLabel(speed.mode)).toBe("Start quick race");
    expect(promptFor(speed)).toBe(QUICK_RACE_PROMPT);
    expect(canStart(speed)).toBe(true);
    expect(selectLength(speed, "full").length).toBe("quick");
    expect(FULL_SUITE.selectable).toBe(false);
    expect(FULL_SUITE.prompts).toBeNull();
    expect(FULL_SUITE.durationLabel).toBeNull();
    expect(deviceFitLine({ os: "ios", ramBytes: 12_000_000_000 })).toBe(
      "iPhone · 12 GB RAM · Up to ~7B Q4 (CPU tight).",
    );
    expect(deviceFitLine({ os: "ios", ramBytes: null })).toContain("RAM");
    expect(deviceFitLine({ os: "ios", ramBytes: null })).toContain(
      "Comfortable",
    );
  });

  it("suggests phone and desktop, and names the side that is missing", () => {
    const catalog = places();
    const both = suggestPhoneDesktop(emptyBoard(), catalog);
    expect(both.notice).toBe("");
    expect(both.lanes[0]?.model?.label).toBe("Gemma");
    expect(both.lanes[1]?.model?.label).toBe("Llama");
    expect(both.lanes[0]?.model?.side).toBe("phone");
    expect(both.lanes[1]?.model?.side).toBe("desktop");

    const phoneOnly = suggestPhoneDesktop(
      emptyBoard(),
      catalog.filter((place) => place.side !== "desktop"),
    );
    expect(phoneOnly.notice).toBe(MISSING_DESKTOP);
    expect(phoneOnly.lanes[0]?.model?.label).toBe("Gemma");

    const desktopOnly = suggestPhoneDesktop(
      emptyBoard(),
      catalog.filter((place) => place.side !== "phone"),
    );
    expect(desktopOnly.notice).toBe(MISSING_PHONE);
    expect(desktopOnly.lanes[0]?.model?.side).toBe("desktop");

    const neither = suggestPhoneDesktop(emptyBoard(), [
      {
        id: "phone",
        title: THIS_PHONE,
        side: "phone",
        enabled: false,
        detail: NO_DOWNLOADS,
        models: [],
      },
    ]);
    expect(neither.notice).toBe(`${MISSING_PHONE} ${MISSING_DESKTOP}`);
  });

  it("starts a compare with two fixture models and shows both answers", async () => {
    let clock = 0;
    const stamp = "2026-09-26T12:00:00.000Z";
    const answers = ["PHONE_ANSWER_ZZ", "DESKTOP_ANSWER_ZZ"] as const;
    const port = (answer: string): ProviderPort => ({
      listModels: async () => ({ ok: true, value: [answer] }),
      getCapabilities: async () => ({ ok: true, value: {} }),
      startRun(request: RunRequest) {
        return (async function* () {
          yield {
            runId: request.runId,
            sequence: 0,
            timestamp: stamp,
            type: "RunStarted" as const,
          };
          clock += 400;
          yield {
            runId: request.runId,
            sequence: 1,
            timestamp: stamp,
            type: "TextDelta" as const,
            text: answer,
          };
          clock += 1000;
          yield {
            runId: request.runId,
            sequence: 2,
            timestamp: stamp,
            type: "RunCompleted" as const,
            finishReason: "stop",
          };
        })();
      },
    });

    let board = selectMode(emptyBoard(), "prompt");
    board = assignLane(
      board,
      "A",
      lane({
        connectionId: id(11),
        modelId: "phone-model",
        label: "Gemma",
        placeTitle: THIS_PHONE,
        side: "phone",
      }),
    );
    board = assignLane(
      board,
      "B",
      lane({
        connectionId: id(12),
        modelId: "desktop-model",
        label: "Llama",
        placeTitle: "Ollama",
        side: "desktop",
      }),
    );
    board = fillPrompt(board, PROMPT_CHIPS[0]);
    expect(canStart(board)).toBe(true);
    expect(startButtonLabel(board.mode)).toBe("Start compare");

    const store = await openArenaStore(database(), id(90));
    const result = await runArena(
      store,
      {
        prompt: promptFor(board),
        contestants: [port(answers[0]), port(answers[1])].map(
          (provider, index) => {
            const model = board.lanes[index]?.model;
            if (!model) throw new Error("lane missing");
            return {
              providerConnectionId: model.connectionId,
              modelId: model.modelId,
              label: `${model.placeTitle} · ${model.label}`,
              port: provider,
            };
          },
        ),
      },
      {
        now: () => new Date(stamp),
        monotonicNow: () => clock,
      },
    );
    const entry = historyFromResult(result);
    const shown = historyLines(entry).join("\n");
    expect(entry.prompt).toBe(PROMPT_CHIPS[0]);
    expect(shown).toContain("Who ran:");
    expect(shown).toContain("This phone · Gemma");
    expect(shown).toContain("Ollama · Llama");
    expect(shown).toContain(`Prompt: ${PROMPT_CHIPS[0]}`);
    expect(shown).toContain(answers[0]);
    expect(shown).toContain(answers[1]);
    expect(shown).toContain("tokens per second");
    expect(shown).toContain("Time to first token:");
    expect(shown).toContain("Time to first word:");
    expect(entry.results).toHaveLength(2);
    for (const row of entry.results) {
      expect(row.tokensPerSecond).not.toBeNull();
      expect(row.tokensPerSecond).toBeGreaterThan(0);
      expect(row.timeToFirstTokenMs).not.toBeNull();
      expect(row.timeToFirstTokenMs).toBeGreaterThan(0);
      expect(shown).not.toContain("— tokens per second");
    }

    const sent: unknown[] = [];
    const shareInput = {
      deviceClass: "iPhone",
      results: entry.results.map((row) => ({
        model: row.label,
        speed: row.tokensPerSecond,
      })),
      prompt: entry.prompt,
      answers: entry.results.map((row) => row.answer),
    };
    await publishArenaShares(false, shareInput, (payload) => {
      sent.push(payload);
    });
    expect(sent).toEqual([]);
    await publishArenaShares(true, shareInput, (payload) => {
      sent.push(payload);
    });
    expect(sent).toHaveLength(2);
    const encoded = JSON.stringify(sent);
    expect(encoded).not.toContain(entry.prompt);
    expect(encoded).not.toContain(answers[0]);
    expect(encoded).not.toContain(answers[1]);
    for (const payload of sent) {
      expect(Object.keys(payload as object)).toEqual([
        "deviceClass",
        "model",
        "speed",
      ]);
      expect(payload).toMatchObject({ deviceClass: "iPhone" });
    }

    const calls: unknown[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async () => {
      calls.push("fetch");
      return new Response();
    }) as typeof fetch;
    try {
      await publishArenaShares(false, shareInput, deliverArenaShare);
      deliverArenaShare({
        deviceClass: "iPhone",
        model: "Gemma",
        speed: 1,
      });
      expect(calls).toEqual([]);
    } finally {
      globalThis.fetch = original;
    }

    const saved = await loadArenaHistory(store);
    expect(saved[0]?.prompt).toBe(PROMPT_CHIPS[0]);
    expect(saved[0]?.who).toEqual(["This phone · Gemma", "Ollama · Llama"]);
    expect(saved[0]?.results.map((row) => row.answer)).toEqual([
      answers[0],
      answers[1],
    ]);
  });

  it("stores sharing off until someone opts in", async () => {
    const db = database();
    expect(await loadArenaSharing(db)).toBe(false);
    await saveArenaSharing(db, true);
    expect(await loadArenaSharing(db)).toBe(true);
    await saveArenaSharing(db, false);
    expect(await loadArenaSharing(db)).toBe(false);
  });
});
