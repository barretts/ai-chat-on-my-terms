export const LANE_LETTERS = ["A", "B", "C", "D"] as const;
export type LaneLetter = (typeof LANE_LETTERS)[number];
export type ArenaMode = "speed" | "prompt";
export type ArenaLength = "quick" | "full";
export type ArenaSide = "phone" | "desktop" | "cloud";

/** Speed race has no separate script in file 10. This is the one sentence written out in full. */
export const QUICK_RACE_PROMPT =
  "Explain quantum entanglement to a curious 12-year-old.";

export const PROMPT_CHIPS = [
  QUICK_RACE_PROMPT,
  "Write a haiku about debugging…",
  "Summarize the pros and cons …",
  "Give me a one-paragraph plot…",
] as const;

export const ARENA_INFO_STEPS = [
  "Tap Add, choose where the model runs, pick the model.",
  "Mix phone and desktop freely in one race.",
  "We measure speed and first-word time. You judge answer quality.",
] as const;

export const WHO_RACING = "Who's racing?";
export const WHO_MIX = "Add any mix — phone, LM Studio, Ollama, cloud.";
export const SUGGEST_LABEL = "Suggest phone + desktop";
export const ADD_MODEL_LABEL = "+ Add model";
export const ADD_STEP = "1 · Where does it run?";
export const THIS_PHONE = "This phone";
export const NO_DOWNLOADS = "No downloads yet";
export const CONNECT_SETTINGS = "Connect in Settings";
export const SPEED_RACE = "Speed race";
export const YOUR_PROMPT = "Your prompt";
export const QUICK_LABEL = "Quick · ~1 min";
export const PROMPT_FIELD = "Prompt";
export const HOW_ARENA_WORKS = "How Arena works";
export const GOT_IT = "Got it";
export const NO_RACES = "No races yet.";
export const MISSING_PHONE = "No phone model to suggest.";
export const MISSING_DESKTOP = "No desktop model to suggest.";

/** Prompts and duration are not defined. The control stays visible and blocked. */
export const FULL_SUITE = {
  label: "Full suite",
  selectable: false,
  prompts: null,
  durationLabel: null,
} as const;

const CLOUD_KINDS = new Set([
  "openai",
  "anthropic",
  "gemini",
  "mistral",
  "openrouter",
  "deepseek",
  "zai",
  "vercel-gateway",
  "cloud-compatible",
]);

export interface ArenaModelOption {
  readonly connectionId: string;
  readonly modelId: string;
  readonly label: string;
  readonly runnable: true;
}

export interface ArenaPlace {
  readonly id: string;
  readonly title: string;
  readonly side: ArenaSide;
  readonly enabled: boolean;
  readonly detail: string;
  readonly models: readonly ArenaModelOption[];
}

export interface ArenaBackendSource {
  readonly id: string;
  readonly title: string;
  readonly kind: string;
  readonly connected: boolean;
  readonly models: readonly {
    readonly modelId: string;
    readonly label: string;
  }[];
}

export interface LaneModel {
  readonly connectionId: string;
  readonly modelId: string;
  readonly label: string;
  readonly placeTitle: string;
  readonly side: ArenaSide;
  readonly runnable: true;
}

export interface ArenaLane {
  readonly letter: LaneLetter;
  readonly model: LaneModel | null;
}

export interface ArenaBoard {
  readonly lanes: readonly ArenaLane[];
  readonly mode: ArenaMode;
  readonly length: ArenaLength;
  readonly prompt: string;
  readonly infoOpen: boolean;
  readonly addingLetter: LaneLetter | null;
  readonly notice: string;
}

export function emptyBoard(): ArenaBoard {
  return {
    lanes: [{ letter: "A", model: null }],
    mode: "speed",
    length: "quick",
    prompt: "",
    infoOpen: false,
    addingLetter: null,
    notice: "",
  };
}

export function selectMode(board: ArenaBoard, mode: ArenaMode): ArenaBoard {
  return { ...board, mode };
}

export function selectLength(
  board: ArenaBoard,
  length: ArenaLength,
): ArenaBoard {
  if (length !== "quick") return board;
  return { ...board, length: "quick" };
}

export function fillPrompt(board: ArenaBoard, sentence: string): ArenaBoard {
  return { ...board, prompt: sentence };
}

export function setInfo(board: ArenaBoard, open: boolean): ArenaBoard {
  return { ...board, infoOpen: open };
}

export function openAdder(board: ArenaBoard, letter: LaneLetter): ArenaBoard {
  if (!board.lanes.some((lane) => lane.letter === letter)) return board;
  return { ...board, addingLetter: letter };
}

export function closeAdder(board: ArenaBoard): ArenaBoard {
  return { ...board, addingLetter: null };
}

export function assignLane(
  board: ArenaBoard,
  letter: LaneLetter,
  model: LaneModel,
): ArenaBoard {
  if (!board.lanes.some((lane) => lane.letter === letter)) return board;
  const lanes: ArenaLane[] = board.lanes.map((lane) =>
    lane.letter === letter ? { letter, model } : lane,
  );
  const extra = LANE_LETTERS[lanes.length];
  if (
    extra &&
    lanes.length < LANE_LETTERS.length &&
    lanes.every((lane) => lane.model)
  )
    lanes.push({ letter: extra, model: null });
  return { ...board, lanes, addingLetter: null, notice: "" };
}

export function runnableModels(board: ArenaBoard): LaneModel[] {
  return board.lanes.flatMap((lane) =>
    lane.model?.runnable ? [lane.model] : [],
  );
}

export function canStart(board: ArenaBoard): boolean {
  if (board.infoOpen || board.length !== "quick") return false;
  if (runnableModels(board).length < 2) return false;
  if (board.mode === "prompt" && board.prompt.trim().length === 0) return false;
  return true;
}

export function promptFor(board: ArenaBoard): string {
  return board.mode === "prompt" ? board.prompt.trim() : QUICK_RACE_PROMPT;
}

export function startButtonLabel(mode: ArenaMode): string {
  return mode === "prompt" ? "Start compare" : "Start quick race";
}

export function contestantLabel(model: LaneModel): string {
  return `${model.placeTitle} · ${model.label}`;
}

export function deviceClassName(os: string): string {
  if (os === "ios") return "iPhone";
  if (os === "android") return "Android";
  return "This device";
}

export function deviceFitLine(input: {
  os: string;
  ramBytes: number | null;
}): string {
  const name = deviceClassName(input.os);
  if (
    input.ramBytes === null ||
    !Number.isFinite(input.ramBytes) ||
    input.ramBytes <= 0
  )
    return `${name} · RAM unavailable · Comfortable size unknown.`;
  const gb = Math.round((input.ramBytes / 1e9) * 10) / 10;
  const ram = `${Number.isInteger(gb) ? gb.toFixed(0) : gb.toFixed(1)} GB RAM`;
  const billions = Math.max(1, Math.round((gb * 7) / 12));
  const tight =
    input.os === "ios" || input.os === "android" ? " (CPU tight)" : "";
  return `${name} · ${ram} · Up to ~${billions}B Q4${tight}.`;
}

export function backendSide(kind: string): "desktop" | "cloud" {
  const normalized = kind.trim().toLowerCase();
  if (CLOUD_KINDS.has(normalized) || normalized.includes("cloud"))
    return "cloud";
  return "desktop";
}

function keptModel(
  connectionId: string,
  modelId: string,
  label: string,
): ArenaModelOption | null {
  const connection = connectionId.trim();
  const id = modelId.trim();
  const name = label.trim();
  if (!connection || !id || !name) return null;
  return { connectionId: connection, modelId: id, label: name, runnable: true };
}

export function arenaPlaces(input: {
  phoneModels: readonly {
    connectionId: string;
    modelId: string;
    label: string;
  }[];
  backends: readonly ArenaBackendSource[];
}): ArenaPlace[] {
  const phoneModels = input.phoneModels.flatMap((model) => {
    const kept = keptModel(model.connectionId, model.modelId, model.label);
    return kept ? [kept] : [];
  });
  const phone: ArenaPlace = phoneModels.length
    ? {
        id: "phone",
        title: THIS_PHONE,
        side: "phone",
        enabled: true,
        detail: "",
        models: phoneModels,
      }
    : {
        id: "phone",
        title: THIS_PHONE,
        side: "phone",
        enabled: false,
        detail: NO_DOWNLOADS,
        models: [],
      };
  const backends: ArenaPlace[] = [];
  for (const backend of input.backends) {
    const id = backend.id.trim();
    if (!id) continue;
    const models = backend.connected
      ? backend.models.flatMap((model) => {
          const kept = keptModel(id, model.modelId, model.label);
          return kept ? [kept] : [];
        })
      : [];
    const enabled = models.length > 0;
    backends.push({
      id,
      title: backend.title.trim() || backend.kind.trim() || "Server",
      side: backendSide(backend.kind),
      enabled,
      detail: enabled ? "" : CONNECT_SETTINGS,
      models,
    });
  }
  return [phone, ...backends];
}

function firstLaneModel(
  places: readonly ArenaPlace[],
  side: "phone" | "desktop",
): LaneModel | null {
  for (const place of places) {
    if (place.side !== side || !place.enabled) continue;
    const model = place.models[0];
    if (!model) continue;
    return {
      connectionId: model.connectionId,
      modelId: model.modelId,
      label: model.label,
      placeTitle: place.title,
      side: place.side,
      runnable: true,
    };
  }
  return null;
}

function lanesFor(models: readonly LaneModel[]): ArenaLane[] {
  const lanes: ArenaLane[] = [];
  for (const [index, model] of models.entries()) {
    const letter = LANE_LETTERS[index];
    if (!letter) break;
    lanes.push({ letter, model });
  }
  const extra = LANE_LETTERS[lanes.length];
  if (extra) lanes.push({ letter: extra, model: null });
  return lanes;
}

export function suggestPhoneDesktop(
  board: ArenaBoard,
  places: readonly ArenaPlace[],
): ArenaBoard {
  const phone = firstLaneModel(places, "phone");
  const desktop = firstLaneModel(places, "desktop");
  const notice = [phone ? "" : MISSING_PHONE, desktop ? "" : MISSING_DESKTOP]
    .filter((line) => line.length > 0)
    .join(" ");
  const chosen = [phone, desktop].filter(
    (model): model is LaneModel => model !== null,
  );
  if (!chosen.length) return { ...board, notice };
  return { ...board, lanes: lanesFor(chosen), notice };
}
