import { SpeechPanel } from "../../../features/speech/screen";
import { VoiceSettingsPanel } from "../../../features/voice/screen";
import { speechLanguages, speechVoices } from "../../../platform/speech";
import { type useDictationState } from "./dictation-state";
import { useChatShell } from "./shell";
import { type useVoiceState } from "./voice-state";

type VoiceState = ReturnType<typeof useVoiceState>;
type DictationState = ReturnType<typeof useDictationState>;

/** Voices: dictation language and autosend, and imported recordings with their transcripts. */
export function VoicesPage(props: {
  voice: VoiceState;
  dictation: DictationState;
}) {
  const { phone, closePage } = useChatShell();
  const { voiceImports, voicePlaybackId, playVoiceImport, stopVoicePlayback } =
    props.voice;
  const {
    dictationPrefs,
    dictationAvailability,
    dictationLocales,
    saveDictationPrefs,
  } = props.dictation;
  return (
    <SpeechPanel
      {...(!phone ? { onClose: closePage } : {})}
      dictation={{
        statusText:
          dictationAvailability === "ready"
            ? "Dictation is ready. Tap Dictate above the message box."
            : dictationAvailability === "permission"
              ? "Dictation needs microphone and speech recognition access. Tap Dictate to try again, or allow it in Settings."
              : dictationAvailability === "unavailable"
                ? "Dictation uses the iPhone's system speech recognizer, which this platform does not expose."
                : "Checking dictation availability…",
        locales: dictationLocales,
        selectedLocale: dictationPrefs.locale,
        autosend: dictationPrefs.autosend,
        onLocaleChange: (locale) => saveDictationPrefs({ locale }),
        onAutosendChange: (autosend) => saveDictationPrefs({ autosend }),
      }}
      transcripts={voiceImports}
      playingId={voicePlaybackId}
      onPlayTranscript={(item) => {
        const match = voiceImports.find((row) => row.id === item.id);
        if (match) playVoiceImport(match);
      }}
      onStopTranscript={stopVoicePlayback}
    />
  );
}

/** Voice settings: the reading voice, its engine and keys, persona voices and imported audio. */
export function VoiceSettingsPage(props: {
  voice: VoiceState;
  dictation: DictationState;
}) {
  const {
    voicePrefs,
    voiceImports,
    voiceImportBusy,
    voicePlaybackId,
    voiceError,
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
    saveVoiceKey,
  } = props.voice;
  const { dictationLocales } = props.dictation;
  return (
    <VoiceSettingsPanel
      prefs={voicePrefs}
      onPrefsChange={saveVoicePrefs}
      voices={speechVoices.map((voice) => ({
        id: voice.id,
        name: voice.name,
      }))}
      locales={speechLanguages.map((language) => language.tag)}
      recognitionLocales={dictationLocales}
      personas={voicePersonas}
      cloudConnections={voiceConnections}
      onBinding={bindPersonaVoice}
      imports={voiceImports}
      whisper={{
        phase: voiceWhisper.phase,
        progress: voiceWhisper.progress,
        message: voiceWhisper.message,
        installed: voiceWhisper.installedModelIds.length > 0,
      }}
      busy={voiceImportBusy}
      playingId={voicePlaybackId}
      error={voiceError}
      notice={voiceNotice}
      onImport={importVoiceFile}
      onPlay={playVoiceImport}
      onStopPlayback={stopVoicePlayback}
      onRemove={removeVoiceImport}
      onTestVoice={testVoiceSample}
      onSaveKey={saveVoiceKey}
    />
  );
}
