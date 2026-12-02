export const TRANSCRIPTION_INTRO =
  "Turn voice memos and audio files into text — privately, on your device.";

export const ACCURACY_GUIDE =
  "Bigger models hear better but take more space. Start with Balanced.";

export const ACCURACY_HELP_TITLE = "Why bigger models?";

export const ACCURACY_HELP =
  "Larger Whisper models usually produce more accurate transcripts — especially with accents, quiet audio, background noise, and uncommon words. They also need more storage and run slower on your device. Tiny is fine for short, clear speech. Base or Small is a better fit for longer files. Large v3 Turbo is the fastest/smallest of the big models (pruned Large v3). Full Large v3 is the most accurate, but also the heaviest.";

export const EMPTY_TRANSCRIPTS = "no transcripts yet";

export interface AccuracyRow {
  id:
    | "fastest"
    | "balanced"
    | "accurate"
    | "very-accurate"
    | "best"
    | "maximum";
  name: string;
  detail: string;
  size: string;
  /** Catalog id when this device can download the rung. Turbo has none. */
  whisperId: string | null;
}

export const ACCURACY_ROWS: readonly AccuracyRow[] = [
  {
    id: "fastest",
    name: "Fastest",
    detail: "Quick results for short, clear audio",
    size: "~110 MB",
    whisperId: "whisper-tiny",
  },
  {
    id: "balanced",
    name: "Balanced",
    detail: "Good everyday pick — recommended",
    size: "~200 MB",
    whisperId: "whisper-base",
  },
  {
    id: "accurate",
    name: "Accurate",
    detail: "Better with accents, quiet audio, and longer clips",
    size: "~610 MB",
    whisperId: "whisper-small",
  },
  {
    id: "very-accurate",
    name: "Very accurate",
    detail: "High accuracy — needs more storage",
    size: "~1.8 GB",
    whisperId: "whisper-medium",
  },
  {
    id: "best",
    name: "Best quality",
    detail: "Top quality without the full Large download",
    size: "~800 MB",
    whisperId: null,
  },
  {
    id: "maximum",
    name: "Maximum accuracy",
    detail: "Highest accuracy — slowest and heaviest",
    size: "~3 GB",
    whisperId: "whisper-large-v3",
  },
];

let selectedId: AccuracyRow["id"] = "fastest";

export function resetAccuracyRung(): void {
  selectedId = "fastest";
}

export function selectAccuracyRung(id: string): AccuracyRow {
  const row = ACCURACY_ROWS.find((item) => item.id === id);
  if (!row) throw new Error("Choose a transcription accuracy.");
  selectedId = row.id;
  return row;
}

export function selectedAccuracyRow(): AccuracyRow {
  return (
    ACCURACY_ROWS.find((item) => item.id === selectedId) ?? ACCURACY_ROWS[0]!
  );
}

/** Model the attach-sheet transcribe should use, when this device has one. */
export function selectedTranscriptionModel(): string | null {
  return selectedAccuracyRow().whisperId;
}

export interface TranscriptFile {
  id: string;
  name: string;
  audioUri: string;
  text: string;
}

export function transcriptLibrary(items: readonly TranscriptFile[]): {
  empty: string | null;
  rows: TranscriptFile[];
} {
  if (items.length === 0) return { empty: EMPTY_TRANSCRIPTS, rows: [] };
  return { empty: null, rows: items.map((item) => ({ ...item })) };
}

export function playableTranscript(item: TranscriptFile): { audioUri: string } {
  if (!item.audioUri.trim())
    throw new Error("This transcript has no audio to play.");
  return { audioUri: item.audioUri };
}
