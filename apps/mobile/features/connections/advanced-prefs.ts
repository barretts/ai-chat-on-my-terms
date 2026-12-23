import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";

/** The Settings choices that used to reset every time the screen closed. */
export interface AdvancedPrefs {
  /** The Advanced section is shown. */
  advanced: boolean;
  showRuntimeInfo: boolean;
  /** Only takes effect while an embedding model is chosen. */
  semanticSearch: boolean;
}

export const DEFAULT_ADVANCED_PREFS: AdvancedPrefs = {
  advanced: false,
  showRuntimeInfo: false,
  semanticSearch: false,
};

const PREFS_SQL = `
CREATE TABLE IF NOT EXISTS connections_advanced_prefs (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  value_json TEXT NOT NULL CHECK (json_valid(value_json))
);
`;

type PrefsDb = Pick<
  SQLiteDatabasePort,
  "execAsync" | "runAsync" | "getFirstAsync"
>;

/** Reads a stored value, keeping only real booleans and defaulting the rest. */
export function parseAdvancedPrefs(json: string | null): AdvancedPrefs {
  let parsed: unknown;
  try {
    parsed = json === null ? null : JSON.parse(json);
  } catch {
    parsed = null;
  }
  const record =
    parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  const flag = (key: keyof AdvancedPrefs) =>
    typeof record[key] === "boolean"
      ? (record[key] as boolean)
      : DEFAULT_ADVANCED_PREFS[key];
  return {
    advanced: flag("advanced"),
    showRuntimeInfo: flag("showRuntimeInfo"),
    semanticSearch: flag("semanticSearch"),
  };
}

export async function loadAdvancedPrefs(db: PrefsDb): Promise<AdvancedPrefs> {
  await db.execAsync(PREFS_SQL);
  const row = await db.getFirstAsync<{ value_json: string }>(
    "SELECT value_json FROM connections_advanced_prefs WHERE singleton = 1",
  );
  return parseAdvancedPrefs(row?.value_json ?? null);
}

export async function saveAdvancedPrefs(
  db: PrefsDb,
  prefs: AdvancedPrefs,
): Promise<void> {
  await db.execAsync(PREFS_SQL);
  await db.runAsync(
    `INSERT INTO connections_advanced_prefs (singleton, value_json) VALUES (1, ?)
     ON CONFLICT(singleton) DO UPDATE SET value_json = excluded.value_json`,
    JSON.stringify({
      advanced: prefs.advanced,
      showRuntimeInfo: prefs.showRuntimeInfo,
      semanticSearch: prefs.semanticSearch,
    }),
  );
}
