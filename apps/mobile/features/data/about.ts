import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";

/** One blurb sent with a new chat. This is not a memory fact. */
export const ABOUT_YOU_LIMIT = 1500;
export const ABOUT_YOU_NAME_LIMIT = 200;

const ABOUT_YOU_SQL = `
CREATE TABLE IF NOT EXISTS about_you (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  name TEXT NOT NULL DEFAULT '',
  blurb TEXT NOT NULL DEFAULT '' CHECK (length(blurb) <= 1500)
);
`;

export interface AboutYou {
  name: string;
  blurb: string;
}

export interface ChatContextLine {
  role: "system";
  text: string;
}

let current: AboutYou = { name: "", blurb: "" };

export function aboutYouSnapshot(): AboutYou {
  return current;
}

export function clampCharacters(value: string, limit: number): string {
  const chars = Array.from(value);
  if (chars.length <= limit) return value;
  return chars.slice(0, limit).join("");
}

export function normalizeAboutYou(input: AboutYou): AboutYou {
  return {
    name: clampCharacters(input.name.trim(), ABOUT_YOU_NAME_LIMIT),
    blurb: clampCharacters(input.blurb.trim(), ABOUT_YOU_LIMIT),
  };
}

export function aboutYouPrompt(profile: AboutYou = current): string {
  const name = profile.name.trim();
  const blurb = profile.blurb.trim();
  if (!name && !blurb) return "";
  const lines = ["About the person you are talking with:"];
  if (name) lines.push(`Name: ${name}.`);
  if (blurb) lines.push(blurb);
  return lines.join("\n");
}

/** System text for a new chat. Empty after the blurb is cleared. */
export function newChatContext(profile: AboutYou = current): ChatContextLine[] {
  const text = aboutYouPrompt(profile);
  if (!text) return [];
  return [{ role: "system", text }];
}

async function ensure(db: SQLiteDatabasePort): Promise<void> {
  await db.execAsync(ABOUT_YOU_SQL);
}

export async function loadAboutYou(db: SQLiteDatabasePort): Promise<AboutYou> {
  await ensure(db);
  const row = await db.getFirstAsync<{ name: string; blurb: string }>(
    "SELECT name, blurb FROM about_you WHERE singleton = 1",
  );
  current = normalizeAboutYou({
    name: row?.name ?? "",
    blurb: row?.blurb ?? "",
  });
  return current;
}

export async function saveAboutYou(
  db: SQLiteDatabasePort,
  input: AboutYou,
): Promise<AboutYou> {
  await ensure(db);
  const saved = normalizeAboutYou(input);
  await db.runAsync(
    `INSERT INTO about_you (singleton, name, blurb) VALUES (1, ?, ?)
     ON CONFLICT(singleton) DO UPDATE SET name = excluded.name, blurb = excluded.blurb`,
    saved.name,
    saved.blurb,
  );
  current = saved;
  return saved;
}

export async function clearAboutYou(db: SQLiteDatabasePort): Promise<AboutYou> {
  return saveAboutYou(db, { name: "", blurb: "" });
}
