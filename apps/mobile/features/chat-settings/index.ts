import type { CapabilityMap } from "@locallab/contracts/ports";
import { resolveCapabilities } from "@locallab/contracts/capabilities";
import {
  contextReloadIntent,
  resolveParameters,
  useGlobalParameters,
} from "@locallab/chat/parameters";
import type {
  ParameterPreset,
  ParameterPresetStack,
  ParameterValues,
} from "@locallab/chat/parameters";

export type SettingsScope = "global" | "model" | "persona" | "chat";
export type SettingsPresets = Readonly<Record<SettingsScope, ParameterPreset>>;
export type ControlKind = "number" | "boolean" | "text" | "choice";
export interface ParameterControl {
  key: string;
  label: string;
  kind: ControlKind;
  capability: string;
  choices?: readonly string[];
  min?: number;
  max?: number;
  step?: number;
}

export const PARAMETER_CONTROLS: readonly ParameterControl[] = [
  {
    key: "providerConnectionId",
    label: "Provider connection ID",
    kind: "text",
    capability: "chat.provider",
  },
  { key: "modelId", label: "Model ID", kind: "text", capability: "chat.model" },
  {
    key: "systemPrompt",
    label: "System prompt",
    kind: "text",
    capability: "chat.systemPrompt",
  },
  {
    key: "temperature",
    label: "Temperature",
    kind: "number",
    capability: "parameter.temperature",
    min: 0,
    max: 2,
    step: 0.1,
  },
  {
    key: "top_p",
    label: "Top P",
    kind: "number",
    capability: "parameter.top_p",
    min: 0,
    max: 1,
    step: 0.05,
  },
  {
    key: "top_k",
    label: "Top K",
    kind: "number",
    capability: "parameter.top_k",
    min: 0,
    max: 500,
    step: 1,
  },
  {
    key: "min_p",
    label: "Min P",
    kind: "number",
    capability: "parameter.min_p",
    min: 0,
    max: 1,
    step: 0.01,
  },
  {
    key: "repeat_penalty",
    label: "Repeat penalty",
    kind: "number",
    capability: "parameter.repeat_penalty",
    min: 0,
    max: 3,
    step: 0.05,
  },
  {
    key: "penalty_repeat",
    label: "Penalty repeat (on-device)",
    kind: "number",
    capability: "parameter.penalty_repeat",
    min: 0,
    max: 2,
    step: 0.05,
  },
  {
    key: "max_output_tokens",
    label: "Maximum output tokens",
    kind: "number",
    capability: "parameter.max_output_tokens",
    min: 1,
    max: 100000,
    step: 1,
  },
  {
    key: "contextWindow",
    label: "Context window",
    kind: "number",
    capability: "parameter.contextWindow",
    min: 256,
    max: 2000000,
    step: 256,
  },
  {
    key: "reasoning",
    label: "Reasoning",
    kind: "boolean",
    capability: "reasoning",
  },
  {
    key: "reasoning_effort",
    label: "Reasoning effort",
    kind: "choice",
    capability: "reasoning",
    choices: ["low", "medium", "high"],
  },
  {
    key: "reasoning_verbosity",
    label: "Reasoning verbosity",
    kind: "choice",
    capability: "reasoning",
    choices: ["low", "medium", "high"],
  },
  {
    key: "json_mode",
    label: "JSON / structured output",
    kind: "boolean",
    capability: "structuredOutput",
  },
  {
    key: "flash_attention",
    label: "Flash attention",
    kind: "boolean",
    capability: "parameter.flash_attention",
  },
  {
    key: "kv_cache_offload",
    label: "KV cache offload",
    kind: "boolean",
    capability: "parameter.kv_cache_offload",
  },
  {
    key: "load.gpu_layers",
    label: "GPU layers",
    kind: "number",
    capability: "parameter.load.gpu_layers",
    min: 0,
    max: 999,
    step: 1,
  },
  {
    key: "load.use_mmap",
    label: "Memory map weights",
    kind: "boolean",
    capability: "parameter.load.use_mmap",
  },
];

export interface ChatAppearance {
  background?: string;
  avatar?: string;
  /** Managed attachment backing a custom conversation photo (GR-13). */
  avatarAttachmentId?: string;
}

export interface ChatSettingsStore {
  loadPresets(identity: SettingsIdentity): Promise<Partial<SettingsPresets>>;
  savePreset(
    scope: SettingsScope,
    values: ParameterValues,
    identity: SettingsIdentity,
  ): Promise<void>;
  loadAppearance(conversationId: string): Promise<ChatAppearance>;
  saveAppearance(
    conversationId: string,
    appearance: ChatAppearance,
  ): Promise<void>;
}

export interface SettingsIdentity {
  modelId?: string;
  personaId?: string;
}

export interface SettingsSnapshot {
  stack: ParameterPresetStack;
  effective: ParameterValues;
  outbound: ParameterValues;
  unsupported: Readonly<
    Record<
      string,
      { value: unknown; capability: string; support: "no" | "unknown" }
    >
  >;
  origins: Readonly<Record<string, SettingsScope | "server">>;
  capabilities: ReturnType<typeof resolveCapabilities>;
}

/**
 * Publisher-recommended sampling, keyed by the installed model's catalog id —
 * never by a shared model-name preset. Applied below every
 * explicit user preset by resolveSettings.
 */
const publisherSamplingDefaults: Readonly<Record<string, ParameterValues>> = {
  "liquid/lfm2.5-2.6b-q4_k_m": {
    temperature: 0.1,
    top_k: 50,
    penalty_repeat: 1.1,
  },
  "liquid/lfm3-1.7b-q4_k_m": {
    temperature: 0.1,
    top_k: 50,
    penalty_repeat: 1.1,
  },
  "liquid/lfm3-vl-2b-q4_k_m": {
    temperature: 0.1,
    top_k: 50,
    penalty_repeat: 1.1,
  },
  "liquid/lfm3-omni-2b-q4_k_m": {
    temperature: 0,
  },
};

export function catalogPublisherDefaults(
  catalogId: string,
): ParameterValues | undefined {
  return publisherSamplingDefaults[catalogId];
}

export function resolveSettings(input: {
  presets: SettingsPresets;
  personaEnabled: boolean;
  capabilities: CapabilityMap;
  /** Active context reported by the selected server, below every explicit preset. */
  serverContextWindow?: number;
  /** Active model output limit reported by the selected server. */
  serverMaxOutputTokens?: number;
  /** Publisher sampling for the bound catalog model; user presets always win. */
  publisherDefaults?: ParameterValues;
}): SettingsSnapshot {
  const serverContextWindow =
    Number.isSafeInteger(input.serverContextWindow) &&
    input.serverContextWindow! > 0
      ? input.serverContextWindow
      : undefined;
  const serverMaxOutputTokens =
    Number.isSafeInteger(input.serverMaxOutputTokens) &&
    input.serverMaxOutputTokens! > 0
      ? input.serverMaxOutputTokens
      : undefined;
  const stack: ParameterPresetStack = {
    global: {
      explicitlySet: {
        ...input.publisherDefaults,
        ...(serverContextWindow ? { contextWindow: serverContextWindow } : {}),
        ...(serverMaxOutputTokens
          ? { max_output_tokens: serverMaxOutputTokens }
          : {}),
        ...input.presets.global.explicitlySet,
      },
    },
    model: input.presets.model,
    persona: { ...input.presets.persona, enabled: input.personaEnabled },
    chat: input.presets.chat,
  };
  const parameterCapabilities: Record<string, "yes" | "no" | "unknown"> = {
    ...input.capabilities,
    providerConnectionId: "yes",
    modelId: "yes",
    systemPrompt: "yes",
  };
  for (const control of PARAMETER_CONTROLS) {
    parameterCapabilities[control.key] =
      input.capabilities[control.capability] ??
      input.capabilities[control.key] ??
      "unknown";
  }
  const resolved = resolveParameters(stack, parameterCapabilities);
  const origins: Record<string, SettingsScope | "server"> = {
    ...(serverContextWindow ? { contextWindow: "server" as const } : {}),
    ...(serverMaxOutputTokens ? { max_output_tokens: "server" as const } : {}),
  };
  for (const [scope, values] of [
    ["global", input.presets.global.explicitlySet],
    ["model", input.presets.model.explicitlySet],
    ...(input.personaEnabled
      ? [["persona", input.presets.persona.explicitlySet] as const]
      : []),
    ["chat", input.presets.chat.explicitlySet],
  ] as const) {
    for (const key of Object.keys(values)) origins[key] = scope;
  }
  const caps = resolveCapabilities({ provider: parameterCapabilities });
  return { stack, ...resolved, origins, capabilities: caps };
}

export function updateScopeValue(
  presets: SettingsPresets,
  scope: SettingsScope,
  key: string,
  value: unknown,
): SettingsPresets {
  return {
    ...presets,
    [scope]: {
      explicitlySet: { ...presets[scope].explicitlySet, [key]: value },
    },
  };
}

export function resetScopeValue(
  presets: SettingsPresets,
  scope: SettingsScope,
  key: string,
): SettingsPresets {
  const values = { ...presets[scope].explicitlySet };
  delete values[key];
  return { ...presets, [scope]: { explicitlySet: values } };
}

export function resetModelToGlobal(presets: SettingsPresets): {
  presets: SettingsPresets;
  reloadContext: boolean;
} {
  const stack = {
    global: presets.global,
    model: presets.model,
    persona: { ...presets.persona, enabled: true },
    chat: presets.chat,
  } satisfies ParameterPresetStack;
  const result = useGlobalParameters(stack);
  return {
    presets: { ...presets, model: { explicitlySet: {} } },
    reloadContext: result.reloadContext,
  };
}

export function scopeChangeNeedsContextReload(
  before: ParameterValues,
  after: ParameterValues,
): boolean {
  return contextReloadIntent(before, after);
}

export const EMPTY_PRESETS: SettingsPresets = {
  global: { explicitlySet: {} },
  model: { explicitlySet: {} },
  persona: { explicitlySet: {} },
  chat: { explicitlySet: {} },
};

export function formatContextSummary(summary: unknown): string | undefined {
  if (!summary || typeof summary !== "object") return undefined;
  const {
    estimatedInputTokens,
    chatBudget,
    reservedOutputTokens,
    reservedToolTokens,
    omittedMessages,
  } = summary as Record<string, unknown>;
  const isCount = (value: unknown): value is number =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
  if (
    !isCount(estimatedInputTokens) ||
    !isCount(chatBudget) ||
    !isCount(reservedOutputTokens) ||
    !isCount(reservedToolTokens) ||
    !isCount(omittedMessages) ||
    reservedOutputTokens > chatBudget
  )
    return undefined;

  return `Last request · ${estimatedInputTokens} / ${chatBudget - reservedOutputTokens} estimated input tokens used. ${chatBudget + reservedToolTokens} total context, ${reservedOutputTokens} reserved for the reply, ${reservedToolTokens} reserved for tools and research. ${omittedMessages} messages omitted.`;
}

export const OUTPUT_LIMIT_NOTICE =
  "The reply reached its token limit. Check the context window and Maximum output tokens in Settings before requesting a longer reply.";

export function formatNativeContextReduction(
  allocation: unknown,
): string | undefined {
  if (!allocation || typeof allocation !== "object") return undefined;
  const { requested, allocated } = allocation as Record<string, unknown>;
  if (
    typeof requested !== "number" ||
    !Number.isSafeInteger(requested) ||
    typeof allocated !== "number" ||
    !Number.isSafeInteger(allocated) ||
    allocated <= 0 ||
    allocated >= requested
  )
    return undefined;
  return `The on-device runtime allocated ${allocated} of ${requested} requested context tokens. Shorten the prompt or lower the reply limit to fit the on-device allocation.`;
}

export function formatNativePromptBudget(budget: unknown): string | undefined {
  if (!budget || typeof budget !== "object") return undefined;
  const { formattedInputTokens, replyLimit, requestedReplyLimit } =
    budget as Record<string, unknown>;
  if (
    typeof formattedInputTokens !== "number" ||
    !Number.isSafeInteger(formattedInputTokens) ||
    formattedInputTokens < 0 ||
    typeof replyLimit !== "number" ||
    !Number.isSafeInteger(replyLimit) ||
    replyLimit < 1 ||
    typeof requestedReplyLimit !== "number" ||
    !Number.isSafeInteger(requestedReplyLimit) ||
    requestedReplyLimit < replyLimit
  )
    return undefined;

  const limit =
    replyLimit < requestedReplyLimit
      ? `${replyLimit} of ${requestedReplyLimit} requested tokens`
      : `${replyLimit} tokens`;
  return `The formatted prompt used ${formattedInputTokens} tokens before the optional start token. The on-device reply limit was ${limit}.`;
}

export function describeChatModelHistory(input: {
  currentModelId?: string | undefined;
  currentConnectionId?: string | undefined;
  lastModelId?: string | undefined;
  lastProviderId?: string | undefined;
  usedOtherModel?: boolean | undefined;
}): string {
  const { lastModelId } = input;
  if (!lastModelId) return "This chat has no recorded model requests yet.";
  const differs =
    lastModelId !== input.currentModelId ||
    (input.currentConnectionId &&
      input.lastProviderId !== input.currentConnectionId);
  const lastModelDetail = lastModelId.startsWith("blob:")
    ? ""
    : ` Last request used ${lastModelId}.`;
  if (differs)
    return `The current selection differs from the last model request in this chat.${lastModelDetail}`;
  return input.usedOtherModel
    ? "The current selection matches the last request. This chat has also used another model or connection."
    : "The current selection matches the model used in this chat.";
}

export function describeRecordedSampling(
  parameters: unknown,
): string | undefined {
  if (!parameters || typeof parameters !== "object") return undefined;
  const values = parameters as Record<string, unknown>;
  const labels = [
    ["temperature", "temperature"],
    ["top_p", "top-p"],
    ["top_k", "top-k"],
    ["min_p", "min-p"],
    ["penalty_repeat", "repeat penalty"],
    ["repeat_penalty", "repeat penalty"],
  ] as const;
  const entries = labels.flatMap(([key, label]) => {
    const value = values[key];
    return typeof value === "number" && Number.isFinite(value)
      ? [`${label} ${value}`]
      : [];
  });
  if (
    values.reasoning_effort === "low" ||
    values.reasoning_effort === "medium" ||
    values.reasoning_effort === "high"
  )
    entries.push(`${values.reasoning_effort} reasoning effort`);
  return entries.length
    ? `Last request settings included ${entries.join(", ")}.`
    : "The last request let the model or provider choose its sampling defaults.";
}
