import { VOICE_LISTENING_LIMITS } from "./settings";

export const TIMING_SECTION = {
  title: "Speed, timing & models",
  expanded: false,
  hint: "Optional fine-tuning — defaults work for most people.",
} as const;

export const QUICK_TIP =
  "For a more natural voice, download a language under Voice packs. System voice works right away.";

export function chosenSecondsLabel(ms: number): string {
  const seconds = ms / 1000;
  const shown = Number.isInteger(seconds)
    ? String(seconds)
    : seconds.toFixed(1).replace(/\.0$/, "");
  return `${shown} s`;
}

function clampMs(
  seconds: number,
  bounds: { min: number; max: number; fallback: number },
): number {
  if (!Number.isFinite(seconds)) return bounds.fallback;
  const ms = Math.round(seconds * 1000);
  return Math.min(bounds.max, Math.max(bounds.min, ms));
}

/** Whole seconds the pause slider can reach, including 84. */
export function setPauseSeconds(seconds: number): number {
  return clampMs(seconds, VOICE_LISTENING_LIMITS.silenceTimeoutMs);
}

export function setListeningSeconds(seconds: number): number {
  return clampMs(seconds, VOICE_LISTENING_LIMITS.maxListeningMs);
}
