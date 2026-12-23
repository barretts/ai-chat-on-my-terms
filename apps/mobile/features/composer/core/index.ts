/** The app binds this intent to ChatEngine.send and consumes its run events. */
export type ComposerSendIntent = (text: string) => Promise<unknown>;

export function normalizeComposerDraft(draft: string): string {
  return draft.trim();
}

/**
 * Send a non-empty draft and report acceptance. Rejections intentionally pass
 * through so the UI can keep the user's draft and present its own error.
 */
export async function submitComposerDraft(
  draft: string,
  send: ComposerSendIntent,
): Promise<boolean> {
  const text = normalizeComposerDraft(draft);
  if (!text) return false;
  await send(text);
  return true;
}

export type EnterKeyMode = "auto" | "send" | "newline";

/**
 * Auto sends from a hardware keyboard and inserts a newline on the phone.
 * Send always sends. New line always inserts a newline.
 * The phone edit dialog stays a newline even when Send is selected.
 */
export function enterKeyAction(
  mode: EnterKeyMode,
  hardwareKeyboard: boolean,
  surface: "composer" | "phone-edit" = "composer",
): "send" | "newline" {
  if (surface === "phone-edit") return "newline";
  if (mode === "send") return "send";
  if (mode === "newline") return "newline";
  return hardwareKeyboard ? "send" : "newline";
}

export const ATTACH_SHEET_ROWS = [
  { id: "photo-library", label: "Photo Library" },
  { id: "take-photo", label: "Take Photo" },
  {
    id: "image-files",
    label: "Image from Files",
    caption: "Requires a vision-capable model.",
  },
  {
    id: "documents",
    label: "Documents",
    caption: "PDF, Markdown, Excel (.xlsx), CSV, text, code, and more.",
  },
  {
    id: "transcribe",
    label: "Transcribe audio",
    caption: "Upload audio and ask AI about the transcript.",
  },
] as const;

export type AttachSheetRowId = (typeof ATTACH_SHEET_ROWS)[number]["id"];

export function attachSheetRows(): readonly {
  id: string;
  label: string;
  caption?: string;
}[] {
  return ATTACH_SHEET_ROWS;
}

export const TRANSCRIBE_AUDIO_CAPTION = "WAV, MP3, M4A, AAC, CAF, FLAC…";

export function transcribeCanStart(file: { name: string } | null): boolean {
  return file !== null && file.name.trim().length > 0;
}

export function insertTranscriptIntoDraft(draft: string, text: string): string {
  const transcript = text.trim();
  if (!transcript) return draft;
  return draft.trim()
    ? `${draft.replace(/\s+$/, "")}\n${transcript}`
    : transcript;
}

export interface TranscriptTimingSegment {
  text: string;
  startMs?: number;
}

function stamp(ms: number | undefined): string {
  if (ms === undefined || !Number.isFinite(ms)) return "";
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return `${minutes}:${seconds} `;
}

export function formatTranscriptText(input: {
  text: string;
  timestamps: boolean;
  granularity: "phrases" | "words";
  segments?: readonly TranscriptTimingSegment[];
}): string {
  if (!input.timestamps || !input.segments?.length) return input.text.trim();
  return input.segments
    .map((segment) => `${stamp(segment.startMs)}${segment.text}`.trim())
    .filter(Boolean)
    .join(input.granularity === "words" ? " " : "\n");
}
