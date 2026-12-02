import type { VoiceEngineId } from "./settings";
import { speakingModelReady } from "./packs";

export const VOICE_SETUP_TITLE = "Set up voice & audio";

export const VOICE_SETUP_BODY =
  "Voice chat needs the assistant to speak aloud. Download a voice for the most natural sound, or use your phone's built-in voices — no download needed.";

export const VOICE_SETUP_ACTIONS = [
  "Not now",
  "Continue",
  "Voice settings",
] as const;

export const CALL_PROMPT = "I'm listening — take your time";

export function callScreenCopy(): {
  prompt: typeof CALL_PROMPT;
  closeLabel: "Close voice call";
  showsMic: true;
  drawsRecordingDot: false;
} {
  return {
    prompt: CALL_PROMPT,
    closeLabel: "Close voice call",
    showsMic: true,
    drawsRecordingDot: false,
  };
}

export function speakingVoiceReady(input: {
  engine: VoiceEngineId;
  installedModelIds: readonly string[];
  voiceId?: string;
  hasCloudKey?: boolean;
  paired?: boolean;
}): boolean {
  if (input.engine === "system") return true;
  if (input.engine === "pc") return input.paired === true;
  if (input.engine === "elevenlabs" || input.engine === "xai")
    return input.hasCloudKey === true;
  return speakingModelReady(input.installedModelIds, input.voiceId);
}

export function openVoiceControl(speakingReady: boolean): "setup" | "call" {
  return speakingReady ? "call" : "setup";
}

export function continueVoiceSetup(): { engine: "system"; step: "call" } {
  return { engine: "system", step: "call" };
}

export function dismissVoiceSetup(): { step: null } {
  return { step: null };
}

export function voiceSettingsFromSetup(): { step: null; panel: "voice" } {
  return { step: null, panel: "voice" };
}

export interface CallEar {
  listen(onPartial: (text: string, at?: number) => void): { stop(): void };
}

export interface VoiceCall {
  readonly phase: "listening" | "holding" | "reading" | "closed";
  readonly text: string;
  readonly conversationId: string;
  readonly listenCount: number;
  start(): void;
  hear(text: string, at: number): void;
  tick(now: number): Promise<void>;
  send(): Promise<void>;
  close(): { conversationId: string; transcriptKept: true };
}

export function createVoiceCall(input: {
  conversationId: string;
  autoSend: boolean;
  continuous: boolean;
  silenceMs: number;
  limitMs: number;
  rate: number;
  now: () => number;
  ear: CallEar;
  read: (text: string, rate: number) => Promise<void>;
  reply: (text: string) => Promise<string>;
}): VoiceCall {
  let phase: VoiceCall["phase"] = "listening";
  const leftCall = () => phase === "closed";
  let text = "";
  let listenCount = 0;
  let listenStartedAt = 0;
  let lastSpeechAt: number | null = null;
  let earStop: (() => void) | null = null;
  let delivering = false;

  const stopEar = () => {
    const stop = earStop;
    earStop = null;
    stop?.();
  };

  const startEar = (at: number) => {
    stopEar();
    listenCount += 1;
    listenStartedAt = at;
    const handle = input.ear.listen((partial, at) => {
      call.hear(partial, at ?? input.now());
    });
    earStop = handle.stop;
  };

  const deliver = async (spoken: string) => {
    if (delivering || phase === "closed") return;
    delivering = true;
    phase = "reading";
    try {
      const answer = (await input.reply(spoken)).trim();
      if (leftCall()) return;
      if (answer) await input.read(answer, input.rate);
      if (leftCall()) return;
      text = "";
      lastSpeechAt = null;
      if (input.continuous) {
        phase = "listening";
        startEar(input.now());
      } else phase = "holding";
    } finally {
      delivering = false;
    }
  };

  const endUtterance = async () => {
    if (phase !== "listening") return;
    const spoken = text.trim();
    stopEar();
    if (!spoken) {
      phase = "listening";
      startEar(input.now());
      return;
    }
    if (input.autoSend) await deliver(spoken);
    else phase = "holding";
  };

  const call: VoiceCall = {
    get phase() {
      return phase;
    },
    get text() {
      return text;
    },
    get conversationId() {
      return input.conversationId;
    },
    get listenCount() {
      return listenCount;
    },
    start() {
      if (phase === "closed") return;
      phase = "listening";
      text = "";
      lastSpeechAt = null;
      startEar(input.now());
    },
    hear(next, at) {
      if (phase !== "listening") return;
      const spoken = next.trim();
      if (!spoken) return;
      text = spoken;
      if (lastSpeechAt === null || at >= lastSpeechAt) lastSpeechAt = at;
    },
    async tick(now) {
      if (phase !== "listening" || delivering) return;
      if (listenCount > 0 && now - listenStartedAt >= input.limitMs)
        startEar(now);
      if (
        lastSpeechAt !== null &&
        text.trim() &&
        now - lastSpeechAt >= input.silenceMs
      )
        await endUtterance();
    },
    async send() {
      if (phase !== "holding") return;
      const spoken = text.trim();
      if (!spoken) return;
      await deliver(spoken);
    },
    close() {
      phase = "closed";
      stopEar();
      return { conversationId: input.conversationId, transcriptKept: true };
    },
  };
  return call;
}
