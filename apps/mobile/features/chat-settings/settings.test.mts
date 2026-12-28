import { describe, expect, it } from "vitest";
import { activePromptId, profileWithPromptLibrary } from "../personas/prompts";
import {
  blankInheritanceDraft,
  cancelInheritanceDraft,
  customPersonaForChat,
  draftFromSaved,
  inheritanceRows,
  personaOptions,
  personaRowSummary,
  resetAllInheritance,
  saveCustomPersonaToLibrary,
  saveInheritance,
  selectPersonaForChat,
  setInheritanceToggle,
} from "./inheritance";
import {
  catalogPublisherDefaults,
  EMPTY_PRESETS,
  describeChatModelHistory,
  describeRecordedSampling,
  formatContextSummary,
  formatNativeContextReduction,
  formatNativePromptBudget,
  resetModelToGlobal,
  resetScopeValue,
  resolveSettings,
  scopeChangeNeedsContextReload,
  updateScopeValue,
} from "./index";

describe("per-chat parameter settings", () => {
  it("applies precedence while persisting false and exposing the winning origin", () => {
    let presets = updateScopeValue(EMPTY_PRESETS, "global", "reasoning", true);
    presets = updateScopeValue(presets, "model", "temperature", 0.8);
    presets = updateScopeValue(presets, "persona", "reasoning", false);
    presets = updateScopeValue(presets, "chat", "temperature", 0.2);
    presets = updateScopeValue(presets, "chat", "json_mode", false);
    const result = resolveSettings({
      presets,
      personaEnabled: true,
      capabilities: {
        reasoning: "yes",
        "parameter.temperature": "yes",
        structuredOutput: "yes",
      },
    });
    expect(result.effective.temperature).toBe(0.2);
    expect(result.effective.reasoning).toBe(false);
    expect(result.effective.json_mode).toBe(false);
    expect(result.origins).toMatchObject({
      temperature: "chat",
      reasoning: "persona",
    });
    expect(result.outbound).toMatchObject({
      reasoning: false,
      json_mode: false,
    });
  });

  it("retains unsupported values locally without sending them", () => {
    let presets = updateScopeValue(EMPTY_PRESETS, "model", "top_k", 40);
    presets = updateScopeValue(presets, "chat", "flash_attention", true);
    const result = resolveSettings({
      presets,
      personaEnabled: false,
      capabilities: { "parameter.top_k": "no" },
    });
    expect(result.effective.top_k).toBe(40);
    expect(result.unsupported.top_k?.support).toBe("no");
    expect(result.unsupported.flash_attention?.support).toBe("unknown");
    expect(result.outbound).not.toHaveProperty("top_k");
    expect(result.outbound).not.toHaveProperty("flash_attention");
  });

  it("resets only the selected scope and Use Global clears the model layer", () => {
    let presets = updateScopeValue(EMPTY_PRESETS, "global", "temperature", 0.5);
    presets = updateScopeValue(presets, "model", "contextWindow", 8192);
    presets = updateScopeValue(presets, "chat", "reasoning", false);
    const oneReset = resetScopeValue(presets, "chat", "reasoning");
    expect(oneReset.global.explicitlySet.temperature).toBe(0.5);
    expect(oneReset.model.explicitlySet.contextWindow).toBe(8192);
    expect(oneReset.chat.explicitlySet).not.toHaveProperty("reasoning");
    const global = resetModelToGlobal(presets);
    expect(global.presets.model.explicitlySet).toEqual({});
    expect(global.presets.chat.explicitlySet.reasoning).toBe(false);
    expect(global.reloadContext).toBe(true);
  });

  it("requests reload only for context-related changes", () => {
    expect(
      scopeChangeNeedsContextReload({ temperature: 0.2 }, { temperature: 0.7 }),
    ).toBe(false);
    expect(
      scopeChangeNeedsContextReload(
        { contextWindow: 4096 },
        { contextWindow: 8192 },
      ),
    ).toBe(true);
    expect(scopeChangeNeedsContextReload({}, { "load.gpu_layers": 12 })).toBe(
      true,
    );
  });

  it("folds publisher defaults under every explicit user scope", () => {
    const liquid = catalogPublisherDefaults("liquid/lfm2.5-2.6b-q4_k_m");
    expect(liquid).toEqual({
      temperature: 0.1,
      top_k: 50,
      penalty_repeat: 1.1,
    });
    expect(catalogPublisherDefaults("qwen/qwen3.5-2b-q4_k_m")).toBeUndefined();
    expect(catalogPublisherDefaults("liquid/lfm3-1.7b-q4_k_m")).toEqual({
      temperature: 0.1,
      top_k: 50,
      penalty_repeat: 1.1,
    });
    expect(catalogPublisherDefaults("liquid/lfm3-vl-2b-q4_k_m")).toEqual({
      temperature: 0.1,
      top_k: 50,
      penalty_repeat: 1.1,
    });
    expect(catalogPublisherDefaults("liquid/lfm3-omni-2b-q4_k_m")).toEqual({
      temperature: 0,
    });
    let presets = updateScopeValue(EMPTY_PRESETS, "model", "top_k", 20);
    presets = updateScopeValue(presets, "chat", "temperature", 0.9);
    presets = updateScopeValue(presets, "global", "penalty_repeat", 1.2);
    const result = resolveSettings({
      presets,
      personaEnabled: false,
      capabilities: {
        "parameter.temperature": "yes",
        "parameter.top_k": "yes",
        "parameter.penalty_repeat": "yes",
      },
      publisherDefaults: liquid,
    });
    expect(result.effective.penalty_repeat).toBe(1.2);
    expect(result.effective.top_k).toBe(20);
    expect(result.effective.temperature).toBe(0.9);
    expect(result.origins).toMatchObject({ temperature: "chat" });
    expect(result.origins.penalty_repeat).toBe("global");
    expect(result.outbound).toMatchObject({ penalty_repeat: 1.2, top_k: 20 });
  });
});

it("explains a saved context budget and leaves older requests without estimates", () => {
  const summary = {
    estimatedInputTokens: 1024,
    chatBudget: 3200,
    reservedOutputTokens: 1600,
    reservedToolTokens: 896,
    omittedMessages: 2,
  };
  expect(formatContextSummary(summary)).toBe(
    "Last request · 1024 / 1600 estimated input tokens used. 4096 total context, 1600 reserved for the reply, 896 reserved for tools and research. 2 messages omitted.",
  );
  expect(formatContextSummary(undefined)).toBeUndefined();
  expect(
    formatContextSummary({ ...summary, reservedOutputTokens: 4000 }),
  ).toBeUndefined();
});

it("explains a reduced native allocation without replacing the estimated chat budget", () => {
  expect(
    formatNativeContextReduction({ allocated: 1024, requested: 4096 }),
  ).toContain("allocated 1024 of 4096 requested context tokens");
  expect(
    formatNativeContextReduction({ allocated: 4096, requested: 4096 }),
  ).toBeUndefined();
  expect(
    formatNativeContextReduction({ allocated: "1024", requested: 4096 }),
  ).toBeUndefined();
});

it("reports the formatted prompt and the applied native reply cap", () => {
  expect(
    formatNativePromptBudget({
      formattedInputTokens: 600,
      replyLimit: 65,
      requestedReplyLimit: 512,
    }),
  ).toContain("reply limit was 65 of 512 requested tokens");
  expect(
    formatNativePromptBudget({
      formattedInputTokens: 600,
      replyLimit: 65,
      requestedReplyLimit: 64,
    }),
  ).toBeUndefined();
});

it("distinguishes a switch to another connection even when both expose the same model ID", () => {
  const request = {
    currentModelId: "shared-model",
    currentConnectionId: "current-provider",
    lastModelId: "shared-model",
    lastProviderId: "previous-provider",
  };
  expect(describeChatModelHistory(request)).toContain(
    "differs from the last model request in this chat. Last request used shared-model.",
  );
  expect(
    describeChatModelHistory({
      ...request,
      lastProviderId: request.currentConnectionId,
      usedOtherModel: true,
    }),
  ).toContain("matches the last request");
  expect(
    describeChatModelHistory({ lastModelId: "blob:fixture" }),
  ).not.toContain("blob:fixture");
});

it("summarizes recorded sampling without displaying other or invalid parameters", () => {
  expect(
    describeRecordedSampling({
      temperature: 0,
      top_p: 0.9,
      top_k: "unrecognized",
      reasoning_effort: "low",
      systemPrompt: "Private fixture text",
    }),
  ).toBe(
    "Last request settings included temperature 0, top-p 0.9, low reasoning effort.",
  );
  expect(describeRecordedSampling({})).toContain("sampling defaults");
  expect(describeRecordedSampling(undefined)).toBeUndefined();
});

describe("chat inheritance rows", () => {
  const global = {
    model: "Fixture model",
    reasoning: "Off",
    temperature: 0.5,
    max_output_tokens: 5120,
    top_p: 0.9,
    top_k: 40,
    min_p: 0.05,
    repeat_penalty: 1.1,
    contextWindow: 4096,
    tool_calling: true,
  };

  it("shows global numbers while every toggle is off and Save changes nothing", () => {
    const draft = blankInheritanceDraft();
    const rows = inheritanceRows({ global }, draft);
    expect(rows.every((row) => row.on === false)).toBe(true);
    expect(rows.find((row) => row.key === "temperature")).toMatchObject({
      shown: 0.5,
      source: "global",
    });
    expect(rows.find((row) => row.key === "max_output_tokens")?.shown).toBe(
      5120,
    );
    expect(rows.find((row) => row.key === "contextWindow")?.shown).toBe(4096);
    expect(
      inheritanceRows(
        { global, persona: { temperature: 0.2 }, personaActive: true },
        draft,
      ).find((row) => row.key === "temperature"),
    ).toMatchObject({ shown: 0.2, source: "persona" });
    const saved = saveInheritance({}, draft);
    expect(saved.changed).toBe(false);
    expect(saved.chat).toEqual({});
    const edited = setInheritanceToggle(draft, "temperature", true, 0.9);
    expect(cancelInheritanceDraft(draft).toggles.temperature).toBeUndefined();
    expect(edited.toggles.temperature).toBe(true);
  });

  it("stores temperature 0.9 on this chat only and Reset All removes it", () => {
    const draft = setInheritanceToggle(
      blankInheritanceDraft(),
      "temperature",
      true,
      0.9,
    );
    const saved = saveInheritance({}, draft);
    expect(saved.changed).toBe(true);
    expect(saved.chat.temperature).toBe(0.9);
    expect(global.temperature).toBe(0.5);
    const cleared = saveInheritance(
      saved.chat,
      resetAllInheritance(draftFromSaved(saved.chat)),
    );
    expect(cleared.chat.temperature).toBeUndefined();
    expect(
      inheritanceRows(
        { global },
        resetAllInheritance(draftFromSaved(saved.chat)),
      ).find((row) => row.key === "temperature"),
    ).toMatchObject({ on: false, shown: 0.5, source: "global" });
  });

  it("selects one persona for this chat and leaves the library active id unchanged", () => {
    const records = [
      {
        id: "default",
        name: "Default",
        prompt: "",
        isDefault: true,
        profile: profileWithPromptLibrary(undefined, { active: false }),
      },
      {
        id: "test",
        name: "Test",
        prompt: "Fixture prompt",
        isDefault: false,
        profile: profileWithPromptLibrary(undefined, { active: true }),
      },
      {
        id: "eniqwern",
        name: "Eniqwern",
        prompt: "A saved prompt",
        isDefault: false,
        profile: profileWithPromptLibrary(undefined, { active: false }),
      },
    ];
    const before = activePromptId(records);
    expect(before).toBe("test");
    const selected = selectPersonaForChat(
      blankInheritanceDraft(),
      "eniqwern",
      records,
      before,
    );
    expect(selected.draft.selectedPersonaId).toBe("eniqwern");
    expect(selected.draft.toggles.persona).toBe(true);
    expect(selected.libraryActiveId).toBe("test");
    expect(activePromptId(selected.library)).toBe("test");
    expect(selected.library).toBe(records);
  });

  it("keeps custom persona text on this chat until an explicit library save", () => {
    const draft = customPersonaForChat(
      blankInheritanceDraft(),
      "Only this chat",
    );
    const saved = saveInheritance({}, draft);
    expect(saved.chat.customPersona).toBe("Only this chat");
    expect(saved.chat).not.toHaveProperty("active");
    expect(saveCustomPersonaToLibrary("Only this chat")).toEqual({
      prompt: "Only this chat",
      active: false,
    });
  });
});

describe("persona choices in chat settings", () => {
  const records = [
    {
      id: "p-aoi",
      name: "Aoi Hazuki",
      prompt: "You are Aoi Hazuki, a tsundere. You open with a huff.",
      description: "Harsh first, flustered second.",
      accentColor: "#EF5350",
    },
    {
      id: "p-plain",
      name: "  ",
      prompt:
        "You are a careful proofreader who fixes grammar and keeps the writer's voice exactly as it is, never adding new ideas or changing the meaning. Second sentence.",
    },
    { id: "p-empty", name: "Blank", prompt: "" },
  ];

  it("names each choice and says who it is in one line", () => {
    const options = personaOptions(records);
    expect(options[0]).toEqual({
      id: "p-aoi",
      name: "Aoi Hazuki",
      initial: "A",
      summary: "Harsh first, flustered second.",
      accentColor: "#EF5350",
    });
    // No description: the first sentence of the prompt, cut at a word.
    expect(options[1]!.name).toBe("Unnamed persona");
    expect(options[1]!.initial).toBe("U");
    expect(options[1]!.summary.endsWith("…")).toBe(true);
    expect(options[1]!.summary.length).toBeLessThanOrEqual(91);
    expect(options[1]!.summary).not.toContain("Second sentence");
    expect(options[1]!.summary).not.toMatch(/\s…$/);
    expect(options[2]!.summary).toBe("No description yet");
  });

  it("describes the row in words, never as a stored id", () => {
    const options = personaOptions(records);
    const off = blankInheritanceDraft();
    expect(personaRowSummary(off, options)).toBe(
      "Default assistant, no persona",
    );
    expect(personaRowSummary(off, options, "Aoi Hazuki")).toBe(
      "Aoi Hazuki · chosen on the Personas page",
    );
    const picked = selectPersonaForChat(off, "p-aoi", records, null).draft;
    expect(personaRowSummary(picked, options)).toBe("Aoi Hazuki");
    // A persona deleted since it was chosen: ask again instead of showing its id.
    const stale = selectPersonaForChat(off, "p-gone", records, null).draft;
    expect(personaRowSummary(stale, options)).toBe("Choose a persona below");
    expect(personaRowSummary(customPersonaForChat(off, ""), options)).toBe(
      "Write instructions below",
    );
    expect(
      personaRowSummary(customPersonaForChat(off, "Be brief."), options),
    ).toBe("Written for this chat");
  });
});
