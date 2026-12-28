import { readPersonaMemorySettings } from "@locallab/personas/memory-scope";
import {
  DEFAULT_PERSONA_APPEARANCE,
  type PersonaAppearance,
} from "@locallab/personas/library";
import { readPersonaModelSettings } from "@locallab/personas/bindings";
import { personaProfileWithModel } from "../persona-bindings";
import {
  fillTemplate,
  resolveWorkflow,
  type ImageBackend,
  type WorkflowChoice,
} from "../media/image-generation";
import {
  moveFaceCrop,
  readHeaderFace,
  writeChatBubbleFace,
  type ChatBubbleFace,
  type FaceCrop,
} from "./avatar";
import type { PersonaEditorDraft } from "./index";

export const PERSONA_COMPOSER_PLACEHOLDER = "Message this persona…";

export const EXPRESSION_CELL_COUNT = 28;

/** The twelve names visible before the fold. The other sixteen stay unlabeled. */
export const EXPRESSION_NAMES = [
  "admiration",
  "amusement",
  "anger",
  "annoyance",
  "approval",
  "caring",
  "confusion",
  "curiosity",
  "desire",
  "disappointment",
  "disapproval",
  "disgust",
] as const;

export type ExpressionName = (typeof EXPRESSION_NAMES)[number];

export const WORKFLOW_PLACEHOLDERS = [
  "%PROMPT%",
  "%LORA%",
  "%LORA_WEIGHT%",
] as const;

export const WORKFLOW_HELP =
  "Paste an API-format workflow. Supports %PROMPT%, %LORA%, %LORA_WEIGHT%, and other placeholders. This assignment applies only when ComfyUI is the active image provider.";

export const PERSONA_MODE_SUBTITLE =
  "Add avatar, accent color, voice, and preferred model for group chats.";

export const ANY_MODEL_LABEL = "None (use any)";

export const USE_GLOBAL_SPEED_LABEL = "Use global speed";

export const FACE_CROP_TITLE = "Choose face for bubbles.";

export const FACE_CROP_COPY =
  "Pinch to zoom · drag to move the face. What you see in the circle is the chat bubble.";

/** Three rows of six, then brown and slate. */
export const ACCENT_SWATCHES = [
  "#E53935",
  "#D81B60",
  "#EC407A",
  "#F48FB1",
  "#FF7043",
  "#FF8A65",
  "#8E24AA",
  "#5E35B1",
  "#3949AB",
  "#1E88E5",
  "#039BE5",
  "#00ACC1",
  "#00897B",
  "#43A047",
  "#C0CA33",
  "#FDD835",
  "#FFB300",
  "#FB8C00",
  "#6D4C41",
  "#546E7A",
] as const;

const STAGE_KEY = "stage";

export interface PersonaVoiceSelection {
  providerName: string;
  name: string;
  speed: "global" | number;
}

export interface PersonaOutfit {
  id: string;
  name: string;
  pictureUri: string | null;
}

export interface PersonaStageData {
  firstMessage: string;
  personaMode: boolean;
  voice: PersonaVoiceSelection;
  workflowSource: "global" | "custom";
  workflowJson: string;
  sprites: Record<string, string>;
  outfits: PersonaOutfit[];
  scenePictureUri: string | null;
  faceCrop: FaceCrop | null;
  pictureAttachmentIds: string[];
}

export interface PersonaEditorFields {
  name: string;
  description: string;
  prompt: string;
  firstMessage: string;
  personaMode: boolean;
  photoAttachmentId: string | null;
  accentColor: string;
  backgroundColor: string;
  avatarShape: PersonaAppearance["avatarShape"];
  preferredModelConnectionId: string | null;
  voice: PersonaVoiceSelection;
  workflowSource: "global" | "custom";
  workflowJson: string;
  sprites: Record<string, string>;
  outfits: PersonaOutfit[];
  scenePictureUri: string | null;
  faceCrop: FaceCrop | null;
  pictureAttachmentIds: string[];
}

export function defaultOutfit(): PersonaOutfit {
  return { id: "default", name: "Default", pictureUri: null };
}

export function emptyVoice(): PersonaVoiceSelection {
  return { providerName: "", name: "", speed: "global" };
}

export function emptyStage(): PersonaStageData {
  return {
    firstMessage: "",
    personaMode: true,
    voice: emptyVoice(),
    workflowSource: "global",
    workflowJson: "",
    sprites: {},
    outfits: [defaultOutfit()],
    scenePictureUri: null,
    faceCrop: null,
    pictureAttachmentIds: [],
  };
}

export function opensOnStage(photoAttachmentId: string | null): boolean {
  return photoAttachmentId !== null && photoAttachmentId !== "";
}

function isExpressionName(name: string): name is ExpressionName {
  return (EXPRESSION_NAMES as readonly string[]).includes(name);
}

function cleanSprites(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null) return {};
  const source = value as Record<string, unknown>;
  const sprites: Record<string, string> = {};
  for (const name of EXPRESSION_NAMES) {
    const uri = source[name];
    if (typeof uri === "string" && uri.trim() !== "") sprites[name] = uri;
  }
  return sprites;
}

function cleanOutfits(value: unknown): PersonaOutfit[] {
  if (!Array.isArray(value) || value.length === 0) return [defaultOutfit()];
  const outfits: PersonaOutfit[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    if (typeof row.id !== "string" || typeof row.name !== "string") continue;
    outfits.push({
      id: row.id,
      name: row.name,
      pictureUri:
        typeof row.pictureUri === "string" && row.pictureUri.trim() !== ""
          ? row.pictureUri
          : null,
    });
  }
  if (!outfits.some((outfit) => outfit.id === "default"))
    outfits.unshift(defaultOutfit());
  return outfits;
}

function cleanVoice(value: unknown): PersonaVoiceSelection {
  if (typeof value !== "object" || value === null) return emptyVoice();
  const row = value as Record<string, unknown>;
  const speed =
    row.speed === "global"
      ? "global"
      : typeof row.speed === "number" && Number.isFinite(row.speed)
        ? row.speed
        : "global";
  return {
    providerName: typeof row.providerName === "string" ? row.providerName : "",
    name: typeof row.name === "string" ? row.name : "",
    speed,
  };
}

function cleanCrop(value: unknown): FaceCrop | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.centerX !== "number" ||
    typeof row.centerY !== "number" ||
    typeof row.radius !== "number"
  )
    return null;
  return moveFaceCrop({
    centerX: row.centerX,
    centerY: row.centerY,
    radius: row.radius,
  });
}

export function readPersonaStage(profile: unknown): PersonaStageData {
  if (typeof profile !== "object" || profile === null) return emptyStage();
  const raw = (profile as Record<string, unknown>)[STAGE_KEY];
  if (typeof raw !== "object" || raw === null) return emptyStage();
  const row = raw as Record<string, unknown>;
  return {
    firstMessage: typeof row.firstMessage === "string" ? row.firstMessage : "",
    personaMode: row.personaMode !== false,
    voice: cleanVoice(row.voice),
    workflowSource: row.workflowSource === "custom" ? "custom" : "global",
    workflowJson: typeof row.workflowJson === "string" ? row.workflowJson : "",
    sprites: cleanSprites(row.sprites),
    outfits: cleanOutfits(row.outfits),
    scenePictureUri:
      typeof row.scenePictureUri === "string" &&
      row.scenePictureUri.trim() !== ""
        ? row.scenePictureUri
        : null,
    faceCrop: cleanCrop(row.faceCrop),
    pictureAttachmentIds: cleanIds(row.pictureAttachmentIds),
  };
}

function cleanIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (id): id is string => typeof id === "string" && id.trim() !== "",
  );
}

/** Stored voice is a name. A guessed voice id is never written. */
export function voiceRecord(
  selection: PersonaVoiceSelection,
): PersonaVoiceSelection {
  return {
    providerName: selection.providerName,
    name: selection.name,
    speed: selection.speed,
  };
}

export function profileWithStage(
  profile: Readonly<Record<string, unknown>> | undefined,
  stage: PersonaStageData,
  catalog: readonly { name: string; id: string }[] = [],
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...(profile ?? {}) };
  const voice = voiceRecord(stage.voice);
  next[STAGE_KEY] = {
    firstMessage: stage.firstMessage,
    personaMode: stage.personaMode,
    voice,
    workflowSource: stage.workflowSource,
    workflowJson: stage.workflowJson,
    sprites: cleanSprites(stage.sprites),
    outfits: stage.outfits,
    scenePictureUri: stage.scenePictureUri,
    faceCrop: stage.faceCrop,
    pictureAttachmentIds: cleanIds(stage.pictureAttachmentIds),
  };
  const match = catalog.find((item) => item.name === voice.name);
  if (match) next.speechVoiceId = match.id;
  else if (voice.name.trim() !== "") delete next.speechVoiceId;
  return next;
}

export function effectiveVoiceSpeed(
  selection: PersonaVoiceSelection,
  globalSpeed: number,
): number {
  return selection.speed === "global" ? globalSpeed : selection.speed;
}

export function formatVoiceSpeed(rate: number): string {
  return `${rate}x`;
}

export function editorFieldsFromDraft(
  draft: PersonaEditorDraft,
): PersonaEditorFields {
  const stage = readPersonaStage(draft.profile);
  return {
    name: draft.name,
    description: draft.description,
    prompt: draft.prompt,
    firstMessage: stage.firstMessage,
    personaMode: stage.personaMode,
    photoAttachmentId: draft.photoAttachmentId,
    accentColor: draft.appearance.accentColor,
    backgroundColor: draft.appearance.backgroundColor,
    avatarShape: draft.appearance.avatarShape,
    preferredModelConnectionId:
      readPersonaModelSettings(draft.profile).connectionId ?? null,
    voice: stage.voice,
    workflowSource: stage.workflowSource,
    workflowJson: stage.workflowJson,
    sprites: stage.sprites,
    outfits: stage.outfits,
    scenePictureUri: stage.scenePictureUri,
    faceCrop: stage.faceCrop,
    pictureAttachmentIds: stage.pictureAttachmentIds,
  };
}

export function applyEditorFields(
  draft: PersonaEditorDraft,
  fields: PersonaEditorFields,
  catalog: readonly { name: string; id: string }[] = [],
): PersonaEditorDraft {
  const stage: PersonaStageData = {
    firstMessage: fields.firstMessage,
    personaMode: fields.personaMode,
    voice: voiceRecord(fields.voice),
    workflowSource: fields.workflowSource,
    workflowJson: fields.workflowJson,
    sprites: cleanSprites(fields.sprites),
    outfits: fields.outfits.length > 0 ? fields.outfits : [defaultOutfit()],
    scenePictureUri: fields.scenePictureUri,
    faceCrop: fields.faceCrop,
    pictureAttachmentIds: fields.pictureAttachmentIds,
  };
  return {
    ...draft,
    name: fields.name,
    description: fields.description,
    prompt: fields.prompt,
    photoAttachmentId: fields.photoAttachmentId,
    appearance: {
      accentColor: fields.accentColor,
      backgroundColor: fields.backgroundColor,
      avatarShape: fields.avatarShape,
    },
    profile: personaProfileWithModel(
      profileWithStage(draft.profile, stage, catalog),
      fields.preferredModelConnectionId,
    ),
  };
}

export function clearAccentColor(): string {
  return DEFAULT_PERSONA_APPEARANCE.accentColor;
}

export interface ModelOffer {
  status: "any" | "chosen" | "missing";
  connectionId?: string;
  modelId?: string;
}

/** "None (use any)" leaves the chat's current model. A chosen model is offered for that seat. */
export function modelOfferedInGroup(
  connectionId: string | null,
  connections: readonly { id: string; modelId: string }[],
): ModelOffer {
  if (!connectionId) return { status: "any" };
  const found = connections.find(
    (connection) => connection.id === connectionId,
  );
  if (!found) return { status: "missing", connectionId };
  return {
    status: "chosen",
    connectionId: found.id,
    modelId: found.modelId,
  };
}

/** A pasted workflow is used only while ComfyUI is the active image backend. */
export function workflowForPersona(
  stage: Pick<PersonaStageData, "workflowSource" | "workflowJson">,
  activeBackend: string,
): string | null {
  if (activeBackend !== "comfyui") return null;
  if (stage.workflowSource !== "custom") return null;
  const json = stage.workflowJson.trim();
  return json === "" ? null : json;
}

/** Parsed persona workflow. The image screen applies it only for ComfyUI. */
export function personaImageWorkflow(
  stage: Pick<PersonaStageData, "workflowSource" | "workflowJson">,
): WorkflowChoice | null {
  const json = workflowForPersona(stage, "comfyui");
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return null;
    return {
      name: "Persona workflow",
      definition: parsed as Record<string, unknown>,
    };
  } catch {
    return null;
  }
}

/** A reply names one of the twelve moods, or it does not. */
export function replyMood(text: string): ExpressionName | null {
  for (const name of EXPRESSION_NAMES) {
    if (new RegExp(`\\b${name}\\b`, "i").test(text)) return name;
  }
  return null;
}

export function promptNeedsFold(prompt: string): boolean {
  return prompt.length > 180 || prompt.split("\n").length > 3;
}

export function promptControl(
  prompt: string,
  expanded: boolean,
): "Read more" | "Show less" | null {
  if (!promptNeedsFold(prompt)) return null;
  return expanded ? "Show less" : "Read more";
}

/** Read more and Show less stay on the same card. */
export function togglePrompt(expanded: boolean): {
  expanded: boolean;
  label: "Read more" | "Show less";
  navigates: false;
} {
  const next = !expanded;
  return {
    expanded: next,
    label: next ? "Show less" : "Read more",
    navigates: false,
  };
}

export interface StageCardView {
  id: string;
  photoUri: string | null;
  name: string;
  prompt: string;
  control: "Read more" | "Show less" | null;
  expanded: boolean;
  colorChip: { label: "Color"; color: string };
  voiceChip: { name: string } | null;
  placeholder: typeof PERSONA_COMPOSER_PLACEHOLDER;
}

export function stageCardView(input: {
  id: string;
  name: string;
  prompt: string;
  expanded: boolean;
  accentColor: string;
  voiceName: string;
  photoUri: string | null;
}): StageCardView {
  return {
    id: input.id,
    photoUri: input.photoUri,
    name: input.name,
    prompt: input.prompt,
    control: promptControl(input.prompt, input.expanded),
    expanded: input.expanded,
    colorChip: { label: "Color", color: input.accentColor },
    voiceChip: input.voiceName.trim() === "" ? null : { name: input.voiceName },
    placeholder: PERSONA_COMPOSER_PLACEHOLDER,
  };
}

export interface PersonaTranscriptRow {
  role: "user" | "assistant";
  text: string;
}

export function sendFromStage(input: {
  personaId: string;
  prompt: string;
  firstMessage: string;
  userText: string;
  photoUri: string | null;
  faceCrop: FaceCrop | null;
}): {
  personaId: string;
  canChat: true;
  systemPrompt: string;
  placeholder: typeof PERSONA_COMPOSER_PLACEHOLDER;
  headerFace: ChatBubbleFace | null;
  transcript: PersonaTranscriptRow[];
} {
  const first = input.firstMessage.trim();
  const user = input.userText.trim();
  const transcript: PersonaTranscriptRow[] = [];
  if (first) transcript.push({ role: "assistant", text: first });
  if (user) transcript.push({ role: "user", text: user });
  const headerFace = input.photoUri
    ? readHeaderFace(
        writeChatBubbleFace(
          input.photoUri,
          input.faceCrop ?? { centerX: 0.5, centerY: 0.5, radius: 0.5 },
        ),
      )
    : null;
  return {
    personaId: input.personaId,
    canChat: true,
    systemPrompt: input.prompt,
    placeholder: PERSONA_COMPOSER_PLACEHOLDER,
    headerFace,
    transcript,
  };
}

export interface ExpressionCell {
  name: ExpressionName | null;
  missing: boolean;
  pictureUri: string | null;
}

export function expressionGrid(sprites: Record<string, string>): {
  filled: number;
  total: number;
  label: string;
  names: readonly ExpressionName[];
  cells: ExpressionCell[];
} {
  const named: ExpressionCell[] = EXPRESSION_NAMES.map((name) => ({
    name,
    missing: !sprites[name],
    pictureUri: sprites[name] ?? null,
  }));
  const unlabeled: ExpressionCell[] = Array.from(
    { length: EXPRESSION_CELL_COUNT - EXPRESSION_NAMES.length },
    () => ({ name: null, missing: true, pictureUri: null }),
  );
  const filled = named.filter((cell) => !cell.missing).length;
  return {
    filled,
    total: EXPRESSION_CELL_COUNT,
    label: `${filled} of ${EXPRESSION_CELL_COUNT}`,
    names: EXPRESSION_NAMES,
    cells: [...named, ...unlabeled],
  };
}

export function expressionRowLabel(sprites: Record<string, string>): string {
  const grid = expressionGrid(sprites);
  return grid.filled === 0 ? "None yet" : grid.label;
}

export function importExpressionSprite(
  sprites: Record<string, string>,
  name: string,
  pictureUri: string,
): Record<string, string> {
  if (!isExpressionName(name))
    throw new Error("That mood is not one of the twelve named cells.");
  if (pictureUri.trim() === "")
    throw new Error("Import a picture for this mood.");
  return { ...sprites, [name]: pictureUri };
}

export function firstMissingExpression(
  sprites: Record<string, string>,
): ExpressionName | null {
  return EXPRESSION_NAMES.find((name) => !sprites[name]) ?? null;
}

export function expressionActions(): readonly {
  id: "import-sprites" | "new-outfit" | "scene" | "generate";
  label: string;
  badge: null;
}[] {
  return [
    { id: "import-sprites", label: "Import sprites", badge: null },
    { id: "new-outfit", label: "New outfit", badge: null },
    {
      id: "scene",
      label: "Picture behind this character's chats",
      badge: null,
    },
    { id: "generate", label: "Generate", badge: null },
  ];
}

export interface ExpressionPaintRequest {
  mood: ExpressionName | null;
  sourceUri: string;
  prompt: string;
  workflow: WorkflowChoice;
  overridden: boolean;
}

export interface ExpressionImageServer {
  ready: boolean;
  backend: ImageBackend;
  paint(
    request: ExpressionPaintRequest,
  ): string | null | Promise<string | null>;
}

export type ExpressionPick = ExpressionName | { unlabeled: number } | null;

const GRID_WORKFLOW: WorkflowChoice = { name: "Default", definition: {} };

function namedSprites(sprites: Record<string, string>): ExpressionName[] {
  return EXPRESSION_NAMES.filter((name) => !!sprites[name]?.trim());
}

/**
 * Fill missing named moods from the current picture.
 * Existing sprites stay unless replace is asked.
 * An unlabeled cell can receive a picture and does not gain a name.
 */
export async function generateMissingMoods(input: {
  pictureUri: string | null;
  sprites: Record<string, string>;
  replace: boolean;
  picked: ExpressionPick;
  personaWorkflow: WorkflowChoice | null;
  server: ExpressionImageServer | null;
}): Promise<{
  sprites: Record<string, string>;
  filled: ExpressionName[];
  kept: ExpressionName[];
  unlabeledPicture: string | null;
}> {
  const sprites = { ...input.sprites };
  const kept = namedSprites(sprites);
  const pictureUri = input.pictureUri?.trim() ?? "";
  if (!input.server?.ready || pictureUri === "")
    return { sprites, filled: [], kept, unlabeledPicture: null };
  const resolved = resolveWorkflow({
    backend: input.server.backend,
    personaWorkflow: input.personaWorkflow,
    selected: GRID_WORKFLOW,
  });
  const unlabeledCount = EXPRESSION_CELL_COUNT - EXPRESSION_NAMES.length;
  if (
    input.picked !== null &&
    typeof input.picked === "object" &&
    Number.isInteger(input.picked.unlabeled) &&
    input.picked.unlabeled >= 0 &&
    input.picked.unlabeled < unlabeledCount
  ) {
    const painted = await input.server.paint({
      mood: null,
      sourceUri: pictureUri,
      prompt: fillTemplate("face-only", {}),
      workflow: resolved.workflow,
      overridden: resolved.overridden,
    });
    const uri = painted?.trim() ?? "";
    return {
      sprites,
      filled: [],
      kept,
      unlabeledPicture: uri === "" ? null : uri,
    };
  }
  const names =
    typeof input.picked === "string" ? [input.picked] : [...EXPRESSION_NAMES];
  const filled: ExpressionName[] = [];
  const stillKept: ExpressionName[] = [];
  for (const name of names) {
    const previous = sprites[name]?.trim() ?? "";
    if (previous !== "" && !input.replace) {
      stillKept.push(name);
      continue;
    }
    const painted = await input.server.paint({
      mood: name,
      sourceUri: pictureUri,
      prompt: fillTemplate("face-only", { expression: name }),
      workflow: resolved.workflow,
      overridden: resolved.overridden,
    });
    const uri = painted?.trim() ?? "";
    if (uri === "") {
      if (previous !== "") stillKept.push(name);
      continue;
    }
    sprites[name] = uri;
    filled.push(name);
  }
  return {
    sprites,
    filled,
    kept: stillKept,
    unlabeledPicture: null,
  };
}

export function addOutfit(
  outfits: readonly PersonaOutfit[],
  pictureUri: string,
  name = "New outfit",
): PersonaOutfit[] {
  const base = outfits.length > 0 ? [...outfits] : [defaultOutfit()];
  return [
    ...base,
    {
      id: `outfit-${base.length + 1}`,
      name,
      pictureUri,
    },
  ];
}

export function personaMemoryScope(personaId: string): {
  scope: "persona";
  scopeId: string;
} {
  return { scope: "persona", scopeId: personaId };
}

export function keepOutOfSharedPool(profile: unknown): boolean {
  return readPersonaMemorySettings(profile).share !== true;
}

export function profileWithSharedPool(
  profile: Readonly<Record<string, unknown>> | undefined,
  share: boolean,
): Record<string, unknown> {
  const current = readPersonaMemorySettings(profile);
  return {
    ...(profile ?? {}),
    memory: { ...current, share },
  };
}
