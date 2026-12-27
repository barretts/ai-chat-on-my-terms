import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";

export type ComposerMode = "shine" | "compact";

export interface ComposerAttachment {
  id: string;
  name: string;
  uri: string;
  mediaType?: string;
  sizeBytes?: number;
}

export interface ComposerPreferences {
  mode: ComposerMode;
  starterSuggestions: boolean;
  returnSends: boolean;
}

export const DEFAULT_COMPOSER_PREFERENCES: ComposerPreferences = {
  mode: "shine",
  starterSuggestions: true,
  returnSends: true,
};

export interface ComposerPreferenceStore {
  load(): Promise<Partial<ComposerPreferences> | null>;
  save(value: ComposerPreferences): Promise<void>;
}

/** Durable app SQLite adapter; callers can share the same database as chat history. */
export class SQLiteComposerPreferenceStore implements ComposerPreferenceStore {
  constructor(private readonly db: SQLiteDatabasePort) {}

  async load(): Promise<Partial<ComposerPreferences> | null> {
    const row = await this.db.getFirstAsync<{
      mode: ComposerMode;
      starter_suggestions: number;
      return_sends: number;
    }>(
      "SELECT mode, starter_suggestions, return_sends FROM composer_preferences WHERE singleton = 1",
    );
    return row
      ? {
          mode: row.mode,
          starterSuggestions: row.starter_suggestions === 1,
          returnSends: row.return_sends === 1,
        }
      : null;
  }

  async save(value: ComposerPreferences): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO composer_preferences (singleton, mode, starter_suggestions, return_sends)
       VALUES (1, ?, ?, ?)
       ON CONFLICT(singleton) DO UPDATE SET mode=excluded.mode,
       starter_suggestions=excluded.starter_suggestions, return_sends=excluded.return_sends`,
      value.mode,
      value.starterSuggestions ? 1 : 0,
      value.returnSends ? 1 : 0,
    );
  }
}

export interface ComposerSendPayload {
  text: string;
  attachments: readonly ComposerAttachment[];
  searchEnabled: boolean;
  toolIds: readonly string[];
}

export type ComposerSendIntent = (
  payload: ComposerSendPayload,
) => Promise<unknown>;

export function resolveComposerPreferences(
  stored: Partial<ComposerPreferences> | null | undefined,
): ComposerPreferences {
  return {
    mode: stored?.mode === "compact" ? "compact" : "shine",
    starterSuggestions:
      typeof stored?.starterSuggestions === "boolean"
        ? stored.starterSuggestions
        : DEFAULT_COMPOSER_PREFERENCES.starterSuggestions,
    returnSends:
      typeof stored?.returnSends === "boolean"
        ? stored.returnSends
        : DEFAULT_COMPOSER_PREFERENCES.returnSends,
  };
}

export function normalizeComposerDraft(draft: string): string {
  return draft.trim();
}

export function makeComposerPayload(
  text: string,
  attachments: readonly ComposerAttachment[],
  searchEnabled: boolean,
  toolIds: readonly string[],
): ComposerSendPayload | null {
  const normalized = normalizeComposerDraft(text);
  if (!normalized && attachments.length === 0) return null;
  return { text: normalized, attachments, searchEnabled, toolIds };
}

/** A resolved send can still report that persistence did not accept the turn. */
export function sendWasAccepted(result: unknown): boolean {
  return result !== false;
}

export type ReturnKeyAction = { type: "send" } | { type: "insert-newline" };

export function returnKeyAction(returnSends: boolean): ReturnKeyAction {
  return returnSends ? { type: "send" } : { type: "insert-newline" };
}

/**
 * Result of one composer dictation run. `final` carries what was recognized;
 * `canceled` means the user discarded it; `error` is the honest failure to
 * show near the control.
 */
export type DictationOutcome =
  | {
      status: "final";
      text: string;
      locale: string | null;
      onDevice: boolean | null;
    }
  | { status: "canceled" }
  | { status: "error"; code: string; message: string };

/** Appends finalized dictation to the existing draft with one space. */
export function mergeDictationText(draft: string, text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return draft;
  return draft ? `${draft} ${trimmed}` : trimmed;
}
