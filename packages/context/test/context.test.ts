import assert from "node:assert/strict";
import test from "node:test";
import {
  COMPACT_TARGET,
  CONTINUATION_MARKER,
  ContextBudgetError,
  OMISSION_NOTE,
  compactHistory,
  contextMeter,
  fitHistoryForSend,
  packContext,
  replyCanContinue,
  requestAfterCompact,
  requestAfterLostSession,
  type ContextMessage,
} from "../src/index.js";

const message = (id: string, text: string): ContextMessage => ({
  id,
  role: id.startsWith("u") ? "user" : "assistant",
  parts: [{ type: "text", text }],
});

const charsAsTokens = (messages: readonly ContextMessage[]) =>
  messages.reduce(
    (sum, item) =>
      sum + item.parts.reduce((n, part) => n + (part.text?.length ?? 1), 0),
    0,
  );

const trimmingPolicies = ["roll", "cut-middle", "summarize"] as const;

test("stop reports context full and output reserve reduces input capacity", async () => {
  await assert.rejects(
    packContext({
      messages: [message("u1", "abcdefgh")],
      tokenBudget: 10,
      reservedOutputTokens: 3,
      policy: "stop",
      countTokens: charsAsTokens,
    }),
    ContextBudgetError,
  );
});

test("roll retains newest complete messages without splitting tool call/result", async () => {
  const messages: ContextMessage[] = [
    message("u1", "oldest"),
    {
      id: "a2",
      role: "assistant",
      parts: [{ type: "tool-call", invocationId: "call-1", name: "lookup" }],
    },
    {
      id: "t3",
      role: "tool",
      parts: [{ type: "tool-result", invocationId: "call-1", output: "ok" }],
    },
    message("u4", "recent"),
  ];
  const packed = await packContext({
    messages,
    tokenBudget: 15,
    reservedOutputTokens: 5,
    policy: "roll",
    countTokens: charsAsTokens,
  });
  const ids = packed.messages.map((item) => item.id);
  assert.deepEqual(ids, ["a2", "t3", "u4"]);
  assert.deepEqual(packed.omittedMessageIds, ["u1"]);
});

test("cut-middle retains the opening and latest context when they fit", async () => {
  const messages = [
    message("u1", "opening"),
    message("a2", "middle one"),
    message("u3", "middle two"),
    message("a4", "latest"),
  ];
  const packed = await packContext({
    messages,
    tokenBudget: 22,
    reservedOutputTokens: 5,
    policy: "cut-middle",
    countTokens: charsAsTokens,
  });
  assert.equal(packed.messages[0]?.id, "u1");
  assert.equal(packed.messages.at(-1)?.id, "a4");
  assert.ok(packed.omittedMessageIds.includes("a2"));
  assert.ok(packed.omittedMessageIds.includes("u3"));
});

test("roll never drops system or developer instructions", async () => {
  const system: ContextMessage = {
    id: "system",
    role: "system",
    parts: [{ type: "text", text: "Use only the configured tools." }],
  };
  const messages = [
    system,
    message("u-old", "older context"),
    message("u-new", "latest"),
  ];
  const packed = await packContext({
    messages,
    tokenBudget: 45,
    reservedOutputTokens: 5,
    policy: "roll",
    countTokens: charsAsTokens,
  });
  assert.equal(packed.messages[0]?.id, "system");
  assert.ok(packed.messages.some((item) => item.id === "u-new"));
});

test("summary compaction preserves source IDs and cancellation leaves input unchanged", async () => {
  const source = [
    message("u1", "old history"),
    message("a2", "older reply"),
    message("u3", "current"),
  ];
  const before = structuredClone(source);
  const packed = await packContext({
    messages: source,
    tokenBudget: 23,
    reservedOutputTokens: 5,
    policy: "summarize",
    countTokens: charsAsTokens,
    summarize: async () => "old info",
  });
  assert.ok(packed.messages.some((item) => item.compacted));
  assert.deepEqual(source, before);
  assert.equal(packed.compactedMessageIds.length, 2);

  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    packContext({
      messages: source,
      tokenBudget: 20,
      reservedOutputTokens: 5,
      policy: "summarize",
      countTokens: charsAsTokens,
      signal: controller.signal,
      summarize: async () => "summary",
    }),
    { name: "AbortError" },
  );
  assert.deepEqual(source, before);
});

test("every policy rejects instructions that exceed the reserved input budget", async () => {
  for (const policy of ["stop", ...trimmingPolicies] as const) {
    for (const role of ["system", "developer"] as const) {
      let summarized = false;
      const instruction: ContextMessage = {
        id: "instruction",
        role,
        parts: [{ type: "text", text: "123456" }],
      };
      await assert.rejects(
        packContext({
          messages: [instruction, message("u-current", "x")],
          tokenBudget: 9,
          reservedOutputTokens: 4,
          policy,
          countTokens: charsAsTokens,
          summarize: async () => {
            summarized = true;
            return "s";
          },
        }),
        (error: unknown) => {
          assert.ok(error instanceof ContextBudgetError, `${policy}/${role}`);
          assert.equal(error.code, "context-full");
          assert.match(error.message, /6 input tokens.*input budget is 5/);
          return true;
        },
      );
      assert.equal(summarized, false);
    }
  }
});

test("trimming retains the required current user message or rejects its budget", async () => {
  const current = message("u-current", "ask");
  const messages = [
    message("u-old", "old history"),
    current,
    message("a-after", "ok"),
  ];
  for (const policy of trimmingPolicies) {
    const options = {
      messages,
      requiredMessageIds: [current.id],
      reservedOutputTokens: 2,
      policy,
      countTokens: charsAsTokens,
      summarize: async () => "s",
    };
    const packed = await packContext({ ...options, tokenBudget: 6 });
    assert.deepEqual(
      packed.messages.find((item) => item.id === current.id),
      current,
    );
    assert.ok(!packed.omittedMessageIds.includes(current.id));
    assert.ok(!packed.compactedMessageIds.includes(current.id));
    assert.ok(packed.estimatedInputTokens <= 4);
    await assert.rejects(
      packContext({ ...options, tokenBudget: 4 }),
      ContextBudgetError,
    );
  }
});

test("requiring a tool result retains its whole atomic group or rejects the budget", async () => {
  const call: ContextMessage = {
    id: "call",
    role: "assistant",
    parts: [{ type: "tool-call", invocationId: "lookup", text: "call" }],
  };
  const result: ContextMessage = {
    id: "result",
    role: "tool",
    parts: [{ type: "tool-result", invocationId: "lookup", text: "result" }],
  };
  const messages = [
    message("u-old", "old history"),
    call,
    result,
    message("u-new", "new"),
  ];
  for (const policy of trimmingPolicies) {
    const options = {
      messages,
      requiredMessageIds: [result.id],
      reservedOutputTokens: 2,
      policy,
      countTokens: charsAsTokens,
      summarize: async () => "s",
    };
    const packed = await packContext({ ...options, tokenBudget: 13 });
    const callIndex = packed.messages.findIndex((item) => item.id === call.id);
    assert.ok(callIndex >= 0);
    assert.deepEqual(packed.messages.slice(callIndex, callIndex + 2), [
      call,
      result,
    ]);
    assert.ok(!packed.compactedMessageIds.includes(call.id));
    assert.ok(!packed.compactedMessageIds.includes(result.id));
    assert.ok(packed.estimatedInputTokens <= 11);
    // The result alone fits; the required call/result group needs ten tokens.
    await assert.rejects(
      packContext({ ...options, tokenBudget: 11 }),
      ContextBudgetError,
    );
  }
});

test("summary retries never send the required current message to the summarizer", async () => {
  const current = message("u-current", "ask");
  const messages = [
    message("u-old", "old history"),
    current,
    message("a-after", "ok"),
  ];
  const before = structuredClone(messages);
  const summaryInputs: string[][] = [];
  await assert.rejects(
    packContext({
      messages,
      requiredMessageIds: [current.id],
      tokenBudget: 6,
      reservedOutputTokens: 2,
      policy: "summarize",
      countTokens: charsAsTokens,
      summarize: async (source) => {
        summaryInputs.push(source.map((item) => item.id));
        return "summary cannot fit";
      },
    }),
    ContextBudgetError,
  );
  assert.ok(summaryInputs.length > 1);
  assert.ok(summaryInputs.every((ids) => !ids.includes(current.id)));
  assert.deepEqual(messages, before);
});

test("stop, roll, and cut middle handle a prompt over the limit", async () => {
  const system: ContextMessage = {
    id: "system",
    role: "system",
    parts: [{ type: "text", text: "rules" }],
  };
  const messages: ContextMessage[] = [
    system,
    message("old", "x".repeat(30)),
    message("mid", "y".repeat(30)),
    message("latest-user", "now"),
    message("latest-assistant", "yes"),
  ];
  const stopped = await fitHistoryForSend({
    messages,
    tokenBudget: 20,
    reservedOutputTokens: 5,
    policy: "stop",
    countTokens: charsAsTokens,
  });
  assert.equal(stopped.sent, false);
  assert.match(stopped.error ?? "", /context/i);
  assert.equal(stopped.messages, messages);

  const rolled = await fitHistoryForSend({
    messages,
    tokenBudget: 20,
    reservedOutputTokens: 5,
    policy: "roll",
    countTokens: charsAsTokens,
  });
  assert.equal(rolled.sent, true);
  const rolledIds = rolled.messages.map((item) => item.id);
  assert.ok(rolledIds.includes("system"));
  assert.ok(rolledIds.includes("latest-user"));
  assert.ok(rolledIds.includes("latest-assistant"));
  assert.equal(rolledIds.includes("old"), false);
  assert.equal(rolled.transcriptNote, OMISSION_NOTE);
  const told = await fitHistoryForSend({
    messages,
    tokenBudget: 20,
    reservedOutputTokens: 5,
    policy: "roll",
    countTokens: charsAsTokens,
    alreadyTold: true,
  });
  assert.equal(told.transcriptNote, undefined);

  const opening = message("opening", "start");
  const cutMessages = [
    opening,
    message("middle-a", "m".repeat(20)),
    message("middle-b", "n".repeat(20)),
    message("latest", "end"),
  ];
  const cut = await fitHistoryForSend({
    messages: cutMessages,
    tokenBudget: 20,
    reservedOutputTokens: 4,
    policy: "cut-middle",
    countTokens: charsAsTokens,
  });
  assert.equal(cut.sent, true);
  assert.equal(cut.messages[0]?.id, "opening");
  assert.equal(cut.messages.at(-1)?.id, "latest");
  assert.equal(
    cut.messages.some((item) => item.id === "middle-a"),
    false,
  );
  assert.equal(cut.transcriptNote, OMISSION_NOTE);
  const cutAgain = await fitHistoryForSend({
    messages: cutMessages,
    tokenBudget: 20,
    reservedOutputTokens: 4,
    policy: "cut-middle",
    countTokens: charsAsTokens,
    alreadyTold: true,
  });
  assert.equal(cutAgain.transcriptNote, undefined);
});

test("compact writes a reusable summary and the continuation marker", async () => {
  const source = [
    message("old", "x".repeat(80)),
    message("older", "y".repeat(80)),
    message("ask", "question"),
  ];
  const compacted = await compactHistory({
    messages: source,
    tokenBudget: 100,
    countTokens: charsAsTokens,
    summarize: async () => "brief summary",
  });
  assert.match(compacted.visible, /brief summary/);
  assert.match(
    compacted.visible,
    /\[\[Previous conversation context — continue from here\]\]/,
  );
  assert.equal(compacted.marker, CONTINUATION_MARKER);
  assert.ok(
    compacted.messages.some((item) =>
      item.parts.some((part) => part.text?.includes(CONTINUATION_MARKER)),
    ),
  );
  const counted = charsAsTokens(compacted.messages);
  assert.ok(counted <= Math.floor(100 * COMPACT_TARGET));
  const next = requestAfterCompact(compacted.messages, "What next?");
  assert.ok(
    next.some((item) =>
      item.parts.some((part) => part.text?.includes("brief summary")),
    ),
  );
  assert.equal(replyCanContinue(next), true);
  const lost = requestAfterLostSession(
    { summary: compacted.summary, marker: compacted.marker },
    "What next?",
  );
  assert.ok(
    lost.some((item) =>
      item.parts.some((part) => part.text?.includes("brief summary")),
    ),
  );
  assert.ok(
    lost.some((item) =>
      item.parts.some((part) => part.text?.includes(CONTINUATION_MARKER)),
    ),
  );
  assert.equal(replyCanContinue(lost), true);
});

test("the context meter is hot and compact is available only over full", () => {
  const over = contextMeter(4530, 1000);
  assert.equal(over.percentLabel, "453%");
  assert.equal(over.hot, true);
  assert.equal(over.compact, "available");
  const under = contextMeter(40, 100);
  assert.equal(under.hot, false);
  assert.equal(under.compact, "quiet");
  assert.equal(under.percentLabel, "40%");
});
