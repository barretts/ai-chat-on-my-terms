import { annotateTranscriptFacts } from "../../features/transcript/core/thread";
import { readTranscript } from "../first-run-chat";

/** The chat as the thread shows it: the saved messages with their facts attached. */
export async function presentTranscript(
  db: Parameters<typeof readTranscript>[0],
  engine: Parameters<typeof readTranscript>[1],
  conversationId: string,
) {
  const transcript = await readTranscript(db, engine, conversationId);
  return annotateTranscriptFacts(db, conversationId, transcript);
}
