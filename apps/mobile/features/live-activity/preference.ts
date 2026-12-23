import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import type {
  GenerationHost,
  NotificationSafeProgress,
} from "@locallab/generation-lifecycle-ios";
import { createWidgetSnapshotPublisher } from "../widgets-ios/snapshot-publisher";

const PREF_SQL = `
CREATE TABLE IF NOT EXISTS live_activity_pref (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1))
);
`;

let enabled = false;
let pending: boolean | null = null;
let persist: ((on: boolean) => Promise<void>) | null = null;
let host: GenerationHost = "other";
let chain = Promise.resolve();

const publisher = createWidgetSnapshotPublisher({});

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

/** Lock-screen activity on iOS only. Other hosts do not draw one. */
export function showGenerationActivity(
  progress: NotificationSafeProgress,
): void {
  if (host !== "ios") return;
  const finished =
    progress.state !== "running" && progress.state !== "remote_pending";
  const state = {
    kind: "generation" as const,
    activityId: generationActivityId(progress.runId),
    startedAt: progress.updatedAt,
    modelClass: "chat",
    finished,
  };
  const task = finished
    ? publisher.finishActivity(state)
    : publisher.startActivity(state);
  void Promise.resolve(task).catch(() => {});
}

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

async function ensure(db: SQLiteDatabasePort): Promise<void> {
  await db.execAsync(PREF_SQL);
}

export async function loadLiveActivity(
  db: SQLiteDatabasePort,
): Promise<boolean> {
  await ensure(db);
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
  await ensure(db);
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
