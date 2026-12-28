import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage/sqlite-core";
import {
  SQLiteGroupConfigStore,
  emptyGroupParticipant,
  defaultGroupRoomSettings,
  type GroupRoomDraft,
} from "@locallab/groups/config";
import {
  directModelSeat,
  groupModelChoices,
  groupSeatChoices,
  newGroupRoomDraft,
  personaSeatFromIntent,
} from ".";
import {
  GROUP_INFO_DISMISS,
  GROUP_INFO_PARAGRAPHS,
  GROUP_INFO_TITLE,
  GROUP_NO_SHARED_MODEL,
  GROUP_SEAT_DRUNK,
  GROUP_SEAT_MODEL_NOTE,
  GROUP_MORE_ORDERS,
  groupMoreSwitches,
  moreSwitchValue,
  setMoreSwitch,
  GROUP_SETUP_CHROME,
  GROUP_TALK_CARDS,
  changeSeatModel,
  choicesFromSettings,
  defaultGroupTalkChoices,
  groupCanStart,
  selectPrimaryTalk,
  settingsForChoices,
} from "./talk";
import { withStoreTables } from "../../platform/migrated-test-database.mts";

const PERSONA = "0195c000-0000-7000-8000-0000000000b1";
const CONNECTION = "0195c000-0000-7000-8000-0000000000b2";

describe("group setup helpers", () => {
  it("seats a Persona by identity from the add-to-group intent", () => {
    const seat = personaSeatFromIntent({
      kind: "add-persona-to-group",
      personaId: PERSONA,
      identity: {
        personaId: PERSONA,
        name: "Ada Lovelace",
        prompt: "",
        description: "",
        photoAttachmentId: null,
        appearance: {
          initials: "AL",
          shape: "circle",
          accentColor: "#000000",
          backgroundColor: "#ffffff",
        },
        profile: {},
        revision: { wallMs: 1, counter: 1, deviceId: "" },
      },
    });
    expect(seat.personaId).toBe(PERSONA);
    expect(seat.providerConnectionId).toBeNull();
    expect(seat.displayName).toBe("Ada Lovelace");
  });

  it("binds a direct model seat to the connection identity and exact model", () => {
    const seat = directModelSeat({
      id: CONNECTION,
      label: "Lab",
      modelId: "llama-3.3-70b",
    });
    expect(seat.providerConnectionId).toBe(CONNECTION);
    expect(seat.modelId).toBe("llama-3.3-70b");
    expect(seat.personaId).toBeNull();
  });

  it("offers personas before direct connections with distinct details", () => {
    const choices = groupSeatChoices(
      [{ id: PERSONA, name: "Ada" }],
      [{ id: CONNECTION, label: "Lab", modelId: "llama" }],
    );
    expect(choices[0]).toEqual({
      value: `persona:${PERSONA}`,
      label: "Ada",
      detail: "Persona",
    });
    expect(choices[1]?.value).toBe(`connection:${CONNECTION}`);
    expect(choices[1]?.detail).toContain("direct model");
  });

  it("starts a fresh room draft empty", () => {
    const draft = newGroupRoomDraft("0195c000-0000-7000-8000-0000000000c1");
    expect(draft.id).toBeNull();
    expect(draft.participants).toEqual([]);
  });
});

const CONVERSATION = "0195c000-0000-7000-8000-0000000000c1";

function adapter(database: DatabaseSync): SQLiteDatabasePort {
  return {
    execAsync: async (sql) => database.exec(sql),
    runAsync: async (sql, ...params: SqliteBindValue[]) =>
      database.prepare(sql).run(...params),
    getFirstAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
      (database.prepare(sql).get(...params) as T | undefined) ?? null,
    getAllAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
      database.prepare(sql).all(...params) as T[],
    withTransactionAsync: async (work) => {
      database.exec("BEGIN IMMEDIATE");
      try {
        await work();
        database.exec("COMMIT");
      } catch (cause) {
        database.exec("ROLLBACK");
        throw cause;
      }
    },
  };
}

const id = (n: number) =>
  `0195c000-0000-7000-8000-${n.toString().padStart(12, "0")}`;
let nextId = 900;
const createId = () => id(nextId++);

describe("room settings persistence", () => {
  it("maps installed models to blob: shared-model choices", () => {
    expect(
      groupModelChoices([
        { blobId: "b1", name: "Liquid LFM2.5-2.6B" },
        { blobId: "", name: "ignored" },
      ]),
    ).toEqual([{ value: "blob:b1", label: "Liquid LFM2.5-2.6B" }]);
  });

  it("persists room settings and per-seat drunk through saveRoom/loadRoom", async () => {
    const database = withStoreTables(new DatabaseSync(":memory:"));
    const port = adapter(database);
    const config = new SQLiteGroupConfigStore(port);
    const draft: GroupRoomDraft = {
      id: null,
      name: "War room",
      scenario: "Ship-day standup",
      userDisplayName: "Barrett",
      conversationId: CONVERSATION,
      settings: {
        conversationMode: "independent",
        speakerOrder: "dice",
        replyDisplay: "live",
        replyTiming: "together",
        sharedModelId: "blob:cafe",
        responseLimitTokens: 320,
      },
      participants: [
        {
          ...emptyGroupParticipant(),
          personaId: PERSONA,
          displayName: "Ada",
          drunk: true,
        },
        {
          ...emptyGroupParticipant(),
          personaId: PERSONA,
          displayName: "Grace",
          drunk: false,
        },
      ],
    };
    const roomId = await config.saveRoom(draft, createId);
    const loaded = await config.loadRoom(roomId);
    expect(loaded?.settings).toEqual(draft.settings);
    expect(loaded?.participants.map((seat) => seat.drunk)).toEqual([
      true,
      false,
    ]);
  });
});

describe("group room in the reference's words", () => {
  it("keeps Start locked at one person and enables it at two, with no Pro pill", () => {
    expect(groupCanStart(0)).toEqual({
      enabled: false,
      hint: "Add at least 2 to start",
    });
    expect(groupCanStart(1)).toEqual({
      enabled: false,
      hint: "Add at least 2 to start",
    });
    expect(groupCanStart(2)).toEqual({ enabled: true, hint: null });
    expect(GROUP_SETUP_CHROME.proFeature).toBeNull();
    expect(GROUP_TALK_CARDS.map((card) => [card.title, card.sentence])).toEqual(
      [["Take turns", "Everyone answers in order, one after another."]],
    );
    // Every offered card must survive a save and reload.
    for (const card of GROUP_TALK_CARDS) {
      const saved = settingsForChoices(
        selectPrimaryTalk(defaultGroupTalkChoices(), card.id),
        defaultGroupRoomSettings(),
      );
      expect(choicesFromSettings(saved).primary).toBe(card.id);
    }
    // A model on this phone writes one reply at a time, so "Reply at the same
    // time" is offered only when the room's model is served elsewhere.
    expect(
      groupMoreSwitches("blob:cafe").map((option) => option.title),
    ).toEqual(["Reply to you only", "Show replies as they are written"]);
    expect(groupMoreSwitches(null).map((option) => option.title)).toEqual([
      "Reply to you only",
      "Show replies as they are written",
    ]);
    expect(
      groupMoreSwitches("dev:group-lab").map((option) => option.title),
    ).toEqual([
      "Reply to you only",
      "Show replies as they are written",
      "Reply at the same time",
    ]);
    // "Save memory" needs a model per seat; every seat shares the room's model.
    expect(GROUP_INFO_PARAGRAPHS.join(" ")).not.toMatch(/save memory/i);
    expect(GROUP_MORE_ORDERS.map((order) => order.title)).toEqual([
      "Dice roll",
      "Topic interest",
    ]);
    expect(GROUP_TALK_CARDS.map((card) => card.id)).not.toContain("dice");
    expect(GROUP_INFO_TITLE).toBe("How Group Chat works");
    // Every seat runs on the room's shared model, and the copy must say so.
    expect(GROUP_NO_SHARED_MODEL).toBe("No shared model");
    expect(GROUP_NO_SHARED_MODEL).not.toMatch(/each seat/i);
    expect(GROUP_SEAT_MODEL_NOTE).toMatch(/shared model answers for everyone/);
    expect(GROUP_SEAT_MODEL_NOTE).toMatch(/not used yet/);
    // The Drunk switch says both things it does, and that it can be undone.
    expect(GROUP_SEAT_DRUNK.title).toBe("Drunk");
    expect(GROUP_SEAT_DRUNK.sentence).toMatch(/Looser, funnier, shorter/);
    expect(GROUP_SEAT_DRUNK.sentence).toMatch(/last few messages/);
    expect(GROUP_SEAT_DRUNK.sentence).toMatch(/remember everything again/);
    expect(GROUP_SEAT_DRUNK.label("Aldric Vane")).toBe(
      "Drunk mode for Aldric Vane",
    );
    expect(GROUP_SEAT_DRUNK.label(" ")).toBe("Drunk mode for this person");
    expect(GROUP_INFO_DISMISS).toBe("Got it");
    expect(GROUP_INFO_PARAGRAPHS.join("\n\n")).toContain(
      "Take turns: every AI answers your message in order.",
    );
  });

  it("changes one seat's model and leaves the other seat's model in place", () => {
    const seats = [
      {
        ...emptyGroupParticipant(),
        personaId: PERSONA,
        displayName: "Mini",
        modelId: "model-a",
      },
      {
        ...emptyGroupParticipant(),
        providerConnectionId: CONNECTION,
        displayName: "Ada",
        modelId: "model-b",
      },
    ];
    const next = changeSeatModel(seats, 0, {
      modelId: "model-c",
      providerConnectionId: CONNECTION,
    });
    expect(next[0]?.modelId).toBe("model-c");
    expect(next[0]?.personaId).toBe(PERSONA);
    expect(next[0]?.providerConnectionId).toBeNull();
    expect(next[1]?.modelId).toBe("model-b");
    expect(next[1]?.providerConnectionId).toBe(CONNECTION);
  });

  it("keeps dice and topic interest under More so an existing room still opens", () => {
    const dice = choicesFromSettings({
      ...defaultGroupRoomSettings(),
      speakerOrder: "dice",
    });
    expect(dice.extraOrder).toBe("dice");
    expect(dice.primary).toBeNull();
    expect(
      settingsForChoices(dice, defaultGroupRoomSettings()).speakerOrder,
    ).toBe("dice");
    const topic = choicesFromSettings({
      ...defaultGroupRoomSettings(),
      speakerOrder: "topic-interest",
      conversationMode: "independent",
      replyDisplay: "live",
    });
    expect(topic.extraOrder).toBe("topic-interest");
    expect(topic.replyToYouOnly).toBe(true);
    expect(topic.showRepliesLive).toBe(true);
    expect(topic.replyAtTheSameTime).toBe(false);
  });

  it("saves live text and replying together as separate settings", () => {
    const onDevice = {
      ...defaultGroupRoomSettings(),
      sharedModelId: "blob:cafe",
    };
    const remote = {
      ...defaultGroupRoomSettings(),
      sharedModelId: "dev:group-lab",
    };

    const live = setMoreSwitch(
      defaultGroupTalkChoices(),
      "show-replies-live",
      true,
    );
    expect(settingsForChoices(live, onDevice)).toMatchObject({
      replyDisplay: "live",
      replyTiming: "sequential",
    });

    const together = setMoreSwitch(
      defaultGroupTalkChoices(),
      "reply-at-the-same-time",
      true,
    );
    const saved = settingsForChoices(together, remote);
    expect(saved).toMatchObject({
      replyDisplay: "live",
      replyTiming: "together",
    });
    expect(
      moreSwitchValue(together, "show-replies-live", remote.sharedModelId),
    ).toBe(true);
    expect(choicesFromSettings(saved).replyAtTheSameTime).toBe(true);

    // The same choice on a phone model never saves as together.
    expect(settingsForChoices(together, onDevice)).toMatchObject({
      replyDisplay: "complete",
      replyTiming: "sequential",
    });
    expect(
      choicesFromSettings({ ...saved, sharedModelId: "blob:cafe" })
        .replyAtTheSameTime,
    ).toBe(false);

    // Turning live text off also turns off replying together.
    const off = setMoreSwitch(
      { ...together, showRepliesLive: true },
      "show-replies-live",
      false,
    );
    expect(off.replyAtTheSameTime).toBe(false);
    expect(settingsForChoices(off, remote)).toMatchObject({
      replyDisplay: "complete",
      replyTiming: "sequential",
    });
  });

  it("round-trips every offered switch through settings", () => {
    for (const sharedModelId of ["blob:cafe", "dev:group-lab"]) {
      for (const option of groupMoreSwitches(sharedModelId)) {
        const base = { ...defaultGroupRoomSettings(), sharedModelId };
        const on = setMoreSwitch(defaultGroupTalkChoices(), option.id, true);
        const reopened = choicesFromSettings(settingsForChoices(on, base));
        expect(moreSwitchValue(reopened, option.id, sharedModelId)).toBe(true);
      }
    }
  });

  it("copies the persona prompt onto the seat", () => {
    const seat = personaSeatFromIntent({
      kind: "add-persona-to-group",
      personaId: PERSONA,
      identity: {
        personaId: PERSONA,
        name: "Mini",
        prompt: "Be concise.",
        description: "",
        photoAttachmentId: null,
        appearance: {
          initials: "M",
          shape: "circle",
          accentColor: "#00897B",
          backgroundColor: "#ffffff",
        },
        profile: {},
        revision: { wallMs: 1, counter: 1, deviceId: "" },
      },
    });
    expect(seat.systemPrompt).toBe("Be concise.");
    expect(seat.accentColor).toBe("#00897B");
  });
});
