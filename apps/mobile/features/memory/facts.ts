import {
  MEMORY_LIMITS,
  type SavedMemory,
} from "@locallab/personas/memory-extraction";

/** No illustration sentence and no other fact is saved until someone stores one. */
export function defaultRememberedFacts(): SavedMemory[] {
  return [];
}

export function openRememberedFact<
  T extends { deletedAt: string | null; entry: { id: string } },
>(facts: readonly T[], id: string): T {
  const fact = facts.find(
    (item) => item.entry.id === id && item.deletedAt == null,
  );
  if (!fact) throw new Error("That memory is no longer on this device.");
  return fact;
}

/** Facts still offered to a later chat. A deleted fact is not among them. */
export function factsOfferedNext<T extends { deletedAt: string | null }>(
  facts: readonly T[],
): T[] {
  return facts.filter((fact) => fact.deletedAt == null);
}

export function factTextForEdit(text: string): string {
  const content = text.trim();
  if (content.length < 1 || content.length > MEMORY_LIMITS.contentCharacters) {
    throw new Error(
      `Memory must contain 1-${MEMORY_LIMITS.contentCharacters} characters`,
    );
  }
  return content;
}
