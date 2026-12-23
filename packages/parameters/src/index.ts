import type { CapabilityMap } from "@locallab/contracts/ports";

/** A preset's values are only the fields explicitly set at that scope. */
export type ParameterValues = Readonly<Record<string, unknown>>;

export interface ParameterPreset {
  readonly explicitlySet: ParameterValues;
}

export interface ParameterPresetStack {
  readonly global: ParameterPreset;
  readonly model?: ParameterPreset | undefined;
  /** Persona values apply only when the selected Persona is enabled. */
  readonly persona?:
    | (ParameterPreset & { readonly enabled: boolean })
    | undefined;
  readonly chat?: ParameterPreset | undefined;
}

export interface ParameterResolution {
  /** Fully merged user intent, including saved values unsupported by this backend. */
  readonly effective: ParameterValues;
  /** Safe values to put on a provider/native request. */
  readonly outbound: ParameterValues;
  /** Saved values excluded from outbound because support is explicitly unknown/no. */
  readonly unsupported: Readonly<
    Record<
      string,
      { value: unknown; capability: string; support: "no" | "unknown" }
    >
  >;
}

/** Capability keys match parameter keys, with an optional `parameter.` prefix. */
export function resolveParameters(
  stack: ParameterPresetStack,
  capabilities: CapabilityMap = {},
): ParameterResolution {
  const effective: Record<string, unknown> = { ...stack.global.explicitlySet };
  if (stack.model) Object.assign(effective, stack.model.explicitlySet);
  if (stack.persona?.enabled)
    Object.assign(effective, stack.persona.explicitlySet);
  if (stack.chat) Object.assign(effective, stack.chat.explicitlySet);

  const outbound: Record<string, unknown> = {};
  const unsupported: Record<
    string,
    { value: unknown; capability: string; support: "no" | "unknown" }
  > = {};
  for (const [key, value] of Object.entries(effective)) {
    const capability =
      capabilities[key] !== undefined ? key : `parameter.${key}`;
    const support = capabilities[capability];
    if (support === "no" || support === "unknown") {
      unsupported[key] = { value, capability, support };
    } else {
      // An absent capability entry means the backend has not constrained this field.
      outbound[key] = value;
    }
  }
  return { effective, outbound, unsupported };
}

export interface UseGlobalResult {
  readonly modelPreset: undefined;
  readonly reloadContext: boolean;
  readonly reason: "preset-reset";
}

/** Use Global removes the model override; it does not rewrite the saved global preset. */
export function useGlobalParameters(
  previous: ParameterPresetStack,
): UseGlobalResult {
  return {
    modelPreset: undefined,
    reloadContext: hasContextAffectingOverrides(previous.model?.explicitlySet),
    reason: "preset-reset",
  };
}

/** Mark context reconstruction when a context sizing/loading field changes. */
export function contextReloadIntent(
  previous: ParameterValues,
  next: ParameterValues,
): boolean {
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
  for (const key of keys) {
    if (isContextAffecting(key) && !Object.is(previous[key], next[key]))
      return true;
  }
  return false;
}

function hasContextAffectingOverrides(
  values: ParameterValues | undefined,
): boolean {
  return values !== undefined && Object.keys(values).some(isContextAffecting);
}

function isContextAffecting(key: string): boolean {
  return (
    key === "contextWindow" ||
    key === "maxOutputTokens" ||
    key === "load" ||
    key.startsWith("load.")
  );
}

export type ReasoningMode = "off" | "low" | "medium" | "high" | "on";

export type ParameterKnobKind = "choice" | "number" | "boolean" | "text";

export interface ParameterKnob {
  readonly key: string;
  readonly label: string;
  readonly help: string;
  readonly kind: ParameterKnobKind;
  readonly choices?: readonly string[];
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly defaultValue?: unknown;
}

export const CONTEXT_POLICY_HELP = {
  stop: "Show an error when the prompt is larger than the model context.",
  roll: "Drops the oldest turns until the prompt fits, keeping the system prompt and the latest exchange.",
  "cut-middle": "Keeps the start and the recent turns, and drops the middle.",
} as const;

export const KEEP_THINKING_HELP =
  "Off sends only the earlier answers, so long thinking doesn't fill the context. Replies may start a little slower. On keeps the trace in the window.";

export const CONTEXT_LENGTH_HELP =
  "How much context the model can use for chat and when loaded in LM Studio. Higher uses more memory / VRAM.";

export const RESIZE_IMAGES_HELP =
  "Local models keep a physical batch of 512 tokens. A full-size photo can take 560 or more vision tokens. When this is on, a photo over that batch is flagged in the thread. It is still sent at full size: shrinking photos is not built yet.";

/** Every knob on the parameters screen, with the sentence a person can read. */
export const PARAMETER_KNOBS: readonly ParameterKnob[] = [
  {
    key: "reasoningMode",
    label: "Reasoning Mode",
    help: "Turns thinking on or off. Not all models support Off.",
    kind: "choice",
    choices: ["off", "low", "medium", "high", "on"],
    defaultValue: "off",
  },
  {
    key: "keepThinking",
    label: "Keep thinking in context",
    help: KEEP_THINKING_HELP,
    kind: "boolean",
    defaultValue: false,
  },
  {
    key: "max_output_tokens",
    label: "Max Output Tokens",
    help: "How long a single reply can be.",
    kind: "number",
    min: 1,
    max: 100000,
    step: 1,
  },
  {
    key: "contextWindow",
    label: "Context Length",
    help: CONTEXT_LENGTH_HELP,
    kind: "number",
    min: 256,
    max: 200000,
    step: 256,
  },
  {
    key: "contextFullPolicy",
    label: "When context is full",
    help: CONTEXT_POLICY_HELP.stop,
    kind: "choice",
    choices: ["stop", "roll", "cut-middle"],
    defaultValue: "stop",
  },
  {
    key: "temperature",
    label: "Temperature",
    help: "Lower = more careful; higher = more varied.",
    kind: "number",
    min: 0,
    max: 2,
    step: 0.01,
  },
  {
    key: "top_p",
    label: "Top P",
    help: "How wide a range of word choices. Lower = more focused.",
    kind: "number",
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.9,
  },
  {
    key: "top_k",
    label: "Top K",
    help: "How many word choices. Lower = safer and more predictable; 0 = no limit.",
    kind: "number",
    min: 0,
    max: 500,
    step: 1,
    defaultValue: 40,
  },
  {
    key: "min_p",
    label: "Min P",
    help: "Ignores very unlikely word choices. Higher = safer.",
    kind: "number",
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.05,
  },
  {
    key: "repeat_penalty",
    label: "Repeat Penalty",
    help: "1.0 = off.",
    kind: "number",
    min: 0,
    max: 3,
    step: 0.01,
    defaultValue: 1.1,
  },
  {
    key: "frequency_penalty",
    label: "Frequency Penalty",
    help: "Cuts down on words the AI uses too often.",
    kind: "number",
    min: -2,
    max: 2,
    step: 0.01,
    defaultValue: 0,
  },
  {
    key: "presence_penalty",
    label: "Presence Penalty",
    help: "Pushes the AI to bring up new topics instead of reusing old ones.",
    kind: "number",
    min: -2,
    max: 2,
    step: 0.01,
    defaultValue: 0,
  },
  {
    key: "eval_batch",
    label: "Eval Batch Size",
    help: "How much text is processed at a time while loading.",
    kind: "number",
    min: 1,
    max: 8192,
    step: 1,
    defaultValue: 2048,
  },
  {
    key: "num_experts",
    label: "Num Experts",
    help: "Only for mixture of experts models. Leave blank unless you know you need it.",
    kind: "text",
    defaultValue: "Auto",
  },
  {
    key: "flash_attention",
    label: "Flash Attention",
    help: "Speeds up the model and can use less memory. Keep on unless something breaks.",
    kind: "boolean",
    defaultValue: true,
  },
  {
    key: "kv_cache_offload",
    label: "Offload KV Cache to GPU",
    help: "Uses the GPU to remember the chat more efficiently. Keep on if you have a GPU.",
    kind: "boolean",
    defaultValue: true,
  },
  {
    key: "resize_images",
    label: "Flag images over the physical batch",
    help: RESIZE_IMAGES_HELP,
    kind: "boolean",
    defaultValue: false,
  },
];

export const HOW_PARAMS_LAYERS = [
  {
    id: "chat",
    text: "Chat overrides sit on top.",
  },
  {
    id: "persona",
    text: "Persona custom params apply while that persona is active.",
  },
  {
    id: "model",
    text: "The selected model's preset comes next.",
  },
  {
    id: "global",
    text: "Global is the fallback for models without a preset.",
  },
] as const;

export function openHowParamsSheet(): {
  open: true;
  layers: typeof HOW_PARAMS_LAYERS;
} {
  return { open: true, layers: HOW_PARAMS_LAYERS };
}

export function quickGuideLines(): readonly string[] {
  return PARAMETER_KNOBS.map((knob) => `${knob.label}. ${knob.help}`);
}

export function parameterTabs(modelLabel: string | undefined): {
  id: "model" | "global";
  label: string;
}[] {
  const model = modelLabel?.trim() || "Model";
  return [
    { id: "model", label: model },
    { id: "global", label: "Global" },
  ];
}

export function knobDefault(key: string): unknown {
  return PARAMETER_KNOBS.find((knob) => knob.key === key)?.defaultValue;
}

/** The number on a tab, and which layer it came from. Temperature is not filled in. */
export function knobSource(
  key: string,
  globalValues: ParameterValues,
  modelValues: ParameterValues,
  tab: "global" | "model",
): { value: unknown; layer: "global" | "model" } {
  if (
    tab === "model" &&
    Object.prototype.hasOwnProperty.call(modelValues, key)
  ) {
    return { value: modelValues[key], layer: "model" };
  }
  if (Object.prototype.hasOwnProperty.call(globalValues, key)) {
    return { value: globalValues[key], layer: "global" };
  }
  return { value: knobDefault(key), layer: "global" };
}

export function clearModelPreset(
  stack: ParameterPresetStack,
): ParameterPresetStack {
  return { ...stack, model: { explicitlySet: {} } };
}

/** Use Global params drops the model preset so that tab shows the global numbers. */
export function modelTabAfterUseGlobal(stack: ParameterPresetStack): {
  stack: ParameterPresetStack;
  globalTab: ParameterValues;
  modelTab: ParameterValues;
} {
  const next = clearModelPreset(stack);
  const globalTab = { ...next.global.explicitlySet };
  return { stack: next, globalTab, modelTab: { ...globalTab } };
}

export type ParameterLayer = "chat" | "persona" | "model" | "global";

/** Chat, then persona while active, then the model preset, then global. */
export function layerForKnob(input: {
  key: string;
  chat?: ParameterValues | undefined;
  persona?: ParameterValues | undefined;
  personaActive: boolean;
  model?: ParameterValues | undefined;
  global: ParameterValues;
}): { value: unknown; layer: ParameterLayer } {
  if (
    input.chat &&
    Object.prototype.hasOwnProperty.call(input.chat, input.key)
  ) {
    return { value: input.chat[input.key], layer: "chat" };
  }
  if (
    input.personaActive &&
    input.persona &&
    Object.prototype.hasOwnProperty.call(input.persona, input.key)
  ) {
    return { value: input.persona[input.key], layer: "persona" };
  }
  if (
    input.model &&
    Object.prototype.hasOwnProperty.call(input.model, input.key)
  ) {
    return { value: input.model[input.key], layer: "model" };
  }
  if (Object.prototype.hasOwnProperty.call(input.global, input.key)) {
    return { value: input.global[input.key], layer: "global" };
  }
  return { value: knobDefault(input.key), layer: "global" };
}

/** A numeric field accepts 5120. Anything else is left uncommitted. */
export function parseMaxOutputTokens(input: string): number | undefined {
  const trimmed = input.trim();
  if (!/^\d+$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value < 1) return undefined;
  return value;
}

export function contextLengthDisplay(tokens: number): {
  short: string;
  slider: string;
} {
  const short =
    tokens % 1024 === 0
      ? `${(tokens / 1024).toFixed(1)}K`
      : tokens >= 1000
        ? `${Math.round(tokens / 1000)}K`
        : String(tokens);
  const slider =
    tokens >= 1000 && tokens % 1000 === 0
      ? `${tokens / 1000}K`
      : tokens.toLocaleString("en-US");
  return { short, slider };
}

export function loadingConfig(values: ParameterValues): {
  flashAttention: boolean;
  kvOffload: boolean;
  numExperts: string;
  keepThinking: boolean;
  resizeImages: boolean;
} {
  const experts = values.num_experts;
  return {
    flashAttention: values.flash_attention !== false,
    kvOffload: values.kv_cache_offload !== false,
    numExperts:
      typeof experts === "string" && experts.trim() !== "" ? experts : "Auto",
    keepThinking: values.keepThinking === true,
    resizeImages: values.resize_images === true,
  };
}

/**
 * Reasoning On still may be slower. Keep-thinking off leaves the trace out of
 * the context the model sees. The same keepThinking value is what later tool
 * settings must read.
 */
export function reasoningStorage(mode: ReasoningMode): ParameterValues {
  if (mode === "off") return { reasoningMode: "off", reasoning: false };
  if (mode === "on") return { reasoningMode: "on", reasoning: true };
  return {
    reasoningMode: mode,
    reasoning: true,
    reasoning_effort: mode,
  };
}

export function modelContextFromReasoning(input: {
  mode: ReasoningMode;
  keepThinking: boolean;
  answer: string;
  trace?: string | undefined;
}): { context: string; mayBeSlower: boolean } {
  const thinking = input.mode !== "off";
  const trace = input.trace?.trim() ?? "";
  const includeTrace = thinking && input.keepThinking && trace.length > 0;
  return {
    context: includeTrace ? `${trace}\n${input.answer}` : input.answer,
    mayBeSlower: thinking,
  };
}
