import { describe, expect, it } from "vitest";
import type { ProviderPort } from "@locallab/contracts/ports";
import { DEFAULT_VOICE_PREFERENCES } from "../../../features/voice";
import {
  afterReply,
  type AfterReplyDeps,
  type AfterReplyInput,
} from "./after-reply";

type ExtractionResult = { status: "completed" | "failed" };

function scene(
  options: {
    active?: boolean;
    mounted?: boolean;
    autoRead?: boolean;
    listening?: boolean;
    extraction?: () => Promise<ExtractionResult>;
  } = {},
) {
  const log: string[] = [];
  const errors: string[] = [];
  const settle: Promise<unknown>[] = [];
  const runtime = {
    db: {
      execAsync: async () => {},
      runAsync: async (sql: string) => {
        if (sql.includes("on_device_model_timings")) log.push("timing");
        return { changes: 1, lastInsertRowId: 1 };
      },
      getFirstAsync: async () => null,
      getAllAsync: async () => [],
      withTransactionAsync: async (work: () => Promise<void>) => work(),
    },
    media: { service: null, serverConfigs: { load: async () => undefined } },
    voiceStudio: {
      readAloud: async (_target: unknown, text: string) => {
        log.push(`read ${text}`);
      },
    },
    identities: {
      memory: { preferences: async () => ({ extractionEnabled: true }) },
      memoryExtraction: {
        enqueueCompleted: (job: { runId: string }) => {
          log.push(`extract ${job.runId}`);
          const result = (
            options.extraction ?? (async () => ({ status: "completed" }))
          )();
          settle.push(result.catch(() => undefined));
          return result;
        },
      },
    },
  };
  const deps = {
    runtime,
    createId: () => "00000000-0000-7000-8000-000000000401",
    screenMounted: () => options.mounted ?? true,
    appActive: () => options.active ?? true,
    voicePrefs: () => ({
      ...DEFAULT_VOICE_PREFERENCES,
      autoRead: options.autoRead ?? false,
    }),
    callListening: () => options.listening ?? false,
    look: () => ({ createMissingExpressions: false }),
    onError: (message: string) => errors.push(message),
  } as unknown as AfterReplyDeps;
  const input = (overrides: Partial<AfterReplyInput> = {}): AfterReplyInput =>
    ({
      handle: { runId: "run-1", userMessageId: "message-1" },
      runCanceled: false,
      finalAssistant: "Tide pools form in rock hollows.",
      replyTiming: null,
      modelId: "blob:model",
      modelName: "Small model",
      connectionId: "00000000-0000-7000-8000-000000000026",
      port: {} as ProviderPort<any>,
      identity: { personaId: "default", profile: {} },
      persona: null,
      memoryPolicy: { extract: false },
      systemPrompt: undefined,
      structuredOutput: false,
      ...overrides,
    }) as unknown as AfterReplyInput;
  const run = async (overrides: Partial<AfterReplyInput> = {}) => {
    await afterReply(deps, input(overrides));
    await Promise.all(settle);
    // Let the fire-and-forget chains finish.
    await new Promise((resolve) => setTimeout(resolve, 0));
    return { log, errors };
  };
  return { run };
}
const extract = { memoryPolicy: { extract: true } } as Partial<AfterReplyInput>;

describe("what follows a reply", () => {
  it("does nothing extra for an ordinary server reply", async () => {
    expect(await scene().run()).toEqual({ log: [], errors: [] });
  });

  it("records the speed sample it is given", async () => {
    const { log } = await scene().run({
      replyTiming: { firstTokenMs: 400, tokensPerSecond: 21 },
    });
    expect(log).toEqual(["timing"]);
  });

  it("reads the reply aloud only when auto-read is on, the app is in front and no call is listening", async () => {
    const said = ["read Tide pools form in rock hollows."];
    expect((await scene({ autoRead: true }).run()).log).toEqual(said);
    expect((await scene({ autoRead: true, active: false }).run()).log).toEqual(
      [],
    );
    expect(
      (await scene({ autoRead: true, listening: true }).run()).log,
    ).toEqual([]);
    expect(
      (await scene({ autoRead: true }).run({ runCanceled: true })).log,
    ).toEqual([]);
    expect(
      (await scene({ autoRead: true }).run({ finalAssistant: "  " })).log,
    ).toEqual([]);
  });

  it("queues memory extraction only when the persona allows it and the app is in front", async () => {
    expect((await scene().run(extract)).log).toEqual(["extract run-1"]);
    expect((await scene({ active: false }).run(extract)).log).toEqual([]);
    expect((await scene({ mounted: false }).run(extract)).log).toEqual([]);
  });

  it("says the reply is saved when memory extraction fails", async () => {
    const failed = await scene({
      extraction: async () => ({ status: "failed" }),
    }).run(extract);
    expect(failed.errors).toEqual([
      "The reply is saved, but memory extraction failed. You can add a fact in Memory.",
    ]);
    const threw = await scene({
      extraction: async () => {
        throw new Error("model unloaded");
      },
    }).run(extract);
    expect(threw.errors).toHaveLength(1);
    expect(threw.errors[0]).toContain("Update memory from reply");
  });
});
