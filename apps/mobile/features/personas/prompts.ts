import {
  DEFAULT_PERSONA_APPEARANCE,
  type PersonaAppearance,
} from "@locallab/personas-library";
import type { PersonaEditorDraft } from "./index";
import {
  emptyStage,
  opensOnStage,
  profileWithStage,
  readPersonaStage,
} from "./stage";

export const LIBRARY_TITLE = "Personas and System Prompts";

export const LIBRARY_INTRO =
  "Create and manage system prompts. Bind them to specific models or use them globally. Select one to make active.";

export const NEW_PROMPT_TITLE = "New Prompt or Persona";

export const DEFAULT_PROMPT_LABEL = "Default Prompt";

export const NO_PROMPT_SET = "No prompt set";

export const SAVED_PROMPTS_LABEL = "SAVED PROMPTS";

export const GENERATOR_ROW_LABEL = "Persona Generator";

export const ALL_MODELS_BADGE = "All models";

export const ONLY_THESE_MODELS_BADGE = "only these models";

export const BIND_MODELS_LABEL = "Bind to Specific Models";

export const BIND_MODELS_SUBTITLE =
  "Restrict this prompt to certain models. When unbound, it's available for all models.";

/** No file format was chosen, so the header does not offer a download. */
export const PROMPT_LIBRARY_DOWNLOAD = null;

export const PROMPT_ROW_ACTIONS = ["preview", "edit", "activate"] as const;

export type PromptRowAction = (typeof PROMPT_ROW_ACTIONS)[number];

const LIBRARY_KEY = "promptLibrary";

export const PROMPT_TEMPLATES = [
  {
    name: "Code Assistant",
    prompt:
      "Help with code. Prefer a small change, name the tradeoff, and show the code that should change.",
  },
  {
    name: "Creative Writer",
    prompt:
      "Help with creative writing. Offer specific prose and ask which direction to develop.",
  },
  {
    name: "Concise Expert",
    prompt:
      "Answer directly in a few sentences. Lead with the result, then the reason.",
  },
  {
    name: "Researcher",
    prompt:
      "Help investigate a question. Separate what is known from what is uncertain.",
  },
  {
    name: "Tutor",
    prompt: "Teach one step at a time. Check understanding before moving on.",
  },
  {
    name: "Technical Writer",
    prompt:
      "Help write clear technical explanations. Use short sections and concrete examples.",
  },
] as const;

export type PromptTemplateName = (typeof PROMPT_TEMPLATES)[number]["name"];

export const PROMPT_TEMPLATE_NAMES: readonly PromptTemplateName[] =
  PROMPT_TEMPLATES.map((template) => template.name);

export interface PromptLibrarySettings {
  active: boolean;
  bindEnabled: boolean;
  boundConnectionIds: string[];
}

export interface PromptRecord {
  id: string;
  name: string;
  prompt: string;
  isDefault: boolean;
  profile?: Readonly<Record<string, unknown>>;
  photoAttachmentId?: string | null;
}

export interface PromptFormFields {
  name: string;
  prompt: string;
  firstMessage: string;
}

export function readPromptLibrary(profile: unknown): PromptLibrarySettings {
  if (typeof profile !== "object" || profile === null)
    return { active: false, bindEnabled: false, boundConnectionIds: [] };
  const raw = (profile as Record<string, unknown>)[LIBRARY_KEY];
  if (typeof raw !== "object" || raw === null)
    return { active: false, bindEnabled: false, boundConnectionIds: [] };
  const row = raw as Record<string, unknown>;
  const boundConnectionIds = Array.isArray(row.boundConnectionIds)
    ? row.boundConnectionIds.filter(
        (id): id is string => typeof id === "string" && id.trim() !== "",
      )
    : [];
  return {
    active: row.active === true,
    bindEnabled: row.bindEnabled === true || boundConnectionIds.length > 0,
    boundConnectionIds,
  };
}

export function profileWithPromptLibrary(
  profile: Readonly<Record<string, unknown>> | undefined,
  patch: Partial<PromptLibrarySettings>,
): Record<string, unknown> {
  const current = readPromptLibrary(profile);
  const boundConnectionIds = [
    ...(patch.boundConnectionIds ?? current.boundConnectionIds),
  ];
  return {
    ...(profile ?? {}),
    [LIBRARY_KEY]: {
      active: patch.active ?? current.active,
      bindEnabled:
        patch.bindEnabled ??
        (current.bindEnabled || boundConnectionIds.length > 0),
      boundConnectionIds,
    },
  };
}

export function newPromptProfile(): Record<string, unknown> {
  return profileWithPromptLibrary(
    profileWithStage(undefined, { ...emptyStage(), personaMode: false }),
    { active: false, bindEnabled: false, boundConnectionIds: [] },
  );
}

export function blankPromptDraft(): PersonaEditorDraft {
  return {
    name: "",
    description: "",
    prompt: "",
    photoAttachmentId: null,
    appearance: { ...DEFAULT_PERSONA_APPEARANCE } satisfies PersonaAppearance,
    profile: newPromptProfile(),
  };
}

export function defaultPromptValue(prompt: string): string {
  return prompt.trim() === "" ? NO_PROMPT_SET : prompt;
}

export function modelBadge(
  boundConnectionIds: readonly string[],
): typeof ALL_MODELS_BADGE | typeof ONLY_THESE_MODELS_BADGE {
  return boundConnectionIds.length === 0
    ? ALL_MODELS_BADGE
    : ONLY_THESE_MODELS_BADGE;
}

/** Unbound prompts stay on every chat. A bound prompt is hidden from a different model. */
export function entryVisibleOnChat(
  boundConnectionIds: readonly string[],
  chatConnectionId: string | undefined,
): boolean {
  if (boundConnectionIds.length === 0) return true;
  if (!chatConnectionId) return true;
  return boundConnectionIds.includes(chatConnectionId);
}

export function showsPersonaStage(
  profile: unknown,
  photoAttachmentId: string | null,
): boolean {
  return (
    readPersonaStage(profile).personaMode && opensOnStage(photoAttachmentId)
  );
}

export function activePromptId(
  records: readonly Pick<PromptRecord, "id" | "isDefault" | "profile">[],
): string | null {
  return (
    records.find(
      (record) => !record.isDefault && readPromptLibrary(record.profile).active,
    )?.id ?? null
  );
}

export function activationPlan(
  records: readonly Pick<PromptRecord, "id" | "isDefault">[],
  id: string,
): { id: string; active: boolean }[] {
  return records
    .filter((record) => !record.isDefault)
    .map((record) => ({ id: record.id, active: record.id === id }));
}

/**
 * A chip fills blank name and prompt fields. Text the person already typed
 * stays, including when they tap the chip.
 */
export function applyPromptChip<T extends PromptFormFields>(
  fields: T,
  chipName: PromptTemplateName,
): T {
  const template = PROMPT_TEMPLATES.find((item) => item.name === chipName);
  if (!template) return fields;
  return {
    ...fields,
    name: fields.name.trim() === "" ? template.name : fields.name,
    prompt: fields.prompt.trim() === "" ? template.prompt : fields.prompt,
  };
}

export function applyPromptRowAction(
  action: PromptRowAction,
  entryId: string,
  activeId: string | null,
): {
  activeId: string | null;
  previewId: string | null;
  editId: string | null;
} {
  if (action === "preview")
    return { activeId, previewId: entryId, editId: null };
  if (action === "edit") return { activeId, previewId: null, editId: entryId };
  return { activeId: entryId, previewId: null, editId: null };
}

export interface NewSoloChat {
  personaId: string | null;
  personaOverride: string;
  systemPrompt: string;
}

function activePromptFitsChat(
  boundConnectionIds: readonly string[],
  chatConnectionId: string | undefined,
): boolean {
  if (boundConnectionIds.length === 0) return true;
  return (
    chatConnectionId !== undefined &&
    boundConnectionIds.includes(chatConnectionId)
  );
}

/** The active saved prompt is what a new solo chat uses. With none active, an empty default prompt adds no system prompt. */
export function newSoloChat(
  records: readonly PromptRecord[],
  chatConnectionId?: string,
): NewSoloChat {
  const active = records.find(
    (record) => !record.isDefault && readPromptLibrary(record.profile).active,
  );
  if (
    active &&
    activePromptFitsChat(
      readPromptLibrary(active.profile).boundConnectionIds,
      chatConnectionId,
    )
  ) {
    const personaOverride = active.prompt;
    return {
      personaId: active.id,
      personaOverride,
      systemPrompt: personaOverride,
    };
  }
  const fallback = records.find((record) => record.isDefault);
  const prompt =
    fallback && fallback.prompt.trim() !== "" ? fallback.prompt : "";
  return {
    personaId: null,
    personaOverride: prompt,
    systemPrompt: prompt,
  };
}

export async function selectActivePromptForNewChat(
  library: {
    list: () => Promise<readonly PromptRecord[]>;
    select: (conversationId: string, personaId: string) => Promise<unknown>;
  },
  conversationId: string,
  chatConnectionId?: string,
): Promise<NewSoloChat> {
  const records = await library.list();
  const chat = newSoloChat(records, chatConnectionId);
  if (chat.personaId) await library.select(conversationId, chat.personaId);
  return chat;
}

export function personaOverrideLabel(prompt: string): string | null {
  return prompt.trim() === "" ? null : prompt;
}
