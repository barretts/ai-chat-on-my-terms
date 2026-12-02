export const PACK_SHARE_NOTE =
  "English, Spanish, French, and Chinese share one Kokoro download (~400 MB). German and Russian use smaller Piper voices (~34 MB each).";

export const KOKORO_MODEL_ID = "kokoro-v1";

export const ENGLISH_KOKORO_FIXTURE = {
  label: "fixture" as const,
  installedModelIds: [KOKORO_MODEL_ID],
};

export interface VoicePackRow {
  id: "en" | "es" | "de" | "fr" | "ru" | "zh";
  label: string;
  engine: "Kokoro" | "Piper";
  sizeLabel: string;
  shared: boolean;
  ready: boolean;
  action: "ready" | "download";
  modelId: string;
}

const KOKORO_LANGUAGES = [
  { id: "en", label: "English" },
  { id: "es", label: "Español" },
  { id: "fr", label: "Français" },
  { id: "zh", label: "中文" },
] as const;

const PIPER_LANGUAGES = [
  { id: "de", label: "Deutsch", modelId: "piper-thorsten-de" },
  { id: "ru", label: "Русский", modelId: "piper-denis-ru" },
] as const;

export function voicePackList(
  installedModelIds: readonly string[],
): VoicePackRow[] {
  const kokoroReady = installedModelIds.includes(KOKORO_MODEL_ID);
  const kokoro = KOKORO_LANGUAGES.map((language) => ({
    id: language.id,
    label: language.label,
    engine: "Kokoro" as const,
    sizeLabel: "~400 MB",
    shared: true,
    ready: kokoroReady,
    action: kokoroReady ? ("ready" as const) : ("download" as const),
    modelId: KOKORO_MODEL_ID,
  }));
  const piper = PIPER_LANGUAGES.map((language) => {
    const ready = installedModelIds.includes(language.modelId);
    return {
      id: language.id,
      label: language.label,
      engine: "Piper" as const,
      sizeLabel: "~34 MB",
      shared: false,
      ready,
      action: ready ? ("ready" as const) : ("download" as const),
      modelId: language.modelId,
    };
  });
  const byId = new Map([...kokoro, ...piper].map((row) => [row.id, row]));
  const order = ["en", "es", "de", "fr", "ru", "zh"] as const;
  return order.map((id) => byId.get(id)!);
}

export function packSummary(rows: readonly VoicePackRow[]): string {
  const ready = rows.filter((row) => row.ready).length;
  return `${ready} of ${rows.length} languages ready`;
}

export function deleteSharedPackWarning(): {
  languages: readonly string[];
  warning: string;
} {
  const languages = KOKORO_LANGUAGES.map((language) => language.label);
  return {
    languages,
    warning: `Delete the shared Kokoro download (~400 MB). ${languages.join(", ")} use this file and will be removed with it.`,
  };
}

const VOICE_MODEL: Record<string, string> = {
  af_heart: KOKORO_MODEL_ID,
  af_bella: KOKORO_MODEL_ID,
  af_alloy: KOKORO_MODEL_ID,
  af_nicole: KOKORO_MODEL_ID,
  af_sarah: KOKORO_MODEL_ID,
  af_sky: KOKORO_MODEL_ID,
  Bella: KOKORO_MODEL_ID,
  Alloy: KOKORO_MODEL_ID,
  Adam: KOKORO_MODEL_ID,
  lj: "piper-lj",
  thorsten: "piper-thorsten-de",
  denis: "piper-denis-ru",
  davefx: "piper-davefx-es",
  siwis: "piper-siwis-fr",
};

export function speakingModelReady(
  installedModelIds: readonly string[],
  voiceId: string | undefined,
): boolean {
  if (installedModelIds.includes(KOKORO_MODEL_ID) && !voiceId?.trim())
    return true;
  const modelId = voiceId ? VOICE_MODEL[voiceId] : undefined;
  if (modelId) return installedModelIds.includes(modelId);
  if (installedModelIds.includes(KOKORO_MODEL_ID)) return true;
  return false;
}
