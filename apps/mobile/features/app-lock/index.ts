/** App Lock mobile wiring: device-local PIN session, grace prefs, core re-exports. */
import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import { GRACE_PERIODS, createLockSession } from "@locallab/app-lock";
import type {
  EntitlementPort,
  GracePeriod,
  HashPort,
  LockRecordStore,
  LockSession,
  RecoveryPort,
} from "@locallab/app-lock";

export {
  GRACE_PERIODS,
  GRACE_MILLISECONDS,
  createLockSession,
  shouldChallengeOnForeground,
  validatePin,
} from "@locallab/app-lock";
export type {
  BiometricOutcome,
  BiometricPort,
  GracePeriod,
  LockRecord,
  LockRecordStore,
  LockSession,
} from "@locallab/app-lock";

/** Inventory grace choices, in the order the settings row offers them. */
export const GRACE_LABELS: Record<GracePeriod, string> = {
  immediate: "Immediate",
  fifteenSeconds: "15 seconds",
  oneMinute: "1 minute",
  fiveMinutes: "5 minutes",
  fifteenMinutes: "15 minutes",
  oneHour: "1 hour",
};

/** Shown beside the PIN fields. The verifier never leaves this device. */
export const PIN_STAYS_ON_DEVICE =
  "The PIN stays on this device and is never synced or backed up.";

/** Lock setup does not consult billing. A supplied entitlement port is ignored. */
export function createDeviceLockSession(input: {
  hash: HashPort;
  records: LockRecordStore;
  recovery?: RecoveryPort | null;
  entitlements?: EntitlementPort;
}): LockSession {
  const { hash, records, recovery } = input;
  return createLockSession({
    hash,
    records,
    recovery: recovery ?? null,
  });
}

export type LockActivity =
  | "active"
  | "background"
  | "inactive"
  | "unknown"
  | "extension";

/** Leaving starts the grace clock. Coming back challenges when that grace has passed. */
export function noteAppActivity(
  session: LockSession,
  previous: LockActivity,
  next: LockActivity,
  now: number,
): boolean {
  if (next === "background" || next === "inactive") {
    session.backgrounded(now);
    return false;
  }
  if (next === "active" && previous !== "active") {
    session.foregrounded(now);
    return true;
  }
  return false;
}

const prefsSql = `
CREATE TABLE IF NOT EXISTS app_lock_prefs (
  scope TEXT PRIMARY KEY,
  doc TEXT NOT NULL
);
`;

export interface LockPreferencesDoc {
  version: 1;
  grace: GracePeriod;
}

export const DEFAULT_LOCK_PREFS: LockPreferencesDoc = {
  version: 1,
  grace: "oneMinute",
};

export interface LockPrefsStore {
  load(): Promise<LockPreferencesDoc>;
  save(prefs: LockPreferencesDoc): Promise<void>;
}

export async function ensureAppLockSchema(
  db: SQLiteDatabasePort,
): Promise<void> {
  await db.execAsync(prefsSql);
}

export function createLockPrefsStore(
  db: SQLiteDatabasePort,
): LockPrefsStore {
  return {
    async load() {
      const row = await db.getFirstAsync<{ doc: string }>(
        "SELECT doc FROM app_lock_prefs WHERE scope = ?",
        "lock",
      );
      if (row === null) return { ...DEFAULT_LOCK_PREFS };
      try {
        const parsed = JSON.parse(row.doc) as LockPreferencesDoc;
        if (parsed.version !== 1 || !GRACE_PERIODS.includes(parsed.grace))
          return { ...DEFAULT_LOCK_PREFS };
        return parsed;
      } catch {
        return { ...DEFAULT_LOCK_PREFS };
      }
    },
    async save(prefs) {
      if (!GRACE_PERIODS.includes(prefs.grace)) return;
      await db.runAsync(
        "INSERT INTO app_lock_prefs(scope, doc) VALUES('lock', ?) ON CONFLICT(scope) DO UPDATE SET doc = excluded.doc",
        JSON.stringify({ version: 1, grace: prefs.grace }),
      );
    },
  };
}
