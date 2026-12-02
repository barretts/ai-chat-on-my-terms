import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import {
  ArenaEngine,
  SQLiteArenaStore,
  type ArenaBinding,
  type ArenaEngineOptions,
  type ArenaResult,
  type ArenaTiming,
} from "../../../../packages/arena/engine/src/index";

export interface ArenaHistoryEntry {
  readonly id: string;
  readonly who: readonly string[];
  readonly prompt: string;
  readonly results: readonly {
    readonly label: string;
    readonly tokensPerSecond: number | null;
    readonly timeToFirstTokenMs: number | null;
    readonly answer: string;
  }[];
}

export function tokensPerSecond(timing: ArenaTiming): number | null {
  const reported = timing.providerReportedTokensPerSecond;
  if (reported !== null && Number.isFinite(reported) && reported > 0)
    return reported;
  const estimated = timing.estimatedTokensPerSecond;
  if (estimated !== null && Number.isFinite(estimated) && estimated > 0)
    return estimated;
  return null;
}

export function formatSpeed(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1);
}

export function formatFirstWord(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const seconds = Math.round(ms / 100) / 10;
  return `${Number.isInteger(seconds) ? seconds.toFixed(0) : seconds.toFixed(1)} s`;
}

export function historyFromResult(result: ArenaResult): ArenaHistoryEntry {
  return {
    id: result.run.id,
    who: result.contestants.map((contestant) => contestant.label),
    prompt: result.run.snapshot.prompt,
    results: result.contestants.map((contestant) => ({
      label: contestant.label,
      tokensPerSecond: tokensPerSecond(contestant.timing),
      timeToFirstTokenMs: contestant.timing.ttftMs,
      answer: contestant.text,
    })),
  };
}

export function historyLines(entry: ArenaHistoryEntry): readonly string[] {
  const lines = [
    `Who ran: ${entry.who.join(", ")}`,
    `Prompt: ${entry.prompt}`,
  ];
  for (const result of entry.results) {
    lines.push(result.label);
    lines.push(`${formatSpeed(result.tokensPerSecond)} tokens per second`);
    lines.push(
      `Time to first token: ${formatFirstWord(result.timeToFirstTokenMs)}`,
    );
    lines.push(
      `Time to first word: ${formatFirstWord(result.timeToFirstTokenMs)}`,
    );
    lines.push(result.answer);
  }
  return lines;
}

export async function loadArenaHistory(
  store: SQLiteArenaStore,
): Promise<ArenaHistoryEntry[]> {
  const runs = await store.list();
  const entries: ArenaHistoryEntry[] = [];
  for (const run of runs) {
    const result = await store.read(run.id);
    if (result) entries.push(historyFromResult(result));
  }
  return entries;
}

export async function openArenaStore(
  db: SQLiteDatabasePort,
  deviceId: string,
): Promise<SQLiteArenaStore> {
  const store = new SQLiteArenaStore(db, { deviceId });
  await store.initialize();
  return store;
}

export async function runArena(
  store: SQLiteArenaStore,
  input: { prompt: string; contestants: readonly ArenaBinding[] },
  options?: ArenaEngineOptions,
): Promise<ArenaResult> {
  if (!input.prompt.trim()) throw new Error("Arena prompt must contain text");
  if (input.contestants.length < 2)
    throw new Error("Add a second model before starting.");
  const engine = new ArenaEngine(store, options ?? {});
  try {
    const handle = await engine.start({
      prompt: input.prompt,
      contestants: input.contestants,
    });
    try {
      return await handle.done;
    } finally {
      await handle.resourcesDrained.catch(() => undefined);
    }
  } finally {
    await engine.close();
  }
}
