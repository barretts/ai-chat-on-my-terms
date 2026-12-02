import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";

const SHARE_SQL = `
CREATE TABLE IF NOT EXISTS arena_share_pref (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1))
);
`;

export interface ArenaSpeedShare {
  readonly deviceClass: string;
  readonly model: string;
  readonly speed: number | null;
}

export async function loadArenaSharing(
  db: SQLiteDatabasePort,
): Promise<boolean> {
  await db.execAsync(SHARE_SQL);
  const row = await db.getFirstAsync<{ enabled: number }>(
    "SELECT enabled FROM arena_share_pref WHERE singleton = 1",
  );
  return row?.enabled === 1;
}

export async function saveArenaSharing(
  db: SQLiteDatabasePort,
  on: boolean,
): Promise<void> {
  await db.execAsync(SHARE_SQL);
  await db.runAsync(
    `INSERT INTO arena_share_pref (singleton, enabled) VALUES (1, ?)
     ON CONFLICT(singleton) DO UPDATE SET enabled = excluded.enabled`,
    on ? 1 : 0,
  );
}

export async function publishArenaShares(
  enabled: boolean,
  input: {
    deviceClass: string;
    results: readonly { model: string; speed: number | null }[];
    prompt: string;
    answers: readonly string[];
  },
  send: (payload: ArenaSpeedShare) => void | Promise<void>,
): Promise<void> {
  if (!enabled) return;
  void input.prompt;
  void input.answers;
  for (const row of input.results) {
    const payload: ArenaSpeedShare = {
      deviceClass: input.deviceClass,
      model: row.model,
      speed: row.speed,
    };
    const keys = Object.keys(payload);
    if (
      keys.length !== 3 ||
      keys[0] !== "deviceClass" ||
      keys[1] !== "model" ||
      keys[2] !== "speed"
    )
      throw new Error(
        "Arena sharing can only send device class, model, and speed.",
      );
    await send(payload);
  }
}

/** No share host is defined, so the default sender does not open a connection. */
export function deliverArenaShare(payload: ArenaSpeedShare): void {
  void payload;
}
