/** Image-generation settings, gallery, and on-device checkpoints. */

export const ENABLE_TITLE = "Enable Image Generation";
export const ENABLE_SUBTITLE = "Show image buttons on chat messages.";
export const GALLERY_ROW_TITLE = "Generated images";
export const GALLERY_ROW_SUBTITLE = "View, open in chat, or delete.";
export const GALLERY_EMPTY_TITLE = "No generated images yet";
export const GALLERY_EMPTY_BODY = "Images you generate in chat are saved here.";
export const ON_DEVICE_TITLE = "Browse on-device SD models";
export const ON_DEVICE_SUBTITLE =
  "Download checkpoints, LoRAs, and VAEs to run Stable Diffusion locally.";
export const ON_DEVICE_SECTION = "On-device (beta)";
export const BACKEND_HELP =
  "AUTOMATIC1111, ComfyUI, a cloud provider, or on-device Core ML (iOS).";
export const CORE_ML_IOS_ONLY = "On-device Core ML is available on iOS only.";
export const PROMPT_STYLE_HELP =
  "How the AI writes image prompts for AUTOMATIC1111 / Forge. Leave empty for comma-separated tags. For Flux or Krea, try one natural English sentence describing the scene.";
export const PROMPT_STYLE_MAX = 300;
export const EXPRESSION_INTRO =
  "The words in curly braces are filled in for each image. A white background is added when Remove background is on. Clear a box to go back to the default.";
export const TEMPLATE_MAX = 600;
export const REVIEW_TITLE = "Review Prompt Before Sending";
export const REVIEW_SUBTITLE = "Edit the image prompt before generating.";
export const AUTO_TITLE = "Auto-Generate Image";
export const AUTO_SUBTITLE =
  "Automatically generate image when AI provides a prompt.";
export const PARAMETERS_TITLE = "Generation Parameters";
export const PARAMETERS_SUBTITLE = "Steps, size, sampler, and more.";
export const TIGHT_RAM = "May be tight on RAM";
export const CLOUD_NOTE =
  "Cloud uses the keys already stored for OpenAI, Gemini, or OpenRouter.";

export const IMAGE_BACKENDS = [
  { id: "a1111", label: "AUTOMATIC1111 / Forge" },
  { id: "comfyui", label: "ComfyUI" },
  { id: "coreml", label: "On-device (Core ML)" },
  { id: "cloud", label: "Cloud (OpenAI, Gemini, OpenRouter)" },
] as const;

export type ImageBackend = (typeof IMAGE_BACKENDS)[number]["id"];
export type ImagePlatform = "ios" | "other";

export function imagePlatform(os: string): ImagePlatform {
  return os === "ios" ? "ios" : "other";
}

export function imageControlsOnMessages(enabled: boolean): boolean {
  return enabled;
}

export function backendChoices(
  platform: ImagePlatform,
): readonly { id: ImageBackend; label: string }[] {
  if (platform === "ios") return IMAGE_BACKENDS;
  return IMAGE_BACKENDS.filter((backend) => backend.id !== "coreml");
}

export function onDeviceSection(
  platform: ImagePlatform,
): { visible: true } | { visible: false; sentence: typeof CORE_ML_IOS_ONLY } {
  if (platform === "ios") return { visible: true };
  return { visible: false, sentence: CORE_ML_IOS_ONLY };
}

export function clampPromptStyle(text: string): string {
  return text.length <= PROMPT_STYLE_MAX
    ? text
    : text.slice(0, PROMPT_STYLE_MAX);
}

export function promptStyleCount(text: string): string {
  return `${clampPromptStyle(text).length}/${PROMPT_STYLE_MAX}`;
}

/** Empty style becomes comma-separated tags. A1111 is the backend that uses them. */
export function tagStylePrompt(scene: string): string {
  return scene
    .split(/[\n,]+/)
    .flatMap((part) => part.trim().split(/\s+/))
    .map((tag) => tag.replace(/^[.!?;:]+|[.!?;:]+$/g, "").trim())
    .filter((tag) => tag !== "")
    .join(", ");
}

function oneSentence(style: string): boolean {
  const trimmed = style.trim();
  if (!/[.!?]$/.test(trimmed)) return false;
  return (
    trimmed.split(/[.!?]+/).filter((part) => part.trim() !== "").length === 1
  );
}

/**
 * Empty prompt style produces tag-style prompts for AUTOMATIC1111.
 * One natural sentence is the prompt Flux-style backends receive.
 */
export function promptFromStyle(input: {
  scene: string;
  style: string;
  backend: ImageBackend;
}): { form: "tags" | "sentence"; text: string } {
  const style = clampPromptStyle(input.style).trim();
  if (oneSentence(style)) return { form: "sentence", text: style };
  if (style === "" && input.backend === "a1111")
    return { form: "tags", text: tagStylePrompt(input.scene) };
  if (style === "") return { form: "tags", text: tagStylePrompt(input.scene) };
  return { form: "tags", text: style };
}

export function serverTestReport(url: string, answered: boolean): string {
  const named = url.trim();
  if (named === "") return "Enter a server URL to test.";
  if (answered) return `${named} answered.`;
  return `Could not reach ${named}.`;
}

export async function probeImageServer(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const named = url.trim();
  if (named === "") return false;
  try {
    await fetchImpl(named, { method: "GET" });
    return true;
  } catch {
    return false;
  }
}

export function generationBlock(input: {
  enabled: boolean;
  backend: ImageBackend;
  url: string;
  tested: boolean;
  answered: boolean;
}): string | null {
  if (!input.enabled) return null;
  if (input.backend === "cloud" || input.backend === "coreml") return null;
  if (input.tested && input.answered) return null;
  return serverTestReport(input.url, false);
}

export interface ServerProbe {
  url: string;
  kind: "a1111" | "forge" | "comfyui";
  alive: boolean;
}

export const LOCAL_IMAGE_PROBES: readonly {
  url: string;
  kind: ServerProbe["kind"];
}[] = [
  { url: "http://127.0.0.1:7860", kind: "a1111" },
  { url: "http://127.0.0.1:8188", kind: "comfyui" },
];

export function discoveredUrl(probes: readonly ServerProbe[]): string | null {
  const hit = probes.find(
    (probe) =>
      probe.alive &&
      (probe.kind === "a1111" ||
        probe.kind === "forge" ||
        probe.kind === "comfyui"),
  );
  return hit?.url ?? null;
}

export async function findLocalImageServer(
  probe: (url: string) => Promise<boolean> = (url) => probeImageServer(url),
): Promise<string | null> {
  const probes: ServerProbe[] = [];
  for (const candidate of LOCAL_IMAGE_PROBES) {
    probes.push({ ...candidate, alive: await probe(candidate.url) });
  }
  return discoveredUrl(probes);
}

export interface GenerationParameters {
  negativePrompt: string;
  steps: number;
  cfgScale: number;
  width: number;
  height: number;
  seed: number;
  batchSize: number;
  sampler: string;
  scheduler: string;
  restoreFaces: boolean;
  tiling: boolean;
}

export const DEFAULT_PARAMETERS: GenerationParameters = {
  negativePrompt: "blurry, bad quality, worst quality, low quality.",
  steps: 20,
  cfgScale: 7,
  width: 512,
  height: 512,
  seed: -1,
  batchSize: 1,
  sampler: "Euler a",
  scheduler: "Automatic",
  restoreFaces: false,
  tiling: false,
};

export function defaultParameters(): GenerationParameters {
  return { ...DEFAULT_PARAMETERS };
}

/** Seed −1 draws a new seed. Any other seed repeats. `random` returns the seed integer. */
export function drawSeed(seed: number, random: () => number): number {
  if (seed !== -1) return seed;
  const drawn = Math.trunc(random());
  return drawn === -1 ? 0 : drawn;
}

export function ramGigabytes(totalBytes: number | null | undefined): number {
  if (totalBytes == null || !Number.isFinite(totalBytes) || totalBytes <= 0)
    return 12;
  return Math.max(1, Math.round(totalBytes / 1024 ** 3));
}

/** Active knobs are copied onto the workflow. ComfyUI keeps the workflow as-is. */
export function workflowForRequest(input: {
  form: ImageForm;
  selected: WorkflowChoice;
  personaWorkflow: WorkflowChoice | null;
  random?: () => number;
}): { workflow: WorkflowChoice; overridden: boolean } {
  const resolved = resolveWorkflow({
    backend: input.form.backend,
    personaWorkflow: input.personaWorkflow,
    selected: input.selected,
  });
  const knobs = backendControls(input.form.backend).knobs;
  if (knobs.length === 0) return resolved;
  const parameters = input.form.parameters;
  const definition: Record<string, unknown> = {
    ...resolved.workflow.definition,
  };
  if (knobs.includes("negative"))
    definition.negativePrompt = parameters.negativePrompt;
  if (knobs.includes("steps")) definition.steps = parameters.steps;
  if (knobs.includes("cfg")) definition.cfgScale = parameters.cfgScale;
  if (knobs.includes("size")) {
    definition.width = parameters.width;
    definition.height = parameters.height;
  }
  if (knobs.includes("seed"))
    definition.seed = drawSeed(
      parameters.seed,
      input.random ?? (() => Math.floor(Math.random() * 2 ** 31)),
    );
  if (knobs.includes("batch")) definition.batchSize = parameters.batchSize;
  if (knobs.includes("sampler")) definition.samplerName = parameters.sampler;
  if (knobs.includes("scheduler")) definition.scheduler = parameters.scheduler;
  if (knobs.includes("faces")) definition.restoreFace = parameters.restoreFaces;
  if (knobs.includes("tiling")) definition.tiling = parameters.tiling;
  return {
    workflow: { name: resolved.workflow.name, definition },
    overridden: resolved.overridden,
  };
}

export type ParameterKnob =
  | "negative"
  | "steps"
  | "cfg"
  | "size"
  | "seed"
  | "batch"
  | "sampler"
  | "scheduler"
  | "faces"
  | "tiling";

export function backendControls(backend: ImageBackend): {
  workflow: boolean;
  samplerBlock: "active" | "inactive";
  note: string;
  knobs: readonly ParameterKnob[];
} {
  if (backend === "comfyui")
    return {
      workflow: true,
      samplerBlock: "inactive",
      note: "ComfyUI uses the workflow. The AUTOMATIC1111 sampler block is inactive.",
      knobs: [],
    };
  if (backend === "coreml")
    return {
      workflow: false,
      samplerBlock: "inactive",
      note: "On-device Core ML uses the downloaded checkpoint, LoRA, and VAE, plus steps, size, and seed.",
      knobs: ["steps", "size", "seed"],
    };
  if (backend === "cloud")
    return {
      workflow: false,
      samplerBlock: "inactive",
      note: CLOUD_NOTE,
      knobs: [],
    };
  return {
    workflow: false,
    samplerBlock: "active",
    note: "These settings apply to AUTOMATIC1111 / Forge.",
    knobs: [
      "negative",
      "steps",
      "cfg",
      "size",
      "seed",
      "batch",
      "sampler",
      "scheduler",
      "faces",
      "tiling",
    ],
  };
}

export interface WorkflowChoice {
  name: string;
  definition: Record<string, unknown>;
}

/** Persona workflow JSON overrides the selected workflow only for ComfyUI. */
export function resolveWorkflow(input: {
  backend: ImageBackend;
  personaWorkflow: WorkflowChoice | null;
  selected: WorkflowChoice;
}): { workflow: WorkflowChoice; overridden: boolean } {
  if (input.backend === "comfyui" && input.personaWorkflow)
    return { workflow: input.personaWorkflow, overridden: true };
  return { workflow: input.selected, overridden: false };
}

export const EXPRESSION_PLACEHOLDERS = [
  "{expression}",
  "{framing}",
  "{outfit}",
  "{pose}",
  "{appearance}",
] as const;

export const TEMPLATE_IDS = [
  "face-only",
  "face-and-pose",
  "face-and-free-pose",
  "from-avatar",
  "outfit",
  "outfit-new-pose",
  "other",
] as const;

export type TemplateId = (typeof TEMPLATE_IDS)[number];

export const TEMPLATE_LABELS: Record<TemplateId, string> = {
  "face-only": "Face only (editing models)",
  "face-and-pose": "Face and pose (editing models)",
  "face-and-free-pose": "Face and free pose (editing models)",
  "from-avatar": "From the avatar (editing models)",
  outfit: "Outfit (editing models)",
  "outfit-new-pose": "Outfit with a new pose (editing models)",
  other: "Other models",
};

/**
 * Face-and-pose is cut off on the capture at "in the". The on-screen counter
 * includes a tail that was not visible, so that tail stays out.
 * Face-and-free-pose ends at the last visible word, "staying".
 */
export const DEFAULT_TEMPLATES: Record<TemplateId, string> = {
  "face-only":
    "Change the facial expression to: {expression}. Keep the same character, hair, outfit, pose and framing, and the same visual style as the reference image (a photograph stays a realistic photograph).",
  "face-and-pose":
    "Change the facial expression and the body pose to: {expression}. Keep the same character, hair and outfit, and the same visual style as the reference image (a photograph stays a realistic photograph). Keep the head the same size and in the same place in the",
  "face-and-free-pose":
    "Change the facial expression and the body pose to: {expression}. Keep the same character, hair and outfit, and the same visual style as the reference image (a photograph stays a realistic photograph). The whole body may move and lean to show the mood, staying",
  "from-avatar":
    "Show the same character as in the reference image: same face, same hair, same eyes, same outfit, and the same visual style as the reference image (a photograph stays a realistic photograph). {framing}, facing the viewer, {expression}.",
  outfit:
    "Change only the clothing to: {outfit}. Keep the same character, face, hair, pose and framing, and the same visual style as the reference image (a photograph stays a realistic photograph).",
  "outfit-new-pose":
    "Change the clothing to: {outfit}. Change the body pose to: {pose}. This is a new pose: do not keep the pose of the reference image. Keep the same character, face and hair, and the same visual style as the reference image (a photograph stays a realistic photograph).",
  other:
    "{appearance}, {expression}, solo, {framing}, looking at viewer, same character design",
};

export function defaultTemplates(): Record<TemplateId, string> {
  return { ...DEFAULT_TEMPLATES };
}

export function templateCount(text: string): string {
  return `${text.length}/${TEMPLATE_MAX}`;
}

export function commitTemplate(text: string, fallback: string): string {
  if (text.trim() === "") return fallback;
  return text.length > TEMPLATE_MAX ? text.slice(0, TEMPLATE_MAX) : text;
}

const PLACEHOLDER_KEYS = [
  "expression",
  "framing",
  "outfit",
  "pose",
  "appearance",
] as const;

export function fillTemplate(
  id: TemplateId,
  values: Partial<Record<(typeof PLACEHOLDER_KEYS)[number], string>>,
  templates: Readonly<Record<TemplateId, string>> = DEFAULT_TEMPLATES,
  removeBackground = false,
): string {
  let text = templates[id];
  for (const key of PLACEHOLDER_KEYS) {
    const value = values[key];
    if (value !== undefined) text = text.replaceAll(`{${key}}`, value);
  }
  if (removeBackground && !/white background/i.test(text))
    text = `${text} White background.`;
  return text;
}

export function reviewOnce(input: {
  review: boolean;
  filled: string;
  draft: string | null;
  accepted: boolean;
}): { draft: string | null; send: string | null } {
  if (!input.review) return { draft: null, send: input.filled };
  if (input.accepted) return { draft: null, send: input.draft ?? input.filled };
  if (input.draft !== null) return { draft: input.draft, send: null };
  return { draft: input.filled, send: null };
}

/** Auto-generate stays off until it is turned on, and only runs on an image prompt. */
export function autoGenerateFromMessage(input: {
  enabled: boolean;
  autoGenerate: boolean;
  message: string;
}): { run: boolean; prompt: string | null } {
  if (!input.enabled || !input.autoGenerate)
    return { run: false, prompt: null };
  const match = input.message.match(/(?:^|\n)\s*image prompt\s*:\s*([^\n]+)/i);
  const prompt = match?.[1]?.trim() ?? "";
  if (prompt === "") return { run: false, prompt: null };
  return { run: true, prompt };
}

export interface GalleryImage {
  id: string;
  conversationId: string;
  messageId: string;
  prompt: string;
}

export function galleryPresentation(items: readonly GalleryImage[]):
  | {
      empty: true;
      title: typeof GALLERY_EMPTY_TITLE;
      body: typeof GALLERY_EMPTY_BODY;
      items: [];
    }
  | { empty: false; title: null; body: null; items: GalleryImage[] } {
  if (items.length === 0)
    return {
      empty: true,
      title: GALLERY_EMPTY_TITLE,
      body: GALLERY_EMPTY_BODY,
      items: [],
    };
  return { empty: false, title: null, body: null, items: [...items] };
}

export function viewGalleryImage(item: GalleryImage): {
  id: string;
  prompt: string;
} {
  return { id: item.id, prompt: item.prompt };
}

export function openInChat(item: GalleryImage): {
  conversationId: string;
  messageId: string;
} {
  if (item.messageId.trim() === "")
    throw new Error("This image is not tied to a message.");
  return { conversationId: item.conversationId, messageId: item.messageId };
}

export function deleteGalleryImage(
  items: readonly GalleryImage[],
  id: string,
): GalleryImage[] {
  return items.filter((item) => item.id !== id);
}

export type SdKind = "checkpoint" | "lora" | "vae";
export type SdFilter = "all" | SdKind;

export interface SdAsset {
  id: string;
  /** Cropped names stay cropped. Nothing past the capture is filled in. */
  name: string;
  kind: SdKind;
  sizeGb: number;
  detail: string;
}

export const SD_ASSETS: readonly SdAsset[] = [
  {
    id: "sd-checkpoint",
    name: "Stable Diffusi…",
    kind: "checkpoint",
    sizeGb: 2.5,
    detail:
      "Checkpoint · 2.5 GB · 512px / 512×512, Apple Core ML split-einsum. Smallest pipeline.",
  },
  {
    id: "lcm-lora",
    name: "LCM-LoRA (S…",
    kind: "lora",
    sizeGb: 134 / 1024,
    detail: "LoRA · 134 MB / 4-step inference adapter. Faster generation.",
  },
  {
    id: "sd-vae",
    name: "SD VAE FT-MSE",
    kind: "vae",
    sizeGb: 335 / 1024,
    detail: "VAE · 335 MB / Improved Stability VAE for SD 1.5 / 2.x.",
  },
  {
    id: "sdxl",
    name: "SDXL Base 1.0 (Apple)",
    kind: "checkpoint",
    sizeGb: 5.7,
    detail:
      "Checkpoint · 5.7 GB · 1024px / 1024×1024, Apple Core ML split-einsum. High quality.",
  },
];

export function visibleSdAssets(
  query: string,
  filter: SdFilter,
): readonly SdAsset[] {
  const needle = query.trim().toLowerCase();
  return SD_ASSETS.filter((asset) => {
    if (filter !== "all" && asset.kind !== filter) return false;
    if (needle === "") return true;
    return `${asset.name} ${asset.detail}`.toLowerCase().includes(needle);
  });
}

export function tightRamWarning(asset: SdAsset, ramGb: number): string | null {
  if (!(ramGb > 0)) return null;
  if (asset.sizeGb >= ramGb * 0.4) return TIGHT_RAM;
  return null;
}

export function requestDownload(input: {
  asset: SdAsset;
  ramGb: number;
  confirmed: boolean;
  downloadedIds: readonly string[];
}): {
  downloadedIds: string[];
  pendingId: string | null;
  warning: string | null;
} {
  if (input.downloadedIds.includes(input.asset.id))
    return {
      downloadedIds: [...input.downloadedIds],
      pendingId: null,
      warning: null,
    };
  const warning = tightRamWarning(input.asset, input.ramGb);
  if (warning && !input.confirmed)
    return {
      downloadedIds: [...input.downloadedIds],
      pendingId: input.asset.id,
      warning,
    };
  return {
    downloadedIds: [...input.downloadedIds, input.asset.id],
    pendingId: null,
    warning,
  };
}

export function storageUsedLabel(ids: readonly string[]): string {
  const gb = SD_ASSETS.filter((asset) => ids.includes(asset.id)).reduce(
    (sum, asset) => sum + asset.sizeGb,
    0,
  );
  if (gb <= 0) return "0 MB";
  const mb = gb * 1024;
  if (mb >= 1024) {
    const shown = Math.round(gb * 10) / 10;
    return `${shown} GB`;
  }
  return `${Math.round(mb)} MB`;
}

export function deviceRamLine(platform: ImagePlatform, ramGb: number): string {
  const name = platform === "ios" ? "iPhone" : "This device";
  return `${name} · ${ramGb} GB RAM`;
}

export interface ImageForm {
  backend: ImageBackend;
  url: string;
  urlTested: boolean;
  urlAnswered: boolean;
  testMessage: string;
  findMessage: string;
  promptStyle: string;
  templates: Record<TemplateId, string>;
  parameters: GenerationParameters;
  workflowName: string;
  downloadedIds: string[];
  pendingDownloadId: string | null;
  downloadWarning: string | null;
  reviewDraft: string | null;
  reviewSent: string | null;
}

export function defaultImageForm(): ImageForm {
  return {
    backend: "a1111",
    url: "",
    urlTested: false,
    urlAnswered: false,
    testMessage: "",
    findMessage: "",
    promptStyle: "",
    templates: defaultTemplates(),
    parameters: defaultParameters(),
    workflowName: "comfy-default",
    downloadedIds: [],
    pendingDownloadId: null,
    downloadWarning: null,
    reviewDraft: null,
    reviewSent: null,
  };
}

export type ImageAction =
  | { type: "backend"; backend: ImageBackend; platform: ImagePlatform }
  | { type: "url"; url: string }
  | { type: "test"; answered: boolean }
  | { type: "find"; url: string | null }
  | { type: "style"; text: string }
  | { type: "reset-style" }
  | { type: "template"; id: TemplateId; text: string }
  | { type: "reset-template"; id: TemplateId }
  | { type: "parameters"; patch: Partial<GenerationParameters> }
  | { type: "reset-parameters" }
  | { type: "workflow"; name: string }
  | { type: "download"; id: string; ramGb: number; confirmed: boolean }
  | { type: "review-start"; prompt: string; review: boolean }
  | { type: "review-edit"; text: string }
  | { type: "review-accept" };

export function reduceImageForm(
  form: ImageForm,
  action: ImageAction,
): ImageForm {
  switch (action.type) {
    case "backend":
      if (action.backend === "coreml" && action.platform !== "ios") return form;
      return { ...form, backend: action.backend };
    case "url":
      return {
        ...form,
        url: action.url,
        urlTested: false,
        urlAnswered: false,
        testMessage: "",
      };
    case "test":
      return {
        ...form,
        urlTested: true,
        urlAnswered: action.answered,
        testMessage: serverTestReport(form.url, action.answered),
      };
    case "find":
      if (!action.url)
        return {
          ...form,
          findMessage: "No AUTOMATIC1111, Forge, or ComfyUI server answered.",
        };
      return {
        ...form,
        url: action.url,
        findMessage: "",
        urlTested: false,
        urlAnswered: false,
        testMessage: "",
      };
    case "style":
      return { ...form, promptStyle: clampPromptStyle(action.text) };
    case "reset-style":
      return { ...form, promptStyle: "" };
    case "template":
      return {
        ...form,
        templates: {
          ...form.templates,
          [action.id]: commitTemplate(
            action.text,
            DEFAULT_TEMPLATES[action.id],
          ),
        },
      };
    case "reset-template":
      return {
        ...form,
        templates: {
          ...form.templates,
          [action.id]: DEFAULT_TEMPLATES[action.id],
        },
      };
    case "parameters":
      return {
        ...form,
        parameters: { ...form.parameters, ...action.patch },
      };
    case "reset-parameters":
      return { ...form, parameters: defaultParameters() };
    case "workflow":
      return { ...form, workflowName: action.name };
    case "download": {
      const asset = SD_ASSETS.find((item) => item.id === action.id);
      if (!asset) return form;
      const result = requestDownload({
        asset,
        ramGb: action.ramGb,
        confirmed: action.confirmed,
        downloadedIds: form.downloadedIds,
      });
      return {
        ...form,
        downloadedIds: result.downloadedIds,
        pendingDownloadId: result.pendingId,
        downloadWarning: result.warning,
      };
    }
    case "review-start": {
      const step = reviewOnce({
        review: action.review,
        filled: action.prompt,
        draft: null,
        accepted: false,
      });
      return { ...form, reviewDraft: step.draft, reviewSent: step.send };
    }
    case "review-edit":
      if (form.reviewDraft === null) return form;
      return { ...form, reviewDraft: action.text };
    case "review-accept": {
      if (form.reviewDraft === null) return form;
      return { ...form, reviewSent: form.reviewDraft, reviewDraft: null };
    }
    default:
      return form;
  }
}
