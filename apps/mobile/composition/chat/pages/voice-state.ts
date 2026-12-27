import { describeError } from "../../../features/diagnostics/errors";
import { useAnnouncedState } from "../../../features/feedback/notice";
import { voiceEntry } from "../../../features/transcript/core/thread";
import {
  DEFAULT_VOICE_PREFERENCES,
  type ImportedTranscription,
  type PersonaVoicePatchInput,
  type VoicePreferences,
  parsePersonaVoice,
  personaVoicePatch,
  resolveReadAloudTarget,
  speakingVoiceReady,
  storeVoiceProviderKey,
} from "../../../features/voice";
import { type VoiceStudioPersona } from "../../../features/voice/screen";
import { mobileSpeech } from "../../../platform/speech";
import { whisperTranscription } from "../../../platform/whisper";
import { type ChatRuntime } from "../../runtime/create";
import { type PersonaRecord } from "@locallab/personas-library";
import * as FileSystem from "expo-file-system/legacy";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

function toVoiceStudioPersonas(
  personas: readonly PersonaRecord[],
): VoiceStudioPersona[] {
  return personas.map((persona) => ({
    id: persona.id,
    name: persona.name,
    voice: parsePersonaVoice(persona.profile),
  }));
}

/**
 * Voice settings, imported recordings and the voice call entry for the
 * open chat: what the Voice settings and Voices pages show and what the
 * send path reads when it decides whether to read a reply aloud.
 */
export function useVoiceState(runtime: ChatRuntime | null) {
  const liveRuntime = useRef<ChatRuntime | null>(null);
  useEffect(() => {
    liveRuntime.current = runtime;
  }, [runtime]);
  const [voicePrefs, setVoicePrefs] = useState<VoicePreferences>(
    DEFAULT_VOICE_PREFERENCES,
  );
  const voicePrefsRef = useRef(voicePrefs);
  voicePrefsRef.current = voicePrefs;
  const [voiceRoute, setVoiceRoute] = useState<null | "setup" | "call">(null);
  const callListening = useRef(false);
  callListening.current = voiceRoute === "call";
  const [voiceImports, setVoiceImports] = useState<ImportedTranscription[]>([]);
  const [voiceImportBusy, setVoiceImportBusy] = useState(false);
  const [voicePlaybackId, setVoicePlaybackId] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useAnnouncedState("", "error");
  const [voiceNotice, setVoiceNotice] = useAnnouncedState("");
  const [voicePersonas, setVoicePersonas] = useState<VoiceStudioPersona[]>([]);
  const [voiceConnections, setVoiceConnections] = useState<
    readonly { id: string; name: string; kind: string }[]
  >([]);
  const voiceWhisper = useSyncExternalStore(
    whisperTranscription.subscribe,
    whisperTranscription.snapshot,
    whisperTranscription.snapshot,
  );
  useEffect(() => {
    if (!runtime) return;
    let active = true;
    void runtime.voice
      .load()
      .then((stored) => {
        if (active) setVoicePrefs(stored ?? DEFAULT_VOICE_PREFERENCES);
      })
      .catch(() => {});
    // R005: three INDEPENDENT loads. A broken optional recording store must
    // not clear the Persona/cloud-voice selections (one shared Promise.all
    // meant one rejection emptied all three lists).
    void runtime.voiceImports
      .list()
      .then((imports) => {
        if (active) setVoiceImports(imports);
      })
      .catch(() => {});
    void runtime.identities.personas
      .list()
      .then((personas) => {
        if (active) setVoicePersonas(toVoiceStudioPersonas(personas));
      })
      .catch(() => {});
    void runtime.connectionRepo
      .list()
      .then((connections) => {
        if (!active) return;
        setVoiceConnections(
          connections
            .filter(
              (connection) =>
                connection.kind === "elevenlabs" || connection.kind === "xai",
            )
            .map((connection) => ({
              id: connection.id,
              name: connection.name,
              kind: connection.kind,
            })),
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [runtime]);
  const saveVoicePrefs = useCallback((update: Partial<VoicePreferences>) => {
    const next = { ...voicePrefsRef.current, ...update };
    setVoicePrefs(next);
    const store = liveRuntime.current?.voice;
    if (!store) return;
    void store.save(next).catch((cause: unknown) =>
      setVoiceError(
        describeError(cause, {
          operation: "Save voice preference",
          recovery:
            "Choose the option again to retry. It may reset after reopening the app.",
        }),
      ),
    );
  }, []);
  const bindPersonaVoice = useCallback(
    (personaId: string, patch: PersonaVoicePatchInput) => {
      const current = liveRuntime.current;
      if (!current) return;
      void current.identities.personas
        .update(personaId, { profile: personaVoicePatch(patch) })
        .then(() => current.identities.personas.list())
        .then((personas) => setVoicePersonas(toVoiceStudioPersonas(personas)))
        .catch((cause: unknown) =>
          setVoiceError(
            describeError(cause, {
              operation: "Save Persona voice",
              recovery:
                "Pick the Persona voice again. If it keeps failing, reopen Personas.",
            }),
          ),
        );
    },
    [],
  );
  const importVoiceFile = useCallback(() => {
    const current = liveRuntime.current;
    if (!current) return;
    setVoiceError("");
    setVoiceNotice("");
    setVoiceImportBusy(true);
    void current.voiceStudio
      .importFile(undefined, voicePrefsRef.current.locale || undefined)
      .then((row) => {
        setVoiceNotice(
          row.text
            ? `Transcribed "${row.name}". It stays playable here.`
            : `"${row.name}" is playable, but its transcription failed.`,
        );
        return current.voiceImports.list().then(setVoiceImports);
      })
      .catch((cause: unknown) =>
        setVoiceError(
          describeError(cause, {
            operation: "Transcribe an audio file",
            recovery:
              "Download a Whisper model in Voices first, then import the file again.",
          }),
        ),
      )
      .finally(() => setVoiceImportBusy(false));
  }, []);
  const playVoiceImport = useCallback((item: ImportedTranscription) => {
    const current = liveRuntime.current;
    if (!current) return;
    setVoiceError("");
    setVoicePlaybackId(item.id);
    void current.voiceStudio
      .play(item.audioUri)
      .catch((cause: unknown) =>
        setVoiceError(
          describeError(cause, {
            operation: "Play imported audio",
            recovery: "Re-import the file if it no longer plays.",
          }),
        ),
      )
      .finally(() => setVoicePlaybackId((id) => (id === item.id ? null : id)));
  }, []);
  const stopVoicePlayback = useCallback(() => {
    void (
      liveRuntime.current?.voiceStudio.stopPlayback() ?? Promise.resolve()
    ).catch((cause: unknown) =>
      setVoiceError(
        describeError(cause, {
          operation: "Stop audio playback",
          recovery: "Play the file again, then stop it once more.",
        }),
      ),
    );
  }, []);
  const removeVoiceImport = useCallback(
    (item: ImportedTranscription) => {
      const current = liveRuntime.current;
      if (!current) return;
      setVoiceError("");
      void (async () => {
        if (voicePlaybackId === item.id)
          await current.voiceStudio.stopPlayback();
        await current.voiceImports.remove(item.id);
        await FileSystem.deleteAsync(item.audioUri, { idempotent: true });
        return current.voiceImports.list();
      })()
        .then(setVoiceImports)
        .catch((cause: unknown) =>
          setVoiceError(
            describeError(cause, {
              operation: "Delete imported audio",
              recovery: "Try deleting the file again.",
            }),
          ),
        );
    },
    [voicePlaybackId],
  );
  const testVoiceSample = useCallback(() => {
    const current = liveRuntime.current;
    if (!current) return;
    setVoiceError("");
    void current.voiceStudio
      .readAloud(
        resolveReadAloudTarget(voicePrefsRef.current, undefined),
        "Hello. This is how your selected voice will read replies aloud.",
        voicePrefsRef.current.locale,
      )
      .catch((cause: unknown) =>
        setVoiceError(
          describeError(cause, {
            operation: "Test the selected voice",
            recovery:
              "Pick another engine or install the voice pack, then test again.",
          }),
        ),
      );
  }, []);
  const openHeaderVoice = useCallback(() => {
    const prefs = voicePrefsRef.current;
    const ready = speakingVoiceReady({
      engine: prefs.engine,
      installedModelIds: mobileSpeech.snapshot().installedModelIds,
      voiceId: prefs.voiceId,
      hasCloudKey:
        prefs.engine === "elevenlabs"
          ? prefs.elevenLabsKeyRef.length > 0
          : prefs.engine === "xai"
            ? prefs.xaiKeyRef.length > 0
            : false,
    });
    setVoiceRoute(voiceEntry(ready).step);
  }, []);
  const saveVoiceKey = useCallback(
    async (provider: "elevenlabs" | "xai", secret: string) => {
      const current = liveRuntime.current;
      if (!current) return;
      const ref = await storeVoiceProviderKey(
        current.secrets,
        provider,
        secret,
      );
      saveVoicePrefs(
        provider === "elevenlabs"
          ? { elevenLabsKeyRef: ref }
          : { xaiKeyRef: ref },
      );
    },
    [saveVoicePrefs],
  );
  return {
    voicePrefs,
    voicePrefsRef,
    voiceRoute,
    setVoiceRoute,
    callListening,
    voiceImports,
    voiceImportBusy,
    voicePlaybackId,
    voiceError,
    setVoiceError,
    voiceNotice,
    voicePersonas,
    voiceConnections,
    voiceWhisper,
    saveVoicePrefs,
    bindPersonaVoice,
    importVoiceFile,
    playVoiceImport,
    stopVoicePlayback,
    removeVoiceImport,
    testVoiceSample,
    openHeaderVoice,
    saveVoiceKey,
  };
}
