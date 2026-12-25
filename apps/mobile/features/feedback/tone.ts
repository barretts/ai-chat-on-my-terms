/** How a notice is drawn and how long it stays. */
export type NoticeTone = "info" | "success" | "error" | "todo";

const FAILURE =
  /(fail(ed|s|ure)?|error|could ?n[o']t|can ?no?t|cannot|unable|invalid|denied|rejected|declined|not (found|available|supported|saved|reachable|allowed)|unavailable|unreachable|timed out|missing|refused|wrong|too (long|large|many|short))/i;

/** Guesses the tone of a status sentence written before tones existed. */
export function toneOf(text: string): NoticeTone {
  if (/^\s*TODO\b/.test(text)) return "todo";
  return FAILURE.test(text) ? "error" : "info";
}
