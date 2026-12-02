import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";

const ANALYTICS_SQL = `
CREATE TABLE IF NOT EXISTS on_device_model_timings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model_id TEXT NOT NULL,
  model_name TEXT NOT NULL,
  messages INTEGER NOT NULL CHECK (messages >= 1),
  first_token_ms REAL NOT NULL CHECK (first_token_ms >= 0),
  tokens_per_second REAL NOT NULL CHECK (tokens_per_second >= 0),
  recorded_at TEXT NOT NULL
);
`;

export interface ModelTiming {
  modelId: string;
  modelName: string;
  messages?: number;
  firstTokenMs: number;
  tokensPerSecond: number;
  recordedAt?: string;
}

export interface AnalyticsBar {
  modelId: string;
  modelName: string;
  messages: number;
  firstTokenMs: number;
  tokensPerSecond: number;
  /** Share of the fastest model's speed, from 0 to 1. */
  bar: number;
  countLabel: string;
  speedLabel: string;
}

export interface AnalyticsChart {
  messages: number;
  messageLabel: string;
  firstTokenMs: number;
  firstTokenLabel: string;
  bars: AnalyticsBar[];
  savedLabel: string;
}

interface AggregateRow {
  model_id: string;
  model_name: string;
  messages: number;
  first_weight: number;
  speed_weight: number;
}

async function ensure(db: SQLiteDatabasePort): Promise<void> {
  await db.execAsync(ANALYTICS_SQL);
}

export function formatFirstToken(ms: number): string {
  if (ms >= 1000) {
    const seconds = ms / 1000;
    const text =
      seconds >= 10 ? String(Math.round(seconds)) : seconds.toFixed(1);
    return `${text} s first token`;
  }
  return `${Math.round(ms)} ms first token`;
}

export function formatSpeed(tokensPerSecond: number): string {
  const text =
    tokensPerSecond >= 10
      ? String(Math.round(tokensPerSecond))
      : tokensPerSecond.toFixed(1);
  return `${text} tok/s`;
}

/** Writes a timing sample to this device's database. It does not send it anywhere. */
export async function recordModelTiming(
  db: SQLiteDatabasePort,
  sample: ModelTiming,
): Promise<void> {
  const modelId = sample.modelId.trim();
  const modelName = sample.modelName.trim();
  const messages = sample.messages ?? 1;
  if (!modelId || !modelName)
    throw new Error("A timing sample needs a model.");
  if (!Number.isInteger(messages) || messages < 1)
    throw new Error("Message count must be a positive integer.");
  if (!Number.isFinite(sample.firstTokenMs) || sample.firstTokenMs < 0)
    throw new Error("First-token time must be a non-negative number.");
  if (!Number.isFinite(sample.tokensPerSecond) || sample.tokensPerSecond < 0)
    throw new Error("Speed must be a non-negative number.");
  await ensure(db);
  await db.runAsync(
    `INSERT INTO on_device_model_timings
       (model_id, model_name, messages, first_token_ms, tokens_per_second, recorded_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    modelId,
    modelName,
    messages,
    sample.firstTokenMs,
    sample.tokensPerSecond,
    sample.recordedAt ?? new Date().toISOString(),
  );
}

/** Chart of message counts, first-token time, and per-model speed from device storage. */
export async function analyticsChart(
  db: SQLiteDatabasePort,
): Promise<AnalyticsChart> {
  await ensure(db);
  const rows = await db.getAllAsync<AggregateRow>(
    `SELECT model_id, MAX(model_name) AS model_name,
            SUM(messages) AS messages,
            SUM(first_token_ms * messages) AS first_weight,
            SUM(tokens_per_second * messages) AS speed_weight
     FROM on_device_model_timings
     GROUP BY model_id`,
  );
  const models = rows.map((row) => {
    const messages = Number(row.messages) || 0;
    const firstTokenMs =
      messages === 0 ? 0 : Math.round(Number(row.first_weight) / messages);
    const tokensPerSecond =
      messages === 0 ? 0 : Number(row.speed_weight) / messages;
    return {
      modelId: row.model_id,
      modelName: row.model_name,
      messages,
      firstTokenMs,
      tokensPerSecond,
    };
  });
  const fastest = models.reduce(
    (max, model) => Math.max(max, model.tokensPerSecond),
    0,
  );
  const bars: AnalyticsBar[] = models
    .map((model) => ({
      ...model,
      bar: fastest > 0 ? model.tokensPerSecond / fastest : 0,
      countLabel: `${model.messages} messages`,
      speedLabel: formatSpeed(model.tokensPerSecond),
    }))
    .sort(
      (a, b) =>
        b.tokensPerSecond - a.tokensPerSecond ||
        a.modelName.localeCompare(b.modelName),
    );
  const messages = bars.reduce((sum, bar) => sum + bar.messages, 0);
  const firstTokenMs =
    messages === 0
      ? 0
      : Math.round(
          bars.reduce((sum, bar) => sum + bar.firstTokenMs * bar.messages, 0) /
            messages,
        );
  return {
    messages,
    messageLabel: `${messages} messages`,
    firstTokenMs,
    firstTokenLabel: formatFirstToken(firstTokenMs),
    bars,
    savedLabel: "Saved on this device.",
  };
}
