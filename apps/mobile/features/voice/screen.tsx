import { useState, useSyncExternalStore } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { List, ProgressBar, Text, useTheme } from "react-native-paper";
import {
  NativeButton,
  NativeDropdown,
  NativeInput,
  NativeSurface,
  useWorkspaceLayout,
  Tappable,
  VisibleListItem,
  VisibleSwitch as Switch,
} from "@locallab/ui-native-primitives";
import { mobileSpeech } from "../../platform/speech";
import { whisperTranscription } from "../../platform/whisper";
import { KOKORO_VOICES } from "./kokoro";
import {
  personaVoiceChoices,
  recognitionRows,
  speakOptions,
  TEST_VOICE_DETAIL,
  voiceHome,
  whisperDeleteCopy,
} from "./home";
import { deleteSharedPackWarning } from "./packs";
import {
  chosenSecondsLabel,
  setListeningSeconds,
  setPauseSeconds,
  TIMING_SECTION,
} from "./timing";
import type { VoiceKeyProvider } from "./keys";
import {
  effectiveVoiceControls,
  VOICE_ENGINE_CAPABILITIES,
  type ImportedTranscription,
  type PersonaVoicePatchInput,
  type VoiceEngineId,
  type VoicePreferences,
} from "./index";
import { useAnnouncedState } from "../feedback/notice";

export interface VoiceStudioPersona {
  readonly id: string;
  readonly name: string;
  readonly voice: {
    readonly engine: VoiceEngineId | undefined;
    readonly voiceId: string | undefined;
    readonly connectionId: string | undefined;
    readonly rate: number | undefined;
  };
}

export interface VoiceStudioConnectionOption {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
}

export interface VoiceSettingsPanelProps {
  prefs: VoicePreferences;
  onPrefsChange(update: Partial<VoicePreferences>): void;
  voices: readonly { id: string; name: string }[];
  locales: readonly string[];
  recognitionLocales?: readonly string[];
  personas: readonly VoiceStudioPersona[];
  cloudConnections: readonly VoiceStudioConnectionOption[];
  onBinding(personaId: string, patch: PersonaVoicePatchInput): void;
  imports: readonly ImportedTranscription[];
  whisper: {
    phase: string;
    progress: number | null;
    message: string;
    installed: boolean;
  };
  busy: boolean;
  playingId: string | null;
  error: string;
  notice: string;
  onImport(): void;
  onPlay(item: ImportedTranscription): void;
  onStopPlayback(): void;
  onRemove(item: ImportedTranscription): void;
  onTestVoice(): void;
  onSaveKey?(provider: VoiceKeyProvider, key: string): Promise<void>;
}

type VoiceSheet = "home" | "speak" | "packs" | "recognition" | "hearing";

function engineLabel(engine: VoiceEngineId): string {
  return VOICE_ENGINE_CAPABILITIES[engine].label;
}

function SecondsSlider(props: {
  label: string;
  hint: string;
  milliseconds: number;
  min: number;
  max: number;
  onChange(seconds: number): void;
}) {
  const [width, setWidth] = useState(1);
  const seconds = props.milliseconds / 1000;
  const fraction = Math.min(
    1,
    Math.max(0, (seconds - props.min) / (props.max - props.min)),
  );
  const choose = (x: number) => {
    const ratio = Math.min(1, Math.max(0, x / Math.max(1, width)));
    props.onChange(Math.round(props.min + ratio * (props.max - props.min)));
  };
  return (
    <View>
      <Text variant="titleSmall">{props.label}</Text>
      <Text
        accessibilityLabel={`${props.label} ${chosenSecondsLabel(props.milliseconds)}`}
      >
        {chosenSecondsLabel(props.milliseconds)}
      </Text>
      <Text variant="bodySmall">{props.hint}</Text>
      <View
        accessibilityRole="adjustable"
        accessibilityLabel={props.label}
        accessibilityValue={{
          min: props.min,
          max: props.max,
          now: Math.round(seconds),
          text: chosenSecondsLabel(props.milliseconds),
        }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(event) => choose(event.nativeEvent.locationX)}
        onResponderMove={(event) => choose(event.nativeEvent.locationX)}
        style={styles.slider}
      >
        <View style={styles.track} />
        <View style={[styles.thumb, { left: `${fraction * 100}%` }]} />
      </View>
    </View>
  );
}

/**
 * Voice settings: speaking and listening ready lights, how replies are
 * spoken, and how the microphone is understood. Chat owns the saved
 * preferences; pack and Whisper files are read from the on-device stores.
 */
export function VoiceSettingsPanel(props: VoiceSettingsPanelProps) {
  const theme = useTheme();
  const { phone } = useWorkspaceLayout();
  const { prefs, onPrefsChange } = props;
  const speech = useSyncExternalStore(
    mobileSpeech.subscribe,
    mobileSpeech.snapshot,
    mobileSpeech.snapshot,
  );
  const whisperFiles = useSyncExternalStore(
    whisperTranscription.subscribe,
    whisperTranscription.snapshot,
    whisperTranscription.snapshot,
  );
  const [sheet, setSheet] = useState<VoiceSheet>("home");
  const [timingOpen, setTimingOpen] = useState<boolean>(
    TIMING_SECTION.expanded,
  );
  const [keyDraft, setKeyDraft] = useState({ elevenlabs: "", xai: "" });
  const [localError, setLocalError] = useAnnouncedState("", "error");
  const home = voiceHome({
    prefs,
    installedModelIds: speech.installedModelIds,
    whisperInstalledIds: whisperFiles.installedModelIds,
  });
  const controls = effectiveVoiceControls(prefs);
  const languages = recognitionRows(props.recognitionLocales ?? []);
  const whisperId =
    whisperFiles.installedModelIds.find((id) => id.startsWith("whisper-")) ??
    "";
  const listeningBusy =
    props.whisper.phase === "downloading" ||
    props.whisper.phase === "loading" ||
    props.whisper.phase === "transcribing";
  const saveKey = (provider: VoiceKeyProvider) => {
    const secret = keyDraft[provider].trim();
    if (!secret || !props.onSaveKey) return;
    setLocalError("");
    void props
      .onSaveKey(provider, secret)
      .then(() => setKeyDraft((current) => ({ ...current, [provider]: "" })))
      .catch((cause: unknown) => {
        setLocalError(
          cause instanceof Error
            ? cause.message
            : "The key could not be saved.",
        );
      });
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[
        styles.content,
        phone ? styles.phoneContent : styles.desktopContent,
      ]}
    >
      <Text accessibilityRole="header" variant="headlineSmall">
        Voice settings
      </Text>
      <Text variant="bodyMedium">{home.subtitle}</Text>
      {props.error || localError ? (
        <Text
          testID="voice-settings-error"
          accessibilityLiveRegion="polite"
          variant="bodySmall"
          style={{ color: theme.colors.error }}
        >
          {localError || props.error}
        </Text>
      ) : null}
      {props.notice ? (
        <Text
          testID="voice-settings-notice"
          accessibilityLiveRegion="polite"
          variant="bodySmall"
          style={{ color: theme.colors.primary }}
        >
          {props.notice}
        </Text>
      ) : null}

      {sheet !== "home" ? (
        <NativeButton
          accessibilityLabel="Back to voice settings"
          onPress={() => setSheet("home")}
        >
          Back
        </NativeButton>
      ) : null}

      {sheet === "speak" ? (
        <NativeSurface accessibilityLabel="How I speak" style={styles.card}>
          <Text accessibilityRole="header" variant="titleMedium">
            How I speak
          </Text>
          {speakOptions().map((option) => (
            <Tappable
              key={option.id}
              accessibilityRole="button"
              accessibilityLabel={option.label}
              accessibilityState={{ selected: prefs.engine === option.id }}
              onPress={() => onPrefsChange({ engine: option.id })}
              style={styles.choice}
            >
              <Text variant="titleSmall">
                {option.label}
                {prefs.engine === option.id ? " · Selected" : ""}
              </Text>
              <Text variant="bodySmall">{option.detail}</Text>
            </Tappable>
          ))}
          <NativeInput
            label="ElevenLabs API key"
            accessibilityLabel="ElevenLabs API key"
            value={keyDraft.elevenlabs}
            secureTextEntry
            onChangeText={(elevenlabs) =>
              setKeyDraft((current) => ({ ...current, elevenlabs }))
            }
          />
          <NativeButton
            accessibilityLabel="Save ElevenLabs key"
            onPress={() => saveKey("elevenlabs")}
          >
            Save ElevenLabs key
          </NativeButton>
          <NativeInput
            label="Grok API key"
            accessibilityLabel="Grok API key"
            value={keyDraft.xai}
            secureTextEntry
            onChangeText={(xai) =>
              setKeyDraft((current) => ({ ...current, xai }))
            }
          />
          <NativeButton
            accessibilityLabel="Save Grok key"
            onPress={() => saveKey("xai")}
          >
            Save Grok key
          </NativeButton>
        </NativeSurface>
      ) : null}

      {sheet === "packs" ? (
        <NativeSurface accessibilityLabel="Voice packs" style={styles.card}>
          <Text variant="bodyMedium">{home.packs.note}</Text>
          {home.packs.rows.map((row) => (
            <View key={row.id} style={styles.choice}>
              <Text variant="titleSmall">
                {row.label}
                {row.ready ? " · Voice ready" : ""}
              </Text>
              <Text variant="bodySmall">
                {row.engine} · {row.sizeLabel}
              </Text>
              {row.ready && row.shared ? (
                <Text variant="bodySmall">{home.packs.deleteWarning}</Text>
              ) : null}
              {row.ready ? (
                <NativeButton
                  tone="danger"
                  accessibilityLabel={`Delete ${row.label} voice pack`}
                  textColor={theme.colors.error}
                  onPress={() => {
                    setLocalError("");
                    void mobileSpeech
                      .remove(row.modelId)
                      .catch((cause: unknown) => {
                        setLocalError(
                          cause instanceof Error
                            ? cause.message
                            : "The voice pack could not be deleted.",
                        );
                      });
                  }}
                >
                  Delete
                </NativeButton>
              ) : (
                <NativeButton
                  accessibilityLabel={`Download ${row.label}`}
                  onPress={() => {
                    setLocalError("");
                    void mobileSpeech
                      .install(row.modelId)
                      .catch((cause: unknown) => {
                        setLocalError(
                          cause instanceof Error
                            ? cause.message
                            : "The voice pack could not be downloaded.",
                        );
                      });
                  }}
                >
                  Download
                </NativeButton>
              )}
            </View>
          ))}
        </NativeSurface>
      ) : null}

      {sheet === "recognition" ? (
        <NativeSurface
          accessibilityLabel="Recognition language"
          style={styles.card}
        >
          <Text variant="bodySmall">{home.recognitionDetail}</Text>
          {languages.length === 0 ? (
            <Text variant="bodyMedium">
              The system recognizer has not reported any languages on this
              device.
            </Text>
          ) : (
            languages.map((language) => (
              <Tappable
                key={language.code}
                accessibilityRole="button"
                accessibilityLabel={language.label}
                accessibilityState={{
                  selected: prefs.recognitionLocale === language.code,
                }}
                onPress={() =>
                  onPrefsChange({ recognitionLocale: language.code })
                }
                style={styles.choice}
              >
                <Text>
                  {language.label}
                  {prefs.recognitionLocale === language.code
                    ? " · Selected"
                    : ""}
                </Text>
              </Tappable>
            ))
          )}
        </NativeSurface>
      ) : null}

      {sheet === "hearing" ? (
        <NativeSurface accessibilityLabel="How I hear you" style={styles.card}>
          {home.hearingOptions.map((option) => (
            <Tappable
              key={option.id}
              accessibilityRole="button"
              accessibilityLabel={option.label}
              accessibilityState={{ selected: prefs.hearing === option.id }}
              onPress={() => onPrefsChange({ hearing: option.id })}
              style={styles.choice}
            >
              <Text variant="titleSmall">
                {option.label}
                {prefs.hearing === option.id ? " · Selected" : ""}
              </Text>
              <Text variant="bodySmall">{option.detail}</Text>
            </Tappable>
          ))}
          <Text variant="bodySmall">{home.fallbackNote}</Text>
        </NativeSurface>
      ) : null}

      {sheet === "home" ? (
        <>
          <View style={styles.readyRow}>
            <NativeSurface
              accessibilityLabel={home.speaking.title}
              style={styles.readyCard}
              testID="voice-speaking-card"
            >
              <Text variant="titleSmall">
                {home.speaking.ready ? "✓ " : ""}
                {home.speaking.title}
              </Text>
              <Text variant="bodySmall">{home.speaking.detail}</Text>
            </NativeSurface>
            <NativeSurface
              accessibilityLabel={home.listening.title}
              style={styles.readyCard}
              testID="voice-listening-card"
            >
              <Text variant="titleSmall">
                {home.listening.ready ? "✓ " : ""}
                {home.listening.title}
              </Text>
              {home.listening.note ? (
                <Text variant="bodySmall">{home.listening.note}</Text>
              ) : null}
            </NativeSurface>
          </View>

          <NativeSurface accessibilityLabel="Speaking" style={styles.card}>
            <Text accessibilityRole="header" variant="titleMedium">
              Speaking
            </Text>
            <View style={styles.switchRow}>
              <Switch
                value={prefs.autoRead}
                onValueChange={(autoRead) => onPrefsChange({ autoRead })}
                accessibilityLabel="Auto-read responses"
              />
              <View style={styles.switchText}>
                <Text variant="bodyMedium">Auto-read responses</Text>
                <Text variant="bodySmall">{home.autoReadDetail}</Text>
              </View>
            </View>
            <Tappable
              accessibilityRole="button"
              accessibilityLabel="How I speak"
              onPress={() => setSheet("speak")}
            >
              <Text variant="titleSmall">How I speak</Text>
              <Text variant="bodySmall">
                {home.howISpeak.label}. {home.howISpeak.detail}
              </Text>
            </Tappable>
            <Tappable
              accessibilityRole="button"
              accessibilityLabel="Voice packs"
              onPress={() => setSheet("packs")}
            >
              <Text variant="titleSmall">Voice packs</Text>
              <Text variant="bodySmall">{home.packs.summary}</Text>
            </Tappable>
            <NativeDropdown
              label="Kokoro Voice"
              value={prefs.voiceId || "af_bella"}
              options={KOKORO_VOICES.map((voice) => ({
                value: voice.id ?? voice.name,
                label: voice.name,
              }))}
              disabled={props.busy}
              onChange={(voiceId) => onPrefsChange({ voiceId })}
            />
            <Text variant="bodySmall">
              {home.kokoroVoice.name}
              {home.testVoice.detail ? ` · ${TEST_VOICE_DETAIL}` : ""}
            </Text>
            <NativeButton
              mode="contained"
              icon="volume-high"
              disabled={props.busy}
              accessibilityLabel="Test Voice"
              testID="voice-test-button"
              onPress={props.onTestVoice}
            >
              Test Voice
            </NativeButton>
          </NativeSurface>

          <NativeSurface accessibilityLabel="Listening" style={styles.card}>
            <Text accessibilityRole="header" variant="titleMedium">
              Listening
            </Text>
            <Tappable
              accessibilityRole="button"
              accessibilityLabel="Recognition language"
              onPress={() => setSheet("recognition")}
            >
              <Text variant="titleSmall">Recognition language</Text>
              <Text variant="bodySmall">
                {languages.find(
                  (language) => language.code === prefs.recognitionLocale,
                )?.label || "System default"}
                . {home.recognitionDetail}
              </Text>
            </Tappable>
            <Tappable
              accessibilityRole="button"
              accessibilityLabel="How I hear you"
              onPress={() => setSheet("hearing")}
            >
              <Text variant="titleSmall">How I hear you</Text>
              <Text variant="bodySmall">
                {prefs.hearing === "whisper"
                  ? "On-device Whisper"
                  : "On this device"}
              </Text>
            </Tappable>
            <Text variant="titleSmall">Listening model</Text>
            <Text variant="bodySmall">{home.listening.modelLine}</Text>
            <Text variant="bodySmall">{home.fallbackNote}</Text>
            <View style={styles.switchRow}>
              <Switch
                value={prefs.autoSend}
                onValueChange={(autoSend) => onPrefsChange({ autoSend })}
                accessibilityLabel="Auto-send after speech"
              />
              <View style={styles.switchText}>
                <Text>Auto-send after speech</Text>
                <Text variant="bodySmall">
                  Automatically send message when speech recognition ends.
                </Text>
              </View>
            </View>
            <View style={styles.switchRow}>
              <Switch
                value={prefs.continuous}
                onValueChange={(continuous) => onPrefsChange({ continuous })}
                accessibilityLabel="Continuous conversation"
              />
              <View style={styles.switchText}>
                <Text>Continuous conversation</Text>
                <Text variant="bodySmall">
                  Automatically start listening after response is read aloud.
                </Text>
              </View>
            </View>
            <Tappable
              accessibilityRole="button"
              accessibilityLabel={home.timingTitle}
              onPress={() => setTimingOpen((open) => !open)}
            >
              <Text variant="titleSmall">{home.timingTitle}</Text>
              <Text variant="bodySmall">{TIMING_SECTION.hint}</Text>
            </Tappable>
            {timingOpen ? (
              <View style={styles.choice}>
                <NativeDropdown
                  label="Speech Speed"
                  value={String(controls.rate ?? 1)}
                  options={VOICE_ENGINE_CAPABILITIES[prefs.engine].rates.map(
                    (rate) => ({
                      value: String(rate),
                      label: `${rate}x`,
                    }),
                  )}
                  disabled={props.busy}
                  onChange={(rate) => onPrefsChange({ rate: Number(rate) })}
                />
                {VOICE_ENGINE_CAPABILITIES[prefs.engine].pitch ? (
                  <NativeDropdown
                    label="Pitch"
                    value={String(controls.pitch ?? 1)}
                    options={[0.5, 0.75, 1, 1.25, 1.5, 2].map((pitch) => ({
                      value: String(pitch),
                      label: `${pitch}x`,
                    }))}
                    disabled={props.busy}
                    onChange={(pitch) =>
                      onPrefsChange({ pitch: Number(pitch) })
                    }
                  />
                ) : null}
                <Text variant="bodySmall">
                  {deleteSharedPackWarning().warning}
                </Text>
                <NativeButton
                  tone="danger"
                  accessibilityLabel="Delete Kokoro model"
                  textColor={theme.colors.error}
                  onPress={() => {
                    setLocalError("");
                    void mobileSpeech
                      .remove("kokoro-v1")
                      .catch((cause: unknown) => {
                        setLocalError(
                          cause instanceof Error
                            ? cause.message
                            : "Kokoro could not be deleted.",
                        );
                      });
                  }}
                >
                  Delete Kokoro model
                </NativeButton>
                <SecondsSlider
                  label="Pause before send"
                  hint="How long to wait after you stop talking."
                  milliseconds={prefs.silenceTimeoutMs}
                  min={1}
                  max={84}
                  onChange={(seconds) =>
                    onPrefsChange({
                      silenceTimeoutMs: setPauseSeconds(seconds),
                    })
                  }
                />
                <SecondsSlider
                  label="Listening limit"
                  hint="Longest stretch before the mic restarts."
                  milliseconds={prefs.maxListeningMs}
                  min={5}
                  max={300}
                  onChange={(seconds) =>
                    onPrefsChange({
                      maxListeningMs: setListeningSeconds(seconds),
                    })
                  }
                />
                <Text variant="bodySmall">
                  {whisperId
                    ? whisperDeleteCopy(whisperId)
                    : "No Whisper model is downloaded."}
                </Text>
                <NativeButton
                  tone="danger"
                  accessibilityLabel="Delete selected Whisper model"
                  disabled={!whisperId}
                  textColor={theme.colors.error}
                  onPress={() => {
                    if (!whisperId) return;
                    setLocalError("");
                    void whisperTranscription
                      .remove(whisperId)
                      .catch((cause: unknown) => {
                        setLocalError(
                          cause instanceof Error
                            ? cause.message
                            : "The Whisper model could not be deleted.",
                        );
                      });
                  }}
                >
                  Delete selected Whisper model
                </NativeButton>
              </View>
            ) : null}
            <Text variant="bodySmall">{home.quickTip}</Text>
          </NativeSurface>
        </>
      ) : null}

      <NativeSurface
        accessibilityLabel="Transcribed audio files"
        style={styles.card}
      >
        <Text accessibilityRole="header" variant="titleMedium">
          Transcribe an audio file
        </Text>
        <Text variant="bodySmall">
          {props.whisper.installed
            ? "Pick a recording and Whisper turns it into text on this device. The audio stays playable here afterwards."
            : "Download a Whisper model in Voices to transcribe files."}
        </Text>
        {listeningBusy ? (
          <View testID="voice-import-progress">
            {props.whisper.progress !== null ? (
              <ProgressBar
                progress={Math.min(1, Math.max(0, props.whisper.progress))}
              />
            ) : null}
            <Text variant="bodySmall">{props.whisper.message}</Text>
          </View>
        ) : null}
        <NativeButton
          mode="outlined"
          icon="file-document-outline"
          disabled={props.busy || listeningBusy}
          accessibilityLabel="Choose an audio file to transcribe"
          testID="voice-import-file"
          onPress={props.onImport}
        >
          Import audio
        </NativeButton>
        {props.imports.length === 0 ? (
          <Text
            variant="bodySmall"
            style={{ color: theme.colors.onSurfaceVariant }}
          >
            No imported recordings yet.
          </Text>
        ) : null}
        {props.imports.map((item) => (
          <VisibleListItem
            key={item.id}
            testID={`voice-import-row-${item.id}`}
            title={item.name}
            titleNumberOfLines={1}
            description={
              item.text
                ? `${item.text.slice(0, 140)}${item.text.length > 140 ? "…" : ""}`
                : "Transcription failed; the audio is still playable."
            }
            descriptionNumberOfLines={2}
            right={() => (
              <View style={styles.rowActions}>
                <NativeButton
                  compact
                  mode={props.playingId === item.id ? "text" : "outlined"}
                  icon={props.playingId === item.id ? "stop" : "play"}
                  accessibilityLabel={
                    props.playingId === item.id
                      ? `Stop playing ${item.name}`
                      : `Play ${item.name}`
                  }
                  testID={
                    props.playingId === item.id
                      ? `voice-stop-${item.id}`
                      : `voice-play-${item.id}`
                  }
                  onPress={() =>
                    props.playingId === item.id
                      ? props.onStopPlayback()
                      : props.onPlay(item)
                  }
                >
                  {props.playingId === item.id ? "Stop" : "Play"}
                </NativeButton>
                <NativeButton
                  tone="danger"
                  compact
                  mode="text"
                  icon="trash-can-outline"
                  disabled={props.busy}
                  accessibilityLabel={`Delete ${item.name}`}
                  testID={`voice-delete-${item.id}`}
                  onPress={() => props.onRemove(item)}
                >
                  Delete
                </NativeButton>
              </View>
            )}
          />
        ))}
      </NativeSurface>

      <NativeSurface
        accessibilityLabel="Persona voice bindings"
        style={styles.card}
      >
        <Text accessibilityRole="header" variant="titleMedium">
          Per-Persona voices
        </Text>
        <Text variant="bodySmall">
          A persona can follow the global voice or pick a provider, voice, and
          speed.
        </Text>
        {props.personas.length === 0 ? (
          <Text
            variant="bodySmall"
            style={{ color: theme.colors.onSurfaceVariant }}
          >
            Add a Persona to bind a dedicated voice to it.
          </Text>
        ) : null}
        {props.personas.map((persona) => {
          const cloud =
            persona.voice.engine === "elevenlabs" ||
            persona.voice.engine === "xai";
          return (
            <View
              key={persona.id}
              testID={`voice-persona-${persona.id}`}
              style={styles.personaBlock}
            >
              <Text variant="titleSmall">{persona.name}</Text>
              <Text variant="bodySmall">
                {persona.voice.engine
                  ? `${engineLabel(persona.voice.engine)}${persona.voice.voiceId ? ` · ${persona.voice.voiceId}` : ""}`
                  : "Use global voice settings"}
              </Text>
              <NativeDropdown
                label="Voice"
                value={persona.voice.engine ?? "global"}
                options={personaVoiceChoices().map((choice) => ({
                  value: choice.id,
                  label: choice.label,
                }))}
                disabled={props.busy}
                onChange={(engine) =>
                  props.onBinding(persona.id, {
                    engine:
                      engine === "global" ? null : (engine as VoiceEngineId),
                    ...(engine === "global"
                      ? { connectionId: null, voiceId: null }
                      : {}),
                  })
                }
              />
              <NativeDropdown
                label="Kokoro voice"
                value={persona.voice.voiceId || "global-voice"}
                options={[
                  { value: "global-voice", label: "Use global voice setting" },
                  ...KOKORO_VOICES.map((voice) => ({
                    value: voice.id ?? voice.name,
                    label: voice.name,
                  })),
                ]}
                disabled={props.busy}
                onChange={(voiceId) =>
                  props.onBinding(persona.id, {
                    voiceId: voiceId === "global-voice" ? null : voiceId,
                  })
                }
              />
              <NativeDropdown
                label="Speech Speed"
                value={
                  persona.voice.rate === undefined
                    ? "global"
                    : String(persona.voice.rate)
                }
                options={[
                  { value: "global", label: "Use global speed" },
                  ...[0.75, 1, 1.15, 1.3, 1.5].map((rate) => ({
                    value: String(rate),
                    label: `${rate}x`,
                  })),
                ]}
                disabled={props.busy}
                onChange={(value) =>
                  props.onBinding(persona.id, {
                    rate: value === "global" ? null : Number(value),
                  })
                }
              />
              {cloud ? (
                <NativeDropdown
                  label="API connection"
                  value={persona.voice.connectionId ?? "choose"}
                  options={[
                    {
                      value: "choose",
                      label: "Choose a saved connection…",
                      detail: "Connections saved with an API key",
                    },
                    ...props.cloudConnections
                      .filter(
                        (connection) =>
                          connection.kind === persona.voice.engine,
                      )
                      .map((connection) => ({
                        value: connection.id,
                        label: connection.name,
                      })),
                  ]}
                  disabled={props.busy}
                  onChange={(connectionId) => {
                    if (connectionId === "choose") return;
                    props.onBinding(persona.id, { connectionId });
                  }}
                />
              ) : null}
            </View>
          );
        })}
      </NativeSurface>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { gap: 16, paddingBottom: 48 },
  phoneContent: { paddingHorizontal: 16, paddingTop: 12 },
  desktopContent: { paddingHorizontal: 24, paddingTop: 16, maxWidth: 720 },
  card: { gap: 12, padding: 16 },
  readyRow: { flexDirection: "row", gap: 12 },
  readyCard: { flex: 1, gap: 6, padding: 12 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  choice: { gap: 4 },
  // Fills the row beside the switch so a long description wraps, not clips.
  switchText: { flex: 1, gap: 4 },
  rowActions: { flexDirection: "row", alignItems: "center", gap: 4 },
  personaBlock: { gap: 8 },
  slider: { height: 36, justifyContent: "center" },
  track: { height: 4, borderRadius: 2, backgroundColor: "#d0d0d0" },
  thumb: {
    position: "absolute",
    width: 20,
    height: 20,
    marginLeft: -10,
    borderRadius: 10,
    backgroundColor: "#6750a4",
  },
});
