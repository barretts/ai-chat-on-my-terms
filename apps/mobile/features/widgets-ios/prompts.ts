import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import type { WidgetSnapshotPublisher } from "./snapshot-publisher";

/** Home-screen widgets share one shape: a prompt, and the latest answer. */
export type WidgetKind = "background" | "news";

export interface WidgetPrompt {
  kind: WidgetKind;
  prompt: string;
  result: string | null;
  refreshedAt: string | null;
}

export interface WidgetSlots {
  background: WidgetPrompt;
  news: WidgetPrompt;
}

export interface WidgetPageCopy {
  intro: string;
  backgroundHelp: string;
  newsTitle: string;
  newsHelp: string;
  latestLabel: string;
}

const RESULT_MAX = 2000;

const WIDGET_SQL = `
CREATE TABLE IF NOT EXISTS widget_prompts (
  kind TEXT PRIMARY KEY CHECK (kind IN ('background', 'news')),
  prompt TEXT NOT NULL DEFAULT '',
  result TEXT,
  refreshed_at TEXT
);
`;

function emptySlot(kind: WidgetKind): WidgetPrompt {
  return { kind, prompt: "", result: null, refreshedAt: null };
}

/** No background scheduler is wired. A device timer is not claimed here. */
export function widgetBackgroundAvailable(): boolean {
  return false;
}

export function widgetPageCopy(backgroundAvailable: boolean): WidgetPageCopy {
  return {
    intro: backgroundAvailable
      ? "Configure home-screen widgets."
      : "Configure home-screen widgets. The widget updates when the app is opened.",
    backgroundHelp: backgroundAvailable
      ? "Runs every few hours in the background. The result shows on the main widget."
      : "The result shows on the main widget.",
    newsTitle: "News briefing",
    newsHelp: "A topic prompt and the latest answer.",
    latestLabel: "Latest on widget",
  };
}

/** The answer the widget may show. The prompt itself is never that answer. */
export function widgetResultText(
  result: string,
  prompt: string,
): string | null {
  const answer = result.trim();
  if (!answer || answer === prompt.trim()) return null;
  const chars = Array.from(answer);
  return chars.length <= RESULT_MAX
    ? answer
    : chars.slice(0, RESULT_MAX).join("");
}

export function latestWidgetValue(
  slot: WidgetPrompt,
): "never" | "No content yet." | string {
  const shown = slot.result ? widgetResultText(slot.result, slot.prompt) : null;
  if (shown) return shown;
  if (slot.prompt.trim() || slot.refreshedAt) return "No content yet.";
  return "never";
}

async function ensure(db: SQLiteDatabasePort): Promise<void> {
  await db.execAsync(WIDGET_SQL);
}

function slotFrom(kind: WidgetKind, row: WidgetRow | null): WidgetPrompt {
  if (!row) return emptySlot(kind);
  const result = row.result ? widgetResultText(row.result, row.prompt) : null;
  return {
    kind,
    prompt: row.prompt,
    result,
    refreshedAt: row.refreshed_at,
  };
}

type WidgetRow = {
  kind: string;
  prompt: string;
  result: string | null;
  refreshed_at: string | null;
};

export async function loadWidgetPrompts(
  db: SQLiteDatabasePort,
): Promise<WidgetSlots> {
  await ensure(db);
  const rows = await db.getAllAsync<WidgetRow>(
    "SELECT kind, prompt, result, refreshed_at FROM widget_prompts",
  );
  const background = rows.find((row) => row.kind === "background") ?? null;
  const news = rows.find((row) => row.kind === "news") ?? null;
  return {
    background: slotFrom("background", background),
    news: slotFrom("news", news),
  };
}

export async function saveWidgetPrompt(
  db: SQLiteDatabasePort,
  kind: WidgetKind,
  prompt: string,
): Promise<WidgetPrompt> {
  const slots = await loadWidgetPrompts(db);
  const current = slots[kind];
  const nextPrompt = prompt;
  const keepResult = nextPrompt.trim() === current.prompt.trim();
  await db.runAsync(
    `INSERT INTO widget_prompts (kind, prompt, result, refreshed_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(kind) DO UPDATE SET
       prompt = excluded.prompt,
       result = excluded.result,
       refreshed_at = excluded.refreshed_at`,
    kind,
    nextPrompt,
    keepResult ? current.result : null,
    keepResult ? current.refreshedAt : null,
  );
  return (await loadWidgetPrompts(db))[kind];
}

/** Records that Refresh was tapped. It does not invent an answer or a timer. */
export async function noteWidgetRefresh(
  db: SQLiteDatabasePort,
  kind: WidgetKind,
  now = new Date().toISOString(),
): Promise<WidgetPrompt> {
  const slots = await loadWidgetPrompts(db);
  const current = slots[kind];
  await db.runAsync(
    `INSERT INTO widget_prompts (kind, prompt, result, refreshed_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(kind) DO UPDATE SET refreshed_at = excluded.refreshed_at`,
    kind,
    current.prompt,
    current.result,
    now,
  );
  return (await loadWidgetPrompts(db))[kind];
}

function snapshotFrom(slots: WidgetSlots, generatedAt: string) {
  return {
    generatedAt,
    pinnedModelClasses: [] as string[],
    download: null,
    generation: null,
    updateAvailable: false,
    backgroundResult: slots.background.result,
    newsResult: slots.news.result,
  };
}

/**
 * Stores a fixture or a real answer, then writes the snapshot.
 * The payload contains that answer and does not contain the prompt.
 */
export async function publishWidgetResult(
  db: SQLiteDatabasePort,
  publisher: WidgetSnapshotPublisher,
  input: { kind: WidgetKind; result: string; now?: string },
): Promise<boolean> {
  const slots = await loadWidgetPrompts(db);
  const current = slots[input.kind];
  const answer = widgetResultText(input.result, current.prompt);
  if (!answer) return false;
  const now = input.now ?? new Date().toISOString();
  await db.runAsync(
    `INSERT INTO widget_prompts (kind, prompt, result, refreshed_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(kind) DO UPDATE SET
       result = excluded.result,
       refreshed_at = excluded.refreshed_at`,
    input.kind,
    current.prompt,
    answer,
    now,
  );
  const stored = await loadWidgetPrompts(db);
  return publisher.publishSnapshot(snapshotFrom(stored, now));
}

/** Opening the app republishes stored answers. It does not run a schedule. */
export async function republishStoredWidgets(
  db: SQLiteDatabasePort,
  publisher: WidgetSnapshotPublisher,
  now = new Date().toISOString(),
): Promise<boolean> {
  const slots = await loadWidgetPrompts(db);
  const touched = [slots.background, slots.news].some(
    (slot) => slot.prompt.trim() || slot.result || slot.refreshedAt,
  );
  if (!touched) return false;
  return publisher.publishSnapshot(snapshotFrom(slots, now));
}
