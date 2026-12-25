import assert from "node:assert/strict";
import { test } from "node:test";
import type { RunEvent, RunRequest } from "@locallab/contracts/run-events";
import { bridgeAppleModel } from "../src/bridge.js";
import {
  APPLE_SYSTEM_MODEL_ID,
  createAppleModelPort,
  type AppleModelNative,
} from "../src/index.js";

const request = (overrides: Partial<RunRequest> = {}): RunRequest => ({
  runId: "run-00000000-0000-4000-8000-000000000001",
  conversationId: "conversation-00000000-0000-4000-8000-000000000001",
  messageId: "message-00000000-0000-4000-8000-000000000001",
  providerConnectionId: "connection-00000000-0000-4000-8000-000000000001",
  modelId: APPLE_SYSTEM_MODEL_ID,
  context: [
    { kind: "system", value: "Be brief." },
    { kind: "user", value: "hi" },
    { kind: "assistant", value: { text: "hello" } },
    { kind: "tool-definitions", value: [] },
    { kind: "user", value: "again" },
  ],
  parameters: { temperature: 3, max_output_tokens: 100 },
  permittedTools: [],
  attachmentRefs: [],
  reasoning: false,
  json: false,
  ...overrides,
});

async function collect(events: AsyncIterable<RunEvent>) {
  const all: RunEvent[] = [];
  for await (const event of events) all.push(event);
  return all;
}

function fake(overrides: Partial<AppleModelNative> = {}) {
  const calls: Parameters<AppleModelNative["run"]>[0][] = [];
  const native: AppleModelNative = {
    async availability() {
      return { status: "available", variant: "core-advanced" };
    },
    async *run(input) {
      calls.push(input);
      yield "Hel";
      yield "lo";
    },
    ...overrides,
  };
  return { native, calls };
}

test("streams text and maps context to roles", async () => {
  const { native, calls } = fake();
  const events = await collect(
    createAppleModelPort(native).startRun(
      request(),
      new AbortController().signal,
    ),
  );
  assert.deepEqual(
    events.map((event) => event.type),
    ["RunStarted", "TextDelta", "TextDelta", "RunCompleted"],
  );
  assert.deepEqual(
    events.map((event) => event.sequence),
    [0, 1, 2, 3],
  );
  assert.deepEqual(calls[0]?.messages, [
    { role: "system", content: "Be brief." },
    { role: "user", content: "hi" },
    { role: "assistant", content: "hello" },
    { role: "user", content: "again" },
  ]);
  assert.equal(calls[0]?.temperature, 2);
  assert.equal(calls[0]?.maxTokens, 100);
});

test("leaves sampling to the system when no parameter is set", async () => {
  const { native, calls } = fake();
  await collect(
    createAppleModelPort(native).startRun(
      request({ parameters: {} }),
      new AbortController().signal,
    ),
  );
  assert.equal("temperature" in calls[0]!, false);
  assert.equal("maxTokens" in calls[0]!, false);
});

test("fails without running when the model is unavailable", async () => {
  for (const [status, code] of [
    ["not-enabled", "unsupported"],
    ["model-not-ready", "missing-model"],
    ["device-not-eligible", "unsupported"],
  ] as const) {
    const { native, calls } = fake({
      async availability() {
        return { status };
      },
    });
    const events = await collect(
      createAppleModelPort(native).startRun(
        request(),
        new AbortController().signal,
      ),
    );
    const last = events.at(-1);
    assert.equal(last?.type, "RunFailed");
    if (last?.type === "RunFailed") {
      assert.equal(last.error.code, code);
      assert.ok(last.error.message.length > 0);
    }
    assert.equal(calls.length, 0);
  }
});

test("fails when the native module is not linked", async () => {
  const port = createAppleModelPort(null);
  const events = await collect(
    port.startRun(request(), new AbortController().signal),
  );
  assert.equal(events.at(-1)?.type, "RunFailed");
  assert.equal((await port.listModels(undefined)).ok, false);
  assert.equal((await port.getCapabilities(undefined, "x")).ok, false);
});

test("passes the native failure code through", async () => {
  const { native } = fake({
    // eslint-disable-next-line require-yield
    async *run() {
      throw Object.assign(new Error("too long"), { code: "context-full" });
    },
  });
  const last = (
    await collect(
      createAppleModelPort(native).startRun(
        request(),
        new AbortController().signal,
      ),
    )
  ).at(-1);
  assert.equal(last?.type, "RunFailed");
  if (last?.type === "RunFailed")
    assert.deepEqual(last.error, {
      code: "context-full",
      message: "too long",
      recoverable: true,
    });
});

test("reports a stop as canceled", async () => {
  const controller = new AbortController();
  const { native } = fake({
    async *run() {
      yield "a";
      controller.abort();
      yield "b";
    },
  });
  const events = await collect(
    createAppleModelPort(native).startRun(request(), controller.signal),
  );
  assert.deepEqual(
    events.map((event) => event.type),
    ["RunStarted", "TextDelta", "RunCanceled"],
  );
});

test("reports tools as unsupported", async () => {
  const caps = await createAppleModelPort(fake().native).getCapabilities(
    undefined,
    APPLE_SYSTEM_MODEL_ID,
  );
  assert.equal(caps.ok && caps.value["tools"], "no");
});

function fakeModule() {
  const listeners = new Map<string, Set<(event: never) => void>>();
  const started: { runId: string; options: object }[] = [];
  const canceled: string[] = [];
  return {
    started,
    canceled,
    listenerCount: () =>
      [...listeners.values()].reduce((sum, set) => sum + set.size, 0),
    send(event: string, payload: object) {
      for (const listener of listeners.get(event) ?? [])
        (listener as (event: object) => void)(payload);
    },
    module: {
      async availability() {
        return { status: "available" as const };
      },
      start(runId: string, _messages: unknown, options: object) {
        started.push({ runId, options });
      },
      cancel(runId: string) {
        canceled.push(runId);
      },
      addListener(event: string, listener: (event: never) => void) {
        const set = listeners.get(event) ?? new Set();
        set.add(listener);
        listeners.set(event, set);
        return { remove: () => void set.delete(listener) };
      },
    },
  };
}

test("bridge yields chunks for its own run and ends", async () => {
  const native = fakeModule();
  const run = bridgeAppleModel(native.module).run({
    messages: [{ role: "user", content: "hi" }],
    temperature: 0.5,
    signal: new AbortController().signal,
  });
  const iterator = run[Symbol.asyncIterator]();
  const first = iterator.next();
  await Promise.resolve();
  const runId = native.started[0]!.runId;
  assert.deepEqual(native.started[0]!.options, { temperature: 0.5 });
  native.send("onChunk", { runId: "someone-else", text: "no" });
  native.send("onChunk", { runId, text: "yes" });
  assert.deepEqual(await first, { value: "yes", done: false });
  native.send("onEnd", { runId });
  assert.equal((await iterator.next()).done, true);
  assert.equal(native.listenerCount(), 0);
  assert.deepEqual(native.canceled, []);
});

test("bridge throws the native failure with its code", async () => {
  const native = fakeModule();
  const iterator = bridgeAppleModel(native.module)
    .run({ messages: [], signal: new AbortController().signal })
    [Symbol.asyncIterator]();
  const next = iterator.next();
  await Promise.resolve();
  native.send("onFail", {
    runId: native.started[0]!.runId,
    code: "quota",
    message: "busy",
  });
  await assert.rejects(next, { message: "busy", code: "quota" });
  assert.equal(native.listenerCount(), 0);
});

test("bridge cancels the native run on abort", async () => {
  const native = fakeModule();
  const controller = new AbortController();
  const iterator = bridgeAppleModel(native.module)
    .run({ messages: [], signal: controller.signal })
    [Symbol.asyncIterator]();
  const next = iterator.next();
  await Promise.resolve();
  controller.abort();
  assert.equal((await next).done, true);
  assert.deepEqual(native.canceled, [native.started[0]!.runId]);
  assert.equal(native.listenerCount(), 0);
});
