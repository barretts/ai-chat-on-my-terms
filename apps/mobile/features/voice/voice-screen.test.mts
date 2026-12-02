import { describe, expect, it } from "vitest";
import type { PersonaRecord } from "@locallab/personas-library";
import type { SecretStore } from "@locallab/security-secrets";
import {
  CALL_PROMPT,
  DEFAULT_VOICE_PREFERENCES,
  ENGLISH_KOKORO_FIXTURE,
  TEST_VOICE_LINE,
  TIMING_SECTION,
  VOICE_SETTINGS_SUBTITLE,
  VOICE_SETUP_ACTIONS,
  VOICE_SETUP_BODY,
  callScreenCopy,
  chosenSecondsLabel,
  continueVoiceSetup,
  createVoiceCall,
  deleteSharedPackWarning,
  deleteWhisperWarning,
  listeningCard,
  personaVoiceChoices,
  recognitionLanguages,
  resolveReadAloudTarget,
  resolveVoicePreferences,
  serializeVoicePreferences,
  setPauseSeconds,
  speakTestLine,
  speakingCard,
  speakingVoiceReady,
  storeVoiceProviderKey,
  voiceHome,
  voicePackList,
  withoutWhisperModel,
  type VoicePreferences,
} from "./index.ts";

const prefs = (patch: Partial<VoicePreferences>): VoicePreferences => ({
  ...DEFAULT_VOICE_PREFERENCES,
  ...patch,
});

const personaWith = (profile: Record<string, unknown>): PersonaRecord =>
  ({ profile }) as PersonaRecord;

describe("voice settings home", () => {
  it("renders both ready cards and the subtitle from fixture download state", () => {
    const home = voiceHome({
      prefs: prefs({ engine: "system", hearing: "whisper" }),
      installedModelIds: [],
      whisperInstalledIds: ["whisper-tiny"],
    });
    expect(home.subtitle).toBe(VOICE_SETTINGS_SUBTITLE);
    expect(home.speaking.title).toBe("Speaking Available");
    expect(home.listening.title).toBe("Listening Whisper");
    expect(home.listening.modelLine).toContain("Tiny");
    expect(home.testVoice.label).toBe("Test Voice");
    expect(home.timingTitle).toBe("Speed, timing & models");
    expect(home.timingExpanded).toBe(false);
  });
});

describe("how I speak", () => {
  it("speaks a test line through the system voice with nothing downloaded and keeps the card honest", async () => {
    const heard: { text: string; rate: number; engine: string }[] = [];
    const chosen = prefs({ engine: "system", rate: 1.3 });
    await speakTestLine(chosen, {
      speak: async (text, options) => {
        heard.push({ text, ...options });
      },
    });
    expect(heard).toEqual([
      { text: TEST_VOICE_LINE, rate: 1.3, engine: "system" },
    ]);
    const card = speakingCard({
      engine: "system",
      installedModelIds: [],
    });
    expect(card.ready).toBe(true);
    expect(card.claimsDownload).toBe(false);
    expect(card.title).toBe("Speaking Available");
    expect(
      speakingVoiceReady({ engine: "system", installedModelIds: [] }),
    ).toBe(true);
    expect(
      speakingVoiceReady({ engine: "offline", installedModelIds: [] }),
    ).toBe(false);
  });

  it("stores an ElevenLabs key as a secret reference and leaves the key out of the snapshot", async () => {
    const key = "sk-test-voice-secret";
    const calls: { host: string; header: string; value: string }[] = [];
    const secrets = {
      async put(host: string, header: string, value: string) {
        calls.push({ host, header, value });
        return {
          ref: "sec_0195c000-0000-7000-8000-0000000000aa",
          host,
          headerName: header,
        };
      },
    } as unknown as SecretStore;
    const ref = await storeVoiceProviderKey(secrets, "elevenlabs", key);
    const snapshot = serializeVoicePreferences(
      prefs({ elevenLabsKeyRef: ref, engine: "elevenlabs" }),
    );
    expect(calls[0]?.header).toBe("xi-api-key");
    expect(calls[0]?.host).toBe("https://api.elevenlabs.io");
    expect(snapshot).toContain(ref);
    expect(snapshot).not.toContain(key);
    expect(
      resolveVoicePreferences({ elevenLabsKeyRef: key }).elevenLabsKeyRef,
    ).toBe("");
  });

  it("lets a persona follow the global voice or speak as Adam without an invented id", () => {
    expect(personaVoiceChoices()[0]?.label).toBe("Use global voice settings");
    const adam = resolveReadAloudTarget(
      prefs({ autoRead: true, voiceId: "af_bella", rate: 1 }),
      personaWith({
        stage: {
          voice: { providerName: "Kokoro", name: "Adam", speed: "global" },
        },
      }),
    );
    expect(adam).toMatchObject({ kind: "offline", voiceName: "Adam", rate: 1 });
    expect(JSON.stringify(adam)).not.toMatch(/af_adam|am_adam/);
    expect(
      resolveReadAloudTarget(prefs({ voiceId: "" }), undefined),
    ).toMatchObject({
      kind: "offline",
      voiceId: "af_bella",
      voiceName: "Bella",
    });
  });
});

describe("voice packs", () => {
  it("marks Español, Français, and 中文 ready from the English Kokoro fixture and offers Piper for German", () => {
    expect(ENGLISH_KOKORO_FIXTURE.label).toBe("fixture");
    const rows = voicePackList(ENGLISH_KOKORO_FIXTURE.installedModelIds);
    expect(rows.find((row) => row.label === "Español")).toMatchObject({
      ready: true,
      engine: "Kokoro",
      sizeLabel: "~400 MB",
      modelId: "kokoro-v1",
    });
    expect(rows.find((row) => row.label === "Français")?.ready).toBe(true);
    expect(rows.find((row) => row.label === "中文")?.ready).toBe(true);
    expect(rows.find((row) => row.label === "Deutsch")).toMatchObject({
      ready: false,
      engine: "Piper",
      sizeLabel: "~34 MB",
      action: "download",
    });
    const warning = deleteSharedPackWarning();
    expect(warning.languages).toEqual([
      "English",
      "Español",
      "Français",
      "中文",
    ]);
    expect(warning.warning).toContain("Español");
    expect(warning.warning).toContain("中文");
  });
});

describe("recognition language and hearing", () => {
  it("sets English (US) recognition beside a German speaking voice and shows the fallback note", () => {
    const stored = resolveVoicePreferences({
      recognitionLocale: "en-US",
      locale: "de-DE",
      voiceId: "thorsten",
      engine: "offline",
    });
    expect(stored.recognitionLocale).toBe("en-US");
    expect(stored.locale).toBe("de-DE");
    expect(stored.voiceId).toBe("thorsten");
    const platform = [
      "ar-SA",
      "zh-CN",
      "nl-NL",
      "en-GB",
      "en-US",
      "fr-FR",
      "de-DE",
      "ja-JP",
    ];
    const rows = recognitionLanguages(platform);
    expect(rows.find((row) => row.code === "en-US")?.label).toBe(
      "English (US)",
    );
    expect(rows.find((row) => row.code === "de-DE")?.label).toBe(
      "German (Germany)",
    );
    expect(rows.find((row) => row.code === "ja-JP")?.label).toBe("ja-JP");
    expect(rows.map((row) => row.code)).toEqual(platform);
    expect(
      recognitionLanguages(["en-US", "de-DE"]).map((row) => row.code),
    ).not.toContain("ar-SA");
    const quiet = listeningCard({
      hearing: "whisper",
      whisperInstalledIds: [],
    });
    expect(quiet.usesSystemRecognizer).toBe(true);
    expect(quiet.note).toMatch(/system recognizer/i);
    expect(quiet.title).not.toMatch(/Whisper/);
  });

  it("drops Tiny when Whisper is deleted and keeps the fallback note visible", () => {
    const installed = withoutWhisperModel(["whisper-tiny"], "whisper-tiny");
    expect(installed).toEqual([]);
    expect(deleteWhisperWarning("whisper-tiny").warning).toContain("Tiny");
    const card = listeningCard({
      hearing: "whisper",
      whisperInstalledIds: installed,
    });
    expect(card.usesSystemRecognizer).toBe(true);
    expect(card.note).toMatch(/Falls back to system speech/);
  });
});

describe("timing and the call", () => {
  it("ends an utterance only after the chosen silence and restarts the mic at the listening limit", async () => {
    expect(DEFAULT_VOICE_PREFERENCES.silenceTimeoutMs).toBeLessThan(84_000);
    expect(TIMING_SECTION.expanded).toBe(false);
    expect(setPauseSeconds(84)).toBe(84_000);
    expect(chosenSecondsLabel(84_000)).toBe("84 s");

    let now = 0;
    let listens = 0;
    const session = createVoiceCall({
      conversationId: "conv-silence",
      autoSend: false,
      continuous: true,
      silenceMs: 84_000,
      limitMs: 300_000,
      rate: 1,
      now: () => now,
      ear: {
        listen: () => {
          listens += 1;
          return { stop() {} };
        },
      },
      read: async () => undefined,
      reply: async () => "later",
    });
    session.start();
    session.hear("still thinking", 0);
    now = 83_999;
    await session.tick(now);
    expect(session.phase).toBe("listening");
    expect(session.text).toBe("still thinking");
    now = 84_000;
    await session.tick(now);
    expect(session.phase).toBe("holding");

    let restarts = 0;
    const limited = createVoiceCall({
      conversationId: "conv-limit",
      autoSend: false,
      continuous: true,
      silenceMs: 84_000,
      limitMs: 60_000,
      rate: 1,
      now: () => now,
      ear: {
        listen: () => {
          restarts += 1;
          return { stop() {} };
        },
      },
      read: async () => undefined,
      reply: async () => "later",
    });
    now = 0;
    limited.start();
    limited.hear("keep going", 0);
    now = 60_000;
    await limited.tick(now);
    expect(limited.phase).toBe("listening");
    expect(restarts).toBe(2);
    expect(listens).toBeGreaterThan(0);
  });

  it("walks one continuous loop with auto-send off and returns to the same conversation", async () => {
    const sent: string[] = [];
    const reads: { text: string; rate: number }[] = [];
    let now = 0;
    const session = createVoiceCall({
      conversationId: "conv-7",
      autoSend: false,
      continuous: true,
      silenceMs: 2_000,
      limitMs: 60_000,
      rate: 1.3,
      now: () => now,
      ear: { listen: () => ({ stop() {} }) },
      read: async (text, rate) => {
        reads.push({ text, rate });
      },
      reply: async (text) => {
        sent.push(text);
        return "Answer";
      },
    });
    session.start();
    session.hear("hello there", 0);
    now = 2_000;
    await session.tick(now);
    expect(session.phase).toBe("holding");
    expect(session.text).toBe("hello there");
    expect(sent).toEqual([]);
    await session.send();
    expect(sent).toEqual(["hello there"]);
    expect(reads).toEqual([{ text: "Answer", rate: 1.3 }]);
    expect(session.phase).toBe("listening");
    const left = session.close();
    expect(left).toEqual({ conversationId: "conv-7", transcriptKept: true });
    expect(session.phase).toBe("closed");
  });

  it("sends when the utterance ends if auto-send is on", async () => {
    const sent: string[] = [];
    let now = 0;
    const session = createVoiceCall({
      conversationId: "conv-send",
      autoSend: true,
      continuous: true,
      silenceMs: 1_500,
      limitMs: 60_000,
      rate: 1,
      now: () => now,
      ear: { listen: () => ({ stop() {} }) },
      read: async () => undefined,
      reply: async (text) => {
        sent.push(text);
        return "Heard";
      },
    });
    session.start();
    session.hear("send this", 0);
    now = 1_500;
    await session.tick(now);
    expect(sent).toEqual(["send this"]);
    expect(session.phase).toBe("listening");
  });

  it("opens setup until a speaking voice is ready and does not draw a recording mark", () => {
    expect(
      speakingVoiceReady({ engine: "offline", installedModelIds: [] }),
    ).toBe(false);
    expect(continueVoiceSetup()).toEqual({ engine: "system", step: "call" });
    expect(VOICE_SETUP_BODY).toMatch(/built-in voices/);
    expect(VOICE_SETUP_ACTIONS).toEqual([
      "Not now",
      "Continue",
      "Voice settings",
    ]);
    const screen = callScreenCopy();
    expect(screen.prompt).toBe(CALL_PROMPT);
    expect(screen.drawsRecordingDot).toBe(false);
    expect(screen.showsMic).toBe(true);
  });
});
