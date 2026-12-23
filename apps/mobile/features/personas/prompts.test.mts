import { describe, expect, it } from "vitest";
import { DEFAULT_PERSONA_APPEARANCE } from "@locallab/personas-library";
import {
  CRAFTING_STATUS,
  GENERATOR_COPY,
  GENERATOR_PLACEHOLDER,
  cancelledGenerator,
  editGeneratedDescription,
  generationRequest,
  inactiveGeneratedDraft,
  surpriseDescription,
} from "../persona-generator";
import {
  applyEditorFields,
  editorFieldsFromDraft,
  readPersonaStage,
} from "./stage";
import {
  ALL_MODELS_BADGE,
  BIND_MODELS_SUBTITLE,
  DEFAULT_PROMPT_LABEL,
  LIBRARY_INTRO,
  LIBRARY_TITLE,
  NEW_PROMPT_TITLE,
  NO_PROMPT_SET,
  ONLY_THESE_MODELS_BADGE,
  PROMPT_LIBRARY_DOWNLOAD,
  PROMPT_ROW_ACTIONS,
  PROMPT_TEMPLATE_NAMES,
  PROMPT_TEMPLATES,
  activationPlan,
  activePromptId,
  applyPromptChip,
  applyPromptRowAction,
  blankPromptDraft,
  defaultPromptValue,
  entryVisibleOnChat,
  modelBadge,
  newPromptProfile,
  newSoloChat,
  personaOverrideLabel,
  profileWithPromptLibrary,
  readPromptLibrary,
  selectActivePromptForNewChat,
  showsPersonaStage,
  type PromptRecord,
} from "./prompts";

const FIXTURE = "Fixture prompt the person saved for this chat.";
const MODEL_A = "0195c000-0000-7000-8000-0000000000a1";
const MODEL_B = "0195c000-0000-7000-8000-0000000000b2";
const SAVED = "0195c000-0000-7000-8000-0000000000c3";
const OTHER = "0195c000-0000-7000-8000-0000000000c4";
const DEFAULT_ID = "0195c000-0000-7000-8000-000000000001";
const PHOTO = "0195c000-0000-7000-8000-0000000000d5";

function entry(overrides: Partial<PromptRecord> = {}): PromptRecord {
  return {
    id: SAVED,
    name: "Notes",
    prompt: FIXTURE,
    isDefault: false,
    photoAttachmentId: null,
    profile: newPromptProfile(),
    ...overrides,
  };
}

function library(
  activeId: string | null,
  bound: string[] = [],
): PromptRecord[] {
  return [
    entry({
      id: DEFAULT_ID,
      name: "Default",
      prompt: "",
      isDefault: true,
      profile: {},
    }),
    entry({
      profile: profileWithPromptLibrary(newPromptProfile(), {
        active: activeId === SAVED,
        bindEnabled: bound.length > 0,
        boundConnectionIds: bound,
      }),
    }),
    entry({
      id: OTHER,
      name: "Other",
      prompt: "Second saved prompt.",
      profile: profileWithPromptLibrary(newPromptProfile(), {
        active: activeId === OTHER,
      }),
    }),
  ];
}

describe("prompt library", () => {
  it("is one list with a default of no prompt and an All models badge", () => {
    expect(LIBRARY_TITLE).toBe("Personas and System Prompts");
    expect(LIBRARY_INTRO).toMatch(/Select one to make active/);
    expect(DEFAULT_PROMPT_LABEL).toBe("Default Prompt");
    expect(defaultPromptValue("")).toBe(NO_PROMPT_SET);
    expect(defaultPromptValue(FIXTURE)).toBe(FIXTURE);
    expect(PROMPT_LIBRARY_DOWNLOAD).toBeNull();
    expect(modelBadge([])).toBe(ALL_MODELS_BADGE);
    expect(entryVisibleOnChat([], MODEL_B)).toBe(true);
    expect(BIND_MODELS_SUBTITLE).toMatch(/available for all models/);
    const blank = editorFieldsFromDraft(blankPromptDraft());
    expect(blank.name).toBe("");
    expect(blank.prompt).toBe("");
    expect(blank.firstMessage).toBe("");
    expect(blank.personaMode).toBe(false);
    expect(readPromptLibrary(blankPromptDraft().profile)).toEqual({
      active: false,
      bindEnabled: false,
      boundConnectionIds: [],
    });
    expect(newSoloChat(library(null)).systemPrompt).toBe("");
    expect(newSoloChat(library(null)).personaOverride).toBe("");
  });

  it("saves a faceless prompt, marks it active, and shows that text on a new chat", async () => {
    const records = library(SAVED);
    expect(activePromptId(records)).toBe(SAVED);
    expect(
      PROMPT_TEMPLATES.some((template) => template.prompt === FIXTURE),
    ).toBe(false);
    const chat = newSoloChat(records, MODEL_A);
    expect(chat.personaId).toBe(SAVED);
    expect(chat.personaOverride).toBe(FIXTURE);
    expect(chat.systemPrompt).toBe(FIXTURE);
    expect(personaOverrideLabel(chat.personaOverride)).toBe(FIXTURE);
    expect(chat.personaOverride).not.toBe(PROMPT_TEMPLATES[0]?.prompt);

    const calls: string[] = [];
    const started = await selectActivePromptForNewChat(
      {
        async list() {
          return records;
        },
        async select(conversationId, personaId) {
          calls.push(`${conversationId}:${personaId}`);
        },
      },
      "chat-1",
      MODEL_A,
    );
    expect(started.personaOverride).toBe(FIXTURE);
    expect(calls).toEqual([`chat-1:${SAVED}`]);
  });

  it("hides a prompt bound to one model from a chat on another model", async () => {
    const records = library(SAVED, [MODEL_A]);
    expect(modelBadge([MODEL_A])).toBe(ONLY_THESE_MODELS_BADGE);
    expect(entryVisibleOnChat([MODEL_A], MODEL_A)).toBe(true);
    expect(entryVisibleOnChat([MODEL_A], MODEL_B)).toBe(false);
    expect(newSoloChat(records, MODEL_B)).toEqual({
      personaId: null,
      personaOverride: "",
      systemPrompt: "",
    });
    expect(newSoloChat(records).systemPrompt).toBe("");
    const calls: string[] = [];
    const hidden = await selectActivePromptForNewChat(
      {
        async list() {
          return records;
        },
        async select(conversationId, personaId) {
          calls.push(`${conversationId}:${personaId}`);
        },
      },
      "chat-2",
      MODEL_B,
    );
    expect(hidden.personaOverride).toBe("");
    expect(calls).toEqual([]);
    expect(newSoloChat(records, MODEL_A).personaOverride).toBe(FIXTURE);
  });

  it("turns persona mode on later without a second copy", () => {
    const original = entry();
    expect(showsPersonaStage(original.profile, null)).toBe(false);
    const draft = {
      name: original.name,
      description: "",
      prompt: original.prompt,
      photoAttachmentId: null,
      appearance: { ...DEFAULT_PERSONA_APPEARANCE },
      profile: original.profile,
    };
    const saved = applyEditorFields(draft, {
      ...editorFieldsFromDraft(draft),
      personaMode: true,
      photoAttachmentId: PHOTO,
    });
    const list = [original, entry({ id: OTHER })].map((record) =>
      record.id === original.id
        ? {
            ...record,
            photoAttachmentId: saved.photoAttachmentId,
            profile: saved.profile,
          }
        : record,
    );
    expect(list).toHaveLength(2);
    expect(list.filter((record) => record.id === original.id)).toHaveLength(1);
    expect(saved.prompt).toBe(FIXTURE);
    expect(readPersonaStage(saved.profile).personaMode).toBe(true);
    expect(showsPersonaStage(saved.profile, saved.photoAttachmentId)).toBe(
      true,
    );
    expect(showsPersonaStage(undefined, PHOTO)).toBe(true);
  });
});

describe("prompt templates", () => {
  it("fills an empty form from a chip and leaves typed text alone", () => {
    expect(PROMPT_TEMPLATE_NAMES).toEqual([
      "Code Assistant",
      "Creative Writer",
      "Concise Expert",
      "Researcher",
      "Tutor",
      "Technical Writer",
    ]);
    expect(NEW_PROMPT_TITLE).toBe("New Prompt or Persona");
    const empty = { name: "", prompt: "", firstMessage: "" };
    const filled = applyPromptChip(empty, "Code Assistant");
    expect(filled.name).toBe("Code Assistant");
    expect(filled.prompt).toBe(PROMPT_TEMPLATES[0]?.prompt);
    expect(filled.firstMessage).toBe("");
    expect(filled).not.toEqual(empty);

    const typed = {
      name: "Mine",
      prompt: "Keep this exact sentence.",
      firstMessage: "Hello there",
    };
    expect(applyPromptChip(typed, "Tutor")).toEqual(typed);
    expect(applyPromptChip(typed, "Researcher").prompt).toBe(
      "Keep this exact sentence.",
    );

    const nameOnly = {
      name: "",
      prompt: "Keep this exact sentence.",
      firstMessage: "",
    };
    const named = applyPromptChip(nameOnly, "Tutor");
    expect(named.prompt).toBe("Keep this exact sentence.");
    expect(named.name).toBe("Tutor");
  });
});

describe("prompt row actions", () => {
  it("previews and edits without activating, and the radio is the only activator", () => {
    expect(PROMPT_ROW_ACTIONS).toEqual(["preview", "edit", "activate"]);
    expect(PROMPT_ROW_ACTIONS).not.toContain("duplicate");
    expect(PROMPT_ROW_ACTIONS).not.toContain("export");
    expect(PROMPT_ROW_ACTIONS).not.toContain("overflow");

    const preview = applyPromptRowAction("preview", SAVED, null);
    expect(preview).toEqual({ activeId: null, previewId: SAVED, editId: null });
    const edit = applyPromptRowAction("edit", SAVED, null);
    expect(edit).toEqual({ activeId: null, previewId: null, editId: SAVED });
    const activated = applyPromptRowAction("activate", SAVED, null);
    expect(activated).toEqual({
      activeId: SAVED,
      previewId: null,
      editId: null,
    });
    expect(applyPromptRowAction("activate", OTHER, SAVED).activeId).toBe(OTHER);
    expect(
      activationPlan(library(null), SAVED).filter((row) => row.active),
    ).toEqual([{ id: SAVED, active: true }]);
    expect(activationPlan(library(null), SAVED).map((row) => row.id)).toEqual([
      SAVED,
      OTHER,
    ]);
  });
});

describe("persona generator draft", () => {
  it("cancels without a row and opens a finished draft inactive", () => {
    const rows = [SAVED];
    expect(cancelledGenerator(rows)).toEqual({ created: false, rowIds: rows });
    const draft = inactiveGeneratedDraft({ activeId: null, prompt: FIXTURE });
    expect(draft).toEqual({
      saved: false,
      activeId: null,
      editorPrompt: FIXTURE,
    });
    const idea = surpriseDescription();
    expect(idea).not.toBe(GENERATOR_PLACEHOLDER);
    expect(editGeneratedDescription(idea, "A map librarian")).toBe(
      "A map librarian",
    );
    expect(generationRequest(idea, true)).toEqual({ idea, thinking: true });
    expect(CRAFTING_STATUS).toBe("Crafting persona…");
    expect(GENERATOR_COPY).toMatch(/matching avatar/);
    expect(GENERATOR_PLACEHOLDER).toMatch(/witty pirate captain/);
    expect(blankPromptDraft().appearance).toEqual(DEFAULT_PERSONA_APPEARANCE);
  });
});
