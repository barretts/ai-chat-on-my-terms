export const INHERITANCE_ROWS = [
  { key: "model", label: "Model" },
  { key: "persona", label: "Persona" },
  { key: "reasoning", label: "Reasoning Mode" },
  { key: "temperature", label: "Temperature" },
  { key: "max_output_tokens", label: "Max Tokens" },
  { key: "top_p", label: "Top P" },
  { key: "top_k", label: "Top K" },
  { key: "min_p", label: "Min P" },
  { key: "repeat_penalty", label: "Repeat Penalty" },
  { key: "contextWindow", label: "Context Length" },
  { key: "tool_calling", label: "Tool Calling" },
] as const;

export type InheritanceKey = (typeof INHERITANCE_ROWS)[number]["key"];

export type InheritanceSource = "global" | "model" | "persona" | "chat";

export interface InheritanceSources {
  global: Readonly<Record<string, unknown>>;
  model?: Readonly<Record<string, unknown>> | undefined;
  persona?: Readonly<Record<string, unknown>> | undefined;
  personaActive?: boolean | undefined;
}

export interface InheritanceDraft {
  toggles: Partial<Record<InheritanceKey, boolean>>;
  values: Partial<Record<InheritanceKey, unknown>>;
  personaMode: "saved" | "custom";
  selectedPersonaId?: string | undefined;
  customPersona?: string | undefined;
}

export interface PersonaCircle {
  id: string;
  name: string;
  initial: string;
  promptPreview: string;
}

export function blankInheritanceDraft(): InheritanceDraft {
  return { toggles: {}, values: {}, personaMode: "saved" };
}

export function draftFromSaved(
  saved: Readonly<Record<string, unknown>>,
): InheritanceDraft {
  const toggles: Partial<Record<InheritanceKey, boolean>> = {};
  const values: Partial<Record<InheritanceKey, unknown>> = {};
  for (const row of INHERITANCE_ROWS) {
    if (Object.prototype.hasOwnProperty.call(saved, row.key)) {
      toggles[row.key] = true;
      values[row.key] = saved[row.key];
    }
  }
  const custom =
    typeof saved.customPersona === "string" ? saved.customPersona : undefined;
  return {
    toggles,
    values,
    personaMode: custom !== undefined ? "custom" : "saved",
    ...(typeof saved.persona === "string"
      ? { selectedPersonaId: saved.persona }
      : {}),
    ...(custom !== undefined ? { customPersona: custom } : {}),
  };
}

export function inheritedValue(
  sources: InheritanceSources,
  key: string,
): { value: unknown; source: Exclude<InheritanceSource, "chat"> } {
  if (
    sources.personaActive &&
    sources.persona &&
    Object.prototype.hasOwnProperty.call(sources.persona, key) &&
    sources.persona[key] !== undefined
  ) {
    return { value: sources.persona[key], source: "persona" };
  }
  if (
    sources.model &&
    Object.prototype.hasOwnProperty.call(sources.model, key) &&
    sources.model[key] !== undefined
  ) {
    return { value: sources.model[key], source: "model" };
  }
  return { value: sources.global[key], source: "global" };
}

export function inheritanceRows(
  sources: InheritanceSources,
  draft: InheritanceDraft,
): {
  key: InheritanceKey;
  label: string;
  on: boolean;
  shown: unknown;
  source: InheritanceSource;
}[] {
  return INHERITANCE_ROWS.map((row) => {
    if (draft.toggles[row.key]) {
      const shown =
        row.key === "persona" && draft.personaMode === "custom"
          ? draft.customPersona
          : draft.values[row.key];
      return { ...row, on: true, shown, source: "chat" as const };
    }
    const inherited = inheritedValue(sources, row.key);
    return {
      ...row,
      on: false,
      shown: inherited.value,
      source: inherited.source,
    };
  });
}

export function setInheritanceToggle(
  draft: InheritanceDraft,
  key: InheritanceKey,
  on: boolean,
  value?: unknown,
): InheritanceDraft {
  return {
    ...draft,
    toggles: { ...draft.toggles, [key]: on },
    values:
      value === undefined ? draft.values : { ...draft.values, [key]: value },
  };
}

export function resetAllInheritance(draft: InheritanceDraft): InheritanceDraft {
  return {
    ...draft,
    toggles: {},
    values: {},
    personaMode: "saved",
  };
}

export function cancelInheritanceDraft(
  saved: InheritanceDraft,
): InheritanceDraft {
  return {
    toggles: { ...saved.toggles },
    values: { ...saved.values },
    personaMode: saved.personaMode,
    ...(saved.selectedPersonaId
      ? { selectedPersonaId: saved.selectedPersonaId }
      : {}),
    ...(saved.customPersona !== undefined
      ? { customPersona: saved.customPersona }
      : {}),
  };
}

export function saveInheritance(
  saved: Readonly<Record<string, unknown>>,
  draft: InheritanceDraft,
): { chat: Record<string, unknown>; changed: boolean } {
  const next: Record<string, unknown> = { ...saved };
  for (const row of INHERITANCE_ROWS) delete next[row.key];
  delete next.customPersona;
  for (const row of INHERITANCE_ROWS) {
    if (!draft.toggles[row.key]) continue;
    if (row.key === "persona") {
      if (draft.personaMode === "custom") {
        next.customPersona = draft.customPersona ?? "";
      } else if (draft.selectedPersonaId) {
        next.persona = draft.selectedPersonaId;
      }
      continue;
    }
    if (draft.values[row.key] !== undefined)
      next[row.key] = draft.values[row.key];
  }
  const changed = JSON.stringify(next) !== JSON.stringify(saved);
  if (!changed) return { chat: { ...saved }, changed: false };
  return { chat: next, changed: true };
}

export function personaCircles(
  records: readonly { id: string; name: string; prompt: string }[],
): PersonaCircle[] {
  return records.map((record) => ({
    id: record.id,
    name: record.name,
    initial: record.name.trim().charAt(0).toUpperCase() || "?",
    promptPreview: record.prompt.slice(0, 80),
  }));
}

/** Selecting a circle for this chat leaves the library's active id alone. */
export function selectPersonaForChat<T>(
  draft: InheritanceDraft,
  personaId: string,
  library: readonly T[],
  libraryActiveId: string | null,
): {
  draft: InheritanceDraft;
  library: readonly T[];
  libraryActiveId: string | null;
} {
  return {
    draft: {
      ...draft,
      toggles: { ...draft.toggles, persona: true },
      values: { ...draft.values, persona: personaId },
      personaMode: "saved",
      selectedPersonaId: personaId,
    },
    library,
    libraryActiveId,
  };
}

export function customPersonaForChat(
  draft: InheritanceDraft,
  text: string,
): InheritanceDraft {
  return {
    ...draft,
    toggles: { ...draft.toggles, persona: true },
    personaMode: "custom",
    customPersona: text,
    values: { ...draft.values, persona: text },
  };
}

/** Explicit library save is a separate step and does not become the active prompt. */
export function saveCustomPersonaToLibrary(text: string): {
  prompt: string;
  active: false;
} {
  return { prompt: text, active: false };
}
