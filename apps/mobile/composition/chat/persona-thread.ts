import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import {
  readHeaderFace,
  type FaceCrop,
} from "../../features/personas/avatar";

export interface PersonaOpeningRow {
  role: "user" | "assistant";
  text: string;
}

/** Visible transcript rows. A first message stays an assistant row, never a system prefix. */
export function personaOpeningInserts(
  transcript: readonly { role: string; text: string }[],
): PersonaOpeningRow[] {
  const rows: PersonaOpeningRow[] = [];
  for (const row of transcript) {
    const text = row.text.trim();
    if (text === "") continue;
    rows.push({
      role: row.role === "user" ? "user" : "assistant",
      text,
    });
  }
  return rows;
}

/**
 * When a crop is stored, the header face is that circle.
 * With no crop, the header keeps the full photo.
 */
export function personaHeaderFace(input: {
  photoUri: string | null;
  crop: FaceCrop | null;
}): { uri: string; crop: FaceCrop | null } | null {
  if (!input.photoUri) return null;
  if (!input.crop) return { uri: input.photoUri, crop: null };
  const face = readHeaderFace({ uri: input.photoUri, crop: input.crop });
  return face ?? { uri: input.photoUri, crop: null };
}

export async function insertPersonaOpening(
  db: SQLiteDatabasePort,
  conversationId: string,
  transcript: readonly { role: string; text: string }[],
  createId: () => string,
  now: () => string = () => new Date().toISOString(),
): Promise<PersonaOpeningRow[]> {
  const rows = personaOpeningInserts(transcript);
  if (rows.length === 0) return rows;
  await db.withTransactionAsync(async (transaction) => {
    const scoped = transaction ?? db;
    const next = await scoped.getFirstAsync<{ n: number }>(
      "SELECT COALESCE(MAX(sequence) + 1, 0) AS n FROM messages WHERE conversation_id = ?",
      conversationId,
    );
    let sequence = next?.n ?? 0;
    for (const row of rows) {
      await scoped.runAsync(
        "INSERT INTO messages (id, conversation_id, role, parts_json, sequence, run_id, participant_id, created_at) VALUES (?, ?, ?, ?, ?, NULL, NULL, ?)",
        createId(),
        conversationId,
        row.role,
        JSON.stringify([{ type: "text", text: row.text }]),
        sequence,
        now(),
      );
      sequence += 1;
    }
  });
  return rows;
}
