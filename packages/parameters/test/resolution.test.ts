import assert from "node:assert/strict";
import test from "node:test";
import {
  contextLengthDisplay,
  contextReloadIntent,
  HOW_PARAMS_LAYERS,
  KEEP_THINKING_HELP,
  layerForKnob,
  loadingConfig,
  modelContextFromReasoning,
  modelTabAfterUseGlobal,
  reasoningStorage,
  openHowParamsSheet,
  PARAMETER_KNOBS,
  parseMaxOutputTokens,
  quickGuideLines,
  resolveParameters,
  useGlobalParameters,
} from "../src/index.js";

const layers = {
  global: {
    explicitlySet: {
      temperature: 0.2,
      reasoning: true,
      topK: 40,
      contextWindow: 4096,
    },
  },
  model: { explicitlySet: { temperature: 0.5, topP: 0.9 } },
  persona: {
    enabled: true,
    explicitlySet: { temperature: 0.7, reasoning: false },
  },
  chat: { explicitlySet: { temperature: 0.8 } },
} as const;

test("resolves all enabled layers in global, model, persona, chat order", () => {
  const result = resolveParameters(layers);
  assert.deepEqual(result.effective, {
    temperature: 0.8,
    reasoning: false,
    topK: 40,
    contextWindow: 4096,
    topP: 0.9,
  });
  assert.deepEqual(result.outbound, result.effective);
});

test("disabled Persona has no effect and false remains an explicit override", () => {
  const disabled = resolveParameters({
    ...layers,
    persona: { ...layers.persona, enabled: false },
  });
  assert.equal(disabled.effective.reasoning, true);
  const falseOverride = resolveParameters({
    global: { explicitlySet: { reasoning: true } },
    chat: { explicitlySet: { reasoning: false } },
  });
  assert.equal(falseOverride.effective.reasoning, false);
  assert.equal(falseOverride.outbound.reasoning, false);
});

test("removing a preset restores the preceding value; unsupported saved fields stay local", () => {
  const withModel = resolveParameters({
    global: { explicitlySet: { temperature: 0.2, topK: 40 } },
    model: { explicitlySet: { temperature: 0.6, topK: 80 } },
  });
  const removed = resolveParameters({
    global: { explicitlySet: { temperature: 0.2, topK: 40 } },
  });
  assert.equal(withModel.effective.temperature, 0.6);
  assert.equal(removed.effective.temperature, 0.2);
  const filtered = resolveParameters(
    {
      global: {
        explicitlySet: { topK: 40, temperature: 0.6, reasoning: false },
      },
    },
    { topK: "no", reasoning: "unknown" },
  );
  assert.deepEqual(filtered.outbound, { temperature: 0.6 });
  assert.equal(filtered.unsupported.topK?.value, 40);
  assert.equal(filtered.unsupported.reasoning?.value, false);
});

test("Use Global removes model preset intent and requests context reload when needed", () => {
  const result = useGlobalParameters({
    global: { explicitlySet: {} },
    model: { explicitlySet: { contextWindow: 8192 } },
  });
  assert.equal(result.modelPreset, undefined);
  assert.equal(result.reloadContext, true);
  assert.equal(
    useGlobalParameters({
      global: { explicitlySet: {} },
      model: { explicitlySet: { temperature: 0.4 } },
    }).reloadContext,
    false,
  );
  assert.equal(
    contextReloadIntent({ contextWindow: 4096 }, { contextWindow: 8192 }),
    true,
  );
  assert.equal(
    contextReloadIntent({ temperature: 0.2 }, { temperature: 0.3 }),
    false,
  );
});

test("global and model temperatures differ until Use Global params", () => {
  const stack = {
    global: { explicitlySet: { temperature: 0.5 } },
    model: { explicitlySet: { temperature: 0.05 } },
  };
  assert.equal(stack.global.explicitlySet.temperature, 0.5);
  assert.equal(stack.model.explicitlySet.temperature, 0.05);
  const cleared = modelTabAfterUseGlobal(stack);
  assert.equal(cleared.modelTab.temperature, 0.5);
  assert.deepEqual(cleared.modelTab, cleared.globalTab);
  assert.deepEqual(cleared.stack.model?.explicitlySet, {});
  assert.equal(stack.global.explicitlySet.temperature, 0.5);
});

test("a persona custom preset applies only while that persona is active", () => {
  const input = {
    key: "temperature",
    global: { temperature: 0.5 },
    model: { temperature: 0.05 },
    persona: { temperature: 0.2 },
    chat: {},
  };
  assert.equal(
    layerForKnob({ ...input, personaActive: true }).layer,
    "persona",
  );
  assert.equal(layerForKnob({ ...input, personaActive: true }).value, 0.2);
  assert.equal(
    layerForKnob({ ...input, personaActive: false }).layer,
    "model",
  );
  assert.equal(layerForKnob({ ...input, personaActive: false }).value, 0.05);
});

test("max output tokens accepts 5120 from a numeric field", () => {
  assert.equal(parseMaxOutputTokens("5120"), 5120);
  assert.equal(parseMaxOutputTokens(" 5120 "), 5120);
  assert.equal(parseMaxOutputTokens("5120.5"), undefined);
  const tokens = contextLengthDisplay(4096);
  assert.equal(tokens.short, "4.0K");
  assert.equal(contextLengthDisplay(108000).slider, "108K");
  assert.equal(contextLengthDisplay(108000).short, "108K");
});

test("the how-params sheet lists chat, persona, model, then global", () => {
  const sheet = openHowParamsSheet();
  assert.equal(sheet.open, true);
  assert.deepEqual(
    sheet.layers.map((layer) => layer.id),
    ["chat", "persona", "model", "global"],
  );
  assert.equal(sheet.layers, HOW_PARAMS_LAYERS);
  const guide = quickGuideLines().join("\n");
  assert.match(guide, /Keep thinking in context/);
  assert.match(guide, new RegExp(KEEP_THINKING_HELP.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.ok(PARAMETER_KNOBS.some((knob) => knob.key === "keepThinking"));
  assert.equal(loadingConfig({}).flashAttention, true);
  assert.equal(loadingConfig({}).kvOffload, true);
  assert.equal(loadingConfig({}).numExperts, "Auto");
  assert.equal(loadingConfig({}).keepThinking, false);
});

test("reasoning on with keep-thinking off omits the trace and can still be slower", () => {
  const hidden = modelContextFromReasoning({
    mode: "on",
    keepThinking: false,
    answer: "The result",
    trace: "private steps",
  });
  assert.equal(hidden.context, "The result");
  assert.equal(hidden.context.includes("private steps"), false);
  assert.equal(hidden.mayBeSlower, true);
  const kept = modelContextFromReasoning({
    mode: "on",
    keepThinking: true,
    answer: "The result",
    trace: "private steps",
  });
  assert.match(kept.context, /private steps/);
  assert.match(kept.context, /The result/);
  assert.equal(reasoningStorage("on").reasoning, true);
  assert.equal(reasoningStorage("off").reasoning, false);
});
