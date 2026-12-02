import { globalKokoroVoice } from "./kokoro";
import {
  deleteSharedPackWarning,
  PACK_SHARE_NOTE,
  packSummary,
  voicePackList,
  type VoicePackRow,
} from "./packs";
import {
  deleteWhisperWarning,
  HEARING_OPTIONS,
  listeningCard,
  RECOGNITION_DETAIL,
  recognitionLanguages,
  WHISPER_FALLBACK_NOTE,
} from "./hearing";
import { QUICK_TIP, TIMING_SECTION } from "./timing";
import { speakingVoiceReady } from "./call";
import {
  VOICE_ENGINE_CAPABILITIES,
  type VoiceEngineId,
  type VoicePreferences,
} from "./settings";
import { resolveReadAloudTarget } from "./read-aloud";

export const VOICE_SETTINGS_SUBTITLE =
  "How replies are spoken, and how your voice is understood.";

export const TEST_VOICE_LINE =
  "Hello. This is how your selected voice will read replies aloud.";

export const TEST_VOICE_DETAIL =
  "Hear a short sample with your current settings.";

export const AUTO_READ_DETAIL =
  "Automatically read new assistant messages aloud.";

export function speakOptions(): readonly {
  id: VoiceEngineId;
  label: string;
  detail: string;
}[] {
  return [
    {
      id: "system",
      label: "System voice",
      detail: "Your phone's voices — ready now.",
    },
    {
      id: "offline",
      label: "Downloaded voice",
      detail: "Natural voices you download. Works without internet.",
    },
    {
      id: "pc",
      label: "PC voice",
      detail: "Use a voice model on your computer via Share with phone.",
    },
    {
      id: "elevenlabs",
      label: "ElevenLabs",
      detail: "your API key · cloud voices.",
    },
    {
      id: "xai",
      label: "Grok",
      detail: "your xAI API key · cloud voices.",
    },
  ];
}

export function personaVoiceChoices(): readonly {
  id: string;
  label: string;
}[] {
  return [
    { id: "global", label: "Use global voice settings" },
    ...speakOptions().map((option) => ({ id: option.id, label: option.label })),
  ];
}

export function speakingCard(input: Parameters<typeof speakingVoiceReady>[0]): {
  title: string;
  ready: boolean;
  claimsDownload: boolean;
  detail: string;
} {
  const ready = speakingVoiceReady(input);
  if (input.engine === "system")
    return {
      title: "Speaking Available",
      ready: true,
      claimsDownload: false,
      detail: "Your phone's voices — ready now.",
    };
  return {
    title: ready ? "Speaking Available" : "Speaking",
    ready,
    claimsDownload: ready && input.engine === "offline",
    detail: ready
      ? "A speaking voice is ready."
      : "No speaking voice is ready yet.",
  };
}

export function voiceHome(input: {
  prefs: VoicePreferences;
  installedModelIds: readonly string[];
  whisperInstalledIds: readonly string[];
  paired?: boolean;
}): {
  subtitle: string;
  speaking: ReturnType<typeof speakingCard>;
  listening: ReturnType<typeof listeningCard>;
  autoReadDetail: string;
  howISpeak: { label: string; detail: string };
  packs: {
    summary: string;
    rows: VoicePackRow[];
    note: string;
    deleteWarning: string;
  };
  kokoroVoice: { name: string; id?: string };
  testVoice: { label: string; detail: string };
  recognitionDetail: string;
  hearingOptions: typeof HEARING_OPTIONS;
  fallbackNote: string;
  timingTitle: string;
  timingExpanded: boolean;
  quickTip: string;
} {
  const hasCloudKey =
    input.prefs.engine === "elevenlabs"
      ? input.prefs.elevenLabsKeyRef.length > 0
      : input.prefs.engine === "xai"
        ? input.prefs.xaiKeyRef.length > 0
        : false;
  const speaking = speakingCard({
    engine: input.prefs.engine,
    installedModelIds: input.installedModelIds,
    voiceId: input.prefs.voiceId,
    hasCloudKey,
    paired: input.paired === true,
  });
  const packs = voicePackList(input.installedModelIds);
  const selected = speakOptions().find(
    (option) => option.id === input.prefs.engine,
  );
  return {
    subtitle: VOICE_SETTINGS_SUBTITLE,
    speaking,
    listening: listeningCard({
      hearing: input.prefs.hearing,
      whisperInstalledIds: input.whisperInstalledIds,
    }),
    autoReadDetail: AUTO_READ_DETAIL,
    howISpeak: {
      label: selected?.label ?? "How I speak",
      detail: selected?.detail ?? "",
    },
    packs: {
      summary: packSummary(packs),
      rows: packs,
      note: PACK_SHARE_NOTE,
      deleteWarning: deleteSharedPackWarning().warning,
    },
    kokoroVoice: globalKokoroVoice(input.prefs.voiceId),
    testVoice: { label: "Test Voice", detail: TEST_VOICE_DETAIL },
    recognitionDetail: RECOGNITION_DETAIL,
    hearingOptions: HEARING_OPTIONS,
    fallbackNote: WHISPER_FALLBACK_NOTE,
    timingTitle: TIMING_SECTION.title,
    timingExpanded: TIMING_SECTION.expanded,
    quickTip: QUICK_TIP,
  };
}

export function recognitionRows(platformLocales: readonly string[]) {
  return recognitionLanguages(platformLocales);
}

export async function speakTestLine(
  prefs: VoicePreferences,
  speaker: {
    speak(
      text: string,
      options: { rate: number; engine: string },
    ): Promise<void>;
  },
): Promise<void> {
  const target = resolveReadAloudTarget(prefs, undefined);
  if (target.kind === "unbound" || target.kind === "pc")
    throw new Error(target.message);
  const rate = target.kind === "cloud" ? target.speed : target.rate;
  const engine = target.kind === "cloud" ? target.provider : target.kind;
  await speaker.speak(TEST_VOICE_LINE, { rate, engine });
}

export function speakEngineLabel(engine: VoiceEngineId): string {
  return VOICE_ENGINE_CAPABILITIES[engine].label;
}

export function whisperDeleteCopy(modelId: string): string {
  return deleteWhisperWarning(modelId).warning;
}
