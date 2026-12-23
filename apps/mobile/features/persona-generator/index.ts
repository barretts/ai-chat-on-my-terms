import type { PersonaAppearance } from "@locallab/personas-library";
import {
  bundledAppearance,
  type GeneratedPersona,
  type PersonaGenerationResult,
} from "@locallab/personas-generator";

/**
 * Review-before-save is mandatory: a generated profile is only ever handed
 * back as editor fields. Saving still goes through the Persona library, and
 * memory sharing stays off because no generated key touches the profile map.
 */
export interface PersonaGenerationDraft {
  name: string;
  description: string;
  prompt: string;
  appearance: PersonaAppearance;
}

export type PersonaGenerateHandler = (
  idea: string,
  signal: AbortSignal,
  options?: { thinking?: boolean },
) => Promise<PersonaGenerationResult>;

export const GENERATOR_COPY =
  "Describe who you want to chat with. Your loaded AI writes the prompt and picks a matching avatar.";

export const GENERATOR_PLACEHOLDER =
  "e.g. a witty pirate captain who teaches history";

export const CRAFTING_STATUS = "Crafting persona…";

export const SURPRISE_DESCRIPTIONS = [
  "A patient tutor who explains one step at a time",
  "A concise editor who tightens unclear writing",
  "A careful researcher who separates known facts from open questions",
] as const;

export function surpriseDescription(index = 0): string {
  const choice =
    SURPRISE_DESCRIPTIONS[index % SURPRISE_DESCRIPTIONS.length] ??
    SURPRISE_DESCRIPTIONS[0];
  return choice;
}

/** Surprise me fills the field. The person can still change it afterward. */
export function editGeneratedDescription(
  _current: string,
  next: string,
): string {
  return next;
}

export function generationRequest(
  idea: string,
  thinking: boolean,
): { idea: string; thinking: boolean } {
  return { idea, thinking };
}

export function cancelledGenerator(rowIds: readonly string[]): {
  created: false;
  rowIds: readonly string[];
} {
  return { created: false, rowIds };
}

/** A finished draft opens in the editor and does not become the active prompt. */
export function inactiveGeneratedDraft(input: {
  activeId: string | null;
  prompt: string;
}): { saved: false; activeId: string | null; editorPrompt: string } {
  return {
    saved: false,
    activeId: input.activeId,
    editorPrompt: input.prompt,
  };
}

export function generationDraft(
  persona: GeneratedPersona,
): PersonaGenerationDraft {
  return {
    name: persona.name,
    description: persona.description,
    prompt: persona.prompt,
    appearance: bundledAppearance(persona.name),
  };
}
