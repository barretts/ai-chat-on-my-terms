import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Image,
  Platform,
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import {
  Badge,
  Dialog,
  Portal,
  useTheme,
  type MD3Theme,
} from "react-native-paper";
import {
  VisibleIconButton as IconButton,
  VisibleButton as Button,
  NativeButton,
  useWorkspaceLayout,
  Tappable,
  VisibleSwitch as Switch,
  VisibleChip as Chip,
} from "@locallab/ui-native-primitives";
import type { ReactNode } from "react";
import { PhoneSheet } from "../../themes/phone-sheet";
import type { StudioPaperTheme } from "../../themes";
import { ErrorNotice } from "../../diagnostics/error-notice";
import { searchPillCopy } from "../../tool-settings/tool-calling";
import { describeError } from "../../diagnostics/errors";
import {
  DEFAULT_COMPOSER_PREFERENCES,
  makeComposerPayload,
  mergeDictationText,
  resolveComposerPreferences,
  sendWasAccepted,
} from "./index";
import {
  TRANSCRIBE_AUDIO_CAPTION,
  attachSheetRows,
  enterKeyAction,
  formatTranscriptText,
  insertTranscriptIntoDraft,
  transcribeCanStart,
} from "../core";
import { useAppearanceBehavior } from "../../appearance-behavior/provider";
import { visibleSuggestions } from "../../appearance-behavior/look";
import { composerSendGlyph, subscribeSendGlyph } from "../../themes/studio";
import type { ToolPillModel } from "../../transcript/core/thread";
import type {
  ComposerAttachment,
  ComposerMode,
  ComposerPreferenceStore,
  ComposerPreferences,
  ComposerSendIntent,
  DictationOutcome,
} from "./index";
import { notifyUnwired } from "../../feedback/notice";

export interface ComposerStarter {
  id: string;
  title: string;
  prompt: string;
}

export interface ComposerTool {
  id: string;
  label: string;
  description?: string;
}

export interface AdvancedComposerProps {
  onSend: ComposerSendIntent;
  onSendError?: (message: string) => void;
  preferences?: ComposerPreferenceStore;
  starters?: readonly ComposerStarter[];
  tools?: readonly ComposerTool[];
  onPickAttachment?: () => Promise<ComposerAttachment | null>;
  onPickPhoto?: () => Promise<ComposerAttachment | null>;
  onTakePhoto?: () => Promise<ComposerAttachment | null>;
  onPickImageFile?: () => Promise<ComposerAttachment | null>;
  onPickDocument?: () => Promise<ComposerAttachment | null>;
  onTranscribe?: (input: {
    file: { name: string; uri: string };
    timestamps: boolean;
    granularity: "phrases" | "words";
    language: "auto";
  }) => Promise<{
    text: string;
    segments?: readonly { text: string; startMs?: number }[];
  }>;
  onRemoveAttachment?: (attachment: ComposerAttachment) => Promise<void> | void;
  toolPills?: readonly ToolPillModel[];
  searchUnavailableReason?: string;
  onDictate?: (handlers: {
    onPartial: (text: string) => void;
  }) => Promise<DictationOutcome>;
  onDictateStop?: () => void;
  onDictateCancel?: () => void;
  /** Persisted explicit choice; finalized text sends exactly once. */
  dictationAutosend?: boolean;
  /** Shown instead of a recording control when dictation is not possible. */
  dictationUnavailableReason?: string;
  onStop?: () => void | Promise<void>;
  isWorking?: boolean;
  errorMessage?: string;
  sendUnavailableReason?: string;
  /** Unsent text to restore when returning to a conversation. */
  initialDraft?: string;
  promptRevision?: {
    text: string;
    consume(): void;
    save(text: string): Promise<void>;
  };
  /** Called with the current unsent text so the host can keep it per conversation. */
  onDraftChange?: (draft: string) => void;
  toolsCollapsed?: boolean;
  onToolsCollapsedChange?: (collapsed: boolean) => void;
  onOpenWebSettings?: () => void;
  chatEmpty?: boolean;
}

export function AdvancedComposer({
  onSend,
  onSendError,
  preferences,
  starters = [],
  tools = [],
  onPickAttachment,
  onPickPhoto,
  onTakePhoto,
  onPickImageFile,
  onPickDocument,
  onTranscribe,
  onRemoveAttachment,
  toolPills,
  searchUnavailableReason,
  onDictate,
  onDictateStop,
  onDictateCancel,
  dictationAutosend,
  dictationUnavailableReason,
  onStop,
  isWorking = false,
  errorMessage,
  sendUnavailableReason,
  initialDraft = "",
  promptRevision,
  onDraftChange,
  toolsCollapsed = false,
  onToolsCollapsedChange,
  onOpenWebSettings,
  chatEmpty = false,
}: AdvancedComposerProps) {
  const theme = useTheme<StudioPaperTheme>();
  const layout = useWorkspaceLayout();
  const appearance = useAppearanceBehavior();
  const look = appearance.look;
  const [sendGlyph, setSendGlyph] = useState(composerSendGlyph);
  useEffect(
    () => subscribeSendGlyph(() => setSendGlyph(composerSendGlyph())),
    [],
  );
  const phoneReturnSends = enterKeyAction(look.enterKey, false) === "send";
  const hardwareReturnSends = enterKeyAction(look.enterKey, true) === "send";
  const suggestionPhrases = visibleSuggestions(look.suggestions, chatEmpty);
  const phoneInputMaxHeight = layout.compact ? 88 : 112;
  const styles = useMemo(() => createStyles(theme.colors), [theme.colors]);
  const [prefs, setPrefs] = useState<ComposerPreferences>(
    DEFAULT_COMPOSER_PREFERENCES,
  );
  const [preferencesLoaded, setPreferencesLoaded] = useState(!preferences);
  const [draft, setDraft] = useState(initialDraft);
  const [revision, setRevision] = useState<{
    previousDraft: string;
    save(text: string): Promise<void>;
  } | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const draftListener = useRef(onDraftChange);
  draftListener.current = onDraftChange;
  useEffect(() => {
    draftListener.current?.(revision?.previousDraft ?? draft);
  }, [draft, revision]);
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [selectedTools, setSelectedTools] = useState<string[]>([]);
  const [searchEnabled, setSearchEnabled] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [removingAttachment, setRemovingAttachment] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [phoneToolsOpen, setPhoneToolsOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [transcribeOpen, setTranscribeOpen] = useState(false);
  const [audioFile, setAudioFile] = useState<{
    name: string;
    uri: string;
  } | null>(null);
  const [includeTimestamps, setIncludeTimestamps] = useState(true);
  const [timestampGranularity, setTimestampGranularity] = useState<
    "phrases" | "words"
  >("phrases");
  const [transcribing, setTranscribing] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [phoneInputHeight, setPhoneInputHeight] = useState(46);
  const [dictating, setDictating] = useState(false);
  const [dictationPreview, setDictationPreview] = useState("");
  const [dictationError, setDictationError] = useState("");
  const phoneInputRef = useRef<TextInput>(null);
  useEffect(() => {
    if (!promptRevision) return;
    const previousDraft = draftRef.current;
    setRevision((previous) => ({
      previousDraft: previous?.previousDraft ?? previousDraft,
      save: promptRevision.save,
    }));
    setDraft(promptRevision.text);
    phoneInputRef.current?.focus();
    promptRevision.consume();
  }, [promptRevision]);
  useLayoutEffect(() => {
    if (!layout.phone) return;
    if (Platform.OS === "web") {
      const input = phoneInputRef.current as unknown as {
        style?: { height: string };
        scrollHeight?: number;
      } | null;
      if (!input?.style) return;
      input.style.height = "auto";
      const height = Math.min(
        phoneInputMaxHeight,
        Math.max(46, input.scrollHeight ?? 46),
      );
      input.style.height = `${height}px`;
      setPhoneInputHeight(height);
    } else if (!draft) {
      setPhoneInputHeight(46);
    }
  }, [
    draft,
    layout.phone,
    layout.width,
    layout.fontScale,
    phoneInputMaxHeight,
  ]);
  const busy = sending || isWorking || removingAttachment;

  useEffect(() => {
    let active = true;
    setPreferencesLoaded(!preferences);
    void preferences
      ?.load()
      .then((stored) => {
        if (active) setPrefs(resolveComposerPreferences(stored));
      })
      .catch((cause) => {
        if (active)
          setSendError(
            describeError(cause, {
              operation: "Load writing preferences",
              recovery:
                "Default writing options are active. Reopen Writing options to retry saving preferences.",
            }),
          );
      })
      .finally(() => {
        if (active) setPreferencesLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [preferences]);

  const updatePreferences = useCallback(
    (update: Partial<ComposerPreferences>) => {
      const next = { ...prefs, ...update };
      setPrefs(next);
      void preferences?.save(next).catch((cause) => {
        setSendError(
          describeError(cause, {
            operation: "Save writing preference",
            recovery:
              "Choose the option again to retry. It may reset after reopening the app.",
          }),
        );
      });
    },
    [prefs, preferences],
  );

  const send = useCallback(
    async (overrideText?: string) => {
      if (revision && overrideText !== undefined) return false;
      const edit = revision;
      const payload = edit
        ? null
        : makeComposerPayload(
            overrideText ?? draft,
            attachments,
            searchEnabled &&
              (!toolPills ||
                toolPills.some(
                  (pill) => pill.id === "search" && pill.sendsSearch,
                )),
            selectedTools.filter(
              (id) =>
                !toolPills ||
                id !== "code" ||
                toolPills.some((pill) => pill.id === "code" && pill.runsCode),
            ),
          );
      if (busy || (edit ? !draft.trim() : !payload || sendUnavailableReason))
        return false;
      Keyboard.dismiss();
      setSending(true);
      setSendError("");
      try {
        if (edit) {
          await edit.save(draft.trim());
          setDraft(edit.previousDraft);
          setRevision(null);
          return true;
        }
        if (!payload) return false;
        const result = await onSend(payload);
        if (!sendWasAccepted(result)) {
          if (!onSendError)
            setSendError(
              "The response failed. Your draft is preserved; review the error and retry.",
            );
          return false;
        }
        setDraft((current) =>
          current === (overrideText ?? draft) ? "" : current,
        );
        setAttachments((current) =>
          current.filter(
            (item) => !payload.attachments.some((sent) => sent.id === item.id),
          ),
        );
        setSearchEnabled(false);
        setSelectedTools([]);
        return true;
      } catch (error) {
        const message = describeError(error, {
          operation: edit ? "Save prompt edit" : "Send message",
          recovery: edit
            ? "Your changes are still in the composer. Try saving again."
            : error &&
                typeof error === "object" &&
                "code" in error &&
                error.code === "context-full"
              ? "Adjust the persona or Chat settings, then retry. Your draft is preserved."
              : "Check the selected connection or phone model, then retry. Your draft is preserved.",
        });
        if (onSendError) onSendError(message);
        else setSendError(message);
        return false;
      } finally {
        setSending(false);
      }
    },
    [
      attachments,
      busy,
      revision,
      draft,
      onSend,
      onSendError,
      searchEnabled,
      selectedTools,
      sendUnavailableReason,
      toolPills,
    ],
  );

  const rememberAttachment = (selected: ComposerAttachment | null) => {
    if (!selected) return;
    setAttachments((current) =>
      current.some((item) => item.id === selected.id)
        ? current
        : [...current, selected],
    );
    setAttachOpen(false);
  };
  const pickAttachRow = useCallback(
    async (id: string) => {
      if (busy) return;
      if (id === "transcribe") {
        setAttachOpen(false);
        setAudioFile(null);
        setTranscribeOpen(true);
        return;
      }
      const pick =
        id === "photo-library"
          ? (onPickPhoto ?? onPickAttachment)
          : id === "take-photo"
            ? (onTakePhoto ?? onPickAttachment)
            : id === "image-files"
              ? (onPickImageFile ?? onPickAttachment)
              : (onPickDocument ?? onPickAttachment);
      if (!pick) return;
      rememberAttachment(await pick());
    },
    [
      busy,
      onPickAttachment,
      onPickDocument,
      onPickImageFile,
      onPickPhoto,
      onTakePhoto,
    ],
  );
  const chooseAudio = useCallback(async () => {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ["audio/*"],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (picked.canceled) return;
    const asset = picked.assets[0];
    if (!asset) return;
    setAudioFile({ name: asset.name, uri: asset.uri });
  }, []);
  const runTranscribe = useCallback(async () => {
    if (
      !transcribeCanStart(audioFile) ||
      !audioFile ||
      !onTranscribe ||
      transcribing
    )
      return;
    setTranscribing(true);
    try {
      const result = await onTranscribe({
        file: audioFile,
        timestamps: includeTimestamps,
        granularity: timestampGranularity,
        language: "auto",
      });
      const text = formatTranscriptText({
        text: result.text,
        timestamps: includeTimestamps,
        granularity: timestampGranularity,
        ...(result.segments ? { segments: result.segments } : {}),
      });
      setDraft((current) => insertTranscriptIntoDraft(current, text));
      setTranscribeOpen(false);
      setAudioFile(null);
    } catch (cause) {
      setSendError(
        describeError(cause, {
          operation: "Transcribe audio",
          recovery: "Choose the audio file again and retry.",
        }),
      );
    } finally {
      setTranscribing(false);
    }
  }, [
    audioFile,
    includeTimestamps,
    onTranscribe,
    timestampGranularity,
    transcribing,
  ]);

  const dictate = useCallback(async () => {
    if (!onDictate || busy || dictating) return;
    setDictating(true);
    setDictationPreview("");
    setDictationError("");
    const outcome = await onDictate({
      onPartial: (text) => setDictationPreview(text),
    });
    setDictating(false);
    setDictationPreview("");
    if (outcome.status === "final") {
      const merged = mergeDictationText(draftRef.current, outcome.text);
      if (merged !== draftRef.current) {
        setDraft(merged);
        // Autosend is an explicit persisted choice; send guards double sends.
        if (dictationAutosend) void send(merged);
      }
    } else if (outcome.status === "error") {
      setDictationError(outcome.message);
    }
  }, [busy, dictating, dictationAutosend, onDictate, send]);

  const selectMode = (mode: ComposerMode) => {
    updatePreferences({ mode });
    void appearance.updateLook({ legacyComposer: mode === "compact" });
  };
  const sendStarter = (prompt: string) => {
    setDraft(prompt);
    void send(prompt);
  };
  const searchWillRun = toolPills
    ? toolPills.some((pill) => pill.id === "search" && pill.sendsSearch)
    : searchEnabled;
  const searchOffCopy = searchPillCopy({ webSearch: false, searxng: false });

  return (
    <View
      style={[
        styles.container,
        !look.legacyComposer && styles.shine,
        layout.phone && {
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderTopWidth: 0,
          backgroundColor: theme.colors.background,
        },
      ]}
    >
      {revision ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ flex: 1, color: theme.colors.onSurfaceVariant }}>
            Editing your prompt
          </Text>
          <Button
            compact
            disabled={busy}
            contentStyle={{ minHeight: 44 }}
            onPress={() => {
              setDraft(revision.previousDraft);
              setRevision(null);
            }}
          >
            Cancel edit
          </Button>
        </View>
      ) : null}
      <Portal>
        <Dialog
          visible={optionsOpen}
          onDismiss={() => setOptionsOpen(false)}
          style={
            layout.phone
              ? { maxHeight: "85%" }
              : {
                  borderRadius: 0,
                  borderWidth: 2,
                  borderColor: theme.colors.outline,
                  backgroundColor: theme.colors.surface,
                  maxWidth: 480,
                  width: "90%",
                  alignSelf: "center",
                }
          }
        >
          <Dialog.Title
            style={
              layout.phone
                ? undefined
                : {
                    color: theme.colors.onPrimary,
                    backgroundColor: theme.colors.primary,
                    margin: 0,
                    padding: 14,
                    fontSize: 18,
                  }
            }
          >
            Writing options
          </Dialog.Title>
          <Dialog.Content style={{ paddingTop: 14 }}>
            {!searchUnavailableReason ? (
              <Text style={[styles.actionText, { marginBottom: 12 }]}>
                {searchWillRun
                  ? "Web search sends this message to your selected search service. Page reading sends public links to Jina Reader. Both need internet; your model API key is never shared."
                  : searchOffCopy.explanation}
              </Text>
            ) : null}
            {layout.phone ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  minHeight: 44,
                  gap: 12,
                }}
              >
                <Text style={{ color: theme.colors.onSurface, fontSize: 16 }}>
                  Enter key
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant }}>
                  {look.enterKey === "auto"
                    ? "Auto"
                    : look.enterKey === "send"
                      ? "Send"
                      : "New line"}
                </Text>
              </View>
            ) : (
              <View style={styles.toolbar}>
                <View style={styles.segment} accessibilityLabel="Composer mode">
                  <ModeButton
                    label="Shine"
                    selected={!look.legacyComposer}
                    disabled={!preferencesLoaded}
                    onPress={() => selectMode("shine")}
                  />
                  <ModeButton
                    label="Compact"
                    selected={look.legacyComposer}
                    disabled={!preferencesLoaded}
                    onPress={() => selectMode("compact")}
                  />
                </View>
                <Tappable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: look.suggestions }}
                  aria-checked={look.suggestions}
                  disabled={!preferencesLoaded}
                  onPress={() =>
                    void appearance.updateLook({
                      suggestions: !look.suggestions,
                    })
                  }
                  testID="composer-starters-toggle"
                  style={styles.optionToggle}
                >
                  <Text style={styles.actionText}>
                    {look.suggestions ? "Starters on" : "Starters off"}
                  </Text>
                </Tappable>
                <Tappable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: look.enterKey === "send" }}
                  aria-checked={look.enterKey === "send"}
                  disabled={!preferencesLoaded}
                  onPress={() => {
                    const order = ["auto", "send", "newline"] as const;
                    const next =
                      order[
                        (order.indexOf(look.enterKey) + 1) % order.length
                      ] ?? "auto";
                    void appearance.updateLook({ enterKey: next });
                  }}
                  testID="composer-return-toggle"
                  style={styles.optionToggle}
                >
                  <Text style={styles.actionText}>
                    {look.enterKey === "auto"
                      ? "Enter key Auto"
                      : look.enterKey === "send"
                        ? "Enter key Send"
                        : "Enter key New line"}
                  </Text>
                </Tappable>
              </View>
            )}
          </Dialog.Content>
          <Dialog.Actions>
            <NativeButton
              accessibilityLabel="Done with writing options"
              onPress={() => setOptionsOpen(false)}
            >
              Done
            </NativeButton>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      {suggestionPhrases.length > 0 ? (
        <ScrollView
          horizontal
          testID="suggestion-pills"
          contentContainerStyle={styles.chips}
        >
          {suggestionPhrases.map((phrase) => (
            <Tappable
              accessibilityRole="button"
              disabled={busy}
              key={phrase}
              onPress={() => sendStarter(phrase)}
              style={styles.chip}
              testID={`suggestion-pill-${phrase}`}
            >
              <Text style={styles.chipText}>{phrase}</Text>
            </Tappable>
          ))}
        </ScrollView>
      ) : null}

      {attachments.length > 0 ? (
        <View style={styles.chips}>
          {attachments.map((attachment) => (
            <Tappable
              accessibilityLabel={`Remove ${attachment.name}`}
              accessibilityRole="button"
              disabled={busy}
              key={attachment.id}
              onPress={() =>
                void (async () => {
                  setRemovingAttachment(true);
                  try {
                    await onRemoveAttachment?.(attachment);
                    setAttachments((current) =>
                      current.filter((item) => item.id !== attachment.id),
                    );
                  } catch (cause) {
                    setSendError(
                      describeError(cause, {
                        operation: "Remove draft attachment",
                        recovery:
                          "Tap the attachment again to retry removal. It remains attached until removal succeeds.",
                      }),
                    );
                  } finally {
                    setRemovingAttachment(false);
                  }
                })()
              }
              style={styles.chip}
            >
              <Text style={styles.chipText}>{attachment.name} ×</Text>
            </Tappable>
          ))}
        </View>
      ) : null}

      <ComposerToolsPanel
        phone={layout.phone}
        visible={layout.phone ? phoneToolsOpen : !toolsCollapsed}
        onClose={() => setPhoneToolsOpen(false)}
      >
        <Chip
          accessibilityRole="button"
          accessibilityLabel="Writing options"
          accessibilityState={{ expanded: optionsOpen }}
          onPress={() => {
            Keyboard.dismiss();
            setPhoneToolsOpen(false);
            setOptionsOpen(!optionsOpen);
          }}
          style={layout.phone ? { minHeight: 44 } : styles.chip}
          icon="cog-outline"
        >
          {layout.phone ? "Writing options" : "Options"}
        </Chip>
        {onPickAttachment || onPickPhoto || onTakePhoto ? (
          <ActionChip
            label="Attach"
            disabled={busy}
            onPress={() => {
              Keyboard.dismiss();
              setPhoneToolsOpen(false);
              setAttachOpen(true);
            }}
          />
        ) : null}
        {toolPills?.map((pill) => {
          const shown =
            pill.id === "search"
              ? searchPillCopy({ webSearch: pill.sendsSearch, searxng: false })
              : null;
          // Only the Search pill does anything when pressed; the others
          // report a state, so they are announced and behave as disabled.
          const inert = !(pill.id === "search" && pill.sendsSearch);
          return (
            <Tappable
              key={pill.id}
              accessibilityRole="button"
              accessibilityLabel={shown?.text ?? pill.explanation ?? pill.label}
              accessibilityState={{ selected: pill.active, disabled: inert }}
              disabled={inert}
              disabledReason={
                pill.explanation
                  ? `${pill.label}: ${pill.explanation}`
                  : `${pill.label} shows a state here; it is not a switch.`
              }
              onPress={() => setSearchEnabled((value) => !value)}
              style={[
                styles.chip,
                styles.pill,
                !pill.active && { opacity: 0.72 },
              ]}
              testID={`tool-pill-${pill.id}`}
            >
              <Text style={styles.chipText}>
                {shown
                  ? shown.text
                  : `${pill.label}${pill.explanation ? ` — ${pill.explanation}` : ""}`}
              </Text>
            </Tappable>
          );
        })}
        {onDictate ? (
          dictating ? (
            <View style={styles.chips}>
              <ActionChip
                label="Stop"
                icon="stop-circle-outline"
                onPress={() =>
                  onDictateStop
                    ? onDictateStop()
                    : notifyUnwired("Stop dictation")
                }
                testID="advanced-composer-dictation-stop"
              />
              <ActionChip
                label="Cancel"
                icon="close"
                onPress={() =>
                  onDictateCancel
                    ? onDictateCancel()
                    : notifyUnwired("Cancel dictation")
                }
                testID="advanced-composer-dictation-cancel"
              />
            </View>
          ) : (
            <ActionChip
              label="Dictate"
              disabled={busy}
              onPress={() => void dictate()}
              testID="advanced-composer-dictate"
            />
          )
        ) : null}
        {!onDictate && dictationUnavailableReason ? (
          <Text style={styles.actionText}>{dictationUnavailableReason}</Text>
        ) : null}
        {!searchUnavailableReason && !toolPills ? (
          <ToolToggle
            phone={layout.phone}
            label={searchEnabled ? "Search" : searchOffCopy.label}
            description={
              searchEnabled
                ? "Find fresh information for this reply"
                : (searchOffCopy.explanation ?? searchOffCopy.text)
            }
            selected={searchEnabled}
            disabled={busy}
            onPress={() => setSearchEnabled((value) => !value)}
            testID="composer-search-chip"
          />
        ) : null}
        {tools.map((tool) => {
          const selected = selectedTools.includes(tool.id);
          return (
            <ToolToggle
              phone={layout.phone}
              label={tool.label}
              {...(tool.description ? { description: tool.description } : {})}
              selected={selected}
              disabled={busy}
              key={tool.id}
              onPress={() =>
                setSelectedTools((current) =>
                  selected
                    ? current.filter((id) => id !== tool.id)
                    : [...current, tool.id],
                )
              }
              testID={`composer-tool-${tool.id}`}
            />
          );
        })}
        {onOpenWebSettings ? (
          <Button
            icon="web"
            accessibilityLabel="Web research settings"
            onPress={() => {
              setPhoneToolsOpen(false);
              onOpenWebSettings();
            }}
          >
            Web settings
          </Button>
        ) : null}
      </ComposerToolsPanel>

      {dictating ? (
        <Text
          style={styles.preview}
          accessibilityLiveRegion="polite"
          testID="advanced-composer-dictation-preview"
        >
          {dictationPreview || "Listening…"}
        </Text>
      ) : null}
      {dictationError ? (
        <Text style={styles.error} testID="advanced-composer-dictation-error">
          {dictationError}
        </Text>
      ) : null}
      {errorMessage || sendError ? (
        <ErrorNotice message={errorMessage || sendError} />
      ) : null}
      {layout.phone && sendUnavailableReason && draft.trim() ? (
        <Text
          style={{
            color: theme.colors.onSurfaceVariant,
            fontSize: 14,
            lineHeight: 20,
            paddingHorizontal: 8,
          }}
        >
          {sendUnavailableReason}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputRow,
          layout.phone && {
            padding: 4,
            borderWidth: 1,
            borderColor: inputFocused
              ? (theme.studio?.focusRing ?? theme.colors.primary)
              : theme.colors.outlineVariant,
            borderRadius: 28,
            backgroundColor: theme.colors.surface,
            alignItems: "flex-end",
            gap: 4,
          },
        ]}
      >
        {layout.phone ? (
          <View>
            <IconButton
              icon="plus"
              accessibilityLabel="Show message tools"
              onPress={() => {
                Keyboard.dismiss();
                setPhoneToolsOpen(true);
              }}
              style={{ margin: 0, width: 44, height: 44 }}
            />
            {searchEnabled || selectedTools.length ? (
              <Badge
                size={18}
                accessibilityLabel={`${Number(searchEnabled) + selectedTools.length} message tools selected`}
                style={{
                  position: "absolute",
                  right: 1,
                  top: 1,
                  backgroundColor: theme.colors.primary,
                  color: theme.colors.onPrimary,
                }}
              >
                {Number(searchEnabled) + selectedTools.length}
              </Badge>
            ) : null}
          </View>
        ) : onToolsCollapsedChange ? (
          <Tappable
            accessibilityRole="button"
            accessibilityLabel={
              toolsCollapsed ? "Show message tools" : "Hide message tools"
            }
            accessibilityState={{ expanded: !toolsCollapsed }}
            onPress={() => onToolsCollapsedChange(!toolsCollapsed)}
            style={{
              minWidth: 44,
              minHeight: 44,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Text style={{ color: theme.colors.primary, fontWeight: "700" }}>
              {toolsCollapsed ? "+" : "−"}
              {toolsCollapsed && (searchEnabled || selectedTools.length > 0)
                ? ` ${Number(searchEnabled) + selectedTools.length}`
                : ""}
            </Text>
          </Tappable>
        ) : null}
        {onPickAttachment || onPickPhoto || onTakePhoto ? (
          <IconButton
            icon="paperclip"
            accessibilityLabel="Attach File"
            onPress={() => {
              Keyboard.dismiss();
              setAttachOpen(true);
            }}
            style={{ margin: 0, width: 44, height: 44 }}
          />
        ) : null}
        {layout.phone ? (
          <TextInput
            ref={phoneInputRef}
            numberOfLines={Platform.OS === "web" ? 1 : undefined}
            multiline
            placeholder="Message"
            placeholderTextColor={theme.colors.onSurfaceVariant}
            selectionColor={theme.colors.primary}
            accessibilityLabel="Message"
            testID="advanced-composer-input"
            value={draft}
            onChangeText={setDraft}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            onContentSizeChange={(event) =>
              setPhoneInputHeight(
                Math.min(
                  phoneInputMaxHeight,
                  Math.max(46, event.nativeEvent.contentSize.height),
                ),
              )
            }
            editable={!isWorking}
            blurOnSubmit={phoneReturnSends}
            submitBehavior={phoneReturnSends ? "submit" : "newline"}
            returnKeyType={phoneReturnSends ? "send" : "default"}
            onSubmitEditing={() => {
              if (phoneReturnSends) void send();
            }}
            style={{
              flex: 1,
              minHeight: 46,
              maxHeight: phoneInputMaxHeight,
              height: Math.min(phoneInputHeight, phoneInputMaxHeight),
              paddingHorizontal: 4,
              paddingVertical: 11,
              color: theme.colors.onSurface,
              fontSize: 17,
              lineHeight: 24,
              fontFamily: theme.fonts.bodyLarge.fontFamily,
              letterSpacing: 0,
              textAlignVertical: "top",
              ...(Platform.OS === "web" ? { outlineWidth: 0 } : {}),
            }}
          />
        ) : (
          <TextInput
            accessibilityLabel="Message"
            // React Native Web uses blurOnSubmit; native uses the explicit submission behavior.
            blurOnSubmit={hardwareReturnSends}
            submitBehavior={
              Platform.OS === "web"
                ? undefined
                : hardwareReturnSends
                  ? "submit"
                  : "newline"
            }
            editable={!isWorking}
            multiline
            onChangeText={setDraft}
            onSubmitEditing={() => {
              if (hardwareReturnSends) void send();
            }}
            placeholder="Message"
            placeholderTextColor={theme.colors.onSurfaceVariant}
            selectionColor={theme.colors.primary}
            returnKeyType={hardwareReturnSends ? "send" : "default"}
            style={[styles.input, look.legacyComposer && styles.compactInput]}
            testID="advanced-composer-input"
            value={draft}
          />
        )}
        {layout.phone ? (
          <IconButton
            icon={
              isWorking && onStop
                ? "stop"
                : revision
                  ? "check"
                  : sendGlyph.startsWith("file:") ||
                      sendGlyph.startsWith("data:")
                    ? { uri: sendGlyph }
                    : sendGlyph
            }
            mode="contained"
            containerColor={
              isWorking && onStop ? theme.colors.error : theme.colors.primary
            }
            iconColor={
              isWorking && onStop
                ? theme.colors.onError
                : theme.colors.onPrimary
            }
            style={{ borderRadius: 24, width: 44, height: 44, margin: 0 }}
            accessibilityLabel={
              isWorking && onStop
                ? "Stop response"
                : revision
                  ? "Save edited prompt"
                  : "Send message"
            }
            testID={
              isWorking && onStop
                ? "advanced-composer-stop"
                : "advanced-composer-send"
            }
            disabledReason={
              busy
                ? "Still working on the last action. Try again in a moment."
                : sendUnavailableReason || "Type a message first."
            }
            disabled={
              !(isWorking && onStop) &&
              (busy ||
                (revision
                  ? !draft.trim()
                  : Boolean(sendUnavailableReason) ||
                    (!draft.trim() && attachments.length === 0)))
            }
            onPress={() => {
              if (isWorking && onStop) void onStop();
              else void send();
            }}
          />
        ) : isWorking && onStop ? (
          <Tappable
            accessibilityRole="button"
            accessibilityLabel="Stop response"
            onPress={() => void onStop()}
            style={styles.sendButton}
            testID="advanced-composer-stop"
          >
            <Text style={styles.sendText}>Stop</Text>
          </Tappable>
        ) : (
          <Tappable
            accessibilityRole="button"
            accessibilityLabel="Send message"
            accessibilityState={{
              disabled: busy || (!draft.trim() && attachments.length === 0),
              busy: sending,
            }}
            disabled={busy || (!draft.trim() && attachments.length === 0)}
            onPress={() => void send()}
            style={[styles.sendButton, busy && styles.disabled]}
            testID="advanced-composer-send"
          >
            {sendGlyph !== "arrow-up" &&
            (sendGlyph.startsWith("file:") || sendGlyph.startsWith("data:")) ? (
              <Image
                source={{ uri: sendGlyph }}
                accessibilityLabel="Send"
                style={{ width: 22, height: 22 }}
              />
            ) : (
              <Text style={styles.sendText}>
                {sending ? "Sending…" : "Send"}
              </Text>
            )}
          </Tappable>
        )}
      </View>
      <Portal>
        <Dialog visible={attachOpen} onDismiss={() => setAttachOpen(false)}>
          <Dialog.Title>Attach File</Dialog.Title>
          <Dialog.Content>
            {attachSheetRows().map((row) => (
              <Tappable
                key={row.id}
                accessibilityRole="button"
                accessibilityLabel={row.label}
                onPress={() => void pickAttachRow(row.id)}
                style={{ minHeight: 48, justifyContent: "center" }}
              >
                <Text>{row.label}</Text>
                {row.caption ? (
                  <Text style={styles.actionText}>{row.caption}</Text>
                ) : null}
              </Tappable>
            ))}
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setAttachOpen(false)}>Cancel</Button>
          </Dialog.Actions>
        </Dialog>
        <Dialog
          visible={transcribeOpen}
          onDismiss={() => setTranscribeOpen(false)}
        >
          <Dialog.Title>Transcribe audio</Dialog.Title>
          <Dialog.Content>
            <Text style={styles.actionText}>{TRANSCRIBE_AUDIO_CAPTION}</Text>
            <Button onPress={() => void chooseAudio()}>
              {audioFile ? audioFile.name : "Choose audio file"}
            </Button>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                minHeight: 44,
              }}
            >
              <Text>Include timestamps</Text>
              <Switch
                value={includeTimestamps}
                onValueChange={setIncludeTimestamps}
                accessibilityLabel="Include timestamps"
              />
            </View>
            <Text style={styles.actionText}>
              Phrase-level timing for subtitles.
            </Text>
            <View style={styles.chips}>
              {(["phrases", "words"] as const).map((choice) => (
                <Tappable
                  key={choice}
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: timestampGranularity === choice,
                  }}
                  onPress={() => setTimestampGranularity(choice)}
                  style={styles.chip}
                >
                  <Text>{choice === "phrases" ? "Phrases" : "Words"}</Text>
                </Tappable>
              ))}
            </View>
            <Text>Language: Auto-detect</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setTranscribeOpen(false)}>Cancel</Button>
            <Button
              disabled={
                !transcribeCanStart(audioFile) || transcribing || !onTranscribe
              }
              onPress={() => void runTranscribe()}
            >
              Transcribe
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

function ToolToggle({
  phone,
  label,
  selected,
  disabled,
  onPress,
  testID,
  description,
}: {
  phone: boolean;
  label: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
  testID: string;
  description?: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme.colors), [theme.colors]);
  if (phone)
    return (
      <View
        style={{
          width: "100%",
          minHeight: 48,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <View style={{ flex: 1, paddingRight: 12, gap: 4 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 16 }}>
            {label}
          </Text>
          {description ? (
            <Text
              style={{
                color: theme.colors.onSurfaceVariant,
                fontSize: 13,
                lineHeight: 18,
              }}
            >
              {description}
            </Text>
          ) : null}
        </View>
        <Switch
          accessibilityLabel={label}
          value={selected}
          disabled={disabled}
          onValueChange={onPress}
          testID={testID}
        />
      </View>
    );
  return (
    <Tappable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      aria-checked={selected}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, selected && styles.selectedChip]}
      testID={testID}
    >
      <Text style={selected ? styles.selectedText : styles.chipText}>
        {label}
      </Text>
    </Tappable>
  );
}

function ComposerToolsPanel({
  phone,
  visible,
  onClose,
  children,
}: {
  phone: boolean;
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!phone)
    return visible ? (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ flexDirection: "row", gap: 6 }}
        style={{ flexGrow: 0 }}
      >
        {children}
      </ScrollView>
    ) : null;
  return (
    <PhoneSheet
      testID="message-tools"
      title="Message tools"
      visible={visible}
      onClose={onClose}
      closeLabel="Close message tools"
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {children}
      </View>
    </PhoneSheet>
  );
}

function ModeButton({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme.colors), [theme.colors]);
  return (
    <Tappable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.modeButton,
        selected && styles.selectedChip,
        disabled && styles.disabled,
      ]}
    >
      <Text style={selected ? styles.selectedText : styles.chipText}>
        {label}
      </Text>
    </Tappable>
  );
}

function ActionChip({
  label,
  disabled = false,
  onPress,
  icon,
  testID,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
  icon?: string;
  testID?: string;
}) {
  const theme = useTheme();
  const { phone } = useWorkspaceLayout();
  const styles = useMemo(() => createStyles(theme.colors), [theme.colors]);
  if (phone)
    return (
      <Chip
        style={{ minHeight: 44 }}
        disabled={disabled}
        onPress={onPress}
        {...(testID === undefined ? {} : { testID })}
        icon={icon ?? (label === "Attach" ? "paperclip" : "microphone")}
      >
        {label}
      </Chip>
    );
  return (
    <Tappable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      {...(testID === undefined ? {} : { testID })}
      style={[styles.chip, disabled && styles.disabled]}
    >
      <Text style={styles.chipText}>{label}</Text>
    </Tappable>
  );
}

const createStyles = (colors: MD3Theme["colors"]) =>
  StyleSheet.create({
    container: {
      paddingHorizontal: 12,
      paddingTop: 8,
      paddingBottom: 6,
      gap: 6,
      borderTopWidth: 2,
      borderTopColor: colors.outline,
      backgroundColor: colors.surface,
    },
    shine: {
      backgroundColor: colors.elevation.level1,
    },
    toolbar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexWrap: "wrap",
    },
    segment: {
      flexDirection: "row",
      gap: 2,
      padding: 3,
      borderRadius: 0,
      backgroundColor: colors.surfaceVariant,
    },
    modeButton: {
      borderRadius: 0,
      minHeight: 40,
      justifyContent: "center",
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    actionText: { color: colors.onSurfaceVariant, fontSize: 12 },
    optionToggle: {
      minHeight: 44,
      justifyContent: "center",
      paddingHorizontal: 10,
      borderWidth: 1,
      borderColor: colors.outline,
    },
    chipText: { color: colors.onSurface },
    selectedText: { color: colors.onSecondaryContainer },
    chips: { flexDirection: "row", gap: 6 },
    preview: {
      color: colors.onSurfaceVariant,
      fontSize: 14,
      fontStyle: "italic",
      paddingHorizontal: 8,
    },
    chip: {
      borderWidth: 1,
      borderColor: colors.outline,
      borderRadius: 0,
      minHeight: 40,
      justifyContent: "center",
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    // A long explanation wraps inside the sheet instead of running off it.
    pill: { maxWidth: "100%", minHeight: 44 },
    selectedChip: {
      backgroundColor: colors.secondaryContainer,
      borderColor: colors.secondary,
    },
    inputRow: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: 8,
      borderWidth: 1,
      borderColor: colors.outline,
      backgroundColor: colors.surface,
      borderRadius: 0,
      padding: 6,
    },
    input: {
      flex: 1,
      minHeight: 42,
      maxHeight: 128,
      paddingHorizontal: 8,
      paddingVertical: 9,
      color: colors.onSurface,
      fontSize: 16,
    },
    compactInput: {
      minHeight: 36,
      maxHeight: 88,
      paddingVertical: 5,
      fontSize: 15,
    },
    sendButton: {
      minHeight: 44,
      justifyContent: "center",
      borderRadius: 0,
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
    },
    sendText: { color: colors.onPrimary, fontWeight: "600" },
    disabled: { opacity: 0.45 },
    error: { color: colors.error, paddingHorizontal: 8 },
  });
