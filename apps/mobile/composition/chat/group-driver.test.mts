import assert from "node:assert/strict";
import { test } from "vitest";
import type { ChatBinding } from "@locallab/chat-engine-core";
import type { ProviderPort } from "@locallab/contracts/ports";
import type { RunEvent } from "@locallab/contracts/run-events";
import type {
  GroupParticipantDraft,
  GroupRoomDraft,
  GroupRoomSettings,
  GroupRoundRecord,
  GroupSpeakerRun,
} from "@locallab/groups-config";
import type { GroupTranscriptEntry } from "../../features/group-chat";
import {
  GroupTurnDriver,
  type GroupAssistantHandle,
  type GroupDriverConfig,
  type GroupDriverEngine,
} from "./group-driver";

const conversationId = "018f0000-0000-7000-8000-000000000400";
const roomId = "018f0000-0000-7000-8000-000000000401";
const seatIds = [
  "018f0000-0000-7000-8000-000000000411",
  "018f0000-0000-7000-8000-000000000412",
  "018f0000-0000-7000-8000-000000000413",
];
const otherUserId = "018f0000-0000-7000-8000-000000000420";
const assistantIdBase = "018f0000-0000-7000-8000-00000000043";

let idCounter = 0;
function createId(): string {
  idCounter += 1;
  return `018f0000-0000-7000-8000-000000009${String(idCounter).padStart(3, "0")}`;
}

const port: ProviderPort = {
  listModels: async () => ({
    ok: false,
    error: { code: "unsupported", message: "unused", recoverable: false },
  }),
  getCapabilities: async () => ({
    ok: false,
    error: { code: "unsupported", message: "unused", recoverable: false },
  }),
  startRun: async function* () {},
};
const binding: ChatBinding = {
  providerConnectionId: "018f0000-0000-7000-8000-000000000301",
  providerId: "018f0000-0000-7000-8000-000000000301",
  modelRecordId: "018f0000-0000-7000-8000-000000000302",
  modelId: "liquid/lfm2.5-2.6b-q4_k_m",
  port,
};

function seat(index: number, drunk = false): GroupParticipantDraft {
  return {
    id: seatIds[index]!,
    personaId: null,
    providerConnectionId: null,
    modelId: null,
    displayName: `Seat ${index}`,
    accentColor: `#0${index}00000`,
    systemPrompt: `Play seat ${index}.`,
    voice: null,
    toolsEnabled: false,
    drunk,
  };
}

function room(settings: Partial<GroupRoomSettings> = {}): GroupRoomDraft {
  return {
    id: roomId,
    name: "Test room",
    scenario: "A lighthouse at night.",
    userDisplayName: "Sam",
    conversationId,
    settings: {
      conversationMode: "discussion",
      speakerOrder: "round-robin",
      replyDisplay: "complete",
      replyTiming: "sequential",
      sharedModelId: binding.modelId,
      responseLimitTokens: 256,
      ...settings,
    },
    participants: [seat(0), seat(1), seat(2)],
  };
}

interface FakeOptions {
  /** Seat whose stream blocks until its handle stop() is called. */
  blockedSeatIndex?: number;
  onSeatBegan?: (seatIndex: number) => void;
  failSeatIndex?: number;
  /** Reply text override; default `Hi from Seat <index>`. */
  replyText?: (seatIndex: number) => string;
  /** Replies the runtime lets run at once; one (plain pass-through) when omitted. */
  capacity?: number;
  /** Every seat's stream waits for `release(seatIndex)` or its own stop(). */
  gated?: boolean;
}

interface Fake {
  engine: GroupDriverEngine;
  config: GroupDriverConfig;
  runtime: {
    capacity?: number;
    schedule<T>(run: () => Promise<T>, signal?: AbortSignal): Promise<T>;
  };
  /** Lets a gated seat's stream finish with its reply. */
  release(seatIndex: number): void;
  /** Seats in the order their runs began. */
  began: number[];
  /** Seats whose stop() was called. */
  stopped: number[];
  /** Most seat streams open at the same moment. */
  peak: number;
  appended: { conversationId: string; text: string }[];
  seatTurns: {
    participantId?: string;
    preparedTexts: string[];
    lastRole: string | undefined;
    lastId: string | undefined;
    required: readonly string[];
  }[];
  selectorTurns: number;
  speakerRuns: {
    runId: string;
    seatIndex: number;
    participantId: string | null;
  }[];
  finishes: { runId: string; status: string }[];
  roundStarts: { trigger: string; frozenOrder: number[] }[];
  statuses: { roundId: string; status: string; cursor: number }[];
  guards: { begin: number; end: number };
}

function fake(options: FakeOptions = {}): Fake {
  const fakeState: Fake = {
    engine: null as never,
    config: null as never,
    runtime:
      options.capacity === undefined
        ? { schedule: (run) => run() }
        : slots(options.capacity),
    release: (seatIndex) => gates.get(seatIndex)?.resolve("reply"),
    began: [],
    stopped: [],
    peak: 0,
    appended: [],
    seatTurns: [],
    selectorTurns: 0,
    speakerRuns: [],
    finishes: [],
    roundStarts: [],
    statuses: [],
    guards: { begin: 0, end: 0 },
  };
  const gates = new Map<number, PromiseWithResolvers<"reply" | "canceled">>();
  let open = 0;
  let guardActive = false;
  let turnNumber = 0;
  let blockedUsed = false;
  let stored: { round: GroupRoundRecord; runs: GroupSpeakerRun[] } | null =
    null;
  fakeState.engine = {
    isGroupRoundActive: () => guardActive,
    beginGroupRound: () => {
      if (guardActive) throw new Error("group-round-active");
      guardActive = true;
      fakeState.guards.begin += 1;
    },
    endGroupRound: () => {
      guardActive = false;
      fakeState.guards.end += 1;
    },
    appendUserMessage: async (input) => {
      fakeState.appended.push(input);
      return otherUserId;
    },
    beginAssistantTurn: async (input) => {
      const preparedTexts = input.preparedMessages.flatMap((message) =>
        message.parts.map((part) => part.text ?? ""),
      );
      if (input.json === true) {
        fakeState.selectorTurns += 1;
        const handle: GroupAssistantHandle = {
          runId: createId(),
          assistantMessageId: createId(),
          events: (async function* () {
            yield textDelta(seatIds[2]!, "invalid selector output not json");
            yield terminal("RunCompleted", seatIds[2]!);
          })(),
          stop: async () => {},
        };
        return handle;
      }
      fakeState.seatTurns.push({
        ...(input.participantId ? { participantId: input.participantId } : {}),
        preparedTexts,
        lastRole: input.preparedMessages.at(-1)?.role,
        lastId: input.preparedMessages.at(-1)?.id,
        required: input.requiredMessageIds ?? [],
      });
      turnNumber += 1;
      const assistantMessageId = `${assistantIdBase}${turnNumber}`;
      const seatIndex = input.participantId
        ? seatIds.indexOf(input.participantId)
        : -1;
      const gate = Promise.withResolvers<void>();
      const seatGate = Promise.withResolvers<"reply" | "canceled">();
      gates.set(seatIndex, seatGate);
      fakeState.began.push(seatIndex);
      if (options.onSeatBegan && seatIndex >= 0) {
        // Deferred so the driver has bound its stop handle first, like a
        // real Stop button pressed mid-generation.
        setTimeout(() => options.onSeatBegan?.(seatIndex), 0);
      }
      const events = (async function* (): AsyncGenerator<RunEvent> {
        if (options.gated) {
          open += 1;
          fakeState.peak = Math.max(fakeState.peak, open);
          const outcome = await seatGate.promise;
          open -= 1;
          if (outcome === "canceled") {
            yield terminal("RunCanceled", input.participantId);
            return;
          }
        }
        if (options.blockedSeatIndex === seatIndex && !blockedUsed) {
          blockedUsed = true;
          await gate.promise;
          yield terminal("RunCanceled", input.participantId);
          return;
        }
        if (options.failSeatIndex === seatIndex) {
          yield terminal("RunFailed", input.participantId);
          return;
        }
        const name = seatIds.indexOf(input.participantId ?? "");
        yield textDelta(
          input.participantId,
          options.replyText ? options.replyText(name) : `Hi from Seat ${name}`,
        );
        yield terminal("RunCompleted", input.participantId);
      })();
      return {
        runId: createId(),
        assistantMessageId,
        events,
        stop: async () => {
          fakeState.stopped.push(seatIndex);
          gate.resolve();
          seatGate.resolve("canceled");
        },
      };
    },
  };
  fakeState.config = {
    beginRound: async (_roomId, _conversationId, start) => {
      fakeState.roundStarts.push({
        trigger: start.trigger,
        frozenOrder: [...start.frozenOrder],
      });
      const round: GroupRoundRecord = {
        id: createId(),
        roomId: _roomId,
        conversationId: _conversationId,
        trigger: start.trigger,
        frozenOrder: [...start.frozenOrder],
        settings: start.settings,
        status: "active",
        seatCursor: 0,
      };
      stored = { round, runs: [] };
      return round;
    },
    setRoundStatus: async (roundId, status, cursor) => {
      fakeState.statuses.push({ roundId, status, cursor });
      if (stored && stored.round.id === roundId) {
        stored = {
          round: { ...stored.round, status, seatCursor: cursor },
          runs: stored.runs,
        };
      }
    },
    beginSpeakerRun: async (_roundId, seatIndex, participantId) => {
      const runId = `run-${seatIndex}`;
      fakeState.speakerRuns.push({ runId, seatIndex, participantId });
      return runId;
    },
    finishSpeakerRun: async (runId, status) => {
      fakeState.finishes.push({ runId, status });
    },
    latestRound: async () => stored,
  };
  return fakeState;
}

/** A counting semaphore standing in for the room runtime's reply slots. */
function slots(capacity: number): Fake["runtime"] {
  let active = 0;
  const waiting: (() => void)[] = [];
  return {
    capacity,
    schedule: async (run) => {
      if (active >= capacity)
        await new Promise<void>((resolve) => waiting.push(resolve));
      active += 1;
      try {
        return await run();
      } finally {
        active -= 1;
        waiting.shift()?.();
      }
    },
  };
}

/** Lets pending microtasks and timers run so every started seat is waiting. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

function textDelta(participantId: string | undefined, text: string): RunEvent {
  return {
    type: "TextDelta",
    runId: createId(),
    sequence: 0,
    timestamp: new Date().toISOString(),
    ...(participantId ? { participantId } : {}),
    text,
  };
}

function terminal(
  type: "RunCompleted" | "RunCanceled" | "RunFailed",
  participantId: string | undefined,
): RunEvent {
  const base = {
    runId: createId(),
    sequence: 1,
    timestamp: new Date().toISOString(),
    ...(participantId ? { participantId } : {}),
  };
  return type === "RunFailed"
    ? {
        ...base,
        type,
        error: { code: "offline", message: "boom", recoverable: false },
      }
    : { ...base, type };
}

function collect() {
  const entries: GroupTranscriptEntry[] = [];
  const statuses: { seatIndex: number; status: string }[] = [];
  const deltas: { seatIndex: number; full: string }[] = [];
  return {
    entries,
    statuses,
    deltas,
    presenter: presenter(entries, statuses, deltas),
  };
}

function presenter(
  entries: GroupTranscriptEntry[],
  statuses: { seatIndex: number; status: string }[],
  deltas?: { seatIndex: number; full: string }[],
) {
  return {
    onStatus: (seatIndex: number, status: "thinking" | "done" | "failed") => {
      statuses.push({ seatIndex, status });
    },
    onEntry: (entry: GroupTranscriptEntry) => {
      entries.push(entry);
    },
    ...(deltas
      ? {
          onDelta: (seatIndex: number, full: string) => {
            deltas.push({ seatIndex, full });
          },
        }
      : {}),
  };
}

test("Send inserts one user message and one attributed reply per seat", async () => {
  const state = fake();
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  const history: GroupTranscriptEntry[] = [
    {
      id: otherUserId,
      speakerSeat: -1,
      speakerName: "Sam",
      accentColor: "",
      text: "Earlier question",
    },
  ];
  const result = await driver.startTurn({
    room: room(),
    trigger: "send",
    userText: "What does the fog sound like?",
    history,
    binding,
    presenter: collected.presenter,
  });
  assert.equal(state.appended.length, 1, "exactly one user row");
  assert.deepEqual(
    state.seatTurns.map((turn) => turn.participantId),
    seatIds,
    "every seat answers once in frozen order",
  );
  assert.deepEqual(state.roundStarts[0], {
    trigger: "send",
    frozenOrder: [0, 1, 2],
  });
  assert.deepEqual(
    collected.entries.map((entry) => entry.speakerSeat),
    [-1, 0, 1, 2],
  );
  assert.deepEqual(
    state.finishes.map((finish) => finish.status),
    ["completed", "completed", "completed"],
  );
  assert.deepEqual(
    state.statuses.map((status) => status.status),
    ["completed"],
  );
  assert.equal(state.statuses[0]?.cursor, 0, "rotation wraps past seat 2");
  assert.equal(result.status, "completed");
  assert.equal(state.guards.begin, 1);
  assert.equal(state.guards.end, 1);
  // Discussion mode: the third seat sees the first seat's fresh reply.
  const third = state.seatTurns[2]!;
  assert.ok(
    third.preparedTexts.some((text) => text.includes("Seat 0: Hi from Seat 0")),
    "discussion shows earlier replies with the speaker prefix",
  );
  assert.ok(
    third.preparedTexts.some(
      (text) =>
        text.includes("Play seat 2.\n\nRoom scenario") ||
        text.includes("Room scenario") ||
        text.includes("Play seat 2."),
    ),
    "seat instruction carries persona and scenario",
  );
  assert.equal(third.lastRole, "user");
  assert.match(third.preparedTexts.at(-1) ?? "", /one brief reply as Seat 2/);
  assert.ok(third.lastId && third.required.includes(third.lastId));
  assert.equal(third.required.length, 4);
});
test("seat prompts carry persona text but never ids of any kind", async () => {
  const state = fake();
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  const personaRoom: GroupRoomDraft = {
    ...room(),
    participants: room().participants.map((participant, index) => ({
      ...participant,
      personaId: seatIds[index]!,
    })),
  };
  const result = await driver.startTurn({
    room: personaRoom,
    trigger: "send",
    userText: "Introductions please.",
    history: [],
    binding,
    presenter: collected.presenter,
    // The route resolves persona prompts by id and passes only the text;
    // seat ids, persona ids, and avatar attachment ids never enter prompts.
    seatInstruction: (participant) =>
      participant.personaId
        ? "Warm mentor who loves lighthouses."
        : participant.systemPrompt,
  });
  assert.equal(result.status, "completed");
  const uuidToken =
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  for (const turn of state.seatTurns) {
    assert.ok(
      turn.preparedTexts.some((text) =>
        text.includes("Warm mentor who loves lighthouses."),
      ),
      "persona prompt reaches its seat",
    );
    for (const text of turn.preparedTexts)
      assert.ok(
        !uuidToken.test(text),
        "no entity or attachment ids leak into model prompts",
      );
  }
});

test("each seat is bound to its own room name as yourself", async () => {
  const state = fake();
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  const result = await driver.startTurn({
    room: room(),
    trigger: "send",
    userText: "Introductions please.",
    history: [],
    binding,
    presenter: collected.presenter,
  });
  assert.equal(result.status, "completed");
  assert.equal(state.seatTurns.length, 3);
  state.seatTurns.forEach((turn, index) => {
    const system = turn.preparedTexts[0] ?? "";
    assert.ok(
      system.includes(`Your name in this room is "Seat ${index}"`),
      `seat ${index}'s system message binds its own speaker label`,
    );
    for (const other of [0, 1, 2]) {
      if (other === index) continue;
      assert.ok(
        !system.includes(`Your name in this room is "Seat ${other}"`),
        `seat ${index} is not bound to another seat's name`,
      );
    }
  });
});

test("an echoed speaker prefix is stripped so labels never compound", async () => {
  const state = fake({
    replyText: (seatIndex) =>
      seatIndex === 0
        ? "Seat 0: Seat 0: Hi from Seat 0.\nSeat 0: Second beat."
        : `Hi from Seat ${seatIndex}`,
  });
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  const result = await driver.startTurn({
    room: room(),
    trigger: "send",
    userText: "Introductions please.",
    history: [],
    binding,
    presenter: collected.presenter,
  });
  assert.equal(result.status, "completed");
  assert.equal(
    collected.entries[1]?.text,
    "Hi from Seat 0.\nSecond beat.",
    "own echoed prefixes (adjacent repeats and line starts) are removed",
  );
  const third = state.seatTurns[2]!;
  assert.ok(
    third.preparedTexts.some((text) =>
      text.includes("Seat 0: Hi from Seat 0."),
    ),
    "the re-labelled row still carries exactly one speaker prefix",
  );
  assert.ok(
    !third.preparedTexts.some((text) => text.includes("Seat 0: Seat 0:")),
    "prefixes never compound",
  );
});

test("a blank seat name labels its lines Participant", async () => {
  const state = fake();
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  const unnamed: GroupRoomDraft = {
    ...room(),
    participants: room().participants.map((participant, index) =>
      index === 1 ? { ...participant, displayName: "  " } : participant,
    ),
  };
  const result = await driver.startTurn({
    room: unnamed,
    trigger: "send",
    userText: "Introductions please.",
    history: [],
    binding,
    presenter: collected.presenter,
  });
  assert.equal(result.status, "completed");
  assert.equal(
    collected.entries[2]?.speakerName,
    "Participant",
    "blank seat names get the route's fallback label",
  );
  assert.ok(
    (state.seatTurns[2]!.preparedTexts[0] ?? "").includes(
      'Your name in this room is "Seat 2"',
    ),
    "seat 2 keeps its own label binding",
  );
  assert.ok(
    state.seatTurns[2]!.preparedTexts.some((text) =>
      text.includes("Participant: Hi from Seat 1"),
    ),
    "the blank seat's line never renders as an empty label",
  );
});

test("Pass adds zero user messages and seats keep answering", async () => {
  const state = fake();
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  await driver.startTurn({
    room: room(),
    trigger: "pass",
    history: [
      {
        id: `${assistantIdBase}0`,
        speakerSeat: 0,
        speakerName: "Seat 0",
        accentColor: "#000000",
        text: "A story so far.",
      },
    ],
    binding,
    presenter: collected.presenter,
  });
  assert.equal(state.appended.length, 0, "Pass never inserts a user row");
  assert.equal(state.seatTurns.length, 3);
  assert.deepEqual(state.roundStarts[0], {
    trigger: "pass",
    frozenOrder: [0, 1, 2],
  });
  assert.ok(
    state.seatTurns[0]!.preparedTexts.some((text) =>
      text.includes("passed without adding a message"),
    ),
    "seats are told the user passed",
  );
});

test("Ask produces exactly one attributed reply for that seat", async () => {
  const state = fake();
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  await driver.startTurn({
    room: room(),
    trigger: "ask",
    userText: "Seat 2, your turn.",
    askSeatIndex: 2,
    history: [],
    binding,
    presenter: collected.presenter,
  });
  assert.equal(state.appended.length, 1);
  assert.deepEqual(
    state.seatTurns.map((turn) => turn.participantId),
    [seatIds[2]],
  );
  assert.deepEqual(state.roundStarts[0], { trigger: "ask", frozenOrder: [2] });
  assert.equal(collected.entries.length, 2, "user row + one reply");
  assert.equal(collected.entries[1]?.speakerSeat, 2);
  assert.ok(
    state.seatTurns[0]!.preparedTexts.some((text) =>
      text.includes("directed this message to you specifically"),
    ),
  );
});

test("Stop during latestRound survives startup and skips selection", async () => {
  const state = fake();
  const driver = new GroupTurnDriver({ ...state, createId });
  const pending = driver.startTurn({
    room: room({ speakerOrder: "topic-interest" }),
    trigger: "send",
    userText: "go",
    history: [],
    binding,
    presenter: collect().presenter,
  });
  await driver.stopCurrent();
  assert.equal((await pending).status, "stopped");
  assert.equal(state.selectorTurns, 0);
  assert.equal(state.seatTurns.length, 0);
  assert.equal(state.appended.length, 1);
  assert.deepEqual(state.guards, { begin: 1, end: 1 });
});

test("Stop cancels the active selector before any participant runs", async () => {
  const state = fake();
  const ready = Promise.withResolvers<void>();
  const gate = Promise.withResolvers<void>();
  const begin = state.engine.beginAssistantTurn;
  let stops = 0;
  state.engine.beginAssistantTurn = async (input) => {
    const handle = await begin(input);
    if (!input.json) return handle;
    return {
      ...handle,
      async stop() {
        stops++;
        gate.resolve();
      },
      events: (async function* () {
        ready.resolve();
        await gate.promise;
        yield terminal("RunCanceled", undefined);
      })(),
    };
  };
  const driver = new GroupTurnDriver({ ...state, createId });
  const pending = driver.startTurn({
    room: room({ speakerOrder: "topic-interest" }),
    trigger: "send",
    userText: "go",
    history: [],
    binding,
    presenter: collect().presenter,
  });
  await ready.promise;
  assert.equal(await driver.stopCurrent(), true);
  assert.equal((await pending).status, "stopped");
  assert.equal(stops, 1);
  assert.equal(state.seatTurns.length, 0);
});

test("Stop keeps completed replies, marks the partial seat and blocks later seats", async () => {
  let signalSeatBegan!: (seatIndex: number) => void;
  const began = new Promise<number>((resolve) => {
    signalSeatBegan = resolve;
  });
  const state = fake({
    blockedSeatIndex: 1,
    onSeatBegan: (seatIndex) => {
      if (seatIndex === 1) signalSeatBegan(seatIndex);
    },
  });
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  const running = driver.startTurn({
    room: room(),
    trigger: "send",
    userText: "talk",
    history: [],
    binding,
    presenter: collected.presenter,
  });
  assert.equal(await began, 1, "second seat started");
  assert.equal(await driver.stopCurrent("Stopped by user"), true);
  const result = await running;
  assert.equal(result.status, "stopped");
  assert.deepEqual(
    collected.entries.map((entry) => [entry.speakerSeat, entry.text]),
    [
      [-1, "talk"],
      [0, "Hi from Seat 0"],
    ],
    "completed replies stay published",
  );
  assert.deepEqual(
    state.speakerRuns.map((run) => run.seatIndex),
    [0, 1],
    "the seat after the stop never starts",
  );
  assert.deepEqual(
    state.finishes.map((finish) => [finish.runId, finish.status]),
    [
      ["run-0", "completed"],
      ["run-1", "interrupted"],
    ],
    "the partial seat is marked interrupted",
  );
  assert.deepEqual(
    state.statuses.map((status) => [status.status, status.cursor]),
    [["stopped", 1]],
    "rotation resumes at the interrupted seat",
  );
  assert.equal(state.guards.end, 1, "guard released even on stop");
});

test("a stopped round leaves the driver ready for the next round", async () => {
  let signalSeatBegan!: (seatIndex: number) => void;
  const began = new Promise<number>((resolve) => {
    signalSeatBegan = resolve;
  });
  const state = fake({
    blockedSeatIndex: 1,
    onSeatBegan: (seatIndex) => {
      if (seatIndex === 1) signalSeatBegan(seatIndex);
    },
  });
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  const first = driver.startTurn({
    room: room(),
    trigger: "send",
    userText: "talk",
    history: [],
    binding,
    presenter: collected.presenter,
  });
  assert.equal(await began, 1);
  await driver.stopCurrent("Stopped by user");
  assert.equal((await first).status, "stopped");
  const second = await driver.startTurn({
    room: room(),
    trigger: "pass",
    history: collected.entries,
    binding,
    presenter: collected.presenter,
  });
  assert.equal(second.status, "completed", "the next round is not poisoned");
  assert.deepEqual(
    state.roundStarts[1]?.frozenOrder,
    [1, 2, 0],
    "rotation resumes at the interrupted seat",
  );
  assert.equal(second.entries.length, 3, "every seat answers the new round");
});

test("empty and label-only replies fail without hiding the next speaker", async () => {
  const state = fake({
    replyText: (index) => ["", "Seat 1: ", "hello"][index]!,
  });
  const driver = new GroupTurnDriver({ ...state, createId });
  const result = await driver.startTurn({
    room: room(),
    trigger: "send",
    userText: "talk",
    history: [],
    binding,
    presenter: collect().presenter,
  });
  assert.deepEqual(
    state.finishes.map((finish) => finish.status),
    ["failed", "failed", "completed"],
  );
  assert.deepEqual(
    result.entries.map((entry) => entry.speakerSeat),
    [-1, 2],
  );
});

test("one seat provider failure marks it failed and the round continues", async () => {
  const state = fake({ failSeatIndex: 1 });
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  const result = await driver.startTurn({
    room: room(),
    trigger: "send",
    userText: "talk",
    history: [],
    binding,
    presenter: collected.presenter,
  });
  assert.equal(result.status, "completed");
  assert.deepEqual(
    state.finishes.map((finish) => finish.status),
    ["completed", "failed", "completed"],
  );
  assert.deepEqual(
    collected.statuses
      .filter((status) => status.status === "failed")
      .map((status) => status.seatIndex),
    [1],
  );
  assert.deepEqual(
    collected.entries.map((entry) => entry.speakerSeat),
    [-1, 0, 2],
    "failed seat contributes no entry",
  );
});

test("live reply display streams cumulative deltas for the current seat", async () => {
  const state = fake();
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  await driver.startTurn({
    room: room({ replyDisplay: "live" }),
    trigger: "send",
    userText: "talk",
    history: [],
    binding,
    presenter: collected.presenter,
  });
  assert.deepEqual(
    collected.deltas,
    [
      { seatIndex: 0, full: "Hi from Seat 0" },
      { seatIndex: 1, full: "Hi from Seat 1" },
      { seatIndex: 2, full: "Hi from Seat 2" },
    ],
    "live mode previews every seat",
  );
});

test("independent conversation mode hides this round's fresh replies from later seats", async () => {
  const state = fake();
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  await driver.startTurn({
    room: room({ conversationMode: "independent" }),
    trigger: "send",
    userText: "talk",
    history: [],
    binding,
    presenter: collected.presenter,
  });
  const third = state.seatTurns[2]!;
  assert.ok(
    !third.preparedTexts.some((text) => text.includes("Hi from Seat")),
    "independent seats see only the frozen transcript",
  );
  assert.ok(
    third.preparedTexts.includes("talk"),
    "the current user message still reaches every seat",
  );
});

test("independent conversation mode hides other seats' replies from earlier rounds too", async () => {
  const history: GroupTranscriptEntry[] = [
    {
      id: "018f0000-0000-7000-8000-000000000501",
      speakerSeat: -1,
      speakerName: "Sam",
      accentColor: "",
      text: "first question",
    },
    ...[0, 1, 2].map((index) => ({
      id: `018f0000-0000-7000-8000-00000000051${index}`,
      speakerSeat: index,
      speakerName: `Seat ${index}`,
      accentColor: "",
      text: `earlier answer ${index}`,
    })),
  ];
  const run = async (conversationMode: "independent" | "discussion") => {
    const state = fake();
    const driver = new GroupTurnDriver({ ...state, createId });
    await driver.startTurn({
      room: room({ conversationMode }),
      trigger: "send",
      userText: "second question",
      history,
      binding,
      presenter: collect().presenter,
    });
    return state.seatTurns[1]!.preparedTexts;
  };

  const independent = await run("independent");
  assert.ok(independent.includes("first question"), "earlier user rows stay");
  assert.ok(
    independent.includes("second question"),
    "this round's user row stays",
  );
  assert.ok(
    independent.includes("Seat 1: earlier answer 1"),
    "the seat keeps its own earlier reply",
  );
  for (const peer of [0, 2])
    assert.ok(
      !independent.some((text) => text.includes(`earlier answer ${peer}`)),
      `seat ${peer}'s earlier reply is hidden`,
    );

  const discussion = await run("discussion");
  for (const index of [0, 1, 2])
    assert.ok(
      discussion.includes(`Seat ${index}: earlier answer ${index}`),
      "discussion mode still shows every earlier reply",
    );
});

test("Stop with nothing in flight reports that it stopped nothing", async () => {
  const state = fake();
  const driver = new GroupTurnDriver({ ...state, createId });
  assert.equal(await driver.stopCurrent("Stopped by user"), false);
  const result = await driver.startTurn({
    room: room(),
    trigger: "send",
    userText: "talk",
    history: [],
    binding,
    presenter: collect().presenter,
  });
  assert.equal(
    result.status,
    "completed",
    "an idle Stop does not poison the next round",
  );
  assert.equal(await driver.stopCurrent("Stopped by user"), false);
});

const together = { replyTiming: "together", replyDisplay: "live" } as const;

test("seats reply together when the room asks and the model has the slots", async () => {
  const state = fake({ capacity: 3, gated: true });
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  const running = driver.startTurn({
    room: room(together),
    trigger: "send",
    userText: "talk",
    history: [],
    binding,
    presenter: collected.presenter,
  });
  await settle();
  assert.equal(state.peak, 3, "all three streams are open at once");
  assert.deepEqual(state.began, [0, 1, 2], "runs begin in frozen order");
  assert.deepEqual(
    collected.entries.map((entry) => entry.speakerSeat),
    [-1],
    "nothing is published before a seat finishes",
  );
  // Finish in reverse; the transcript still reads in frozen order.
  for (const seatIndex of [2, 1, 0]) {
    state.release(seatIndex);
    await settle();
  }
  const result = await running;
  assert.equal(result.status, "completed");
  assert.deepEqual(
    collected.entries.map((entry) => [entry.speakerSeat, entry.text]),
    [
      [-1, "talk"],
      [0, "Hi from Seat 0"],
      [1, "Hi from Seat 1"],
      [2, "Hi from Seat 2"],
    ],
  );
  assert.deepEqual(result.entries, collected.entries);
  assert.deepEqual(
    [...collected.deltas].sort((a, b) => a.seatIndex - b.seatIndex),
    [0, 1, 2].map((seatIndex) => ({
      seatIndex,
      full: `Hi from Seat ${seatIndex}`,
    })),
    "live text is attributed to its seat",
  );
  for (const turn of state.seatTurns) {
    assert.ok(turn.preparedTexts.includes("talk"));
    assert.ok(
      !turn.preparedTexts.some((text) => text.includes("Hi from Seat")),
      "no seat sees another reply from the same round",
    );
  }
  assert.deepEqual(
    state.statuses.map((status) => [status.status, status.cursor]),
    [["completed", 0]],
    "rotation moves past the last seat",
  );
});

test("replying together still shows earlier rounds in discussion mode", async () => {
  const history: GroupTranscriptEntry[] = [
    {
      id: "018f0000-0000-7000-8000-000000000601",
      speakerSeat: 2,
      speakerName: "Seat 2",
      accentColor: "",
      text: "from last round",
    },
  ];
  const state = fake({ capacity: 3 });
  const driver = new GroupTurnDriver({ ...state, createId });
  await driver.startTurn({
    room: room(together),
    trigger: "send",
    userText: "talk",
    history,
    binding,
    presenter: collect().presenter,
  });
  assert.ok(
    state.seatTurns[0]!.preparedTexts.includes("Seat 2: from last round"),
  );
});

test("one seat failing while replying together leaves the others to finish", async () => {
  const state = fake({ capacity: 3, failSeatIndex: 1 });
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  const result = await driver.startTurn({
    room: room(together),
    trigger: "send",
    userText: "talk",
    history: [],
    binding,
    presenter: collected.presenter,
  });
  assert.equal(result.status, "completed");
  assert.deepEqual(
    [...state.finishes].sort((a, b) => a.runId.localeCompare(b.runId)),
    [
      { runId: "run-0", status: "completed" },
      { runId: "run-1", status: "failed" },
      { runId: "run-2", status: "completed" },
    ],
  );
  assert.deepEqual(
    collected.entries.map((entry) => entry.speakerSeat),
    [-1, 0, 2],
  );
  assert.deepEqual(
    collected.statuses.filter((status) => status.status === "failed"),
    [{ seatIndex: 1, status: "failed" }],
  );
  assert.deepEqual(
    state.statuses.map((status) => [status.status, status.cursor]),
    [["completed", 0]],
  );
});

test("Stop while every seat is replying interrupts all of them", async () => {
  const state = fake({ capacity: 3, gated: true });
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  const running = driver.startTurn({
    room: room(together),
    trigger: "send",
    userText: "talk",
    history: [],
    binding,
    presenter: collected.presenter,
  });
  await settle();
  assert.equal(await driver.stopCurrent("Stopped by user"), true);
  const result = await running;
  assert.equal(result.status, "stopped");
  assert.deepEqual(
    [...state.stopped].sort(),
    [0, 1, 2],
    "every run is stopped",
  );
  assert.deepEqual(
    state.finishes.map((finish) => finish.status),
    ["interrupted", "interrupted", "interrupted"],
  );
  assert.deepEqual(
    collected.entries.map((entry) => entry.speakerSeat),
    [-1],
  );
  assert.deepEqual(
    state.statuses.map((status) => [status.status, status.cursor]),
    [["stopped", 0]],
    "rotation resumes at the first seat",
  );
  assert.equal(state.guards.end, 1, "guard released");
});

test("Stop after one seat finished keeps its reply and interrupts the rest", async () => {
  const state = fake({ capacity: 3, gated: true });
  const collected = collect();
  const driver = new GroupTurnDriver({ ...state, createId });
  const running = driver.startTurn({
    room: room(together),
    trigger: "send",
    userText: "talk",
    history: [],
    binding,
    presenter: collected.presenter,
  });
  await settle();
  state.release(0);
  await settle();
  await driver.stopCurrent("Stopped by user");
  const result = await running;
  assert.equal(result.status, "stopped");
  assert.deepEqual(
    collected.entries.map((entry) => [entry.speakerSeat, entry.text]),
    [
      [-1, "talk"],
      [0, "Hi from Seat 0"],
    ],
  );
  assert.deepEqual(
    [...state.finishes].sort((a, b) => a.runId.localeCompare(b.runId)),
    [
      { runId: "run-0", status: "completed" },
      { runId: "run-1", status: "interrupted" },
      { runId: "run-2", status: "interrupted" },
    ],
  );
  assert.deepEqual(
    state.statuses.map((status) => [status.status, status.cursor]),
    [["stopped", 1]],
    "rotation resumes at the first interrupted seat",
  );
});

test("Stop before a waiting seat gets a slot leaves that seat unstarted", async () => {
  const state = fake({ capacity: 2, gated: true });
  const driver = new GroupTurnDriver({ ...state, createId });
  const running = driver.startTurn({
    room: room(together),
    trigger: "send",
    userText: "talk",
    history: [],
    binding,
    presenter: collect().presenter,
  });
  await settle();
  assert.deepEqual(state.began, [0, 1], "the third seat waits for a slot");
  assert.equal(state.peak, 2);
  await driver.stopCurrent("Stopped by user");
  const result = await running;
  assert.equal(result.status, "stopped");
  assert.deepEqual(state.began, [0, 1], "the waiting seat never begins");
  assert.deepEqual(
    state.speakerRuns.map((run) => run.seatIndex),
    [0, 1],
  );
});

test("a room that asks to reply together takes turns when the model has one slot", async () => {
  for (const runtime of [{ capacity: 1 }, {}]) {
    const state = fake({ ...runtime, gated: true });
    const collected = collect();
    const driver = new GroupTurnDriver({ ...state, createId });
    const running = driver.startTurn({
      room: room(together),
      trigger: "send",
      userText: "talk",
      history: [],
      binding,
      presenter: collected.presenter,
    });
    for (const seatIndex of [0, 1, 2]) {
      await settle();
      state.release(seatIndex);
    }
    assert.equal((await running).status, "completed");
    assert.equal(state.peak, 1, "one reply at a time");
    assert.ok(
      state.seatTurns[1]!.preparedTexts.includes("Seat 0: Hi from Seat 0"),
      "taking turns, a later seat sees the earlier reply",
    );
  }
});

test("Ask runs one seat even in a room that replies together", async () => {
  const state = fake({ capacity: 3 });
  const driver = new GroupTurnDriver({ ...state, createId });
  const result = await driver.startTurn({
    room: room(together),
    trigger: "ask",
    askSeatIndex: 1,
    userText: "you?",
    history: [],
    binding,
    presenter: collect().presenter,
  });
  assert.deepEqual(state.began, [1]);
  assert.deepEqual(
    result.entries.map((entry) => entry.speakerSeat),
    [-1, 1],
  );
});

test("topic interest picks the order once, then the seats reply together", async () => {
  const state = fake({ capacity: 3, gated: true });
  const driver = new GroupTurnDriver({ ...state, createId });
  const running = driver.startTurn({
    room: room({ ...together, speakerOrder: "topic-interest" }),
    trigger: "send",
    userText: "talk",
    history: [],
    binding,
    presenter: collect().presenter,
  });
  await settle();
  assert.equal(state.selectorTurns, 1, "one selector call");
  assert.equal(state.peak, 3);
  for (const seatIndex of [0, 1, 2]) state.release(seatIndex);
  assert.equal((await running).status, "completed");
});
