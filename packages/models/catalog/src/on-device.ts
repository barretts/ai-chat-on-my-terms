import type { CatalogModel } from "./index.js";

export type OnDeviceEngine = "gguf" | "mlx";

export interface EngineChoice {
  readonly id: OnDeviceEngine;
  readonly title: "GGUF" | "MLX";
  readonly detail: string;
}

export function platformAllowsMlx(os: string): boolean {
  return os === "ios" || os === "macos";
}

/** GGUF everywhere we ship. MLX only where the platform can run it. */
export function engineChoices(platform: {
  readonly appleSilicon: boolean;
}): readonly EngineChoice[] {
  const choices: EngineChoice[] = [
    {
      id: "gguf",
      title: "GGUF",
      detail: "Works across the phones and desktops we ship",
    },
  ];
  if (platform.appleSilicon)
    choices.push({
      id: "mlx",
      title: "MLX",
      detail: "Apple Silicon · faster",
    });
  return choices;
}

export function engineSubtitle(engine: OnDeviceEngine): string {
  return engine === "mlx" ? "Engine: MLX" : "Engine: GGUF";
}

export function selectOnDeviceEngine(
  engine: OnDeviceEngine,
  platform: { readonly appleSilicon: boolean },
): OnDeviceEngine {
  if (engine === "mlx" && !platform.appleSilicon) return "gguf";
  return engine;
}

export function serverModelListState(reachable: boolean):
  | {
      readonly kind: "unreachable";
      readonly title: "No models available";
      readonly detail: "This server could not be reached.";
      readonly action: "Test";
    }
  | { readonly kind: "ready" } {
  if (!reachable)
    return {
      kind: "unreachable",
      title: "No models available",
      detail: "This server could not be reached.",
      action: "Test",
    };
  return { kind: "ready" };
}

const UNREACHABLE_CODES = new Set(["offline", "timeout"]);
const OTHER_CODES = new Set([
  "unauthorized",
  "forbidden",
  "http",
  "canceled",
  "host_not_authorized",
  "cleartext_not_authorized",
  "redirect_rejected",
  "redirect_limit",
]);

export function isUnreachableServerError(error: unknown): boolean {
  if (error && typeof error === "object" && "code" in error) {
    const code = String((error as { code: unknown }).code);
    if (UNREACHABLE_CODES.has(code)) return true;
    if (OTHER_CODES.has(code)) return false;
  }
  const message =
    error instanceof Error ? `${error.name} ${error.message}` : String(error);
  if (
    /unauthorized|forbidden|credential|api key|\bcanceled\b|\bcancelled\b/i.test(
      message,
    )
  )
    return false;
  return /offline|timed out|timeout|HTTP connection failed|failed to fetch|network request failed|econnrefused|enotfound|etimedout|unreachable|could not be reached|fetch failed/i.test(
    message,
  );
}

export const APPLE_INTELLIGENCE_ID = "apple-intelligence";

export interface AppleIntelligenceCard {
  readonly id: typeof APPLE_INTELLIGENCE_ID;
  readonly name: "Apple Intelligence";
  readonly detail: "Built into this device";
}

export function appleIntelligenceCard(
  hasAppleIntelligence: boolean,
): AppleIntelligenceCard | null {
  if (!hasAppleIntelligence) return null;
  return {
    id: APPLE_INTELLIGENCE_ID,
    name: "Apple Intelligence",
    detail: "Built into this device",
  };
}

/** What the device says about Apple's on-device model (SystemLanguageModel). */
export interface AppleModelFacts {
  readonly status:
    | "available"
    | "device-not-eligible"
    | "not-enabled"
    | "model-not-ready"
    | "unsupported-os";
  /** Reported from iOS 27. "core-advanced" is AFM 3 Core Advanced. */
  readonly variant?: "core-advanced" | "core" | "other";
  readonly variantName?: string;
  readonly contextSize?: number;
}

export interface AppleModelCard {
  readonly id: typeof APPLE_INTELLIGENCE_ID;
  readonly name: "Apple Intelligence";
  readonly detail: string;
  /** False while the person still has to turn it on or wait for the download. */
  readonly usable: boolean;
}

/**
 * The card for Apple's on-device model, from what the device reports rather
 * than its model name. Absent where the device cannot run it at all.
 */
export function appleModelCard(
  facts: AppleModelFacts | null,
): AppleModelCard | null {
  if (!facts) return null;
  const card = {
    id: APPLE_INTELLIGENCE_ID,
    name: "Apple Intelligence",
  } as const;
  if (facts.status === "not-enabled")
    return {
      ...card,
      detail: "Turn on Apple Intelligence in Settings to use this model.",
      usable: false,
    };
  if (facts.status === "model-not-ready")
    return {
      ...card,
      detail: "Apple's model is still downloading. Try again later.",
      usable: false,
    };
  if (facts.status !== "available") return null;
  const model =
    facts.variant === "core-advanced"
      ? `${facts.variantName ?? "AFM 3 Core Advanced"} · 20B parameters`
      : (facts.variantName ?? (facts.variant === "core" ? "AFM 3 Core" : ""));
  const context =
    facts.contextSize && facts.contextSize >= 1024
      ? `${Math.round(facts.contextSize / 1024)}K context`
      : "";
  return {
    ...card,
    detail: [model, "Runs on this device", context].filter(Boolean).join(" · "),
    usable: true,
  };
}

export function modelSelectionLabel(
  selection: { readonly name: string } | null,
  fallback = "",
): string {
  return selection?.name ?? fallback;
}

/** iPhones that include Apple Intelligence. Absent unless the device has it. */
export function deviceOffersAppleIntelligence(input: {
  readonly os: string;
  readonly modelName: string | null;
  readonly reported?: boolean;
}): boolean {
  if (input.reported === false) return false;
  if (input.reported === true) return true;
  if (input.os !== "ios") return false;
  const name = input.modelName ?? "";
  if (/iPhone 15 Pro\b/.test(name)) return true;
  if (/iPhone (?:1[6-9]|[2-9]\d)\b/.test(name)) return true;
  if (/iPhone 1[6-9][A-Za-z]/.test(name)) return true;
  return false;
}

export function ramStatusLine(input: {
  readonly ramBytes: number | null;
  readonly mlxReady: boolean;
}): string | null {
  const bytes = input.ramBytes;
  if (bytes === null || !Number.isFinite(bytes) || bytes <= 0) return null;
  const gb = Math.round((bytes / 1e9) * 10) / 10;
  const text = Number.isInteger(gb) ? gb.toFixed(0) : gb.toFixed(1);
  const ram = `${text} GB RAM`;
  return input.mlxReady ? `${ram} · MLX ready` : ram;
}

export const catalogViewDefaults = {
  downloadedOnly: false,
  group: true,
  format: "all" as const,
};

const FAMILY_RULES: readonly {
  readonly pattern: RegExp;
  readonly name: string;
}[] = [
  { pattern: /qwen\s*3\.5/i, name: "Qwen 3.5" },
  { pattern: /qwen/i, name: "Qwen" },
  { pattern: /gemma/i, name: "Gemma" },
  { pattern: /lfm\s*2\.5/i, name: "LFM 2.5" },
  { pattern: /lfm\s*3/i, name: "LFM 3" },
  { pattern: /llama/i, name: "Llama" },
  { pattern: /granite/i, name: "Granite" },
  { pattern: /ministral|mistral/i, name: "Ministral" },
];

export function modelFamily(model: CatalogModel): {
  id: string;
  name: string;
  maker: string;
} {
  const maker = model.publisher.split("·")[0]?.trim() || model.publisher;
  const haystack = `${model.name} ${model.id}`;
  for (const rule of FAMILY_RULES) {
    if (rule.pattern.test(haystack))
      return { id: rule.name.toLocaleLowerCase(), name: rule.name, maker };
  }
  const fallback = model.name.split(/\s+/)[0] || model.id;
  return { id: fallback.toLocaleLowerCase(), name: fallback, maker };
}

export function formatByteSize(bytes: number): string {
  if (bytes >= 1e9)
    return `${(Math.round((bytes / 1e9) * 10) / 10).toFixed(1)} GB`;
  if (bytes >= 1e6)
    return `${(Math.round((bytes / 1e6) * 10) / 10).toFixed(1)} MB`;
  return `${bytes} B`;
}

export function formatByteRange(values: readonly number[]): string {
  if (!values.length) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const format =
    max >= 1e9
      ? (bytes: number) =>
          `${(Math.round((bytes / 1e9) * 10) / 10).toFixed(1)} GB`
      : (bytes: number) =>
          `${(Math.round((bytes / 1e6) * 10) / 10).toFixed(1)} MB`;
  if (min === max) return format(min);
  return `${format(min)}–${format(max)}`;
}

function modelBytes(model: CatalogModel): number | null {
  if (typeof model.sizeBytes === "number") return model.sizeBytes;
  return model.artifact?.sizeBytes ?? null;
}

export interface ModelFamilyGroup {
  readonly id: string;
  readonly name: string;
  readonly maker: string;
  readonly count: number;
  readonly sizeLabel: string;
  readonly models: readonly CatalogModel[];
}

export function groupModelsByFamily(
  models: readonly CatalogModel[],
): readonly ModelFamilyGroup[] {
  const groups = new Map<
    string,
    { name: string; maker: string; models: CatalogModel[] }
  >();
  for (const model of models) {
    const family = modelFamily(model);
    const existing = groups.get(family.id);
    if (existing) existing.models.push(model);
    else
      groups.set(family.id, {
        name: family.name,
        maker: family.maker,
        models: [model],
      });
  }
  return [...groups].map(([id, group]) => ({
    id,
    name: group.name,
    maker: group.maker,
    count: group.models.length,
    sizeLabel: formatByteRange(
      group.models.flatMap((model) => {
        const bytes = modelBytes(model);
        return bytes === null ? [] : [bytes];
      }),
    ),
    models: group.models,
  }));
}

/** Quant, reasoning, and image badges. No price and no Pro badge. */
export function variantBadgeLabels(model: CatalogModel): readonly string[] {
  const labels: string[] = [];
  const quant = model.quants.find((item) => item.trim());
  if (quant) labels.push(quant);
  if (model.capabilities.reasoning === "yes") labels.push("Reasoning");
  if (model.capabilities.vision === "yes") labels.push("Images");
  return labels;
}

export interface HuggingFaceBrowseFilters {
  readonly chat: boolean;
  readonly compatible: boolean;
}

export const defaultHuggingFaceBrowseFilters: HuggingFaceBrowseFilters = {
  chat: true,
  compatible: true,
};

export interface HuggingFaceBrowseRow {
  readonly repository: string;
  readonly author: string;
  readonly chat: boolean;
  readonly compatible: boolean;
}

export function browseRowsFromCatalog(
  models: readonly CatalogModel[],
): readonly HuggingFaceBrowseRow[] {
  const seen = new Set<string>();
  const rows: HuggingFaceBrowseRow[] = [];
  for (const model of models) {
    if (seen.has(model.source.repository)) continue;
    seen.add(model.source.repository);
    rows.push({
      repository: model.source.repository,
      author: model.source.repository.split("/")[0] ?? model.publisher,
      chat:
        model.tags.includes("chat") || model.capabilities.reasoning === "yes",
      compatible:
        model.formats.includes("gguf") || model.formats.includes("mlx"),
    });
  }
  return rows;
}

export function filterHuggingFaceBrowse(
  rows: readonly HuggingFaceBrowseRow[],
  filters: HuggingFaceBrowseFilters = defaultHuggingFaceBrowseFilters,
  query = "",
): readonly HuggingFaceBrowseRow[] {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    if (filters.chat && !row.chat) return false;
    if (filters.compatible && !row.compatible) return false;
    const haystack = `${row.repository} ${row.author}`.toLocaleLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
