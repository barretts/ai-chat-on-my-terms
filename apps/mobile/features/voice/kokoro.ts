/** Names captured for the global Kokoro list. Adam's id was cut off. */
export const KOKORO_VOICES: readonly { name: string; id?: string }[] = [
  { name: "Alloy", id: "af_alloy" },
  { name: "Bella", id: "af_bella" },
  { name: "Nicole", id: "af_nicole" },
  { name: "Sarah", id: "af_sarah" },
  { name: "Sky", id: "af_sky" },
  { name: "Adam" },
];

export const GLOBAL_KOKORO_VOICE = { name: "Bella", id: "af_bella" } as const;

export function resolveKokoroSelection(voiceId: string | undefined): {
  voiceId?: string;
  voiceName?: string;
} {
  const trimmed = voiceId?.trim() ?? "";
  if (!trimmed)
    return {
      voiceId: GLOBAL_KOKORO_VOICE.id,
      voiceName: GLOBAL_KOKORO_VOICE.name,
    };
  const known = KOKORO_VOICES.find(
    (voice) => voice.id === trimmed || voice.name === trimmed,
  );
  if (!known) return { voiceId: trimmed };
  if (known.id) return { voiceId: known.id, voiceName: known.name };
  return { voiceName: known.name };
}

export function globalKokoroVoice(voiceId: string): {
  name: string;
  id?: string;
} {
  const resolved = resolveKokoroSelection(voiceId);
  if (resolved.voiceName === "Adam") return { name: "Adam" };
  if (resolved.voiceId && resolved.voiceName)
    return { name: resolved.voiceName, id: resolved.voiceId };
  return {
    name: resolved.voiceName ?? resolved.voiceId ?? GLOBAL_KOKORO_VOICE.name,
  };
}
