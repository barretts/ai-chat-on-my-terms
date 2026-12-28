import type { SQLiteDatabasePort } from "@locallab/storage/sqlite-core";

/** The two switches the phone sends the next time it can reach the watch. */
export interface WatchSettings {
  showPersonas: boolean;
  assistantBubbles: boolean;
}

export interface WatchReach {
  personaRow: boolean;
  replyWidth: "bubble" | "full";
  applies: "next-reach";
}

export function defaultWatchSettings(): WatchSettings {
  return { showPersonas: true, assistantBubbles: true };
}

/** Off personas removes the row. Off bubbles uses the watch width. */
export function watchReach(settings: WatchSettings): WatchReach {
  return {
    personaRow: settings.showPersonas,
    replyWidth: settings.assistantBubbles ? "bubble" : "full",
    applies: "next-reach",
  };
}

async function ensure(db: SQLiteDatabasePort): Promise<void> {}

export async function loadWatchSettings(
  db: SQLiteDatabasePort,
): Promise<WatchSettings> {
  await ensure(db);
  const row = await db.getFirstAsync<{
    show_personas: number;
    assistant_bubbles: number;
  }>(
    "SELECT show_personas, assistant_bubbles FROM watch_settings WHERE singleton = 1",
  );
  if (!row) return defaultWatchSettings();
  return {
    showPersonas: row.show_personas === 1,
    assistantBubbles: row.assistant_bubbles === 1,
  };
}

export async function saveWatchSettings(
  db: SQLiteDatabasePort,
  settings: WatchSettings,
): Promise<WatchSettings> {
  await ensure(db);
  await db.runAsync(
    `INSERT INTO watch_settings (singleton, show_personas, assistant_bubbles)
     VALUES (1, ?, ?)
     ON CONFLICT(singleton) DO UPDATE SET
       show_personas = excluded.show_personas,
       assistant_bubbles = excluded.assistant_bubbles`,
    settings.showPersonas ? 1 : 0,
    settings.assistantBubbles ? 1 : 0,
  );
  return loadWatchSettings(db);
}
