import type { SQLiteDatabasePort } from "@locallab/storage/sqlite-core";
import type {
  GenerationHost,
  NotificationSafeProgress,
} from "@locallab/generation-lifecycle-ios";

let enabled = false;
let pending: boolean | null = null;
let persist: ((on: boolean) => Promise<void>) | null = null;
let host: GenerationHost = "other";
let chain = Promise.resolve();

export function liveActivityEnabled(): boolean {
  return enabled;
}

export function generationHost(os: string, desktop: boolean): GenerationHost {
  if (os === "ios") return "ios";
  if (os === "android") return "android";
  if (desktop || os === "web" || os === "macos" || os === "windows")
    return "desktop";
  return "other";
}

export function rememberGenerationHost(next: GenerationHost): void {
  host = next;
}

/**
 * Lock-screen activity. TODO: nothing is drawn yet on any host, because the
 * app has no native Live Activity bridge. The call site stays so that the
 * bridge has one place to attach.
 */
export function showGenerationActivity(
  _progress: NotificationSafeProgress,
): void {}

export function generationActivityId(runId: string): string {
  const slug = runId
    .toLowerCase()
    .replace(/[^a-z0-9.-]/g, "")
    .slice(0, 64);
  return /^[a-z0-9]/.test(slug) ? slug : "generation";
}

export function setLiveActivityEnabled(on: boolean): Promise<void> {
  enabled = on;
  if (!persist) {
    pending = on;
    return Promise.resolve();
  }
  pending = null;
  const task = chain.then(() => persist!(on));
  chain = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}

export function bindLiveActivityPersistence(
  save: (on: boolean) => Promise<void>,
): void {
  persist = save;
  if (pending === null) return;
  const on = pending;
  pending = null;
  void save(on);
}

export async function loadLiveActivity(
  db: SQLiteDatabasePort,
): Promise<boolean> {
  const row = await db.getFirstAsync<{ enabled: number }>(
    "SELECT enabled FROM live_activity_pref WHERE singleton = 1",
  );
  enabled = row?.enabled === 1;
  return enabled;
}

export async function saveLiveActivity(
  db: SQLiteDatabasePort,
  on: boolean,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO live_activity_pref (singleton, enabled) VALUES (1, ?)
     ON CONFLICT(singleton) DO UPDATE SET enabled = excluded.enabled`,
    on ? 1 : 0,
  );
}

/** Test isolation. Production boot loads the row instead. */
export function resetLiveActivityMemory(): void {
  enabled = false;
  pending = null;
  persist = null;
  host = "other";
  chain = Promise.resolve();
}
