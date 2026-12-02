/** Labels visible in the capture, through German. Further rows keep the platform code. */
const VISIBLE_RECOGNITION_LABELS: Record<string, string> = {
  "ar-SA": "Arabic (Saudi Arabia)",
  "zh-CN": "Chinese (Simplified) (China)",
  "nl-NL": "Dutch (Netherlands)",
  "en-GB": "English (UK)",
  "en-US": "English (US)",
  "fr-FR": "French (France)",
  "de-DE": "German (Germany)",
};

export function recognitionLanguages(
  platformLocales: readonly string[],
): { code: string; label: string }[] {
  const seen = new Set<string>();
  const rows: { code: string; label: string }[] = [];
  for (const locale of platformLocales) {
    const code = locale.trim();
    if (!code || seen.has(code)) continue;
    seen.add(code);
    rows.push({
      code,
      label: Object.hasOwn(VISIBLE_RECOGNITION_LABELS, code)
        ? VISIBLE_RECOGNITION_LABELS[code]!
        : code,
    });
  }
  return rows;
}

export const RECOGNITION_DETAIL =
  "Used for the text mic and Voice Call. Can differ from spoken reply language.";

export const HEARING_OPTIONS = [
  {
    id: "system" as const,
    label: "On this device",
    detail: "Built-in recognition — quick and simple",
  },
  {
    id: "whisper" as const,
    label: "On-device Whisper",
    detail: "Offline model — usually more accurate",
  },
];

export const WHISPER_FALLBACK_NOTE =
  "Falls back to system speech if the model is not downloaded. Listening uses the system recognizer.";

const WHISPER_READY_LINE: Record<string, string> = {
  "whisper-tiny": "Tiny · ~110 MB · Ready",
  "whisper-base": "Base · ~200 MB · Ready",
  "whisper-small": "Small · ~610 MB · Ready",
  "whisper-medium": "Medium · ~1.8 GB · Ready",
  "whisper-large-v3": "Large v3 · ~3 GB · Ready",
};

export function listeningCard(input: {
  hearing: "system" | "whisper";
  whisperInstalledIds: readonly string[];
}): {
  title: string;
  ready: boolean;
  usesSystemRecognizer: boolean;
  note: string | null;
  modelLine: string;
} {
  const installed = input.whisperInstalledIds.filter((id) =>
    id.startsWith("whisper-"),
  );
  const whisperReady = input.hearing === "whisper" && installed.length > 0;
  const modelId = installed[0];
  return {
    title: whisperReady ? "Listening Whisper" : "Listening",
    ready: whisperReady,
    usesSystemRecognizer: !whisperReady,
    note: whisperReady ? null : WHISPER_FALLBACK_NOTE,
    modelLine: modelId
      ? (WHISPER_READY_LINE[modelId] ?? "Whisper · Ready")
      : "No Whisper model downloaded",
  };
}

export function deleteWhisperWarning(modelId: string): {
  removedId: string;
  warning: string;
} {
  const name =
    modelId === "whisper-tiny"
      ? "Tiny"
      : modelId === "whisper-base"
        ? "Base"
        : modelId === "whisper-small"
          ? "Small"
          : modelId === "whisper-medium"
            ? "Medium"
            : modelId === "whisper-large-v3"
              ? "Large v3"
              : "the selected Whisper model";
  return {
    removedId: modelId,
    warning: `Delete ${name}. This removes the on-device Whisper model. Listening falls back to the system recognizer.`,
  };
}

export function withoutWhisperModel(
  installed: readonly string[],
  modelId: string,
): string[] {
  return installed.filter((id) => id !== modelId);
}
