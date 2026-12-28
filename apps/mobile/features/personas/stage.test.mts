import { describe, expect, it } from "vitest";
import { DEFAULT_PERSONA_APPEARANCE } from "@locallab/personas/library";
import { readPersonaMemorySettings } from "@locallab/personas/memory-scope";
import type { PersonaEditorDraft } from "./index";
import {
  ACCENT_SWATCHES,
  ANY_MODEL_LABEL,
  EXPRESSION_NAMES,
  PERSONA_COMPOSER_PLACEHOLDER,
  PERSONA_MODE_SUBTITLE,
  USE_GLOBAL_SPEED_LABEL,
  WORKFLOW_HELP,
  WORKFLOW_PLACEHOLDERS,
  addOutfit,
  applyEditorFields,
  editorFieldsFromDraft,
  effectiveVoiceSpeed,
  emptyStage,
  expressionActions,
  expressionGrid,
  generateMissingMoods,
  importExpressionSprite,
  replyMood,
  keepOutOfSharedPool,
  modelOfferedInGroup,
  personaMemoryScope,
  profileWithSharedPool,
  profileWithStage,
  sendFromStage,
  stageCardView,
  togglePrompt,
  voiceRecord,
  workflowForPersona,
} from "./stage";

const CONNECTION = "0195c000-0000-7000-8000-0000000000aa";
const PERSONA = "0195c000-0000-7000-8000-0000000000ab";

function draft(
  overrides: Partial<PersonaEditorDraft> = {},
): PersonaEditorDraft {
  return {
    name: "Mini",
    description: "",
    prompt: "Be helpful, concise, and practical.",
    photoAttachmentId: "0195c000-0000-7000-8000-0000000000ac",
    appearance: { ...DEFAULT_PERSONA_APPEARANCE },
    profile: { memory: { extract: true, inject: false, share: false } },
    ...overrides,
  };
}

const longPrompt = `${"Ask a clarifying question when needed. ".repeat(12)}Stay warm.`;

describe("persona stage card", () => {
  it("shows the photo, prompt, color, voice, and routes send to that persona", () => {
    const card = stageCardView({
      id: PERSONA,
      name: "Mini",
      prompt: longPrompt,
      expanded: false,
      accentColor: "#00897B",
      voiceName: "Adam",
      photoUri: "file:///mini.png",
    });
    expect(card.photoUri).toBe("file:///mini.png");
    expect(card.name).toBe("Mini");
    expect(card.prompt).toBe(longPrompt);
    expect(card.colorChip).toEqual({ label: "Color", color: "#00897B" });
    expect(card.voiceChip).toEqual({ name: "Adam" });
    expect(card.placeholder).toBe(PERSONA_COMPOSER_PLACEHOLDER);
    expect(card.control).toBe("Read more");

    const sent = sendFromStage({
      personaId: card.id,
      prompt: card.prompt,
      firstMessage: "",
      userText: "Hello Mini",
      photoUri: card.photoUri,
      faceCrop: { centerX: 0.4, centerY: 0.35, radius: 0.18 },
    });
    expect(sent.personaId).toBe(PERSONA);
    expect(sent.headerFace?.uri).toBe("file:///mini.png");
    expect(sent.headerFace?.crop.centerX).toBeCloseTo(0.4);
    expect(sent.transcript).toEqual([{ role: "user", text: "Hello Mini" }]);
  });

  it("toggles Read more and Show less without leaving the card", () => {
    const collapsed = stageCardView({
      id: PERSONA,
      name: "Mini",
      prompt: longPrompt,
      expanded: false,
      accentColor: "#00897B",
      voiceName: "Adam",
      photoUri: "file:///mini.png",
    });
    const opened = togglePrompt(collapsed.expanded);
    expect(opened).toEqual({
      expanded: true,
      label: "Show less",
      navigates: false,
    });
    const expanded = stageCardView({
      id: collapsed.id,
      name: "Mini",
      prompt: longPrompt,
      expanded: opened.expanded,
      accentColor: "#00897B",
      voiceName: "Adam",
      photoUri: "file:///mini.png",
    });
    expect(expanded.id).toBe(collapsed.id);
    expect(expanded.control).toBe("Show less");
    const closed = togglePrompt(expanded.expanded);
    expect(closed.label).toBe("Read more");
    expect(closed.navigates).toBe(false);
    expect(closed.expanded).toBe(false);
  });
});

describe("persona editor fields", () => {
  it("round-trips each editor field and keeps None (use any) off the seat model", () => {
    const base = draft();
    const fields = {
      ...editorFieldsFromDraft(base),
      name: "Mini",
      prompt: longPrompt,
      firstMessage: "",
      personaMode: true,
      photoAttachmentId: base.photoAttachmentId,
      accentColor: ACCENT_SWATCHES[12],
      preferredModelConnectionId: null,
      voice: { providerName: "Kokoro", name: "Adam", speed: "global" as const },
      workflowSource: "custom" as const,
      workflowJson: '{"prompt":"%PROMPT% %LORA% %LORA_WEIGHT%"}',
      scenePictureUri: null,
      outfits: [{ id: "default", name: "Default", pictureUri: null }],
    };
    const saved = applyEditorFields(base, fields);
    const again = editorFieldsFromDraft(saved);
    expect(again.name).toBe("Mini");
    expect(again.prompt).toBe(longPrompt);
    expect(again.firstMessage).toBe("");
    expect(again.personaMode).toBe(true);
    expect(again.photoAttachmentId).toBe(base.photoAttachmentId);
    expect(again.accentColor).toBe(ACCENT_SWATCHES[12]);
    expect(again.preferredModelConnectionId).toBeNull();
    expect(again.voice).toEqual({
      providerName: "Kokoro",
      name: "Adam",
      speed: "global",
    });
    expect(again.workflowSource).toBe("custom");
    expect(again.workflowJson).toContain("%PROMPT%");
    expect(again.scenePictureUri).toBeNull();
    expect(PERSONA_MODE_SUBTITLE).toMatch(/group chats/);
    expect(ANY_MODEL_LABEL).toBe("None (use any)");
    expect(readPersonaMemorySettings(saved.profile)).toEqual({
      extract: true,
      inject: false,
      share: false,
    });
    expect(
      modelOfferedInGroup(null, [{ id: CONNECTION, modelId: "lfm" }]),
    ).toEqual({
      status: "any",
    });
    expect(
      modelOfferedInGroup(CONNECTION, [{ id: CONNECTION, modelId: "lfm" }]),
    ).toEqual({ status: "chosen", connectionId: CONNECTION, modelId: "lfm" });
  });

  it("uses a pasted workflow only while ComfyUI is the image backend", () => {
    const stage = {
      ...emptyStage(),
      workflowSource: "custom" as const,
      workflowJson: '{"nodes":"%PROMPT%"}',
    };
    expect(workflowForPersona(stage, "comfyui")).toBe('{"nodes":"%PROMPT%"}');
    expect(workflowForPersona(stage, "global")).toBeNull();
    expect(WORKFLOW_PLACEHOLDERS).toEqual([
      "%PROMPT%",
      "%LORA%",
      "%LORA_WEIGHT%",
    ]);
    expect(WORKFLOW_HELP).toContain("%PROMPT%");
    expect(WORKFLOW_HELP).toContain("%LORA%");
    expect(WORKFLOW_HELP).toContain("%LORA_WEIGHT%");
    expect(WORKFLOW_HELP).not.toContain("{expression}");
  });
});

describe("first message", () => {
  it("shows the sentence as an assistant row and does not hide it in the prompt", () => {
    const sentence = "I am here when you are ready.";
    const prompt = "Be helpful, concise, and practical.";
    const sent = sendFromStage({
      personaId: PERSONA,
      prompt,
      firstMessage: sentence,
      userText: "Hi",
      photoUri: "file:///mini.png",
      faceCrop: null,
    });
    expect(sent.systemPrompt).toBe(prompt);
    expect(sent.systemPrompt.includes(sentence)).toBe(false);
    expect(sent.transcript[0]).toEqual({ role: "assistant", text: sentence });
    expect(sent.transcript[1]).toEqual({ role: "user", text: "Hi" });
  });
});

describe("expression grid", () => {
  it("renders 0 of 28, only the twelve names, imports one sprite, and still chats with no outfit", () => {
    const empty = expressionGrid({});
    expect(empty.label).toBe("0 of 28");
    expect(empty.cells).toHaveLength(28);
    expect(empty.names).toEqual([...EXPRESSION_NAMES]);
    expect(
      empty.cells.filter((cell) => cell.name).map((cell) => cell.name),
    ).toEqual([...EXPRESSION_NAMES]);
    expect(empty.cells.filter((cell) => cell.name === null)).toHaveLength(16);
    expect(
      empty.cells
        .filter((cell) => cell.name === null)
        .every((cell) => cell.missing),
    ).toBe(true);
    expect(expressionActions().map((action) => action.id)).toEqual([
      "import-sprites",
      "new-outfit",
      "scene",
      "generate",
    ]);
    expect(expressionActions().every((action) => action.badge === null)).toBe(
      true,
    );

    const sprites = importExpressionSprite(
      {},
      "amusement",
      "file:///amusement.png",
    );
    const filled = expressionGrid(sprites);
    expect(filled.label).toBe("1 of 28");
    expect(
      filled.cells.find((cell) => cell.name === "amusement")?.pictureUri,
    ).toBe("file:///amusement.png");
    expect(() =>
      importExpressionSprite({}, "serenity", "file:///nope.png"),
    ).toThrow(/twelve named/);

    const sent = sendFromStage({
      personaId: PERSONA,
      prompt: "Be practical.",
      firstMessage: "",
      userText: "Still here",
      photoUri: "file:///mini.png",
      faceCrop: null,
    });
    expect(sent.canChat).toBe(true);
    expect(sent.personaId).toBe(PERSONA);
    const outfits = addOutfit(
      [{ id: "default", name: "Default", pictureUri: null }],
      "file:///coat.png",
    );
    expect(outfits[0]?.pictureUri).toBeNull();
    expect(outfits[1]?.pictureUri).toBe("file:///coat.png");
  });

  it("fills an empty mood from the current picture and leaves a sprite that is already there", async () => {
    const calls: {
      mood: string | null;
      overridden: boolean;
      prompt: string;
    }[] = [];
    const server = {
      ready: true,
      backend: "a1111" as const,
      paint: (request: {
        mood: string | null;
        overridden: boolean;
        prompt: string;
      }) => {
        calls.push({
          mood: request.mood,
          overridden: request.overridden,
          prompt: request.prompt,
        });
        return request.mood
          ? `file:///${request.mood}.png`
          : "file:///picked.png";
      },
    };
    const filled = await generateMissingMoods({
      pictureUri: "file:///current.png",
      sprites: { amusement: "file:///kept.png" },
      replace: false,
      picked: null,
      personaWorkflow: { name: "Persona", definition: { nodes: "%PROMPT%" } },
      server,
    });
    expect(filled.sprites.amusement).toBe("file:///kept.png");
    expect(filled.sprites.admiration).toBe("file:///admiration.png");
    expect(filled.filled).toContain("admiration");
    expect(filled.filled).not.toContain("amusement");
    expect(filled.kept).toContain("amusement");
    expect(calls.every((call) => call.overridden === false)).toBe(true);
    expect(calls.find((call) => call.mood === "admiration")?.prompt).toContain(
      "Change the facial expression to: admiration",
    );
    expect(
      calls.some((call) => call.prompt.includes("in the same place in the")),
    ).toBe(false);
    expect(EXPRESSION_NAMES).toHaveLength(12);

    const replaced = await generateMissingMoods({
      pictureUri: "file:///current.png",
      sprites: { amusement: "file:///kept.png" },
      replace: true,
      picked: "amusement",
      personaWorkflow: null,
      server,
    });
    expect(replaced.sprites.amusement).toBe("file:///amusement.png");
    expect(replaced.filled).toEqual(["amusement"]);

    const callsBeforeBlocked = calls.length;
    const blocked = await generateMissingMoods({
      pictureUri: "file:///current.png",
      sprites: {},
      replace: false,
      picked: null,
      personaWorkflow: null,
      server: { ...server, ready: false },
    });
    expect(blocked.filled).toEqual([]);
    expect(blocked.sprites).toEqual({});
    expect(calls).toHaveLength(callsBeforeBlocked);

    const unlabeled = await generateMissingMoods({
      pictureUri: "file:///current.png",
      sprites: { amusement: "file:///kept.png" },
      replace: false,
      picked: { unlabeled: 0 },
      personaWorkflow: null,
      server,
    });
    expect(unlabeled.sprites).toEqual({ amusement: "file:///kept.png" });
    expect(unlabeled.unlabeledPicture).toBe("file:///picked.png");
    expect(unlabeled.filled).toEqual([]);
    expect(
      expressionGrid(unlabeled.sprites).cells.filter(
        (cell) => cell.name === null,
      ),
    ).toHaveLength(16);
    expect(replyMood("She answered with quiet amusement.")).toBe("amusement");
    expect(replyMood("No mood in this reply.")).toBeNull();

    const comfyCalls: boolean[] = [];
    await generateMissingMoods({
      pictureUri: "file:///current.png",
      sprites: {},
      replace: false,
      picked: "anger",
      personaWorkflow: { name: "Persona", definition: { nodes: "%PROMPT%" } },
      server: {
        ready: true,
        backend: "comfyui",
        paint: (request) => {
          comfyCalls.push(request.overridden);
          expect(request.workflow.definition).toEqual({ nodes: "%PROMPT%" });
          return "file:///anger.png";
        },
      },
    });
    expect(comfyCalls).toEqual([true]);
  });
});

describe("persona voice and memory door", () => {
  it("saves use global speed and a named voice without a guessed voice id", () => {
    const voice = voiceRecord({
      providerName: "Kokoro",
      name: "Adam",
      speed: "global",
    });
    expect(voice).toEqual({
      providerName: "Kokoro",
      name: "Adam",
      speed: "global",
    });
    expect(voice).not.toHaveProperty("id");
    expect(voice).not.toHaveProperty("voiceId");
    expect(USE_GLOBAL_SPEED_LABEL).toBe("Use global speed");
    expect(effectiveVoiceSpeed(voice, 1.3)).toBe(1.3);
    const profile = profileWithStage(undefined, {
      ...emptyStage(),
      voice,
    });
    const stored = (profile.stage as { voice: Record<string, unknown> }).voice;
    expect(stored).not.toHaveProperty("id");
    expect(stored).not.toHaveProperty("voiceId");
    expect(stored).not.toHaveProperty("speechVoiceId");
    expect(profile.speechVoiceId).toBeUndefined();
    const catalogued = profileWithStage(
      undefined,
      {
        ...emptyStage(),
        voice: { providerName: "Kokoro", name: "Heart", speed: "global" },
      },
      [{ name: "Heart", id: "af_heart" }],
    );
    expect(catalogued.speechVoiceId).toBe("af_heart");
  });

  it("opens the persona-scoped memory door and can keep facts out of the shared pool", () => {
    expect(personaMemoryScope(PERSONA)).toEqual({
      scope: "persona",
      scopeId: PERSONA,
    });
    const profile = profileWithSharedPool({ memory: { share: true } }, false);
    expect(keepOutOfSharedPool(profile)).toBe(true);
    expect(readPersonaMemorySettings(profile).share).toBe(false);
  });
});
