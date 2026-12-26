import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { chatStartupError } from "./startup-errors";
import { ErrorNotice } from "../../features/diagnostics/error-notice";
import { describeError } from "../../features/diagnostics/errors";
import { DiagnosticsScreen } from "../../features/diagnostics/screen";
import { traceLog } from "../../features/diagnostics/trace-log";
import {
  AccessibilityInfo,
  ActivityIndicator,
  AppState,
  BackHandler,
  Image,
  Keyboard,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import {
  chatPageLabels,
  chatPageParam,
  readSettingsStart,
  readChatPage,
  type ChatPage,
} from "./navigation";
import { isDesktopBridge } from "../../platform/desktop/bridge";
import { openConnectionCatalog } from "./connection-catalog";
import { testSavedCloudConnection } from "./cloud-connection-test";
import { seedDefaultChatConnection } from "./default-chat-connection";
import { devGroupLabBaseUrl, devGroupLabChoice } from "./dev-group-lab";
import {
  discoverRegisteredModelContext,
  modelContextKey,
  supportsContextDiscovery,
} from "./model-context";
import { openMobileDatabase } from "../../platform/database-open";
import { retryMobileDatabaseOpen } from "../../platform/database-retry";
import { memoryModelControlPrompt } from "./persona-memory";
import {
  readPersonaModelSettings,
  resolvePersonaModelBinding,
} from "@locallab/personas-bindings";
import { SQLiteGroupConfigStore } from "@locallab/groups-config";
import { GroupSetupPanel } from "../../features/group-setup/screen";
import {
  groupModelChoices,
  type GroupModelChoice,
} from "../../features/group-setup";
import { createMediaRuntime, type MediaRuntime } from "../media/providers";
import { MediaPanel } from "../../features/media/screen";
import { DEFAULT_WORKFLOW as DEFAULT_MEDIA_WORKFLOW } from "../../features/media";
import { onChatTurnCompleted } from "@locallab/chat-media-hooks";
import type { PersonaGroupIntent } from "@locallab/personas-library";
import { createLocalChatPort } from "../../platform/local-chat-provider";
import { createAppleModelChatPort } from "../../platform/apple-model";
import { createId as createChatId } from "../../platform/crypto";
import {
  providerFetch,
  researchProviderFetch,
} from "../../platform/provider-fetch";
import {
  requestNetworkSharing,
  requestResearchSharing,
} from "../../platform/network-sharing-state";
import { writeClipboardMarkdown } from "../../platform/clipboard";
import { SpeechPanel } from "../../features/speech/screen";
import { selectedTranscriptionModel } from "../../features/speech/ladder";
import {
  mobileSpeech,
  speechLanguages,
  speechVoices,
} from "../../platform/speech";
import { listInstalledModels } from "../../platform/model-download";
import { aboutYouPrompt, loadAboutYou } from "../../features/data/about";
import { recordModelTiming } from "../../features/data/analytics";
import { createReplyTimer } from "../../features/data/reply-timing";
import {
  dataScreenTarget,
  platformScreenHref,
} from "../../features/connections/settings-root";
import {
  createGenerationSession,
  type GenerationSession,
} from "../../platform/generation-session";
import { recoverInterruptedChatRuns } from "./recovery";
import {
  Appbar,
  Dialog,
  Divider,
  Icon,
  List,
  Modal,
  Portal,
  Text,
  useTheme,
  type MD3Theme,
} from "react-native-paper";
import {
  VisibleIconButton as IconButton,
  VisibleButton as Button,
  NativeButton,
  useWorkspaceLayout,
  Tappable,
  VisibleListItem,
  VisibleSegmentedButtons as SegmentedButtons,
  VisibleListAccordion,
  containerEdgeColor,
} from "@locallab/ui-native-primitives";
import { SQLiteOnboardingRepository } from "../../features/onboarding";
import type { CapabilityMap, ProviderPort } from "@locallab/contracts/ports";
import type { FetchLike } from "@locallab/network-http";
import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import { AdvancedChatEngine } from "@locallab/chat-engine-advanced";
import { isOutputLimitFinish } from "@locallab/contracts/run-events";
import {
  ToolLoopEngine,
  ToolRegistry,
  SQLiteToolInvocationStore,
} from "@locallab/tools-engine";
import {
  compactHistory,
  conservativeTokenCount,
  ContextBudgetError,
  localCompactSummary,
  OMISSION_NOTE,
  STOP_SEND_ERROR,
} from "@locallab/context";
import {
  fitPhotoToPhysicalBatch,
  visionTokensFromBytes,
} from "@locallab/attachments";
import {
  SQLiteWorkspaceFiles,
  createWorkspaceTools,
  validateWorkspacePath,
} from "../../features/workspace-files";
import { WorkspaceFilesScreen } from "../../features/workspace-files/screen";
import {
  WORKSPACE_FILES_TOOL,
  workspaceFileIntent,
  requestsWorkspaceTools,
  workspaceDocumentInstruction,
} from "./workspace-file-intent";
import {
  withWorkspaceFileOutput,
  withVerifiedWorkspaceFileSave,
} from "./workspace-file-output";
import { ProviderPersonaGenerator } from "@locallab/personas-generator";
import { mobileArchiveZip } from "./archives/zip";
import {
  createSQLiteChatFeatureBindings,
  toRecoverableChatError,
  chatFailureCause,
  ChatAttachmentIntakeError,
} from "@locallab/chat-integration";
import { SQLiteGenerationLifecycle } from "@locallab/generation-lifecycle-ios";
import { createWidgetSnapshotPublisher } from "../../features/widgets-ios/snapshot-publisher";
import { republishStoredWidgets } from "../../features/widgets-ios/prompts";
import {
  bindLiveActivityPersistence,
  generationHost,
  liveActivityEnabled,
  loadLiveActivity,
  rememberGenerationHost,
  saveLiveActivity,
  showGenerationActivity,
} from "../../features/live-activity/preference";
import type { ContextPolicy } from "@locallab/context";
import { SQLiteChatHistory } from "@locallab/chat-history";
import { createOpenAIResponsesProvider } from "@locallab/provider-openai-first-run";
import type { BlobStore } from "@locallab/storage-blobs";
import { createNativeMobileSecretStore } from "../../platform/secrets";
import { openMobileBlobStore } from "../../platform/files";
import { AdvancedComposer } from "../../features/composer/advanced/composer";
import {
  SQLiteComposerPreferenceStore,
  type ComposerSendPayload,
} from "../../features/composer/advanced";
import {
  DEFAULT_DICTATION_PREFERENCES,
  DictationController,
  SQLiteDictationPreferenceStore,
  resolveDictationPreferences,
  type DictationPreferences,
} from "./dictation";
import { dictationInput } from "../audio/dictation-input";
import {
  VoiceSettingsPanel,
  type VoiceStudioPersona,
} from "../../features/voice/screen";
import {
  createVoiceStudio,
  type VoiceStudio,
} from "../../features/voice/container";
import {
  DEFAULT_VOICE_PREFERENCES,
  continueVoiceSetup,
  dismissVoiceSetup,
  parsePersonaVoice,
  personaVoicePatch,
  resolveReadAloudTarget,
  speakingVoiceReady,
  SQLiteTranscriptionImportStore,
  SQLiteVoicePreferenceStore,
  storeVoiceProviderKey,
  voiceSettingsFromSetup,
  type ImportedTranscription,
  type PersonaVoicePatchInput,
  type VoicePreferences,
} from "../../features/voice";
import {
  VoiceCallScreen,
  VoiceSetupSheet,
} from "../../features/voice/call-view";
import { whisperTranscription } from "../../platform/whisper";
import { systemSpeechOutput } from "../audio/system-speech-output";
import {
  createManualRedirectConnectionRequest,
  SQLiteConnectionRepository,
} from "../../features/connections";
import {
  ConnectionsScreen,
  type SettingsPage,
} from "../../features/connections/screen";
import { createUnauthenticatedHttpProbe } from "../../../../modules/lan-discovery/src";
import * as FileSystem from "expo-file-system/legacy";
import {
  SQLiteToolSettingsStore,
  resolveToolPolicy,
} from "../../features/tool-settings/settings";
import { ToolSettingsPanel } from "../../features/tool-settings/screen";
import { createCurrentTimeTool } from "@locallab/tools-builtins";
import {
  SQLiteMcpServerStore,
  eligibleMcpServers,
  prepareMcpToolsForRun,
} from "../../features/tool-settings/mcp-servers";
import { SQLiteLmStudioIntegrationStore } from "../../features/tool-settings/lmstudio-integrations";
import { Transcript } from "../../features/transcript/core/transcript";
import { useAppearanceBehavior } from "../../features/appearance-behavior/provider";
import {
  holdReplyWake,
  moodArtUri,
  requestMissingExpression,
  sharedReplyWakeLock,
  threadPictureLayout,
  visibleWallpaper,
} from "../../features/appearance-behavior/look";
import { CustomizeChatSheet } from "../../features/themes/customize-sheet";
import { ContextBar } from "../../features/transcript/context-bar";
import { ThreadChrome } from "../../features/transcript/thread-chrome";
import { voiceEntry } from "../../features/transcript/core/thread";
import {
  branchFromMessage,
  selectSibling,
  type BranchState,
} from "../../features/transcript/core/thread";
import {
  annotateTranscriptFacts,
  buildToolPills,
  saveMessageInPlace,
} from "../../features/transcript/core/thread";
import { OpenAIEndpointSetupScreen } from "../../features/openai-endpoint-setup/screen";
import {
  resolveOpenAIEndpointConnection,
  SQLiteOpenAIEndpointSetupRepository,
} from "../../features/openai-endpoint-setup";
import type { FirstRunMode } from "../first-run-chat";
import {
  allocateChatConversation,
  createProviderBinding,
  initializeFirstRunChat,
  managedBlobIdFromModelId,
  readTranscript,
} from "../first-run-chat";
import {
  assistantPlainText,
  type AssistantTranscriptMessage,
  type UserTranscriptMessage,
} from "../../features/transcript/core";
import {
  initializeMobileChatComposition,
  createMobileChatIntegration,
  initializePersonaMemoryChat,
  personaMemoryPolicy,
  personaSystemPrompt,
} from "./index";
import {
  DEFAULT_PERSONA_ID,
  type PersonaRecord,
} from "@locallab/personas-library";
import { ProviderMemoryExtractor } from "@locallab/memory-extraction";
import { PersonaScreen } from "../../features/personas/screen";
import {
  personaOverrideLabel,
  selectActivePromptForNewChat,
} from "../../features/personas/prompts";
import {
  createManagedPersonaAvatarPort,
  headerFaceFrame,
  PersonaAvatarError,
  type FaceCrop,
} from "../../features/personas/avatar";
import {
  personaImageWorkflow,
  readPersonaStage,
  replyMood,
} from "../../features/personas/stage";
import { insertPersonaOpening, personaHeaderFace } from "./persona-thread";
import { EntityIdSchema } from "@locallab/contracts/identity";
import { MemoryScreen } from "../../features/memory/screen";
import { ChatPanels } from "./panels";
import {
  createExpoChatAttachmentExtraction,
  createMobileChatAttachmentIntake,
  type MobileChatAttachmentIntake,
} from "./attachments";
import {
  ensureStarterTropePack,
  reloadStarterTropePack,
} from "./starter-pack-boot";
import {
  createNativeMobileArchivePorts,
  nativeArchiveFiles,
} from "./archives/native";
import { ArchivesScreen } from "../../features/archives/screen";
import {
  SQLiteChatProviderRegistry,
  createRegisteredChatProvider,
  registeredSharingEndpoint,
  safeChatProvider,
  selectedCapabilities,
  type ChatProviderRegistration,
} from "./providers";
import { answerReadiness, applyMessageServer } from "./checked-server";
import {
  ON_DEVICE_TARGET,
  sendBlockedReason,
} from "../../features/connections/servers";
import { HistoryScreen } from "../../features/history/screen";
import {
  DraftShelf,
  historyDisplayTitle,
  planNewChat,
} from "../../features/history";
import {
  deleteConversation,
  runConversationCleanups,
  type ConversationCleanupPorts,
} from "./conversation-lifecycle";
import {
  readActiveChat,
  readFallbackChatSelection,
  saveActiveChat,
} from "./selection";
import { ForegroundRunAdmission } from "./foreground";
import { useAppTheme } from "../../features/themes/provider";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { webAccessFetch } from "../../platform/web-access";
import { braveSearchFetch } from "../../platform/brave-search-fetch";
import {
  DEFAULT_WEB_RESEARCH_MODE,
  SQLiteWebResearchSettings,
  createConfiguredWebResearchClient,
  resolveEffectiveWebResearchMode,
  resolveWebResearchPolicy,
} from "./web-research-settings";
import { WebResearchSettingsPanel } from "./web-research-settings-panel";
import {
  createWebResearchClient,
  creativeWritingRequested,
  offlineInstructionRequested,
  withWebResearch,
  WEB_FETCH_TOOL,
} from "./web-research";
import { createWebResearchTools } from "./web-research-tools";
import { withWebResearchToolSources } from "./web-research-tool-sources";
import {
  catalogPublisherDefaults,
  EMPTY_PRESETS,
  formatContextSummary,
  formatNativeContextReduction,
  formatNativePromptBudget,
  OUTPUT_LIMIT_NOTICE,
  resolveSettings,
  type ChatAppearance,
} from "../../features/chat-settings";
import { notifyTodo, useAnnouncedState } from "../../features/feedback/notice";
import { requestAppLockFocus } from "../../features/app-lock/focus";
import { LinkButton } from "../../features/feedback/link-button";

type ChatRuntime = {
  generationSession: GenerationSession;
  db: SQLiteDatabasePort;
  history: SQLiteChatHistory;
  engine: AdvancedChatEngine;
  blobs: BlobStore;
  connectionId: string;
  fallbackModelId: string | null;
  conversationId: string;
  secrets: ReturnType<typeof createNativeMobileSecretStore>;
  setup: SQLiteOpenAIEndpointSetupRepository;
  composition: Awaited<ReturnType<typeof initializeMobileChatComposition>>;
  intake: MobileChatAttachmentIntake;
  features: ReturnType<typeof createSQLiteChatFeatureBindings>;
  lifecycle: SQLiteGenerationLifecycle;
  registry: SQLiteChatProviderRegistry;
  webSettings: SQLiteWebResearchSettings;
  preferences: SQLiteComposerPreferenceStore;
  dictation: SQLiteDictationPreferenceStore;
  voice: SQLiteVoicePreferenceStore;
  voiceImports: SQLiteTranscriptionImportStore;
  voiceStudio: VoiceStudio;
  connectionRepo: SQLiteConnectionRepository;
  toolSettings: SQLiteToolSettingsStore;
  mcpServers: SQLiteMcpServerStore;
  lmStudioIntegrations: SQLiteLmStudioIntegrationStore;
  toolInvocations: SQLiteToolInvocationStore;
  identities: Awaited<ReturnType<typeof initializePersonaMemoryChat>>;
  media: MediaRuntime;
};
type LocalModel = {
  id: string;
  label: string;
  sha256: string;
  catalogId?: string;
};
type PendingLeave = { kind: "new" } | { kind: "open"; conversationId: string };

/** The on-device runtime behind a saved registration, when it has one. */
const nativeChatPort =
  (blobs: BlobStore) => (registration: ChatProviderRegistration) =>
    registration.kind === "local-gguf"
      ? createLocalChatPort(blobs)
      : registration.kind === "apple-fm"
        ? createAppleModelChatPort()
        : undefined;

function conversationCleanupPorts(
  intake: MobileChatAttachmentIntake,
  blobs: BlobStore,
): ConversationCleanupPorts {
  return {
    releaseAttachment: (ownerId, attachmentId) =>
      intake.attachments.release(ownerId, attachmentId),
    removeBlobReference: (blobId, owner) =>
      blobs.removeReference(blobId, owner),
  };
}

function toVoiceStudioPersonas(
  personas: readonly PersonaRecord[],
): VoiceStudioPersona[] {
  return personas.map((persona) => ({
    id: persona.id,
    name: persona.name,
    voice: parsePersonaVoice(persona.profile),
  }));
}

const announce = (text: string) =>
  AccessibilityInfo.announceForAccessibility(text);

function settingsRootDestination(
  id: string,
):
  | { panel: ChatPage }
  | { href: "/models" | "/shortcuts" | "/widgets" | "/watch" }
  | { href: "/data"; section: string }
  | null {
  const section = dataScreenTarget(id);
  if (section) return { href: "/data", section };
  const platform = platformScreenHref(id);
  if (platform) return { href: platform };
  switch (id) {
    case "model-selection":
      return { href: "/models" };
    case "model-parameters":
    case "appearance":
      return { panel: "settings" };
    case "personas":
      return { panel: "personas" };
    case "voice":
      return { panel: "voice" };
    case "transcription":
      return { panel: "voices" };
    case "memories":
      return { panel: "memory" };
    case "siri":
      return { href: "/shortcuts" };
    default:
      return null;
  }
}

async function presentTranscript(
  db: Parameters<typeof readTranscript>[0],
  engine: Parameters<typeof readTranscript>[1],
  conversationId: string,
) {
  const transcript = await readTranscript(db, engine, conversationId);
  return annotateTranscriptFacts(db, conversationId, transcript);
}

export default function CompleteChatScreen() {
  const speechState = useSyncExternalStore(
    mobileSpeech.subscribe,
    mobileSpeech.snapshot,
    mobileSpeech.snapshot,
  );
  const theme = useTheme();
  const layout = useWorkspaceLayout();
  const workspace = useAppTheme();
  const appearanceBehavior = useAppearanceBehavior();
  const appearanceLookRef = useRef(appearanceBehavior.look);
  appearanceLookRef.current = appearanceBehavior.look;
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const router = useRouter();
  const params = useLocalSearchParams<{
    panel?: string | string[];
    start?: string | string[];
  }>();
  const panelParam = params.panel;
  const panelName = Array.isArray(panelParam) ? panelParam[0] : panelParam;
  const panel: ChatPage | null =
    panelName === undefined ? "history" : readChatPage(panelName);
  const setPanel = useCallback(
    (
      next: ChatPage | null | ((current: ChatPage | null) => ChatPage | null),
    ) => {
      router.setParams({
        panel: chatPageParam(typeof next === "function" ? next(panel) : next),
      });
    },
    [router, panel],
  );
  const [phoneMenuOpen, setPhoneMenuOpen] = useState(false);
  const [settingsPage, setSettingsPage] = useState<SettingsPage | null>(null);
  // "Connect a model" opens Settings on Add Server; any other way in opens
  // the root, so the request is dropped once Settings is left.
  const [settingsStart, setSettingsStart] = useState(() =>
    readSettingsStart(params.start),
  );
  useEffect(() => {
    if (panel !== "providers") setSettingsStart(null);
  }, [panel]);
  useEffect(() => {
    // react-native-web throws on BackHandler ("not supported on web");
    // browser history is the back affordance there.
    if (Platform.OS === "web") return;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (phoneMenuOpen) {
        setPhoneMenuOpen(false);
        return true;
      }
      if (panel) {
        setPanel(null);
        return true;
      }
      return false;
    });
    return () => listener.remove();
  }, [phoneMenuOpen, panel, setPanel]);
  const styles = useMemo(
    () => createStyles(theme.colors, theme.dark),
    [theme.colors, theme.dark],
  );
  const [openAttempt, setOpenAttempt] = useState(0);
  const [setupStyle, setSetupStyle] = useState<"beginner" | "power">(
    "beginner",
  );
  const [showAdvancedTools, setShowAdvancedTools] = useState(false);
  const [runtime, setRuntime] = useState<ChatRuntime | null>(null);
  const [personaMemorySwitches, setPersonaMemorySwitches] = useState({
    extract: true,
    inject: true,
  });
  useEffect(() => {
    if (panel !== "personas" || !runtime) return;
    void runtime.identities.memory.preferences().then((value) =>
      setPersonaMemorySwitches({
        extract: value.extractionEnabled,
        inject: value.injectionEnabled,
      }),
    );
  }, [panel, runtime]);
  const [personaConnections, setPersonaConnections] = useState<
    { id: string; label: string; modelId: string }[]
  >([]);
  useEffect(() => {
    if ((panel !== "personas" && panel !== "groups") || !runtime) return;
    let active = true;
    void runtime.registry
      .list()
      .then((registrations) => {
        if (active)
          setPersonaConnections(
            registrations
              .filter(
                (registration) => registration.modelId !== "model-discovery",
              )
              .map((registration) => ({
                id: registration.id,
                label: registration.label,
                modelId: registration.modelId,
              })),
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [panel, runtime]);
  const [imageGenerationLabel, setImageGenerationLabel] = useState("Disabled");
  const [expressionBackend, setExpressionBackend] = useState<
    "a1111" | "comfyui" | "coreml" | "cloud"
  >("comfyui");
  useEffect(() => {
    if ((panel !== "providers" && panel !== "personas") || !runtime?.media)
      return;
    let active = true;
    void runtime.media.settings
      .load()
      .then((value) => {
        if (active)
          setImageGenerationLabel(value.enabled ? "Enabled" : "Disabled");
      })
      .catch(() => {});
    void runtime.media.serverConfigs
      .load()
      .then((config) => {
        if (!active || !config) return;
        if (
          config.backend === "comfyui" ||
          config.backend === "a1111" ||
          config.backend === "coreml"
        )
          setExpressionBackend(config.backend);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [panel, runtime]);
  const [pendingGroupSeat, setPendingGroupSeat] =
    useState<PersonaGroupIntent | null>(null);
  const groupConfigStore = useMemo(
    () => (runtime ? new SQLiteGroupConfigStore(runtime.db) : null),
    [runtime],
  );
  const [roomModelChoices, setRoomModelChoices] = useState<GroupModelChoice[]>(
    [],
  );
  useEffect(() => {
    if (panel !== "groups") return;
    let active = true;
    void listInstalledModels()
      .then((installed) => {
        if (active) {
          const choices = groupModelChoices(
            installed.map((model) => ({
              blobId: model.blobId,
              name: model.name,
            })),
          );
          // Dev-only harness room model (see ./dev-group-lab); null unless
          // the dev env is set on a `__DEV__` bundle.
          const devLabUrl = devGroupLabBaseUrl();
          if (devLabUrl !== null) choices.push(devGroupLabChoice(devLabUrl));
          setRoomModelChoices(choices);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [panel]);
  const [mode, setMode] = useState<FirstRunMode>("local");
  const [models, setModels] = useState<LocalModel[]>([]);
  const [selectedModel, setSelectedModel] = useState("");
  const [users, setUsers] = useState<UserTranscriptMessage[]>([]);
  const [assistants, setAssistants] = useState<AssistantTranscriptMessage[]>(
    [],
  );
  const [working, setWorking] = useState(false);
  useEffect(() => {
    const lock = sharedReplyWakeLock();
    const hold = appearanceBehavior.look.lowBattery && working;
    holdReplyWake(lock, hold);
    return () => {
      if (hold) holdReplyWake(lock, false);
    };
  }, [appearanceBehavior.look.lowBattery, working]);
  const [promptRevision, setPromptRevision] = useState<{
    conversationId: string;
    text: string;
    consume(): void;
    save(text: string): Promise<void>;
  } | null>(null);
  const [showSetup, setShowSetup] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [serverFacts, setServerFacts] = useState<{
    storedTarget: string | null;
    registrations: ChatProviderRegistration[];
  } | null>(null);
  const [configuredModel, setConfiguredModel] = useState("");
  const [error, setError] = useAnnouncedState("", "error");
  const [serverContext, setServerContext] = useState<{
    key: string;
    status: "checking" | "available" | "unavailable";
    tokens?: number;
    maxOutputTokens?: number;
    toolsSupported?: true;
  } | null>(null);
  useEffect(() => {
    if (error) Keyboard.dismiss();
  }, [error]);
  const [attachmentNotice, setAttachmentNotice] = useAnnouncedState("");
  const [clipboardResult, setClipboardResult] = useState<{
    message: string;
    failed: boolean;
  } | null>(null);
  const [activeStop, setActiveStop] = useState<(() => Promise<void>) | null>(
    null,
  );
  const [conversationTitle, setConversationTitle] = useState<string | null>(
    null,
  );
  const [pendingLeave, setPendingLeave] = useState<PendingLeave | null>(null);
  const [headerNotice, setHeaderNotice] = useAnnouncedState("");
  const drafts = useRef(new DraftShelf()).current;
  const [persona, setPersona] = useState<PersonaRecord | null>(null);
  const [personaOpen, setPersonaOpen] = useState<
    { personaId: string } | { create: true } | null
  >(null);
  const [toolFacts, setToolFacts] = useState({
    webSearch: false,
    searxng: false,
    sandbox: false,
    think: false,
  });
  const [chatOverridesGlobal, setChatOverridesGlobal] = useState(false);
  const [sourceMessageId, setSourceMessageId] = useState<string | undefined>();
  const [registration, setRegistration] = useState<
    ChatProviderRegistration | undefined
  >();
  const [capabilities, setCapabilities] = useState<CapabilityMap>({});
  const [appearance, setAppearance] = useState<ChatAppearance>({});
  const [contextPolicy, setContextPolicy] = useState<ContextPolicy>("roll");
  const [contextProgress, setContextProgress] = useState("");
  const [contextUsed, setContextUsed] = useState(0);
  const [contextBudget, setContextBudget] = useState(4096);
  const [continuationText, setContinuationText] = useState("");
  const [omissionNote, setOmissionNote] = useState("");
  const [branches, setBranches] = useState<Record<string, BranchState>>({});
  const compactSaved = useRef<{ visible: string } | null>(null);
  const omissionTold = useRef(false);
  const [generationStage, setGenerationStage] = useState("");
  const activeRun = useRef<{ runId: string; stop(): Promise<void> } | null>(
    null,
  );
  const runSettled = useRef<Promise<void> | null>(null);
  const sendPending = useRef(false);
  const navigationPending = useRef(false);
  const pendingSettingsWrites = useRef(Promise.resolve());
  const trackSettingsWrites = useCallback((completion: Promise<void>) => {
    pendingSettingsWrites.current = completion;
  }, []);
  const screenMounted = useRef(true);
  const [answerReady, setAnswerReady] = useState("");
  const publishAnswerReady = useRef<(message: string) => void>(() => {});
  publishAnswerReady.current = (message: string) => {
    setAnswerReady(message);
    void AccessibilityInfo.announceForAccessibility(message);
  };
  const foregroundAdmission = useRef(
    new ForegroundRunAdmission(
      () =>
        screenMounted.current &&
        (AppState.currentState === "active" || liveActivityEnabled()),
    ),
  ).current;
  const liveRuntime = useRef<ChatRuntime | null>(null);
  const lastPayload = useRef<ComposerSendPayload | null>(null);
  const lastUserMessageId = useRef<string | undefined>(undefined);
  const lastAssistantMessageId = useRef<string | undefined>(undefined);
  const providerCache = useRef(new Map<string, ProviderPort>());
  const workspaceFiles = useMemo(
    () =>
      runtime
        ? new SQLiteWorkspaceFiles(runtime.db, runtime.conversationId)
        : undefined,
    [runtime?.db, runtime?.conversationId],
  );
  const { connectionId: personaConnectionId } = readPersonaModelSettings(
    persona?.profile,
  );
  const [personaRegistration, setPersonaRegistration] = useState<{
    connectionId: string;
    value: ChatProviderRegistration | undefined;
  }>();
  useEffect(() => {
    if (!runtime || !personaConnectionId) return;
    let active = true;
    void runtime.registry.get(personaConnectionId).then(
      (value) => {
        if (active)
          setPersonaRegistration({ connectionId: personaConnectionId, value });
      },
      () => {
        if (active)
          setPersonaRegistration({
            connectionId: personaConnectionId,
            value: undefined,
          });
      },
    );
    return () => {
      active = false;
    };
  }, [runtime, personaConnectionId, registration, panel]);
  const personaModelLoaded =
    personaRegistration?.connectionId === personaConnectionId;
  const activeRegistration = personaConnectionId
    ? personaModelLoaded
      ? personaRegistration?.value
      : undefined
    : registration;
  const settingsModelId =
    activeRegistration?.modelId ??
    (personaConnectionId
      ? undefined
      : mode === "local"
        ? selectedModel
          ? `blob:${selectedModel}`
          : undefined
        : (runtime?.fallbackModelId ?? (configuredModel || undefined)));
  const catalogModelId = models.find(
    (model) => model.id === managedBlobIdFromModelId(settingsModelId),
  )?.catalogId;
  const selectedContextKey = activeRegistration
    ? modelContextKey(activeRegistration)
    : null;
  const currentContextKey = useRef(selectedContextKey);
  currentContextKey.current = selectedContextKey;
  const activeServerContext =
    serverContext?.key === selectedContextKey ? serverContext : undefined;

  useEffect(() => {
    if (
      !runtime ||
      !activeRegistration ||
      !supportsContextDiscovery(activeRegistration)
    ) {
      setServerContext(null);
      return;
    }
    const key = modelContextKey(activeRegistration);
    const controller = new AbortController();
    setServerContext((previous) => ({
      key,
      status: "checking",
      ...(previous?.key === key && previous.tokens
        ? { tokens: previous.tokens }
        : {}),
      ...(previous?.key === key && previous.maxOutputTokens
        ? { maxOutputTokens: previous.maxOutputTokens }
        : {}),
    }));
    void discoverRegisteredModelContext(
      activeRegistration,
      { fetch: providerFetch as FetchLike, secrets: runtime.secrets },
      controller.signal,
    )
      .then((detected) => {
        if (controller.signal.aborted || currentContextKey.current !== key)
          return;
        setServerContext({
          key,
          status: detected ? "available" : "unavailable",
          ...(detected?.contextWindowTokens
            ? { tokens: detected.contextWindowTokens }
            : {}),
          ...(detected?.maxOutputTokens
            ? { maxOutputTokens: detected.maxOutputTokens }
            : {}),
          ...(detected?.toolsSupported
            ? { toolsSupported: true as const }
            : {}),
        });
      })
      .catch(() => {
        if (controller.signal.aborted || currentContextKey.current !== key)
          return;
        setServerContext({ key, status: "unavailable" });
      });
    return () => controller.abort();
  }, [runtime, selectedContextKey]);

  useEffect(() => {
    setClipboardResult(null);
    setAttachmentNotice("");
    setContextProgress("");
    setContextUsed(0);
    setContextBudget(4096);
    setContinuationText("");
    setOmissionNote("");
    setBranches({});
    compactSaved.current = null;
    omissionTold.current = false;
  }, [runtime?.conversationId]);

  useEffect(() => {
    screenMounted.current = true;
    let mounted = true;
    let closed = false;
    let generationSession: GenerationSession | undefined;
    const close = async () => {
      if (closed) return;
      closed = true;
      try {
        await activeRun.current?.stop();
        await mobileSpeech.stop();
        await runSettled.current;
        await liveRuntime.current?.identities.memoryExtraction.dispose();
        liveRuntime.current?.intake.dispose?.();
      } finally {
        await generationSession?.dispose();
      }
    };
    setError("");
    void openMobileDatabase()
      .then(async (database) => {
        if (!mounted) return;
        await loadAboutYou(database);
        generationSession = await createGenerationSession();
        const onboarding = await new SQLiteOnboardingRepository(database).get();
        if (mounted) setSetupStyle(onboarding.mode);
        const history = await initializeFirstRunChat(database);
        const toolInvocations = new SQLiteToolInvocationStore(
          database,
          "00000000-0000-7000-8000-000000000076",
        );
        await toolInvocations.initialize();
        const conversation = await allocateChatConversation(
          history,
          "local",
          createChatId,
        );
        const activeConversationId =
          (await readActiveChat(database)) ?? conversation.conversation.id;
        await saveActiveChat(database, activeConversationId);
        await new SQLiteWorkspaceFiles(
          database,
          activeConversationId,
        ).initialize();
        const fallback = await readFallbackChatSelection(
          database,
          activeConversationId,
        );
        if (mounted && fallback) setMode(fallback.mode);
        const connectionId = "00000000-0000-7000-8000-000000000158";
        const secretStore = createNativeMobileSecretStore();
        const setup = new SQLiteOpenAIEndpointSetupRepository(database);
        const blobs = await openMobileBlobStore(database);
        await blobs.recoverImports();
        const media = await createMediaRuntime({
          db: database,
          blobs,
          fetchImpl: providerFetch,
        });
        const composition = await initializeMobileChatComposition(database);
        const identities = await initializePersonaMemoryChat(
          database,
          createChatId,
        );
        const intake = await createMobileChatAttachmentIntake({
          db: database,
          blobs,
          createId: createChatId,
        });
        // T184: install the shipped starter trope pack once per device
        // (persona_library_state marker); failures never abort boot.
        try {
          await ensureStarterTropePack({
            library: identities.personas,
            db: database,
            attachments: intake.attachments,
            extraction: createExpoChatAttachmentExtraction(),
            log: (message) => console.warn(message),
          });
        } catch (cause) {
          console.warn(`starter trope pack seeding failed: ${String(cause)}`);
        }

        // Finish file cleanup for chats deleted before the app last closed.
        void runConversationCleanups(
          database,
          conversationCleanupPorts(intake, blobs),
        ).catch((cause) => {
          if (mounted)
            setError(
              describeError(cause, {
                operation: "Clean up unused chat files",
                recovery:
                  "Your saved chats remain available. Reopen the app to retry cleaning unused files.",
              }),
            );
        });
        await loadLiveActivity(database);
        bindLiveActivityPersistence((on) => saveLiveActivity(database, on));
        rememberGenerationHost(generationHost(Platform.OS, isDesktopBridge()));
        await republishStoredWidgets(
          database,
          createWidgetSnapshotPublisher({}),
        );
        const lifecycle = new SQLiteGenerationLifecycle(database, {
          liveActivity: {
            enabled: () => liveActivityEnabled(),
            host: () => generationHost(Platform.OS, isDesktopBridge()),
            showLockScreen: (progress) => {
              showGenerationActivity(progress);
            },
            notifyReady: () => {
              publishAnswerReady.current("Your reply is ready.");
            },
          },
        });
        await lifecycle.initialize();
        const features = createSQLiteChatFeatureBindings({
          db: database,
          attachments: intake.attachments,
          lifecycle,
        });
        const registry = await openConnectionCatalog(database);
        await seedDefaultChatConnection(database, secretStore, {
          apiKey: process.env.EXPO_PUBLIC_STRATA_API_KEY,
          baseUrl: process.env.EXPO_PUBLIC_STRATA_BASE_URL,
          modelId: process.env.EXPO_PUBLIC_STRATA_MODEL_ID,
        });
        const webSettings = new SQLiteWebResearchSettings(database);
        const voiceImports = new SQLiteTranscriptionImportStore(database);
        const connectionRepo = new SQLiteConnectionRepository(database);
        await database.execAsync(
          "CREATE TABLE IF NOT EXISTS phone_model_choice_local (singleton INTEGER PRIMARY KEY CHECK(singleton=1), provider_id TEXT NOT NULL)",
        );
        if (!(await registry.selected(activeConversationId))) {
          const phoneChoice = await database.getFirstAsync<{
            provider_id: string;
          }>(
            "SELECT provider_id FROM phone_model_choice_local WHERE singleton=1",
          );
          if (phoneChoice && (await registry.get(phoneChoice.provider_id)))
            await registry.select(
              activeConversationId,
              phoneChoice.provider_id,
            );
        }
        const recovery = await recoverInterruptedChatRuns(
          database,
          generationSession,
        );
        if (!mounted) {
          await identities.memoryExtraction.dispose();
          intake.dispose?.();
          await generationSession.dispose();
          await close();
          return;
        }
        setRuntime({
          generationSession,
          db: database,
          history,
          engine: new AdvancedChatEngine({
            db: database,
            createId: createChatId,
            generationOwner: generationSession.owner,
            context: {
              tokenBudget: 4096,
              reservedOutputTokens: 512,
              policy: "roll",
            },
          }),
          blobs,
          media,
          connectionId: fallback?.connectionId ?? connectionId,
          fallbackModelId: fallback?.modelId ?? null,
          conversationId: activeConversationId,
          secrets: secretStore,
          setup,
          composition,
          intake,
          lifecycle,
          features,
          registry,
          webSettings,
          preferences: new SQLiteComposerPreferenceStore(database),
          dictation: new SQLiteDictationPreferenceStore(database),
          voice: new SQLiteVoicePreferenceStore(database),
          voiceImports,
          voiceStudio: createVoiceStudio({
            whisper: whisperTranscription,
            imports: voiceImports,
            offlineSpeech: mobileSpeech,
            systemSpeech: systemSpeechOutput,
            secrets: secretStore,
            connections: connectionRepo,
          }),
          connectionRepo,
          toolSettings: new SQLiteToolSettingsStore(database),
          mcpServers: new SQLiteMcpServerStore(database),
          lmStudioIntegrations: new SQLiteLmStudioIntegrationStore(database),
          toolInvocations,
          identities,
        });
        if (
          recovery.recovered.some(
            (run) => run.conversationId === activeConversationId,
          )
        )
          setError(
            "A response was interrupted when the app closed. Its saved text remains in this chat.",
          );
      })
      .catch(async (cause: unknown) => {
        await close().catch((cleanupCause) => {
          traceLog.event("Clean up failed chat startup", "failed", {
            errorName:
              cleanupCause instanceof Error ? cleanupCause.name : "Error",
          });
        });
        if (mounted)
          setError(
            describeError(cause, {
              operation: "Open chat storage",
              recovery: chatStartupError(cause, Platform.OS),
            }),
          );
      });
    return () => {
      mounted = false;
      screenMounted.current = false;
      foregroundAdmission.suspend();
      void close().catch((cause) => {
        traceLog.event("Close chat runtime", "failed", {
          errorName: cause instanceof Error ? cause.name : "Error",
        });
      });
      for (const port of providerCache.current.values())
        void Promise.resolve()
          .then(() => port.dispose?.())
          .catch((cause) => {
            traceLog.event("Close model connection", "failed", {
              errorName: cause instanceof Error ? cause.name : "Error",
            });
          });
    };
  }, [openAttempt]);

  useEffect(() => {
    liveRuntime.current = runtime;
  }, [runtime]);
  const dictation = useMemo(
    () => new DictationController(dictationInput, mobileSpeech),
    [],
  );
  const [dictationPrefs, setDictationPrefs] = useState<DictationPreferences>(
    DEFAULT_DICTATION_PREFERENCES,
  );
  const dictationPrefsRef = useRef(dictationPrefs);
  dictationPrefsRef.current = dictationPrefs;
  const [dictationAvailability, setDictationAvailability] = useState<
    "ready" | "permission" | "unavailable" | "unknown"
  >("unknown");
  const [dictationLocales, setDictationLocales] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    void dictationInput
      .getAvailability()
      .then((result) => {
        if (active)
          setDictationAvailability(result.ok ? result.value : "unavailable");
      })
      .catch((cause: unknown) => {
        if (active)
          setError(
            describeError(cause, {
              operation: "Check dictation availability",
              recovery: "Dictation stays unavailable until you reopen chat.",
            }),
          );
      });
    void dictationInput
      .getLocales()
      .then((result) => {
        if (active && result.ok) setDictationLocales(result.value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!runtime) return;
    let active = true;
    void runtime.dictation
      .load()
      .then((stored) => {
        if (active && stored) setDictationPrefs(stored);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [runtime]);
  const saveDictationPrefs = useCallback(
    (update: Partial<DictationPreferences>) => {
      const next = { ...dictationPrefsRef.current, ...update };
      setDictationPrefs(next);
      const store = liveRuntime.current?.dictation;
      if (!store) return;
      void store.save(next).catch((cause: unknown) =>
        setError(
          describeError(cause, {
            operation: "Save dictation preference",
            recovery:
              "Choose the option again to retry. It may reset after reopening the app.",
          }),
        ),
      );
    },
    [],
  );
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
  const startDictation = useCallback(
    (handlers: { onPartial: (text: string) => void }) =>
      dictation.start(handlers, dictationPrefsRef.current.locale, {
        silenceTimeoutMs: voicePrefsRef.current.silenceTimeoutMs,
        maxListeningMs: voicePrefsRef.current.maxListeningMs,
      }),
    [dictation],
  );
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        liveRuntime.current?.lifecycle.noteForeground();
        return;
      }
      void mobileSpeech.stop().catch((cause) => {
        traceLog.event("Suspend voice playback", "failed", {
          errorName: cause instanceof Error ? cause.name : "Error",
        });
      });
      // Backgrounding releases the microphone before anything else runs.
      dictation.cancel();
      if (!liveActivityEnabled()) foregroundAdmission.suspend();
      const currentRuntime = liveRuntime.current;
      if (!currentRuntime) return;
      void currentRuntime.identities.memoryExtraction
        .cancelPending({ waitForResources: false })
        .catch((cause) => {
          traceLog.event("Suspend memory extraction", "failed", {
            errorName: cause instanceof Error ? cause.name : "Error",
          });
        });
      const active = activeRun.current;
      if (active) {
        if (liveActivityEnabled()) {
          void currentRuntime.lifecycle
            .continueAfterBackground(active.runId)
            .catch((cause) => {
              traceLog.event("Continue response in background", "failed", {
                errorName: cause instanceof Error ? cause.name : "Error",
              });
            });
        } else {
          void active.stop().catch((cause) => {
            traceLog.event("Suspend response", "failed", {
              errorName: cause instanceof Error ? cause.name : "Error",
            });
          });
          void currentRuntime.lifecycle.suspend(active.runId).catch((cause) => {
            traceLog.event("Save suspended response", "failed", {
              errorName: cause instanceof Error ? cause.name : "Error",
            });
            void active.stop().catch((stopCause) => {
              traceLog.event("Stop suspended response", "failed", {
                errorName:
                  stopCause instanceof Error ? stopCause.name : "Error",
              });
            });
          });
        }
      }
    });
    return () => subscription.remove();
  }, []);
  useEffect(
    () => () =>
      void dictation.dispose().catch((cause: unknown) => {
        traceLog.event("Close dictation session", "failed", {
          errorName: cause instanceof Error ? cause.name : "Error",
        });
      }),
    [dictation],
  );

  const loadModels = useCallback(async () => {
    if (!runtime) return;
    try {
      const installed = await listInstalledModels();
      const available = (await runtime.blobs.list())
        .filter((blob) => /gguf/i.test(blob.mimeType))
        .map((blob) => {
          const local = installed.find((model) => model.blobId === blob.id);
          return {
            id: blob.id,
            label: local?.name ?? `GGUF  -  ${formatBytes(blob.byteLength)}`,
            sha256: blob.sha256,
            ...(local?.catalogId ? { catalogId: local.catalogId } : {}),
          };
        });
      setModels(available);
      const saved = await runtime.db.getFirstAsync<{ model_id: string }>(
        "SELECT model_id FROM first_run_chat_settings WHERE mode='local'",
      );
      const savedBlobId = managedBlobIdFromModelId(saved?.model_id);
      setSelectedModel((current) =>
        available.some((model) => model.id === current)
          ? current
          : available.some((model) => model.id === savedBlobId)
            ? savedBlobId
            : (available[0]?.id ?? ""),
      );
    } catch (cause) {
      setError(
        describeError(cause, {
          operation: "Read installed models",
          recovery:
            "Open Models and retry. Your saved conversations remain available.",
        }),
      );
    }
  }, [runtime]);

  const loadTranscript = useCallback(async () => {
    if (!runtime) return;
    try {
      const transcript = await presentTranscript(
        runtime.db,
        runtime.engine,
        runtime.conversationId,
      );
      setUsers(transcript.users);
      setAssistants(transcript.assistants);
    } catch (cause) {
      setError(
        describeError(cause, {
          operation: "Reopen conversation",
          recovery:
            "Choose the chat again in Recent chats. Your saved data was not changed.",
        }),
      );
    }
  }, [runtime]);

  useEffect(() => {
    void loadModels();
    void loadTranscript();
    if (runtime)
      void Promise.all([
        runtime.registry.selected(runtime.conversationId).then(setRegistration),
        runtime.identities.personas
          .selected(runtime.conversationId)
          .then(setPersona),
        runtime.composition
          .settingsForConversation(runtime.conversationId)
          .loadAppearance(runtime.conversationId)
          .then(setAppearance),
        runtime.composition
          .settingsForConversation(runtime.conversationId)
          .loadContextPolicy()
          .then(setContextPolicy),
      ]).catch((cause) =>
        setError(
          describeError(cause, {
            operation: "Load saved chat settings",
            recovery: "Reopen Settings and retry before sending.",
          }),
        ),
      );
    if (runtime)
      void runtime.setup
        .get(runtime.connectionId)
        .then((saved) => {
          setConfigured(!!saved);
          setConfiguredModel(saved?.modelId ?? "");
        })
        .catch((cause) =>
          setError(
            describeError(cause, {
              operation: "Load saved endpoint",
              recovery:
                "Open Connections to review or save the endpoint again.",
            }),
          ),
        );
  }, [loadModels, loadTranscript, runtime]);

  useEffect(() => {
    if (!runtime) return;
    let active = true;
    void (async () => {
      try {
        const [saved, override] = await Promise.all([
          runtime.webSettings.read(),
          runtime.webSettings.readConversationOverride(runtime.conversationId),
        ]);
        if (!active) return;
        const mode = override ?? saved.mode ?? "manual";
        const enabled = mode !== "off";
        setToolFacts({
          webSearch: enabled && saved.provider !== "searxng",
          searxng: enabled && saved.provider === "searxng",
          sandbox: false,
          think: false,
        });
        setChatOverridesGlobal(override !== null);
      } catch {
        if (active) {
          setToolFacts({
            webSearch: false,
            searxng: false,
            sandbox: false,
            think: false,
          });
          setChatOverridesGlobal(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [runtime]);

  useEffect(() => {
    if (!runtime) return;
    let live = true;
    void runtime.history
      .getConversation(runtime.conversationId)
      .then((conversation) => {
        if (live) setConversationTitle(conversation?.title?.trim() || null);
      })
      .catch((cause) => {
        if (live)
          setError(
            describeError(cause, {
              operation: "Load chat title",
              recovery:
                "Reopen this conversation from Recent chats. Its saved messages remain available.",
            }),
          );
      });
    return () => {
      live = false;
    };
  }, [runtime, users.length, assistants.length]);

  // Settings reads these to say what can answer; a failed read leaves the
  // status line naming only the checked row.
  const refreshServerFacts = useCallback(() => {
    if (!runtime) return;
    void (async () => {
      const registrations = await runtime.registry.list();
      let storedTarget: string | null = null;
      try {
        const row = await runtime.db.getFirstAsync<{ target: string }>(
          "SELECT target FROM connection_active_target_local WHERE singleton = 1",
        );
        storedTarget = row?.target ?? null;
      } catch {
        storedTarget = null;
      }
      setServerFacts({ storedTarget, registrations });
    })().catch(() => setServerFacts(null));
  }, [runtime]);
  useEffect(() => {
    if (panel === "providers") refreshServerFacts();
  }, [panel, refreshServerFacts]);
  // A phone chat with nothing to answer it says why under the composer, in
  // the words of the Settings status line. Read again on each return to the
  // chat, since Settings and Model Selection are where the answer changes.
  const sendBlocked =
    layout.phone &&
    !registration &&
    !(mode === "local" ? selectedModel : configured);
  const [savedServers, setSavedServers] = useState<
    { id: string; name: string; kind: string }[] | null
  >(null);
  useEffect(() => {
    if (!runtime || !sendBlocked || panel) return;
    let live = true;
    refreshServerFacts();
    void runtime.connectionRepo
      .list()
      .then((items) => {
        if (live)
          setSavedServers(
            items.map(({ id, name, kind }) => ({ id, name, kind })),
          );
      })
      .catch(() => {
        if (live) setSavedServers(null);
      });
    return () => {
      live = false;
    };
  }, [runtime, sendBlocked, panel, refreshServerFacts]);
  const sendBlockedText = !sendBlocked
    ? null
    : ((serverFacts && savedServers
        ? sendBlockedReason({
            connections: savedServers,
            checkedTarget: serverFacts.storedTarget ?? ON_DEVICE_TARGET,
            readiness: answerReadiness({
              ...serverFacts,
              conversation: registration,
              deviceModelReady: false,
            }),
          })
        : null) ?? "Connect a model to send this message.");

  useFocusEffect(
    useCallback(() => {
      if (runtime) {
        void loadModels();
        refreshServerFacts();
        void runtime.registry
          .selected(runtime.conversationId)
          .then(setRegistration)
          .catch((cause) =>
            setError(
              describeError(cause, {
                operation: "Reopen selected connection",
                recovery:
                  "Open Connections, choose the saved connection, and retry.",
              }),
            ),
          );
      }
      return undefined;
    }, [loadModels, refreshServerFacts, runtime]),
  );

  useEffect(() => {
    if (!runtime) return;
    let live = true;
    void (async () => {
      let caps: CapabilityMap = { streaming: "yes" };
      if (activeRegistration) {
        const toolsEnabled = activeServerContext?.toolsSupported === true;
        const ninferThinkingControl =
          activeServerContext?.toolsSupported === true;
        const cacheKey = JSON.stringify([
          activeRegistration,
          toolsEnabled,
          ninferThinkingControl,
        ]);
        const port =
          providerCache.current.get(cacheKey) ??
          createRegisteredChatProvider(activeRegistration, {
            toolsEnabled,
            ninferThinkingControl,
            fetch: providerFetch as FetchLike,
            secrets: runtime.secrets,
            nativePort: nativeChatPort(runtime.blobs),
          });
        providerCache.current.set(cacheKey, port);
        caps = await selectedCapabilities(port, activeRegistration.modelId);
      } else if (!personaConnectionId && mode === "local") {
        caps = await selectedCapabilities(
          createLocalChatPort(runtime.blobs),
          `blob:${selectedModel ?? ""}`,
        );
      } else if (!personaConnectionId && mode === "openai") {
        const saved = await runtime.setup.get(runtime.connectionId);
        if (saved)
          caps = await selectedCapabilities(
            createOpenAIResponsesProvider({
              fetch: providerFetch as FetchLike,
              secrets: runtime.secrets,
              resolveConnection: (id) =>
                resolveOpenAIEndpointConnection(runtime.setup, id),
            }),
            runtime.fallbackModelId ?? saved.modelId,
          );
        else caps = {};
      }
      if (live)
        setCapabilities({
          ...caps,
          "chat.systemPrompt": "yes",
          "parameter.contextWindow": "yes",
        });
    })().catch((cause) => {
      if (live) {
        setError(
          describeError(cause, {
            operation: "Read model capabilities",
            recovery:
              "Check the selected model in Connections. Basic controls remain available.",
          }),
        );
        setCapabilities({
          "chat.systemPrompt": "yes",
          "parameter.contextWindow": "yes",
        });
      }
    });
    return () => {
      live = false;
    };
  }, [
    runtime,
    activeRegistration,
    personaConnectionId,
    mode,
    selectedModel,
    activeServerContext?.toolsSupported,
  ]);

  const selectMode = async (next: FirstRunMode) => {
    if (sendPending.current || activeRun.current) return;
    sendPending.current = true;
    setWorking(true);
    try {
      await runtime?.identities.memoryExtraction.cancelPending();
      setMode(next);
      setError("");
      setShowSetup(false);
      lastPayload.current = null;
      lastUserMessageId.current = undefined;
      lastAssistantMessageId.current = undefined;
      if (!runtime) return;
      const conversation = await allocateChatConversation(
        runtime.history,
        next,
        createChatId,
      );
      await runtime.registry.clearSelection(conversation.conversation.id);
      await saveActiveChat(runtime.db, conversation.conversation.id);
      setRegistration(undefined);
      setRuntime((current) =>
        current
          ? {
              ...current,
              conversationId: conversation.conversation.id,
              fallbackModelId: null,
            }
          : current,
      );
      const settings = await runtime.db.getFirstAsync<{ model_id: string }>(
        "SELECT model_id FROM first_run_chat_settings WHERE mode=?",
        next,
      );
      if (next === "local")
        setSelectedModel(managedBlobIdFromModelId(settings?.model_id));
      const transcript = await presentTranscript(
        runtime.db,
        runtime.engine,
        conversation.conversation.id,
      );
      setUsers(transcript.users);
      setAssistants(transcript.assistants);
    } finally {
      sendPending.current = false;
      setWorking(false);
    }
  };

  const send = useCallback(
    async (
      payload: ComposerSendPayload,
      retryUserMessageId?: string,
      requestedPolicy?: ContextPolicy,
    ) => {
      if (!runtime) throw new Error("Chat is still starting.");
      if (sendPending.current || activeRun.current)
        throw new Error(
          "Stop the current response before sending another message.",
        );
      const admission = foregroundAdmission.begin();
      sendPending.current = true;
      setActiveStop(() => async () => {
        admission.stop();
        await activeRun.current?.stop();
      });
      setAttachmentNotice("");
      setAnswerReady("");
      setWorking(true);
      let finishRun!: () => void;
      runSettled.current = new Promise<void>((resolve) => {
        finishRun = resolve;
      });
      let mcpFinalize: (() => Promise<void>) | null = null;
      try {
        await pendingSettingsWrites.current;
        runtime.generationSession.assertActive();
        await runtime.identities.memoryExtraction.cancelPending();
        admission.assertActive();
        const identity = await runtime.identities.personas.snapshotForNextRun(
          runtime.conversationId,
        );
        const memoryPolicy = personaMemoryPolicy(
          identity,
          await runtime.identities.memory.preferences(),
        );
        const memoryPrompt =
          await runtime.identities.memory.promptContext(memoryPolicy);
        const text = payload.text;
        setError("");
        let modelId: string;
        let modelRecordId: string;
        let providerId: string;
        let connectionId: string;
        let port: ProviderPort<any>;
        const personaBinding = await resolvePersonaModelBinding(
          identity.profile,
          (boundId) => runtime.registry.get(boundId),
        );
        if (personaBinding.status === "missing") {
          const message =
            personaBinding.message ?? "Persona model is unavailable.";
          setError(message);
          throw new Error(message);
        }
        const conversationSelection =
          personaBinding.registration ??
          (await runtime.registry.selected(runtime.conversationId));
        let storedTarget: string | null = null;
        if (!personaBinding.registration) {
          try {
            const row = await runtime.db.getFirstAsync<{ target: string }>(
              "SELECT target FROM connection_active_target_local WHERE singleton = 1",
            );
            storedTarget = row?.target ?? null;
          } catch {
            storedTarget = null;
          }
        }
        const choice = personaBinding.registration
          ? { registrationId: null as string | null, useOnDevicePath: false }
          : applyMessageServer({
              connections: await runtime.connectionRepo.list(),
              checkedTarget: await runtime.connectionRepo.readActiveTarget(),
              storedTarget,
              linkedRegistrationIds: (await runtime.registry.list()).map(
                (item) => item.id,
              ),
              conversationKind: conversationSelection?.kind,
            });
        let selected = conversationSelection;
        let sendOnDevice = false;
        if (!personaBinding.registration && choice.registrationId) {
          const checkedRegistration = await runtime.registry.get(
            choice.registrationId,
          );
          if (checkedRegistration) {
            selected = checkedRegistration;
            setRegistration(checkedRegistration);
          }
        } else if (!personaBinding.registration && choice.useOnDevicePath) {
          selected = undefined;
          sendOnDevice = true;
          setRegistration(undefined);
        }
        const sharingEndpoint = selected
          ? registeredSharingEndpoint(selected)
          : undefined;
        if (sharingEndpoint) {
          await requestNetworkSharing(sharingEndpoint, admission.signal);
          admission.assertActive();
        }
        // Refresh each send: the same model can be restarted with a different limit.
        const detectedContext = selected
          ? await discoverRegisteredModelContext(
              selected,
              { fetch: providerFetch as FetchLike, secrets: runtime.secrets },
              admission.signal,
            )
          : undefined;
        if (
          selected &&
          supportsContextDiscovery(selected) &&
          screenMounted.current &&
          currentContextKey.current === modelContextKey(selected)
        ) {
          setServerContext({
            key: modelContextKey(selected),
            status: detectedContext ? "available" : "unavailable",
            ...(detectedContext
              ? {
                  ...(detectedContext.contextWindowTokens
                    ? { tokens: detectedContext.contextWindowTokens }
                    : {}),
                  ...(detectedContext.maxOutputTokens
                    ? { maxOutputTokens: detectedContext.maxOutputTokens }
                    : {}),
                  ...(detectedContext.toolsSupported
                    ? { toolsSupported: true as const }
                    : {}),
                }
              : {}),
          });
        }
        const fileIntent =
          workspaceFileIntent(text) ??
          (payload.toolIds.includes(WORKSPACE_FILES_TOOL)
            ? { path: "notes.md" }
            : undefined);
        const wantsFiles =
          !!fileIntent ||
          requestsWorkspaceTools(text) ||
          payload.toolIds.includes(WORKSPACE_FILES_TOOL);
        const savedWebSettings = await runtime.webSettings.read();
        const savedWebOverride =
          await runtime.webSettings.readConversationOverride(
            runtime.conversationId,
          );
        const savedToolPolicy = {
          global: await runtime.toolSettings.load(),
          conversation: await runtime.toolSettings.loadConversation(
            runtime.conversationId,
          ),
        };
        const offlineRequested = offlineInstructionRequested(text);
        const mcpAllowed =
          !offlineRequested &&
          resolveToolPolicy({
            ...savedToolPolicy,
            capabilities: { tools: "yes" },
          }).engaged;
        const mcpCandidates = mcpAllowed
          ? await runtime.mcpServers
              .load()
              .then(eligibleMcpServers)
              .catch((cause: unknown) => {
                traceLog.event("Read saved tool servers", "failed", {
                  errorName: cause instanceof Error ? cause.name : "Error",
                });
                return [];
              })
          : [];
        // Autonomous research needs the adapter built with tool support, so
        // the saved Auto policy must be consulted before the port is created.
        const nativeToolsSupported =
          selected?.kind === "local-gguf" || (!selected && mode === "local");
        const modelToolsSupported =
          nativeToolsSupported || detectedContext?.toolsSupported === true;
        const webAutoRequested =
          modelToolsSupported &&
          resolveEffectiveWebResearchMode(
            savedWebSettings.mode ?? DEFAULT_WEB_RESEARCH_MODE,
            savedWebOverride,
          ) === "auto" &&
          !offlineRequested &&
          !creativeWritingRequested(text);
        const wantsTime =
          /\b(?:what time is it|current time|local time|time right now)\b/i.test(
            text,
          );
        const toolsEnabled =
          modelToolsSupported &&
          (wantsTime ||
            wantsFiles ||
            webAutoRequested ||
            mcpCandidates.length > 0);
        const fileStore = workspaceFiles!;
        const existingFile = fileIntent
          ? await fileStore.read(validateWorkspacePath(fileIntent.path))
          : undefined;
        if (selected) {
          if (selected.modelId === "model-discovery") {
            setError("Choose a model in Connections before sending.");
            throw new Error("Choose a model in Connections before sending.");
          }
          const refs = [
            ...(selected.credentialRef ? [selected.credentialRef] : []),
            ...(selected.headerRefs ?? []),
          ];
          if (selected.endpoint && refs.length) {
            try {
              await runtime.secrets.resolveHeaders(
                new URL(selected.endpoint).origin,
                refs,
              );
            } catch (cause) {
              const message = describeError(cause, {
                operation: "Read connection credentials",
                recovery:
                  "Open Connections and enter the key again. Your draft is still here.",
              });
              setError(message);
              throw new Error(message);
            }
          }
          modelId = selected.modelId;
          providerId = selected.id;
          connectionId = selected.id;
          const ninferThinkingControl =
            detectedContext?.toolsSupported === true;
          const cacheKey = JSON.stringify([
            selected,
            toolsEnabled,
            ninferThinkingControl,
          ]);
          port =
            providerCache.current.get(cacheKey) ??
            createRegisteredChatProvider(selected, {
              toolsEnabled,
              ninferThinkingControl,
              fetch: providerFetch as FetchLike,
              secrets: runtime.secrets,
              lmStudioIntegrations: () => runtime.lmStudioIntegrations.load(),
              nativePort: nativeChatPort(runtime.blobs),
            });
          providerCache.current.set(cacheKey, port);
          modelRecordId = await ensureModel(
            runtime.db,
            providerId,
            `chat:${selected.id}`,
            modelId,
            selected.kind === "local-gguf"
              ? "llama.rn"
              : selected.kind === "apple-fm"
                ? "foundation-models"
                : "remote",
            selected.kind,
          );
        } else if (mode === "local" || sendOnDevice) {
          if (!selectedModel)
            throw new Error(
              "Install a compatible GGUF from Models before starting offline chat.",
            );
          modelId = `blob:${selectedModel}`;
          providerId = "00000000-0000-7000-8000-000000000026";
          connectionId = "00000000-0000-7000-8000-000000000026";
          port = createLocalChatPort(runtime.blobs);
          modelRecordId = await ensureModel(
            runtime.db,
            providerId,
            "local-gguf",
            modelId,
            "llama.rn",
            "gguf",
          );
          await runtime.db.runAsync(
            "INSERT INTO first_run_chat_settings(mode,conversation_id,model_id,model_record_id,connection_id) VALUES(?,?,?,?,?) ON CONFLICT(mode) DO UPDATE SET conversation_id=excluded.conversation_id,model_id=excluded.model_id,model_record_id=excluded.model_record_id,connection_id=excluded.connection_id,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')",
            mode,
            runtime.conversationId,
            modelId,
            modelRecordId,
            connectionId,
          );
        } else {
          const saved = await runtime.setup.get(runtime.connectionId);
          if (!saved) {
            setShowSetup(true);
            throw new Error("Set up your OpenAI endpoint before sending.");
          }
          await requestNetworkSharing(saved.endpointUrl, admission.signal);
          admission.assertActive();
          modelId = runtime.fallbackModelId ?? saved.modelId;
          providerId = "00000000-0000-7000-8000-000000000021";
          connectionId = runtime.connectionId;
          port = createOpenAIResponsesProvider({
            secrets: runtime.secrets,
            resolveConnection: async (id: string) => {
              const connection = await resolveOpenAIEndpointConnection(
                runtime.setup,
                id,
              );
              return { ...connection, modelId };
            },
            fetch: providerFetch as FetchLike,
          });
          modelRecordId = await ensureModel(
            runtime.db,
            providerId,
            "OpenAI Responses",
            modelId,
            "cloud",
            "openai-responses",
          );
          await runtime.db.runAsync(
            "INSERT INTO first_run_chat_settings(mode,conversation_id,model_id,model_record_id,connection_id) VALUES(?,?,?,?,?) ON CONFLICT(mode) DO UPDATE SET conversation_id=excluded.conversation_id,model_id=excluded.model_id,model_record_id=excluded.model_record_id,connection_id=excluded.connection_id,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')",
            mode,
            runtime.conversationId,
            modelId,
            modelRecordId,
            connectionId,
          );
        }
        const binding = createProviderBinding({
          connectionId,
          providerId,
          modelRecordId,
          modelId,
          port,
        });
        port = safeChatProvider(port);
        const providerCapabilities = await selectedCapabilities(port, modelId);
        const appCapabilities = {
          ...providerCapabilities,
          "chat.systemPrompt": "yes" as const,
          "parameter.contextWindow": "yes" as const,
        };
        const toolPolicy = resolveToolPolicy({
          ...savedToolPolicy,
          capabilities: providerCapabilities,
        });
        const webPolicy = resolveWebResearchPolicy({
          appWideMode: savedWebSettings.mode ?? DEFAULT_WEB_RESEARCH_MODE,
          conversationOverride: savedWebOverride,
          capabilities: providerCapabilities,
          text,
          searchEnabled: payload.searchEnabled,
          fetchPagesEnabled: payload.toolIds.includes(WEB_FETCH_TOOL),
          previousUserMessages: users.map((message) => message.text),
        });
        const webPlan = webPolicy.intent;
        setCapabilities(appCapabilities);
        const settingsStore = runtime.composition.settingsForConversation(
          runtime.conversationId,
        );
        const presets = await settingsStore.loadPresets({
          modelId,
          personaId: identity.personaId,
        });
        const runCatalogId = models.find(
          (model) => model.id === managedBlobIdFromModelId(modelId),
        )?.catalogId;
        const publisherDefaults = runCatalogId
          ? catalogPublisherDefaults(runCatalogId)
          : undefined;
        const settings = resolveSettings({
          presets: { ...EMPTY_PRESETS, ...presets },
          personaEnabled: identity.personaId !== DEFAULT_PERSONA_ID,
          capabilities: appCapabilities,
          ...(detectedContext
            ? {
                ...(detectedContext.contextWindowTokens
                  ? { serverContextWindow: detectedContext.contextWindowTokens }
                  : {}),
              }
            : {}),
          ...(publisherDefaults ? { publisherDefaults } : {}),
        });
        const transport =
          selected?.kind === "openai" || (!selected && mode === "openai")
            ? ("openai-responses" as const)
            : ("text" as const);
        const prepared = await runtime.intake.prepare({
          refs: payload.attachments.map((item) => item.id),
          text,
          capabilities: providerCapabilities,
          transport,
        });
        if (selected?.kind === "gemini" || selected?.kind === "mistral") {
          const upstream = port;
          // This route prepares document text in context; these adapters reserve refs for images.
          port = {
            ...upstream,
            startRun: (request, signal) =>
              upstream.startRun({ ...request, attachmentRefs: [] }, signal),
          };
        }
        const nativeGguf =
          selected?.kind === "local-gguf" || (!selected && mode === "local");
        const onDeviceRun = nativeGguf || selected?.kind === "apple-fm";
        const explicitResearch = webPlan.search || webPlan.fetchPages;
        const automaticResearch =
          !explicitResearch && webPolicy.automaticTools && toolPolicy.engaged;
        const fileTools =
          toolsEnabled && wantsFiles
            ? createWorkspaceTools(fileStore).filter(
                (tool) => toolPolicy.tools[tool.name] !== false,
              )
            : [];
        // One autonomous turn owns its research client so search/read counts
        // and the configured provider stay per answer.
        const researchClient =
          explicitResearch || automaticResearch
            ? await createConfiguredWebResearchClient({
                settings: runtime.webSettings,
                secrets: runtime.secrets,
                publicFetch: webAccessFetch,
                searchApiFetch: braveSearchFetch,
                providerFetch: researchProviderFetch,
              })
            : createWebResearchClient(
                webAccessFetch,
                undefined,
                requestResearchSharing,
              );
        const webTools = automaticResearch
          ? createWebResearchTools(researchClient).filter(
              (tool) => toolPolicy.tools[tool.name] !== false,
            )
          : [];
        const timeTools =
          toolsEnabled && wantsTime
            ? [createCurrentTimeTool()].filter(
                (tool) => toolPolicy.tools[tool.name] !== false,
              )
            : [];
        const mcpCollected =
          toolPolicy.engaged && mcpCandidates.length
            ? await prepareMcpToolsForRun(
                mcpCandidates,
                runtime.secrets,
                admission.signal,
              )
            : undefined;
        mcpFinalize = mcpCollected?.finalize ?? null;
        admission.assertActive();
        const loopTools = [
          ...fileTools,
          ...webTools,
          ...timeTools,
          ...(mcpCollected?.tools ?? []),
        ];
        const toolReservation = loopTools.length
          ? conservativeTokenCount([
              {
                id: "workspace-tool-definitions",
                role: "system",
                parts: [
                  {
                    type: "text",
                    text: JSON.stringify(
                      loopTools.map(({ name, description, parameters }) => ({
                        name,
                        description,
                        parameters,
                      })),
                    ),
                  },
                ],
              },
            ]) + 64
          : 0;
        const requestedBudget =
          typeof settings.outbound.contextWindow === "number"
            ? Math.max(
                256,
                Math.min(
                  onDeviceRun ? 8192 : 2_000_000,
                  settings.outbound.contextWindow,
                ),
              )
            : 4096;
        const budget = Math.min(
          requestedBudget,
          detectedContext?.contextWindowTokens ?? requestedBudget,
        );
        const webReservation = explicitResearch
          ? Math.min(2000, Math.floor(budget / 3))
          : 0;
        const chatBudget = budget - webReservation - toolReservation;
        if (chatBudget < 2)
          throw new ContextBudgetError(
            `Web research and file tools need more room than this ${budget}-token context allows. Increase Context window to match your model or turn these options off. Your draft is preserved.`,
          );
        const configuredOutputTokens =
          typeof settings.outbound.max_output_tokens === "number"
            ? Math.max(1, settings.outbound.max_output_tokens)
            : Math.min(
                Math.floor(chatBudget / 2),
                settings.outbound.reasoning === true ? 4096 : 2048,
              );
        const reservation = Math.min(
          chatBudget - 1,
          configuredOutputTokens,
          detectedContext?.maxOutputTokens ?? Number.MAX_SAFE_INTEGER,
        );
        let documentPort = port;
        if (loopTools.length) {
          const registry = new ToolRegistry();
          for (const tool of loopTools) registry.register(tool);
          documentPort = new ToolLoopEngine({
            registry,
            store: runtime.toolInvocations,
            createId: createChatId,
          }).wrap(port, () => ({
            globalEnabled: toolPolicy.engaged,
            capabilities: providerCapabilities,
            roundLimit: toolPolicy.roundLimit,
            finishWithCollectedEvidence: webTools.length === loopTools.length,
            maxToolCalls: 12,
            deadlineMs: 300_000,
            maxArgumentBytes: 1_000_000,
            maxResultBytes: 256 * 1024,
            maxContextBytes: 8 * 1024 * 1024,
            maxEventBytes: 1024 * 1024,
            maxTotalEventBytes: 8 * 1024 * 1024,
            tokenBudget: budget,
            reservedOutputTokens: reservation,
          }));
          if (fileIntent)
            documentPort = withVerifiedWorkspaceFileSave(documentPort, {
              path: fileIntent.path,
            });
        } else if (fileIntent) {
          documentPort = withWorkspaceFileOutput(port, {
            store: fileStore,
            path: fileIntent.path,
            ...(existingFile
              ? { expectedRevision: existingFile.revision }
              : {}),
            createId: createChatId,
          });
        } else if (wantsFiles) {
          throw new Error(
            "This model has not reported support for reading or listing workspace files. Open Files to preview them, or select a model with file tool support. You can still ask this model to write a Markdown or text file.",
          );
        }
        if (webTools.length)
          documentPort = withWebResearchToolSources(documentPort);
        const generationPort = withWebResearch(documentPort, {
          client: researchClient,
          text,
          search: webPlan.search,
          fetchPages: webPlan.fetchPages,
          ...(webPlan.searchQuery !== undefined
            ? { searchQuery: webPlan.searchQuery }
            : {}),
          maxContextCharacters: Math.max(256, webReservation * 2),
          maxContextBytes: Math.max(0, webReservation * 4 - 64),
          createId: createChatId,
        });
        const engine = new AdvancedChatEngine({
          db: runtime.db,
          createId: createChatId,
          generationOwner: runtime.generationSession.owner,
          retryAfterOutputLimit: false,
          context: {
            tokenBudget: chatBudget,
            reservedToolTokens: toolReservation + webReservation,
            reservedOutputTokens: reservation,
            policy: requestedPolicy ?? contextPolicy,
          },
          resolveContextParts: async (parts) => {
            const keepThinking = settings.effective.keepThinking === true;
            const visible = parts.flatMap((part) => {
              if (part.type !== "reasoning") return [part];
              if (!keepThinking) return [];
              const text = typeof part.text === "string" ? part.text : "";
              return text ? [{ ...part, type: "text", text }] : [];
            });
            const batchNotes: string[] = [];
            const resolved = await Promise.all(
              visible.map(async (part) => {
                if (typeof part.attachmentId !== "string") return part;
                const item = await runtime.intake.attachments.get(
                  part.attachmentId,
                );
                if (!item)
                  throw new Error("A saved attachment is unavailable.");
                if (item.kind !== "image") {
                  return {
                    type: "text",
                    attachmentId: item.id,
                    text: `[Attachment: ${item.name}]\n${item.extractedText?.slice(0, 64_000) ?? ""}`,
                  };
                }
                const fitted = fitPhotoToPhysicalBatch(
                  {
                    id: item.id,
                    visionTokens: visionTokensFromBytes(item.byteLength),
                  },
                  settings.effective.resize_images === true,
                );
                if (fitted.note) batchNotes.push(fitted.note);
                return {
                  type: "image",
                  attachmentId: item.id,
                  byteLength: item.byteLength,
                };
              }),
            );
            if (batchNotes[0]) setAttachmentNotice(batchNotes[0]);
            return resolved;
          },
          resolveProviderContext: async (message) => {
            const refs = message.parts.flatMap((part) =>
              typeof part.attachmentId === "string" ? [part.attachmentId] : [],
            );
            const text = message.parts
              .filter((part) => part.type === "text" && !part.attachmentId)
              .map((part) => part.text ?? "")
              .join("\n");
            if (!refs.length) return [{ kind: message.role, value: text }];
            return (
              await runtime.intake.prepare({
                refs,
                text,
                capabilities: providerCapabilities,
                transport,
              })
            ).providerContext;
          },
        });
        const integration = createMobileChatIntegration(
          retryUserMessageId
            ? {
                send: (input) =>
                  engine.regenerate({
                    ...input,
                    userMessageId: retryUserMessageId,
                  }),
              }
            : engine,
          runtime.features,
        );
        const handle = await admission.admit(() =>
          integration.send({
            conversationId: runtime.conversationId,
            text,
            binding: { ...binding, port: generationPort },
            parameters: {
              ...settings.outbound,
              max_output_tokens: reservation,
              ...(nativeGguf
                ? { contextWindow: budget, max_output_tokens: reservation }
                : {}),
            },
            userParts: prepared.userParts,
            attachmentRefs: prepared.attachmentRefs,
            ...(loopTools.length
              ? { permittedTools: loopTools.map((tool) => tool.name) }
              : {}),
            contextParts: prepared.contextParts,
            pendingContext: prepared.providerContext,
            systemPrompt: [
              aboutYouPrompt(),
              compactSaved.current?.visible,
              personaSystemPrompt(
                identity,
                settings.outbound.systemPrompt,
                memoryPrompt?.value,
              ),
              fileIntent
                ? workspaceDocumentInstruction(fileIntent, toolsEnabled)
                : fileTools.length
                  ? "Files are saved in this chat workspace. Use workspace_list_files, workspace_read_file and workspace_write_file for file requests. Read the current revision before updating an existing file. Only say a file is saved after a successful write result."
                  : undefined,
              fileIntent && existingFile && !toolsEnabled
                ? `Existing file ${JSON.stringify(existingFile.path)} (revision ${existingFile.revision}) to update:\n${existingFile.content}`
                : undefined,
              webTools.length
                ? "You can use web_search and web_fetch for current, changing or uncertain facts. Run them instead of guessing, cite the pages they return, and answer directly when no fresh information is needed. Stay within two searches and four page reads per answer."
                : undefined,
            ]
              .filter(Boolean)
              .join("\n\n"),
            reasoning: settings.outbound.reasoning === true,
            json: settings.outbound.json_mode === true,
          }),
        );
        lastPayload.current = payload;
        lastUserMessageId.current = handle.userMessageId;
        lastAssistantMessageId.current = handle.assistantMessageId;
        setAttachmentNotice(
          prepared.truncatedAttachmentIds.length
            ? "Attachment text was shortened to fit this message. Original files remain saved."
            : "",
        );
        setSourceMessageId(undefined);
        activeRun.current = handle;
        if (
          !screenMounted.current ||
          (AppState.currentState !== "active" && !liveActivityEnabled())
        )
          await handle.stop();
        else if (AppState.currentState !== "active")
          await runtime.lifecycle.continueAfterBackground(handle.runId);
        try {
          const captured = await runtime.identities.personas.captureRun(
            runtime.conversationId,
            handle.runId,
            identity,
          );
          if (
            captured.photoAttachmentId &&
            appearanceLookRef.current.showCharacterItsLook
          ) {
            await runtime.intake.attachments.retain(
              `persona-run:${handle.runId}`,
              captured.photoAttachmentId,
            );
          }
          await runtime.features.beginRun(
            handle,
            runtime.conversationId,
            onDeviceRun ? "local" : "remote",
          );
          const title = payload.text.trim().replace(/\s+/g, " ").slice(0, 60);
          if (title) {
            await runtime.db.runAsync(
              "UPDATE conversations SET title=? WHERE id=? AND (title IS NULL OR title IN ('Offline chat','OpenAI chat'))",
              title,
              runtime.conversationId,
            );
          }
          for (const ref of prepared.attachmentRefs) {
            await runtime.intake.attachments.retain(
              `message:${handle.userMessageId}`,
              ref,
            );
            await runtime.intake.attachments.release(
              `draft:${runtime.conversationId}`,
              ref,
            );
          }
          setContextUsed(handle.contextUsage.inputTokens);
          setContextBudget(handle.contextUsage.tokenBudget);
          const packedPolicy = requestedPolicy ?? contextPolicy;
          if (
            (packedPolicy === "roll" || packedPolicy === "cut-middle") &&
            handle.contextUsage.omittedMessageIds.length > 0 &&
            !omissionTold.current
          ) {
            omissionTold.current = true;
            setOmissionNote(OMISSION_NOTE);
          }
          setContextProgress(
            formatContextSummary({
              estimatedInputTokens: handle.contextUsage.inputTokens,
              chatBudget: handle.contextUsage.tokenBudget,
              reservedOutputTokens: handle.contextUsage.reservedOutputTokens,
              reservedToolTokens: toolReservation + webReservation,
              omittedMessages: handle.contextUsage.omittedMessageIds.length,
            }) ?? "",
          );
          let runFailed = false;
          let runCanceled = false;
          let finalAssistant = "";
          let showingGenerationStage = false;
          const replyTimer = createReplyTimer();
          for await (const event of handle.events) {
            replyTimer.observe(event);
            if (event.type === "RunFailed") runFailed = true;
            if (
              nativeGguf &&
              (event.type === "LoadProgress" || event.type === "PromptProgress")
            ) {
              if (event.detail) {
                showingGenerationStage = true;
                setGenerationStage(event.detail);
              }
              const budgetDetail =
                event.type === "LoadProgress"
                  ? formatNativeContextReduction(event.contextAllocation)
                  : formatNativePromptBudget(event.nativeBudget);
              if (budgetDetail)
                setContextProgress((usage) =>
                  usage.includes(budgetDetail)
                    ? usage
                    : `${usage} ${budgetDetail}`,
                );
              traceLog.event(
                event.type === "PromptProgress"
                  ? "Prepare on-device prompt"
                  : event.fraction === 1
                    ? "Prepare on-device generation"
                    : "Load on-device model",
                "start",
              );
            }
            if (
              showingGenerationStage &&
              (event.type === "TextDelta" || event.type === "ReasoningDelta")
            ) {
              showingGenerationStage = false;
              setGenerationStage("");
            }
            if (event.type === "RunStarted")
              traceLog.event("Generate response", "start");
            if (event.type === "RunCompleted") {
              traceLog.event("Generate response", "complete");
              if (isOutputLimitFinish(event.finishReason))
                setContextProgress(
                  (usage) => `${usage} ${OUTPUT_LIMIT_NOTICE}`,
                );
            }
            if (event.type === "RunCanceled") {
              runCanceled = true;
              traceLog.event("Generate response", "cancelled");
            }
            if (event.type === "RunFailed")
              setError(
                describeError(chatFailureCause(event.error), {
                  operation: "Generate response",
                  recovery:
                    "Check the model and connection, then retry your saved message.",
                }),
              );
            const transcript = await presentTranscript(
              runtime.db,
              runtime.engine,
              runtime.conversationId,
            );
            setUsers(transcript.users);
            setAssistants(transcript.assistants);
            const lastAssistant = transcript.assistants.at(-1);
            if (lastAssistant)
              finalAssistant = assistantPlainText(lastAssistant);
          }
          if (runFailed) return false;
          // The Analytics chart is built from these on-device samples. Nothing
          // is recorded for a stopped reply or one that reported no tokens.
          const replyTiming =
            nativeGguf && !runCanceled ? replyTimer.sample() : null;
          if (replyTiming)
            void recordModelTiming(runtime.db, {
              modelId,
              modelName: selected?.label?.trim() || modelId,
              ...replyTiming,
            }).catch((cause: unknown) =>
              traceLog.event("Record reply timing", "failed", {
                errorName: cause instanceof Error ? cause.name : "unknown",
              }),
            );
          if (
            runtime.media.service &&
            !runCanceled &&
            AppState.currentState === "active"
          )
            void onChatTurnCompleted(
              {
                conversationId: runtime.conversationId,
                assistantText: finalAssistant,
                finalState: "completed",
                personaProfile: identity.profile,
              },
              {
                service: runtime.media.service,
                defaultWorkflow: DEFAULT_MEDIA_WORKFLOW,
                findWorkflow: (workflowName) =>
                  workflowName === DEFAULT_MEDIA_WORKFLOW.name
                    ? DEFAULT_MEDIA_WORKFLOW
                    : undefined,
              },
            ).catch((cause: unknown) =>
              traceLog.event("Image request from reply", "failed", {
                errorName: cause instanceof Error ? cause.name : "unknown",
              }),
            );
          const missingMood = replyMood(finalAssistant);
          if (
            appearanceLookRef.current.createMissingExpressions &&
            missingMood &&
            runtime.media.service &&
            !runCanceled
          ) {
            const stage = readPersonaStage(identity.profile);
            const savedImageServer = await runtime.media.serverConfigs
              .load()
              .catch(() => undefined);
            const personaWorkflow = personaImageWorkflow(stage);
            const workflow =
              savedImageServer?.backend === "comfyui" && personaWorkflow
                ? personaWorkflow
                : DEFAULT_MEDIA_WORKFLOW;
            requestMissingExpression(
              true,
              missingMood,
              {
                create: ({ prompt }) => {
                  const service = runtime.media.service;
                  if (!service) return;
                  void service
                    .requestGeneration({
                      conversationId: runtime.conversationId,
                      prompt,
                      requestedBy: "button",
                      workflow,
                    })
                    .catch((cause: unknown) =>
                      traceLog.event("Create missing expression", "failed", {
                        errorName:
                          cause instanceof Error ? cause.name : "unknown",
                      }),
                    );
                },
              },
              stage.sprites,
            );
          }
          if (
            voicePrefsRef.current.autoRead &&
            !callListening.current &&
            finalAssistant.trim() !== "" &&
            !runCanceled &&
            screenMounted.current &&
            AppState.currentState === "active"
          ) {
            traceLog.event("Read reply aloud", "start");
            void runtime.voiceStudio
              .readAloud(
                resolveReadAloudTarget(
                  voicePrefsRef.current,
                  persona ?? undefined,
                ),
                finalAssistant,
                voicePrefsRef.current.locale,
              )
              .catch((cause: unknown) =>
                setError(
                  describeError(cause, {
                    operation: "Read reply aloud",
                    recovery:
                      "Open Voice settings, choose a ready voice, or turn auto-read off.",
                  }),
                ),
              );
          }
          if (
            memoryPolicy.extract &&
            screenMounted.current &&
            AppState.currentState === "active"
          ) {
            const extractor = new ProviderMemoryExtractor({
              port,
              providerConnectionId: connectionId,
              modelId,
              createId: createChatId,
              modelSystemPrompt: memoryModelControlPrompt(
                settings.outbound.systemPrompt,
              ),
              json: providerCapabilities.structuredOutput === "yes",
            });
            void runtime.identities.memoryExtraction
              .enqueueCompleted({
                runId: handle.runId,
                userMessageId: handle.userMessageId,
                conversationId: runtime.conversationId,
                policy: memoryPolicy,
                extractor,
                isStillAllowed: async (transaction) =>
                  (await runtime.identities.memory.preferences(transaction))
                    .extractionEnabled,
              })
              .then((result) => {
                if (screenMounted.current && result.status === "failed")
                  setError(
                    "The reply is saved, but memory extraction failed. You can add a fact in Memory.",
                  );
              })
              .catch((cause) => {
                if (screenMounted.current)
                  setError(
                    describeError(cause, {
                      operation: "Update memory from reply",
                      recovery:
                        "Your reply is saved. Open Memory to add a fact manually or turn automatic memory off.",
                    }),
                  );
              });
          }
        } catch (cause) {
          await handle.stop();
          try {
            // Setup can fail before iteration; deliver the durable cancellation to feature hooks.
            for await (const _event of handle.events) {
              /* settle cancellation */
            }
          } catch (settleCause) {
            // Preserve the original recoverable error after the engine has settled the run.
            traceLog.event("Settle failed response", "failed", {
              errorName:
                settleCause instanceof Error ? settleCause.name : "Error",
            });
          }
          throw toRecoverableChatError(cause);
        } finally {
          activeRun.current = null;
          await loadTranscript();
        }
      } catch (cause) {
        if (
          cause instanceof ContextBudgetError &&
          (requestedPolicy ?? contextPolicy) === "stop"
        ) {
          setError(STOP_SEND_ERROR);
          return;
        }
        throw cause;
      } finally {
        setGenerationStage("");
        if (mcpFinalize !== null) await mcpFinalize().catch(() => undefined);
        admission.finish();
        setActiveStop(null);
        sendPending.current = false;
        setWorking(false);
        finishRun();
        runSettled.current = null;
      }
    },
    [
      contextPolicy,
      loadTranscript,
      mode,
      models,
      runtime,
      selectedModel,
      users,
      workspaceFiles,
    ],
  );

  const openConversation = async (
    conversationId: string,
    focusMessageId?: string,
    options: { keepPanel?: boolean } = {},
  ) => {
    if (!runtime) return;
    if (sendPending.current || activeRun.current)
      throw new Error(
        "Stop the current response before opening another conversation.",
      );
    if (!(await runtime.history.getConversation(conversationId)))
      throw new Error("Conversation is unavailable.");
    const leftDraft =
      conversationId !== runtime.conversationId &&
      drafts.has(runtime.conversationId);
    await runtime.identities.memoryExtraction.cancelPending();
    // A group chat is a chat with a style: any open request (history list,
    // library search) lands on the room screen instead of the solo engine.
    const room = groupConfigStore
      ? await groupConfigStore.roomForConversation(conversationId)
      : null;
    if (room) {
      setPanel(null);
      setError("");
      setPendingLeave(null);
      router.push({ pathname: "/group-chat", params: { roomId: room.id } });
      return;
    }
    await saveActiveChat(runtime.db, conversationId);
    const selected = await runtime.registry.selected(conversationId);
    const fallback = selected
      ? undefined
      : await readFallbackChatSelection(runtime.db, conversationId);
    setRegistration(selected);
    if (fallback) {
      setMode(fallback.mode);
      if (fallback.mode === "local")
        setSelectedModel(managedBlobIdFromModelId(fallback.modelId));
    }
    setRuntime({
      ...runtime,
      conversationId,
      fallbackModelId: fallback?.modelId ?? null,
      connectionId: fallback?.connectionId ?? runtime.connectionId,
    });
    lastPayload.current = null;
    lastUserMessageId.current = undefined;
    lastAssistantMessageId.current = undefined;
    setContextProgress("");
    if (!options.keepPanel) setPanel(null);
    setShowSetup(false);
    setError("");
    setSourceMessageId(focusMessageId);
    setPendingLeave(null);
    if (leftDraft) {
      const text =
        "Your unsent message is saved in the previous chat. It will be there when you go back.";
      setHeaderNotice(text);
      announce(text);
    } else setHeaderNotice("");
  };

  /** Stops the streaming reply, if any, and waits until the run has fully settled. */
  const stopActiveReply = async () => {
    const settled = runSettled.current;
    foregroundAdmission.stop();
    await activeRun.current?.stop();
    await settled;
  };

  const replyInProgress = () => !!(sendPending.current || activeRun.current);

  const createNewChat = async () => {
    if (!runtime || navigationPending.current || replyInProgress()) return;
    navigationPending.current = true;
    setWorking(true);
    try {
      const id = createChatId();
      await runtime.history.allocateConversation({
        id,
        allocationKey: `new-chat:${id}`,
        now: new Date().toISOString(),
      });
      if (registration) await runtime.registry.select(id, registration.id);
      await selectActivePromptForNewChat(
        runtime.identities.personas,
        id,
        registration?.id,
      );
      await openConversation(id);
    } finally {
      navigationPending.current = false;
      setWorking(false);
    }
  };

  const requestNewChat = () => {
    if (navigationPending.current) return;
    const plan = planNewChat({
      working: replyInProgress(),
      messageCount: users.length + assistants.length,
    });
    if (plan === "confirm-stop") {
      setPendingLeave({ kind: "new" });
      announce(
        "A reply is still being written. Stop it and start a new chat, or keep waiting.",
      );
      return;
    }
    setPanel(null);
    if (plan === "already-new") {
      const text = "This is already a new chat. Type below to start.";
      setHeaderNotice(text);
      announce(text);
      return;
    }
    void createNewChat().catch((cause) =>
      setError(
        describeError(cause, {
          operation: "Create new chat",
          recovery:
            "Retry New chat. Check available device storage if this keeps failing.",
        }),
      ),
    );
  };

  const openFromHistory = (conversationId: string) => {
    if (!runtime) return;
    if (conversationId === runtime.conversationId) {
      setPanel(null);
      return;
    }
    if (replyInProgress()) {
      setPendingLeave({ kind: "open", conversationId });
      announce(
        "A reply is still being written. Stop it and open the other chat, or keep waiting.",
      );
      return;
    }
    void openConversation(conversationId).catch((cause) =>
      setError(
        describeError(cause, {
          operation: "Open saved chat",
          recovery:
            "Choose the chat again in Recent chats. Its saved data was not changed.",
        }),
      ),
    );
  };

  const confirmLeave = async () => {
    const leave = pendingLeave;
    if (!leave) return;
    setPendingLeave(null);
    await stopActiveReply();
    if (leave.kind === "new") await createNewChat();
    else await openConversation(leave.conversationId);
  };

  /** Throws on failure so History can say nothing was removed. */
  const deleteFromHistory = async (conversationId: string) => {
    if (!runtime) return;
    const current = conversationId === runtime.conversationId;
    if (
      pendingLeave?.kind === "open" &&
      pendingLeave.conversationId === conversationId
    )
      setPendingLeave(null);
    let replacement = runtime.conversationId;
    if (current) {
      // Move to a fresh chat first so the screen never shows a deleted conversation.
      await stopActiveReply();
      const id = createChatId();
      await runtime.history.allocateConversation({
        id,
        allocationKey: `new-chat:${id}`,
        now: new Date().toISOString(),
      });
      if (registration) await runtime.registry.select(id, registration.id);
      await selectActivePromptForNewChat(
        runtime.identities.personas,
        id,
        registration?.id,
      );
      await openConversation(id, undefined, { keepPanel: true });
      replacement = id;
    }
    await deleteConversation(runtime.db, conversationId, {
      reassignTo: replacement,
    });
    drafts.forget(conversationId);
    void runConversationCleanups(
      runtime.db,
      conversationCleanupPorts(runtime.intake, runtime.blobs),
    ).catch((cause) =>
      setError(
        describeError(cause, {
          operation: "Clean up deleted chat files",
          recovery:
            "The chat was removed. Reopen the app to retry cleaning its unused files.",
        }),
      ),
    );
  };
  const archives = useMemo(
    () =>
      runtime
        ? createNativeMobileArchivePorts({
            createId: createChatId,
            db: runtime.db,
            blobs: runtime.blobs,
            attachments: runtime.intake.attachments,
            selectedConversationId: () => runtime.conversationId,
          })
        : undefined,
    [runtime],
  );
  const avatarPort = useMemo(
    () =>
      runtime
        ? createManagedPersonaAvatarPort({
            pickImage: (ownerId, signal) =>
              runtime.intake.pickImage(ownerId, signal),
            preview: (id) => runtime.intake.preview(id),
            validateOwnerId: (ownerId) => {
              // Persona owners are UUIDs; chat avatars are namespaced under the conversation id.
              if (EntityIdSchema.safeParse(ownerId).success) return;
              const scoped = /^chat-avatar:(.+)$/.exec(ownerId)?.[1];
              if (scoped && EntityIdSchema.safeParse(scoped).success) return;
              throw new PersonaAvatarError(
                "This chat cannot store an avatar photo.",
              );
            },
            ...(runtime.intake.isManagedPreviewUri
              ? { isManagedPreviewUri: runtime.intake.isManagedPreviewUri }
              : {}),
            release: (id, ownerId) =>
              runtime.intake.attachments.release(ownerId, id),
          })
        : undefined,
    [runtime],
  );
  const handleSettingsChanged = useCallback(
    (kind: "parameters" | "appearance") => {
      if (!runtime || kind !== "appearance") return;
      void runtime.composition
        .settingsForConversation(runtime.conversationId)
        .loadAppearance(runtime.conversationId)
        .then(setAppearance)
        .catch((cause) =>
          setError(
            describeError(cause, {
              operation: "Load chat appearance",
              recovery:
                "Reopen Settings to retry loading your saved appearance.",
            }),
          ),
        );
    },
    [runtime],
  );

  const [headerFace, setHeaderFace] = useState<{
    uri: string;
    crop: FaceCrop | null;
  } | null>(null);
  useEffect(() => {
    if (!runtime || !avatarPort) {
      setHeaderFace(null);
      return;
    }
    const personaPhoto =
      persona && persona.id !== DEFAULT_PERSONA_ID
        ? persona.photoAttachmentId
        : null;
    const wanted = appearance.avatarAttachmentId ?? personaPhoto;
    if (!wanted) {
      setHeaderFace(null);
      return;
    }
    const crop =
      wanted === personaPhoto
        ? readPersonaStage(persona?.profile).faceCrop
        : null;
    let active = true;
    void avatarPort
      .resolve(wanted)
      .then((uri) => {
        if (!active) return;
        setHeaderFace(uri ? personaHeaderFace({ photoUri: uri, crop }) : null);
      })
      .catch(() => {
        if (active) setHeaderFace(null);
      });
    return () => {
      active = false;
    };
  }, [runtime, avatarPort, appearance, persona]);
  if (error && !runtime)
    return (
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          padding: 24,
          gap: 16,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <ErrorNotice message={error} />
        <Tappable
          accessibilityRole="button"
          onPress={() =>
            retryMobileDatabaseOpen(() =>
              setOpenAttempt((attempt) => attempt + 1),
            )
          }
        >
          <Text style={{ color: theme.colors.primary }}>
            Try opening chat again
          </Text>
        </Tappable>
        <LinkButton href="/onboarding" label="Return to setup">
          Return to setup
        </LinkButton>
      </ScrollView>
    );
  if (!runtime)
    return (
      <View style={styles.center}>
        <ActivityIndicator />
        <Text>Opening your private chat...</Text>
      </View>
    );

  const acceptAttachment = async (
    pick: () => Promise<
      Awaited<ReturnType<MobileChatAttachmentIntake["pickFile"]>>
    >,
  ) => {
    let item;
    try {
      item = await pick();
    } catch (cause) {
      if (cause instanceof ChatAttachmentIntakeError && cause.attachment) {
        item = cause.attachment;
        setError(
          describeError(cause, {
            operation: "Prepare attached file",
            recovery:
              "The original file is saved. Remove it before sending, or choose another file.",
          }),
        );
      } else {
        setError(
          describeError(cause, {
            operation: "Add attachment",
            recovery:
              "Choose the file again. Check that the app can read the file and has enough storage.",
          }),
        );
        return null;
      }
    }
    if (!item) return null;
    try {
      const preview = await runtime.intake.preview(item.id);
      return {
        id: item.id,
        name: item.name,
        uri: preview.uri,
        mediaType: item.mimeType,
        sizeBytes: item.byteLength,
      };
    } catch (cause) {
      setError(
        describeError(cause, {
          operation: "Preview attachment",
          recovery:
            "The file is saved. Remove it and choose a supported file if you need a preview.",
        }),
      );
      return null;
    }
  };
  // The page reached through "Connections" is Settings and its sub-pages.
  const settingsTitle = settingsPage?.title ?? "Settings";
  const chatTitle = panel
    ? panel === "providers"
      ? settingsTitle
      : panel === "settings"
        ? "Chat settings"
        : chatPageLabels[panel]
    : historyDisplayTitle({ title: conversationTitle });
  const phoneTitle =
    !panel && ["Offline chat", "OpenAI chat"].includes(chatTitle)
      ? "AI Chat"
      : chatTitle;
  const picture = threadPictureLayout(appearanceBehavior.look, {
    photoUri: headerFace?.uri ?? null,
    crop: headerFace?.crop ?? null,
    moodArt: moodArtUri(readPersonaStage(persona?.profile).sprites),
  });
  const threadFace = picture.header ? headerFace : null;
  const wallpaper = visibleWallpaper(
    {
      uri: appearanceBehavior.look.wallpaperUri,
      dim: appearanceBehavior.look.wallpaperDim,
    },
    appearanceBehavior.chatCustomize(runtime.conversationId),
  );
  const chatLookFrame = {
    sprite: picture.sprite,
    messageAvatar: picture.messageAvatar,
    pictureAbove: picture.pictureAbove,
    hidePictures: picture.hidePictures,
    assistantUsesRow: picture.assistant === "row",
    textSize: picture.textSize,
    buttonSize: picture.buttonSize,
    plainStream: appearanceBehavior.plainStream(),
    followReplies: appearanceBehavior.look.followReplies,
    faceUri: picture.header?.uri ?? appearanceBehavior.look.aiAvatarUri,
  };
  return (
    <View
      style={[
        styles.page,
        { backgroundColor: theme.colors.background },
        appearance.background
          ? { backgroundColor: appearance.background }
          : undefined,
      ]}
    >
      {wallpaper.uri ? (
        <>
          <Image
            source={{ uri: wallpaper.uri }}
            resizeMode="cover"
            accessibilityLabel={
              wallpaper.source === "chat"
                ? "Chat wallpaper"
                : "Shared wallpaper"
            }
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
            }}
          />
          <View
            pointerEvents="none"
            testID="wallpaper-dim"
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              backgroundColor: `rgba(0,0,0,${wallpaper.dim})`,
            }}
          />
        </>
      ) : null}
      <View
        style={[
          styles.header,
          layout.phone && {
            // `padding: 0` alone left the 8pt top and bottom padding in place.
            paddingTop: 0,
            paddingBottom: 0,
            borderBottomWidth: 1,
          },
          // In the thread the app bar is hidden, but Paper's outer layer kept
          // its 64pt height, leaving an empty band above the thread header.
          layout.phone && !panel ? { display: "none" as const } : null,
          { backgroundColor: theme.colors.background },
        ]}
      >
        {layout.phone ? (
          <Appbar
            mode="small"
            style={{
              backgroundColor: theme.colors.background,
              display: panel ? "flex" : "none",
            }}
          >
            {panel ? (
              <Appbar.BackAction
                mode="outlined"
                style={{ width: 44, height: 44, margin: 4 }}
                accessibilityLabel={
                  panel === "providers" && settingsPage?.back
                    ? "Back to settings"
                    : "Return to conversation"
                }
                onPress={() => {
                  if (panel === "providers" && settingsPage?.back)
                    settingsPage.back();
                  else setPanel(null);
                }}
              />
            ) : (
              <Appbar.Action
                mode="outlined"
                icon="menu"
                style={{ width: 44, height: 44, margin: 4 }}
                accessibilityLabel="Open chat menu"
                onPress={() => {
                  Keyboard.dismiss();
                  setPhoneMenuOpen(true);
                }}
              />
            )}
            <Appbar.Content
              accessibilityValue={{
                text:
                  registration?.label ??
                  (selectedModel
                    ? "On-device model"
                    : configured
                      ? configuredModel
                      : "No model connected"),
              }}
              disabled={working}
              style={{
                minHeight: 44,
                justifyContent: "center",
                paddingHorizontal: 4,
              }}
              {...(!panel
                ? {
                    accessibilityLabel: "Choose chat connection",
                    onPress: () => {
                      Keyboard.dismiss();
                      setPanel("providers");
                    },
                  }
                : {})}
              title={
                <View style={{ minWidth: 0 }}>
                  <Text
                    numberOfLines={1}
                    variant="titleMedium"
                    style={{ fontSize: 18, fontWeight: "600" }}
                    {...(panel === "history"
                      ? { accessible: false }
                      : { accessibilityRole: "header" as const })}
                  >
                    {panel === "history" ? "" : panel ? chatTitle : phoneTitle}
                  </Text>
                  {!panel ? (
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <Text
                        numberOfLines={1}
                        variant="bodySmall"
                        style={{
                          color: theme.colors.onSurfaceVariant,
                          flexShrink: 1,
                        }}
                      >
                        {registration?.label ??
                          (selectedModel
                            ? "On-device model"
                            : configured
                              ? configuredModel
                              : "Choose a model")}
                      </Text>
                      <Icon
                        source="chevron-down"
                        size={16}
                        color={theme.colors.onSurfaceVariant}
                      />
                    </View>
                  ) : null}
                </View>
              }
            />
            {!panel ? (
              <>
                <Appbar.Action
                  mode="outlined"
                  icon="history"
                  style={{ width: 44, height: 44, margin: 4 }}
                  accessibilityLabel={
                    panel === "history"
                      ? "Close chat history"
                      : "Open chat history"
                  }
                  onPress={() =>
                    setPanel(panel === "history" ? null : "history")
                  }
                  testID="header-history"
                />
                <Appbar.Action
                  mode="outlined"
                  icon="square-edit-outline"
                  style={{ width: 44, height: 44, margin: 4 }}
                  accessibilityLabel="Start a new chat"
                  onPress={requestNewChat}
                  testID="header-new-chat"
                />
              </>
            ) : (
              <Appbar.Action
                mode="outlined"
                icon="menu"
                accessibilityLabel="Open chat menu"
                onPress={() => {
                  Keyboard.dismiss();
                  setPhoneMenuOpen(true);
                }}
              />
            )}
          </Appbar>
        ) : (
          <View style={[styles.titleRow, !panel ? { display: "none" } : null]}>
            <Tappable
              accessibilityRole="button"
              accessibilityLabel={
                workspace.layout.chatCollapsed
                  ? "Show chat controls"
                  : "Hide chat controls"
              }
              accessibilityState={{ expanded: !workspace.layout.chatCollapsed }}
              onPress={() => {
                void workspace
                  .setLayoutPreferences({
                    chatCollapsed: !workspace.layout.chatCollapsed,
                  })
                  .catch((cause) =>
                    setError(
                      describeError(cause, {
                        operation: "Save chat layout",
                        recovery:
                          "Try changing the layout again. Reopen Settings if this keeps failing.",
                      }),
                    ),
                  );
              }}
              style={{
                minWidth: 44,
                minHeight: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: theme.colors.primary, fontSize: 18 }}>
                {workspace.layout.chatCollapsed ? "▸" : "▾"}
              </Text>
            </Tappable>
            {threadFace ? (
              threadFace.crop ? (
                <View
                  accessibilityLabel={`Conversation avatar photo for ${chatTitle}`}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    overflow: "hidden",
                  }}
                >
                  <Image
                    source={{ uri: threadFace.uri }}
                    resizeMode="stretch"
                    style={headerFaceFrame(threadFace.crop, 36)}
                  />
                </View>
              ) : (
                <Image
                  source={{ uri: threadFace.uri }}
                  accessibilityLabel={`Conversation avatar photo for ${chatTitle}`}
                  style={{ width: 36, height: 36, borderRadius: 18 }}
                />
              )
            ) : appearance.avatar ? (
              <View
                accessible
                accessibilityLabel={`Conversation avatar ${appearance.avatar}`}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: theme.colors.primaryContainer,
                }}
              >
                <Text style={{ color: theme.colors.onPrimaryContainer }}>
                  {appearance.avatar.slice(0, 2).toUpperCase()}
                </Text>
              </View>
            ) : null}
            <Text
              accessibilityRole="header"
              variant="titleMedium"
              numberOfLines={1}
              style={styles.title}
            >
              {panel === "history"
                ? ""
                : panel === "providers"
                  ? settingsTitle
                  : panel
                    ? `${panel[0]!.toUpperCase()}${panel.slice(1)}`
                    : historyDisplayTitle({ title: conversationTitle })}
            </Text>
            <HeaderButton
              glyph="☰"
              label="History"
              accessibilityLabel={
                panel === "history" ? "Close chat history" : "Open chat history"
              }
              selected={panel === "history"}
              onPress={() => setPanel(panel === "history" ? null : "history")}
              testID="header-history"
            />
            <HeaderButton
              glyph="+"
              label="New"
              accessibilityLabel="Start a new chat"
              onPress={requestNewChat}
              testID="header-new-chat"
            />
          </View>
        )}
        {pendingLeave ? (
          <View accessibilityRole="alert" style={styles.headerBar}>
            <Text>
              {working
                ? pendingLeave.kind === "new"
                  ? "A reply is still being written. Stop it and start a new chat?"
                  : "A reply is still being written. Stop it and open the other chat?"
                : "The reply finished."}
            </Text>
            <View style={styles.headerBarActions}>
              <NativeButton
                accessibilityLabel={
                  pendingLeave.kind === "new"
                    ? working
                      ? "Stop reply and start new chat"
                      : "Start new chat"
                    : working
                      ? "Stop reply and open chat"
                      : "Open chat"
                }
                onPress={() =>
                  void confirmLeave().catch((cause) =>
                    setError(
                      describeError(cause, {
                        operation:
                          pendingLeave.kind === "new"
                            ? "Create new conversation"
                            : "Open saved conversation",
                        recovery:
                          "Retry the action. The saved chat remains available in Recent chats.",
                      }),
                    ),
                  )
                }
              >
                {pendingLeave.kind === "new"
                  ? working
                    ? "Stop reply and start new chat"
                    : "Start new chat"
                  : working
                    ? "Stop reply and open chat"
                    : "Open chat"}
              </NativeButton>
              <NativeButton
                accessibilityLabel={working ? "Keep waiting" : "Stay here"}
                mode="text"
                onPress={() => setPendingLeave(null)}
              >
                {working ? "Keep waiting" : "Stay here"}
              </NativeButton>
            </View>
          </View>
        ) : null}
        {headerNotice && !pendingLeave ? (
          <View style={styles.headerBar}>
            <Text style={{ flex: 1 }}>{headerNotice}</Text>
            <NativeButton
              accessibilityLabel="Dismiss message"
              mode="text"
              onPress={() => setHeaderNotice("")}
            >
              OK
            </NativeButton>
          </View>
        ) : null}
        <ChatControlsShell
          phone={layout.phone}
          visible={
            layout.phone ? phoneMenuOpen : !workspace.layout.chatCollapsed
          }
          onClose={() => setPhoneMenuOpen(false)}
        >
          {layout.phone ? (
            <View style={{ gap: 4 }}>
              <VisibleListItem
                title="Connections"
                description={
                  registration
                    ? `${registration.label} · ${registration.modelId}`
                    : "Your PC, LM Studio, Ollama, and cloud providers"
                }
                descriptionNumberOfLines={2}
                left={(props) => <List.Icon {...props} icon="lan-connect" />}
                right={(props) => <List.Icon {...props} icon="chevron-right" />}
                accessibilityRole="button"
                accessibilityLabel="Connections"
                disabled={working}
                onPress={() => {
                  setPanel("providers");
                  setPhoneMenuOpen(false);
                }}
              />
              <VisibleListItem
                title="Models"
                description="Download a model for your iPhone"
                left={(props) => <List.Icon {...props} icon="cellphone" />}
                accessibilityRole="button"
                accessibilityLabel="Models"
                onPress={() => {
                  setPhoneMenuOpen(false);
                  router.navigate("/models");
                }}
              />
              <VisibleListItem
                title="Voices"
                description="Offline voices and read aloud"
                left={(props) => <List.Icon {...props} icon="volume-high" />}
                accessibilityRole="button"
                accessibilityLabel="Voices"
                disabled={working}
                onPress={() => {
                  setPanel("voices");
                  setPhoneMenuOpen(false);
                }}
              />
              <Divider style={{ marginVertical: 8, marginHorizontal: 16 }} />
              {(
                [
                  "library",
                  "files",
                  "settings",
                  "search",
                  "research",
                  "tools",
                  "diagnostics",
                  "archives",
                  "personas",
                  "groups",
                  "media",
                  "memory",
                  "voice",
                ] as const
              )
                .filter(
                  (value) =>
                    setupStyle === "power" ||
                    showAdvancedTools ||
                    ["library", "files", "settings", "tools"].includes(value),
                )
                .map((value) => (
                  <VisibleListItem
                    key={value}
                    title={chatPageLabels[value]}
                    left={(props) => (
                      <List.Icon
                        {...props}
                        icon={
                          (
                            {
                              library: "bookshelf",
                              files: "file-document-outline",
                              settings: "tune",
                              search: "magnify",
                              research: "web",
                              diagnostics: "bug-outline",
                              archives: "archive-outline",
                              personas: "account-outline",
                              groups: "account-group-outline",
                              media: "image-outline",
                              tools: "wrench-outline",
                              memory: "bookmark-outline",
                              voice: "microphone-outline",
                            } as const
                          )[value]
                        }
                      />
                    )}
                    accessibilityRole="button"
                    accessibilityLabel={chatPageLabels[value]}
                    disabled={working}
                    onPress={() => {
                      setPanel(value);
                      setPhoneMenuOpen(false);
                    }}
                  />
                ))}
              {setupStyle === "beginner" ? (
                <VisibleListItem
                  title={showAdvancedTools ? "Fewer tools" : "More tools"}
                  right={() => null}
                  left={(props) => (
                    <List.Icon
                      {...props}
                      icon={showAdvancedTools ? "chevron-up" : "chevron-down"}
                    />
                  )}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showAdvancedTools ? "Fewer tools" : "More tools"
                  }
                  onPress={() => setShowAdvancedTools((value) => !value)}
                />
              ) : null}
              <Divider style={{ marginVertical: 8, marginHorizontal: 16 }} />
              <View
                style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 12 }}
              >
                <Text variant="labelLarge">Appearance</Text>
                <SegmentedButtons
                  value={workspace.themePreference}
                  onValueChange={(value) =>
                    void workspace
                      .setThemePreference(value as "system" | "light" | "dark")
                      .catch((cause) =>
                        setError(
                          describeError(cause, {
                            operation: "Save app theme",
                            recovery:
                              "Choose the theme again in Settings to retry.",
                          }),
                        ),
                      )
                  }
                  buttons={[
                    {
                      value: "system",
                      label: "System",
                      style: { minHeight: 44 },
                    },
                    {
                      value: "light",
                      label: "Light",
                      style: { minHeight: 44 },
                    },
                    { value: "dark", label: "Dark", style: { minHeight: 44 } },
                  ]}
                />
              </View>
              <VisibleListAccordion
                title="Conversation details"
                theme={{ colors: { background: theme.colors.surface } }}
                left={(props) => (
                  <List.Icon {...props} icon="information-outline" />
                )}
              >
                <View
                  style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 8 }}
                >
                  {persona ? (
                    <Text variant="bodySmall">Persona: {persona.name}</Text>
                  ) : null}
                  {persona && personaOverrideLabel(persona.prompt) ? (
                    <Text
                      accessibilityLabel="Persona override"
                      variant="bodySmall"
                    >
                      {persona.prompt}
                    </Text>
                  ) : null}
                  {contextProgress ? (
                    <Text variant="bodySmall">{contextProgress}</Text>
                  ) : null}
                  {Platform.OS === "web" ? (
                    <Text variant="bodySmall">
                      {isDesktopBridge()
                        ? "Provider keys stay in your PC's credential store. PC model servers and cloud providers work here; on-device models need the phone app."
                        : "Browser keys last for this tab. On-device models run in the iPhone app."}
                    </Text>
                  ) : null}
                  {!registration ? (
                    <View
                      style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
                    >
                      <Button
                        mode={mode === "local" ? "contained-tonal" : "text"}
                        disabled={working}
                        onPress={() =>
                          void selectMode("local").catch((cause) =>
                            setError(
                              describeError(cause, {
                                operation: "Open offline chat",
                                recovery:
                                  "Open Models and choose an installed phone model, then retry.",
                              }),
                            ),
                          )
                        }
                      >
                        Offline
                      </Button>
                      <Button
                        mode={mode === "openai" ? "contained-tonal" : "text"}
                        disabled={working}
                        onPress={() =>
                          void selectMode("openai").catch((cause) =>
                            setError(
                              describeError(cause, {
                                operation: "Open OpenAI chat",
                                recovery:
                                  "Check the key and selected model in Connections, then retry.",
                              }),
                            ),
                          )
                        }
                      >
                        OpenAI
                      </Button>
                      {mode === "openai" ? (
                        <Button
                          onPress={() => {
                            setPhoneMenuOpen(false);
                            setShowSetup(true);
                          }}
                        >
                          Edit OpenAI setup
                        </Button>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              </VisibleListAccordion>
            </View>
          ) : (
            <View
              style={[
                styles.headerDetails,
                !layout.phone && layout.keyboardVisible && !panel
                  ? { display: "none" }
                  : undefined,
              ]}
            >
              {Platform.OS === "web" ? (
                <Text variant="bodySmall">
                  {isDesktopBridge()
                    ? layout.compact
                      ? "Desktop · keys stay in the credential store"
                      : "Desktop app: provider keys stay in your credential store. Connect a PC model server or a cloud provider."
                    : layout.compact
                      ? "Browser preview · Keys stay in this tab"
                      : "Browser preview: provider keys last for this tab. On-device models require the iPhone app."}
                </Text>
              ) : null}
              <ScrollView
                horizontal={!layout.phone}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={[
                  styles.modes,
                  layout.phone && { flexWrap: "wrap" },
                ]}
                style={{ flexGrow: 0 }}
              >
                {(
                  [
                    "library",
                    "files",
                    "settings",
                    "search",
                    "research",
                    "tools",
                    "diagnostics",
                    "archives",
                    "providers",
                    "voices",
                    "voice",
                    "personas",
                    "groups",
                    "media",
                    "memory",
                  ] as const
                )
                  .filter(
                    (value) =>
                      setupStyle === "power" ||
                      showAdvancedTools ||
                      [
                        "library",
                        "files",
                        "settings",
                        "providers",
                        "voices",
                        "voice",
                        "tools",
                      ].includes(value),
                  )
                  .map((value) =>
                    layout.phone ? (
                      <Button
                        key={value}
                        mode="text"
                        contentStyle={{ minHeight: 44 }}
                        disabled={working}
                        onPress={() => {
                          setPanel(panel === value ? null : value);
                          setPhoneMenuOpen(false);
                        }}
                      >
                        {chatPageLabels[value]}
                      </Button>
                    ) : (
                      <Tappable
                        key={value}
                        accessibilityRole="button"
                        disabled={working}
                        onPress={() => setPanel(panel === value ? null : value)}
                      >
                        <Text style={styles.link}>{chatPageLabels[value]}</Text>
                      </Tappable>
                    ),
                  )}
                {layout.phone ? (
                  <Button
                    contentStyle={{ minHeight: 44 }}
                    onPress={() => {
                      setPhoneMenuOpen(false);
                      router.navigate("/models");
                    }}
                  >
                    Models
                  </Button>
                ) : (
                  <LinkButton href="/models" label="Models">
                    Models
                  </LinkButton>
                )}
                {setupStyle === "beginner" ? (
                  layout.phone ? (
                    <Button
                      contentStyle={{ minHeight: 44 }}
                      onPress={() => setShowAdvancedTools((value) => !value)}
                    >
                      {showAdvancedTools ? "Fewer tools" : "More tools"}
                    </Button>
                  ) : (
                    <Tappable
                      accessibilityRole="button"
                      onPress={() => setShowAdvancedTools((value) => !value)}
                    >
                      <Text style={styles.link}>
                        {showAdvancedTools ? "Fewer tools" : "More tools"}
                      </Text>
                    </Tappable>
                  )
                ) : null}
              </ScrollView>
              {layout.phone ? (
                <View style={{ gap: 8, paddingVertical: 8 }}>
                  <Text variant="labelLarge">Appearance</Text>
                  <SegmentedButtons
                    value={workspace.themePreference}
                    onValueChange={(value) => {
                      void workspace
                        .setThemePreference(
                          value as "system" | "light" | "dark",
                        )
                        .catch((cause) =>
                          setError(
                            describeError(cause, {
                              operation: "Save app theme",
                              recovery:
                                "Choose the theme again in Settings to retry.",
                            }),
                          ),
                        );
                    }}
                    buttons={[
                      { value: "system", label: "System" },
                      { value: "light", label: "Light" },
                      { value: "dark", label: "Dark" },
                    ]}
                  />
                </View>
              ) : null}
              {registration ? (
                <Text>
                  {registration.kind === "local-gguf" ||
                  registration.kind === "apple-fm"
                    ? `On-device · ${registration.label}`
                    : `${registration.label} - ${registration.modelId}`}
                </Text>
              ) : null}
              {persona ? (
                <Text variant="labelSmall">Persona: {persona.name}</Text>
              ) : null}
              {persona && personaOverrideLabel(persona.prompt) ? (
                <Text
                  accessibilityLabel="Persona override"
                  variant="labelSmall"
                >
                  {persona.prompt}
                </Text>
              ) : null}
              {contextProgress ? (
                <Text variant="labelSmall">{contextProgress}</Text>
              ) : null}
              {!panel && !registration ? (
                <View style={styles.modes}>
                  <ModeButton
                    label="Offline"
                    disabled={working}
                    selected={!registration && mode === "local"}
                    onPress={() =>
                      void selectMode("local").catch((cause) =>
                        setError(
                          describeError(cause, {
                            operation: "Open offline chat",
                            recovery:
                              "Choose an installed model in Models, then retry.",
                          }),
                        ),
                      )
                    }
                  />
                  <ModeButton
                    label="OpenAI"
                    disabled={working}
                    selected={!registration && mode === "openai"}
                    onPress={() =>
                      void selectMode("openai").catch((cause) =>
                        setError(
                          describeError(cause, {
                            operation: "Open OpenAI chat",
                            recovery:
                              "Check the key and model in Connections, then retry.",
                          }),
                        ),
                      )
                    }
                  />
                </View>
              ) : null}
              {panel || registration || sourceMessageId ? null : mode ===
                "local" ? (
                <Text variant="bodySmall">
                  {selectedModel
                    ? `On-device  -  ${models.find((model) => model.id === selectedModel)?.label ?? selectedModel.slice(0, 8)}`
                    : "Offline model required"}
                </Text>
              ) : (
                <Text variant="bodySmall">
                  {configured
                    ? Platform.OS === "web"
                      ? "OpenAI Responses  -  key held in this tab"
                      : "OpenAI Responses  -  key stored securely"
                    : "OpenAI endpoint needs setup"}
                </Text>
              )}
              {!panel &&
              !sourceMessageId &&
              !registration &&
              mode === "local" &&
              models.length > 1 ? (
                <View style={styles.modes}>
                  {models.map((model) => (
                    <ModeButton
                      key={model.id}
                      label={model.label}
                      disabled={working}
                      selected={model.id === selectedModel}
                      onPress={() => setSelectedModel(model.id)}
                    />
                  ))}
                </View>
              ) : null}
              {!panel &&
              !sourceMessageId &&
              !registration &&
              mode === "local" &&
              !selectedModel ? (
                <View style={styles.recovery}>
                  <LinkButton href="/models" label="Open Models">
                    Open Models
                  </LinkButton>
                  <Text variant="bodySmall">
                    Or choose a saved connection in Providers.
                  </Text>
                </View>
              ) : null}
              {!panel &&
              !sourceMessageId &&
              !registration &&
              mode === "local" &&
              selectedModel ? (
                <Text selectable variant="labelSmall">
                  Ready for offline chat.
                </Text>
              ) : null}
              {!sourceMessageId && !registration && mode === "openai" ? (
                <Tappable
                  accessibilityRole="button"
                  disabled={working}
                  onPress={() => setShowSetup((value) => !value)}
                >
                  <Text style={styles.link}>
                    {showSetup
                      ? "Back to chat"
                      : configured
                        ? "Edit OpenAI setup"
                        : "Set up OpenAI"}
                  </Text>
                </Tappable>
              ) : null}
            </View>
          )}
        </ChatControlsShell>
      </View>
      {generationStage ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ paddingHorizontal: 12 }}
        >
          {generationStage}
        </Text>
      ) : null}
      {answerReady ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ paddingHorizontal: 12 }}
        >
          {answerReady}
        </Text>
      ) : null}
      {error ? (
        <View style={{ backgroundColor: theme.colors.background }}>
          <View style={{ padding: 12 }}>
            <ErrorNotice message={error} maxTextHeight={160} />
          </View>
          {!panel && /\bcontext-full\b/.test(error) ? (
            <NativeButton
              accessibilityLabel="Adjust context settings"
              onPress={() => setPanel("settings")}
            >
              Open Settings
            </NativeButton>
          ) : !panel && /web|search|Reader|Brave|DuckDuckGo/i.test(error) ? (
            <NativeButton
              accessibilityLabel="Fix web research"
              onPress={() => setPanel("research")}
            >
              Web research settings
            </NativeButton>
          ) : !panel && registration?.endpoint ? (
            <NativeButton
              accessibilityLabel="Fix connection"
              onPress={() => setPanel("providers")}
            >
              Open Connections
            </NativeButton>
          ) : null}
        </View>
      ) : null}
      {clipboardResult ? (
        <View style={{ backgroundColor: theme.colors.background }}>
          <Text
            accessibilityLiveRegion="polite"
            accessibilityRole={clipboardResult.failed ? "alert" : "text"}
            style={clipboardResult.failed ? styles.error : { padding: 12 }}
          >
            {clipboardResult.message}
          </Text>
        </View>
      ) : null}
      {attachmentNotice && !sourceMessageId ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ paddingHorizontal: 12, paddingVertical: 6 }}
        >
          {attachmentNotice}
        </Text>
      ) : null}
      {panel === "files" && workspaceFiles ? (
        <WorkspaceFilesScreen
          store={workspaceFiles}
          files={nativeArchiveFiles}
          zip={mobileArchiveZip}
          refreshKey={assistants.length}
          phoneLayout={layout.phone}
        />
      ) : panel === "research" ? (
        <WebResearchSettingsPanel
          settings={runtime.webSettings}
          secrets={runtime.secrets}
          conversationId={runtime.conversationId}
        />
      ) : panel === "voices" ? (
        <SpeechPanel
          {...(!layout.phone ? { onClose: () => setPanel(null) } : {})}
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
      ) : panel === "voice" ? (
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
      ) : panel === "providers" ? (
        <ConnectionsScreen
          repository={runtime.connectionRepo}
          secrets={runtime.secrets}
          permission={{
            request: async () =>
              Platform.OS === "ios" || Platform.OS === "android"
                ? "granted"
                : "unavailable",
          }}
          probe={createUnauthenticatedHttpProbe((input, init) =>
            providerFetch(input, { ...init, credentials: "omit" }),
          )}
          connectivity={createManualRedirectConnectionRequest((input, init) =>
            providerFetch(input, init),
          )}
          discoveryAvailable={
            Platform.OS === "ios" || Platform.OS === "android"
          }
          testCloud={(item) =>
            testSavedCloudConnection(item, runtime.secrets, providerFetch)
          }
          onPage={setSettingsPage}
          appBar={layout.phone}
          {...(settingsStart ? { startMode: settingsStart } : {})}
          onChooseModel={(connectionId) =>
            router.push({
              pathname: "/models",
              params: { connection: connectionId },
            } as unknown as Parameters<typeof router.push>[0])
          }
          {...(!layout.phone
            ? {
                onBack: () =>
                  setPanel((current) =>
                    current === "providers" ? null : current,
                  ),
              }
            : {})}
          onOpenRow={(id) => {
            const destination = settingsRootDestination(id);
            if (!destination) {
              if (id === "app-lock") {
                requestAppLockFocus();
                setPanel("settings");
              } else
                notifyTodo(
                  `the “${id}” row does not open anything yet. Needed: a screen for it, or remove the row.`,
                );
              return;
            }
            if ("href" in destination) {
              if ("section" in destination)
                router.push({
                  pathname: "/data",
                  params: { section: destination.section },
                } as unknown as Parameters<typeof router.push>[0]);
              else
                router.push(
                  destination.href as unknown as Parameters<
                    typeof router.push
                  >[0],
                );
              return;
            }
            setPanel(destination.panel);
          }}
          {...(serverFacts
            ? {
                readiness: answerReadiness({
                  ...serverFacts,
                  conversation: registration,
                  deviceModelReady:
                    mode === "local" ? !!selectedModel : configured,
                }),
              }
            : {})}
          onServersChanged={refreshServerFacts}
          {...(registration?.label
            ? { modelSelectionLabel: registration.label }
            : {})}
          {...(persona?.name ? { personaName: persona.name } : {})}
          imageGeneration={imageGenerationLabel}
        />
      ) : panel === "personas" ? (
        <PersonaScreen
          library={runtime.identities.personas}
          openRequest={personaOpen}
          onOpenRequestHandled={() => setPersonaOpen(null)}
          createId={createChatId}
          currentConversationId={runtime.conversationId}
          {...(avatarPort ? { avatarPort } : {})}
          memoryStore={runtime.identities.memory}
          globalMemorySettings={personaMemorySwitches}
          onPersonaMemoryPolicy={async (personaId, share) => {
            await runtime.identities.memoryScope.setPolicy(personaId, {
              share,
            });
          }}
          modelConnections={personaConnections}
          {...(registration?.id
            ? { chatModelConnectionId: registration.id }
            : {})}
          {...(registration?.label
            ? { loadedModelName: registration.label }
            : {})}
          {...(runtime.media.service
            ? {
                expressionImages: {
                  ready: true,
                  backend: expressionBackend,
                  paint: async (request: {
                    prompt: string;
                    sourceUri: string;
                    workflow: {
                      name: string;
                      definition: Record<string, unknown>;
                    };
                  }) => {
                    const settings = await runtime.media.settings.load();
                    if (!settings.enabled)
                      throw new Error(
                        "Image generation is turned off in Settings.",
                      );
                    const service = runtime.media.service;
                    if (!service) return null;
                    const outcome = await service.requestGeneration({
                      conversationId: runtime.conversationId,
                      prompt: request.prompt,
                      requestedBy: "button",
                      inputRefs: [request.sourceUri],
                      workflow: request.workflow,
                    });
                    if (outcome.kind === "suppressed")
                      throw new Error(outcome.reason);
                    if (outcome.kind === "review")
                      throw new Error(
                        "The prompt is waiting for review in Image generation.",
                      );
                    const result = outcome.job.result;
                    const refs =
                      result &&
                      typeof result === "object" &&
                      "outputRefs" in result &&
                      Array.isArray(result.outputRefs)
                        ? result.outputRefs
                        : [];
                    const ref = refs.find(
                      (item): item is string =>
                        typeof item === "string" && item.trim() !== "",
                    );
                    if (!ref)
                      throw new Error(
                        "The image server queued the job and has not returned a picture yet.",
                      );
                    return ref;
                  },
                },
              }
            : {})}
          loadStarterPack={async () => {
            await reloadStarterTropePack({
              library: runtime.identities.personas,
              db: runtime.db,
              attachments: runtime.intake.attachments,
              extraction: createExpoChatAttachmentExtraction(),
              log: (message) => console.warn(message),
            });
          }}
          generatePersona={async (idea, signal, options) => {
            const selected = await runtime.registry.selected(
              runtime.conversationId,
            );
            if (!selected || selected.modelId === "model-discovery")
              return {
                status: "failed",
                message:
                  "Choose a model in Connections before generating a Persona.",
              } as const;
            try {
              return await new ProviderPersonaGenerator({
                port: createRegisteredChatProvider(selected, {
                  toolsEnabled: false,
                  ninferThinkingControl: false,
                  fetch: providerFetch as FetchLike,
                  secrets: runtime.secrets,
                  lmStudioIntegrations: () =>
                    runtime.lmStudioIntegrations.load(),
                  nativePort: nativeChatPort(runtime.blobs),
                }),
                providerConnectionId: selected.id,
                modelId: selected.modelId,
                createId: createChatId,
              }).generate({
                idea,
                signal,
                thinking: options?.thinking === true,
              });
            } catch {
              return {
                status: "failed",
                message:
                  "The selected provider could not start the generation.",
              } as const;
            }
          }}
          {...(!layout.phone ? { onClose: () => setPanel(null) } : {})}
          onProfilesChanged={async () => {
            setPersona(
              await runtime.identities.personas.selected(
                runtime.conversationId,
              ),
            );
          }}
          onSwitch={async () => {
            setPersona(
              await runtime.identities.personas.selected(
                runtime.conversationId,
              ),
            );
            setPanel(null);
          }}
          onLaunchChat={async (intent, opening) => {
            await runtime.history.allocateConversation({
              id: intent.conversationId,
              allocationKey: `persona-chat:${intent.conversationId}`,
              now: new Date().toISOString(),
              title: intent.title,
            });
            await runtime.identities.personas.select(
              intent.conversationId,
              intent.personaId,
            );
            if (opening)
              await insertPersonaOpening(
                runtime.db,
                intent.conversationId,
                opening.transcript,
                createChatId,
              );
            if (registration)
              await runtime.registry.select(
                intent.conversationId,
                registration.id,
              );
            await openConversation(intent.conversationId);
          }}
          onAddToGroup={(intent) => {
            setPendingGroupSeat(intent);
            setPanel("groups");
          }}
        />
      ) : panel === "groups" && groupConfigStore ? (
        <GroupSetupPanel
          store={groupConfigStore}
          library={runtime.identities.personas}
          connections={personaConnections}
          createId={createChatId}
          pendingSeat={pendingGroupSeat}
          onOpenRoom={(roomId) =>
            router.push({ pathname: "/group-chat", params: { roomId } })
          }
          onPendingSeatConsumed={() => setPendingGroupSeat(null)}
          modelChoices={roomModelChoices}
          onRoomSaved={(roomId) =>
            router.push({ pathname: "/group-chat", params: { roomId } })
          }
        />
      ) : panel === "media" && runtime.media ? (
        runtime.media.service ? (
          <MediaPanel
            service={runtime.media.service}
            scheduler={runtime.media.scheduler}
            settings={runtime.media.settings}
            imageForm={runtime.media.imageForm}
            reviews={runtime.media.reviews}
            workflows={[DEFAULT_MEDIA_WORKFLOW]}
            conversationId={runtime.conversationId}
            onOpenInChat={(target) => {
              void openConversation(
                target.conversationId,
                target.messageId,
              ).catch((cause) =>
                setError(
                  describeError(cause, {
                    operation: "Open image in chat",
                    recovery:
                      "Open the chat from History. The message may have been removed.",
                  }),
                ),
              );
            }}
            personaWorkflow={personaImageWorkflow(
              readPersonaStage(persona?.profile),
            )}
          />
        ) : (
          <Text style={{ padding: 16 }}>
            {runtime.media.failure?.message ??
              "Image generation is not configured on this device."}
          </Text>
        )
      ) : panel === "memory" ? (
        <MemoryScreen
          store={runtime.identities.memory}
          {...(!layout.phone ? { onClose: () => setPanel(null) } : {})}
          onOpenSource={(conversationId, messageId) => {
            void openConversation(conversationId, messageId).catch((cause) =>
              setError(
                describeError(cause, {
                  operation: "Open memory source chat",
                  recovery:
                    "Open the saved conversation from Library. Its messages may have been removed.",
                }),
              ),
            );
          }}
          onPreferencesChanged={(value) => {
            if (!value.extractionEnabled)
              void runtime.identities.memoryExtraction
                .cancelPending({ waitForResources: false })
                .catch((cause) =>
                  setError(
                    describeError(cause, {
                      operation: "Stop automatic memory",
                      recovery:
                        "Turn automatic memory off again in Memory to retry stopping it.",
                    }),
                  ),
                );
          }}
        />
      ) : panel === "diagnostics" ? (
        <DiagnosticsScreen />
      ) : panel === "history" ? (
        <HistoryScreen
          hideBackButton={layout.phone}
          history={runtime.composition.library}
          currentConversationId={runtime.conversationId}
          working={working}
          onOpenConversation={openFromHistory}
          onDeleteConversation={deleteFromHistory}
          onOpenLibrary={() => setPanel("library")}
          onOpenSettings={() => setPanel("settings")}
          onStartSoloChat={requestNewChat}
          onStartGroup={() => setPanel("groups")}
          onOpenArena={() =>
            router.push(
              "/arena" as unknown as Parameters<typeof router.push>[0],
            )
          }
          loadPersonas={async () => {
            const records = await runtime.identities.personas.list();
            return Promise.all(
              records.map(async (record) => {
                const photoUri =
                  record.photoAttachmentId && avatarPort
                    ? await avatarPort
                        .resolve(record.photoAttachmentId)
                        .catch(() => undefined)
                    : undefined;
                return {
                  id: record.id,
                  name: record.name,
                  ...(photoUri ? { photoUri } : {}),
                };
              }),
            );
          }}
          onOpenPersona={(personaId) => {
            setPersonaOpen({ personaId });
            setPanel("personas");
          }}
          onCreatePersona={() => {
            setPersonaOpen({ create: true });
            setPanel("personas");
          }}
          loadFolders={() => runtime.composition.library.listFolders()}
          onMoveToFolder={async (ids, folderId) => {
            for (const id of ids)
              await runtime.composition.library.moveConversation(id, folderId);
          }}
          onRenameConversation={async (id, title) => {
            await runtime.db.runAsync(
              "UPDATE conversations SET title=?, updated_at=? WHERE id=?",
              title,
              new Date().toISOString(),
              id,
            );
          }}
          {...(avatarPort
            ? {
                resolveAvatarUri: (attachmentId: string) =>
                  avatarPort.resolve(attachmentId),
              }
            : {})}
          onClose={() => setPanel(null)}
        />
      ) : panel === "archives" && archives ? (
        <View style={{ flex: 1, padding: 16, gap: 12 }}>
          <ArchivesScreen
            ports={archives}
            onOpenLibrary={() => setPanel("library")}
          />
          {!layout.phone ? (
            <Tappable accessibilityRole="button" onPress={() => setPanel(null)}>
              <Text>Back to chat</Text>
            </Tappable>
          ) : null}
        </View>
      ) : panel === "tools" ? (
        <ToolSettingsPanel
          store={runtime.toolSettings}
          conversationId={runtime.conversationId}
          servers={runtime.mcpServers}
          lmStudio={runtime.lmStudioIntegrations}
          secrets={runtime.secrets}
          {...(!layout.phone ? { onClose: () => setPanel(null) } : {})}
        />
      ) : panel &&
        panel !== "archives" &&
        panel !== "files" &&
        panel !== "groups" &&
        panel !== "media" ? (
        <ChatPanels
          panel={panel}
          hideBackButton={layout.phone}
          db={runtime.db}
          conversationId={runtime.conversationId}
          {...(settingsModelId ? { modelId: settingsModelId } : {})}
          {...(activeRegistration
            ? {
                modelLabel: activeRegistration.label,
                modelConnectionId: activeRegistration.id,
                modelSource: personaConnectionId ? "Persona" : "This chat",
              }
            : personaConnectionId
              ? {
                  modelLabel: personaModelLoaded
                    ? "Persona model unavailable"
                    : "Checking Persona model…",
                }
              : {})}
          onOpenConnections={() =>
            setPanel(personaConnectionId ? "personas" : "providers")
          }
          onOpenWebSearch={() => setPanel("research")}
          webSettings={runtime.webSettings}
          capabilities={capabilities}
          {...(activeServerContext?.tokens
            ? { serverContextWindow: activeServerContext.tokens }
            : {})}
          {...(activeServerContext?.maxOutputTokens
            ? { serverMaxOutputTokens: activeServerContext.maxOutputTokens }
            : {})}
          {...(activeServerContext
            ? { serverContextStatus: activeServerContext.status }
            : {})}
          {...(catalogModelId ? { catalogModelId } : {})}
          {...(persona
            ? {
                personaId: persona.id,
                personaEnabled: persona.id !== DEFAULT_PERSONA_ID,
              }
            : {})}
          createId={createChatId}
          library={runtime.composition.library}
          onOpenConversation={(conversationId, source) =>
            openConversation(conversationId, source?.messageId)
          }
          onClose={() => setPanel(null)}
          contextProgress={contextProgress}
          contextPolicy={contextPolicy}
          refreshKey={assistants.length}
          onSettingsChanged={handleSettingsChanged}
          onPendingSettingsWrites={trackSettingsWrites}
          {...(avatarPort ? { avatarPort } : {})}
          compactActionLabel={
            lastPayload.current && lastUserMessageId.current
              ? "Compact and retry"
              : "Save context policy"
          }
          summaryUnavailableReason="Summary compaction is not available in this build."
          {...(!lastPayload.current || !lastUserMessageId.current
            ? {
                retryUnavailableReason:
                  "Send a message in this session before retrying its response.",
              }
            : {})}
          onContextReload={() => {
            setContextProgress(
              "Saved context settings will apply to your next message.",
            );
          }}
          onContextPolicyChange={async (policy) => {
            await runtime.composition
              .settingsForConversation(runtime.conversationId)
              .saveContextPolicy(policy);
            setContextPolicy(policy);
          }}
          onCompact={async (policy) => {
            if (policy === "summarize")
              throw new Error(
                "Summary compaction is not available in this build.",
              );
            await runtime.composition
              .settingsForConversation(runtime.conversationId)
              .saveContextPolicy(policy);
            setContextPolicy(policy);
            setContextProgress(
              "Context packing policy saved for the next message.",
            );
            if (lastPayload.current && lastUserMessageId.current) {
              setPanel(null);
              await send(
                lastPayload.current,
                lastUserMessageId.current,
                policy,
              );
            }
          }}
          onRetry={async () => {
            if (!lastPayload.current || !lastUserMessageId.current) return;
            setPanel(null);
            await send(lastPayload.current, lastUserMessageId.current);
          }}
        />
      ) : !registration && showSetup && mode === "openai" ? (
        <View style={styles.setup}>
          <OpenAIEndpointSetupScreen
            connectionId={runtime.connectionId}
            database={runtime.db}
            secrets={runtime.secrets}
            onSaved={() => {
              setConfigured(true);
              setShowSetup(false);
              setRuntime((current) =>
                current ? { ...current, fallbackModelId: null } : current,
              );
            }}
          />
        </View>
      ) : voiceRoute === "call" ? (
        <VoiceCallScreen
          conversationId={runtime.conversationId}
          {...(voiceError ? { problem: voiceError } : {})}
          silenceMs={voicePrefs.silenceTimeoutMs}
          limitMs={voicePrefs.maxListeningMs}
          autoSend={voicePrefs.autoSend}
          continuous={voicePrefs.continuous}
          rate={(() => {
            const target = resolveReadAloudTarget(
              voicePrefs,
              persona ?? undefined,
            );
            if (target.kind === "cloud") return target.speed;
            if (target.kind === "unbound") return voicePrefs.rate;
            return target.rate;
          })()}
          listen={(onPartial) => {
            let stopped = false;
            const prefsNow = voicePrefsRef.current;
            const whisperReady =
              prefsNow.hearing === "whisper" &&
              whisperTranscription
                .snapshot()
                .installedModelIds.some((id) => id.startsWith("whisper-"));
            if (whisperReady) {
              const controller = new AbortController();
              let handle: { stop(): void } | null = null;
              const pump = async () => {
                while (!stopped && !controller.signal.aborted) {
                  const capture = await whisperTranscription.listen(
                    controller.signal,
                  );
                  if (controller.signal.aborted) return;
                  handle = capture.handle;
                  const outcome = await capture.outcome;
                  handle = null;
                  if (outcome.ok && outcome.text)
                    onPartial(
                      outcome.text,
                      Date.now() - voicePrefsRef.current.silenceTimeoutMs,
                    );
                  if (stopped || controller.signal.aborted) return;
                }
              };
              void pump();
              return {
                stop() {
                  stopped = true;
                  handle?.stop();
                },
              };
            }
            const pump = async () => {
              while (!stopped) {
                const outcome = await dictation.start(
                  { onPartial },
                  voicePrefsRef.current.recognitionLocale,
                  { silenceTimeoutMs: 84_000, maxListeningMs: 300_000 },
                );
                // The call screen kept saying "I'm listening" after the
                // microphone or speech recognition was refused.
                if (!stopped && outcome.status === "error")
                  setVoiceError(
                    `Voice chat is not listening. ${outcome.message} Tap X to leave, then check microphone and speech recognition access in the Settings app.`,
                  );
                if (stopped || outcome.status !== "final") return;
                if (outcome.text)
                  onPartial(
                    outcome.text,
                    Date.now() - voicePrefsRef.current.silenceTimeoutMs,
                  );
              }
            };
            void pump();
            return {
              stop() {
                stopped = true;
                dictation.cancel();
              },
            };
          }}
          read={async (text, rate) => {
            const current = liveRuntime.current;
            if (!current) return;
            const target = resolveReadAloudTarget(
              { ...voicePrefsRef.current, rate },
              persona ?? undefined,
            );
            if (target.kind === "unbound" || target.kind === "pc")
              throw new Error(target.message);
            await current.voiceStudio.readAloud(
              target.kind === "cloud"
                ? { ...target, speed: rate }
                : { ...target, rate },
              text,
              voicePrefsRef.current.locale,
            );
          }}
          reply={async (text) => {
            await send({
              text,
              attachments: [],
              searchEnabled: false,
              toolIds: [],
            });
            const current = liveRuntime.current;
            if (!current) return "";
            const transcript = await presentTranscript(
              current.db,
              current.engine,
              current.conversationId,
            );
            const last = transcript.assistants.at(-1);
            return last ? assistantPlainText(last) : "";
          }}
          onClose={(result) => {
            if (result.conversationId === runtime.conversationId)
              setVoiceRoute(null);
          }}
        />
      ) : (
        <>
          <ThreadChrome
            title={historyDisplayTitle({ title: conversationTitle })}
            personaName={persona?.name ?? ""}
            {...(threadFace
              ? {
                  personaFaceUri: threadFace.uri,
                  ...(threadFace.crop
                    ? { personaFaceCrop: threadFace.crop }
                    : {}),
                }
              : {})}
            frosted={appearanceBehavior.effects() === "glass"}
            onCustomizeChat={() => setCustomizeOpen(true)}
            modelName={
              activeRegistration?.label ??
              (settingsModelId ? "Model" : "No model")
            }
            modelId={settingsModelId ?? ""}
            hasOverride={chatOverridesGlobal}
            errorText={error}
            {...((activeRegistration?.endpoint ?? registration?.endpoint)
              ? {
                  endpoint: (activeRegistration?.endpoint ??
                    registration?.endpoint) as string,
                }
              : {})}
            {...(assistants.at(-1) || users.at(-1)
              ? {
                  preview: assistants.at(-1)
                    ? assistantPlainText(assistants.at(-1)!)
                    : (users.at(-1)?.text ?? ""),
                }
              : {})}
            conversationId={runtime.conversationId}
            messages={[
              ...users.map((message) => ({
                id: message.id,
                role: "user",
                text: message.text,
                order: message.order ?? 0,
              })),
              ...assistants.map((message) => ({
                id: message.id,
                role: "assistant",
                text: assistantPlainText(message),
                order: message.order ?? 0,
                ...(message.modelId ? { modelId: message.modelId } : {}),
              })),
            ]
              .sort((left, right) => left.order - right.order)
              .map(({ order: _order, ...message }) => message)}
            onBack={() => setPanel("history")}
            onOpenPanel={(next) => setPanel(next)}
            onVoice={openHeaderVoice}
            onOpenSupport={() => setPanel("settings")}
            onRenameTitle={async (title) => {
              await runtime.db.runAsync(
                "UPDATE conversations SET title=?, updated_at=? WHERE id=?",
                title,
                new Date().toISOString(),
                runtime.conversationId,
              );
              setConversationTitle(title);
            }}
            onOpenSystemSettings={() => {
              void Linking.openSettings();
            }}
            onOpenMenu={() => {
              Keyboard.dismiss();
              setPhoneMenuOpen(true);
            }}
          />
          <CustomizeChatSheet
            key={runtime.conversationId}
            visible={customizeOpen}
            conversationId={runtime.conversationId}
            onClose={() => setCustomizeOpen(false)}
          />
          {voiceRoute === "setup" ? (
            <VoiceSetupSheet
              kokoroReady={speechState.installedModelIds.includes("kokoro-v1")}
              onNotNow={() => setVoiceRoute(dismissVoiceSetup().step)}
              onContinue={() => {
                const next = continueVoiceSetup();
                saveVoicePrefs({ engine: next.engine });
                setVoiceRoute(next.step);
              }}
              onVoiceSettings={() => {
                const next = voiceSettingsFromSetup();
                setVoiceRoute(next.step);
                setPanel(next.panel);
              }}
            />
          ) : null}
          <Transcript
            users={users}
            assistants={assistants}
            lookFrame={chatLookFrame}
            {...(settingsModelId || activeRegistration?.label
              ? {
                  assistantModel: {
                    ...(settingsModelId ? { modelId: settingsModelId } : {}),
                    ...(activeRegistration?.label
                      ? { modelName: activeRegistration.label }
                      : {}),
                  },
                }
              : {})}
            {...(!working
              ? {
                  onCommitEdit: async (messageId: string, text: string) => {
                    await runtime.history.editUserMessage(
                      runtime.conversationId,
                      messageId,
                      text,
                    );
                    setUsers((current) =>
                      saveMessageInPlace(current, messageId, text),
                    );
                  },
                  onDeleteMessage: async (messageId: string) => {
                    try {
                      await runtime.db
                        .runAsync(
                          "DELETE FROM response_variants WHERE message_id=?",
                          messageId,
                        )
                        .catch(() => undefined);
                      await runtime.db.runAsync(
                        "DELETE FROM messages WHERE id=? AND conversation_id=?",
                        messageId,
                        runtime.conversationId,
                      );
                      const transcript = await presentTranscript(
                        runtime.db,
                        runtime.engine,
                        runtime.conversationId,
                      );
                      setUsers(transcript.users);
                      setAssistants(transcript.assistants);
                    } catch (cause) {
                      setError(
                        describeError(cause, {
                          operation: "Delete a message",
                          recovery:
                            "The message is still in the chat. Try Delete again.",
                        }),
                      );
                      throw cause;
                    }
                  },
                  onEditPrompt: (message: UserTranscriptMessage) =>
                    setPromptRevision({
                      conversationId: runtime.conversationId,
                      text: message.text,
                      consume: () => setPromptRevision(null),
                      save: async (text) => {
                        if (sendPending.current || activeRun.current)
                          throw new Error(
                            "Wait for the current response before editing your prompt.",
                          );
                        sendPending.current = true;
                        try {
                          await runtime.history.editUserMessage(
                            runtime.conversationId,
                            message.id,
                            text,
                          );
                          if (
                            liveRuntime.current?.conversationId !==
                            runtime.conversationId
                          )
                            return;
                          if (
                            lastUserMessageId.current === message.id &&
                            lastPayload.current
                          )
                            lastPayload.current = {
                              ...lastPayload.current,
                              text,
                            };
                          setUsers((current) =>
                            current.map((user) =>
                              user.id === message.id ? { ...user, text } : user,
                            ),
                          );
                        } finally {
                          sendPending.current = false;
                        }
                      },
                    }),
                }
              : {})}
            {...(!working &&
            lastPayload.current &&
            lastUserMessageId.current &&
            lastAssistantMessageId.current
              ? {
                  regenerateReply: {
                    messageId: lastAssistantMessageId.current,
                    onPress: () => {
                      const payload = lastPayload.current;
                      const userMessageId = lastUserMessageId.current;
                      const assistantMessageId = lastAssistantMessageId.current;
                      if (payload && userMessageId)
                        void (async () => {
                          if (assistantMessageId) {
                            await runtime.db
                              .runAsync(
                                "DELETE FROM response_variants WHERE message_id=?",
                                assistantMessageId,
                              )
                              .catch(() => undefined);
                            await runtime.db.runAsync(
                              "DELETE FROM messages WHERE id=? AND conversation_id=? AND role='assistant'",
                              assistantMessageId,
                              runtime.conversationId,
                            );
                          }
                          await send(payload, userMessageId);
                        })().catch((cause: unknown) =>
                          setError(
                            describeError(cause, {
                              operation: "Regenerate response",
                              recovery:
                                "Check the selected model or connection, then retry.",
                            }),
                          ),
                        );
                    },
                  },
                }
              : {})}
            {...(error && assistants.at(-1)?.status === "failed"
              ? { displayedErrorRunId: assistants.at(-1)!.runId }
              : {})}
            {...(layout.phone
              ? {
                  emptyContent: (
                    <View
                      style={{
                        flex: 1,
                        justifyContent: "center",
                        alignItems: "center",
                        paddingHorizontal: 16,
                        paddingVertical: layout.compact ? 16 : 32,
                        gap: layout.compact ? 12 : 16,
                      }}
                    >
                      <View
                        style={{
                          width: layout.compact ? 48 : 72,
                          height: layout.compact ? 48 : 72,
                          borderRadius: layout.compact ? 16 : 24,
                          backgroundColor: theme.colors.primaryContainer,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Icon
                          source="message-text-outline"
                          size={32}
                          color={theme.colors.onPrimaryContainer}
                        />
                      </View>
                      <Text
                        variant="headlineMedium"
                        accessibilityRole="header"
                        style={{
                          textAlign: "center",
                          fontWeight: "600",
                          ...(layout.compact
                            ? { fontSize: 24, lineHeight: 30 }
                            : {}),
                        }}
                      >
                        {registration ||
                        (mode === "local" ? selectedModel : configured)
                          ? "Where should we start?"
                          : "Make room for a good idea."}
                      </Text>
                      <Text
                        variant="bodyLarge"
                        style={{
                          textAlign: "center",
                          color: theme.colors.onSurfaceVariant,
                          maxWidth: 320,
                          lineHeight: 25,
                          ...(layout.compact
                            ? { fontSize: 15, lineHeight: 22 }
                            : {}),
                        }}
                      >
                        {registration ||
                        (mode === "local" ? selectedModel : configured)
                          ? "Ask a question, work through an idea, or write something together."
                          : "Use your PC, connect an online service, or download a model to your iPhone."}
                      </Text>
                      {!registration &&
                      !(mode === "local" ? selectedModel : configured) ? (
                        <View
                          style={{
                            width: "100%",
                            maxWidth: 320,
                            gap: 8,
                            marginTop: 8,
                          }}
                        >
                          <Button
                            mode="contained"
                            contentStyle={{ minHeight: 48 }}
                            accessibilityLabel="Connect a model"
                            onPress={() => {
                              setSettingsStart("add");
                              setPanel("providers");
                            }}
                          >
                            Connect a model
                          </Button>
                          <Button
                            mode="text"
                            contentStyle={{ minHeight: 44 }}
                            icon="cellphone"
                            onPress={() => router.navigate("/models")}
                          >
                            Browse offline models
                          </Button>
                        </View>
                      ) : null}
                    </View>
                  ),
                }
              : {})}
            onReadAloud={(text) => {
              const current = liveRuntime.current;
              if (!current) return;
              void current.voiceStudio
                .readAloud(
                  resolveReadAloudTarget(
                    voicePrefsRef.current,
                    persona ?? undefined,
                  ),
                  text,
                  voicePrefsRef.current.locale,
                )
                .catch((cause: unknown) => {
                  setError(
                    describeError(cause, {
                      operation: "Read response aloud",
                      recovery:
                        "Open Voice settings, pick a ready voice, and try again.",
                    }),
                  );
                });
            }}
            onCopyMarkdown={(markdown) => {
              setClipboardResult(null);
              void writeClipboardMarkdown(markdown).then(
                () =>
                  setClipboardResult({
                    message: "Markdown copied.",
                    failed: false,
                  }),
                (cause: unknown) =>
                  setClipboardResult({
                    message:
                      cause instanceof Error
                        ? cause.message
                        : "Markdown could not be copied. Try again.",
                    failed: true,
                  }),
              );
            }}
            {...(continuationText ? { continuationText } : {})}
            {...(omissionNote ? { omissionNote } : {})}
            branches={branches}
            onBranch={(messageId, text) => {
              notifyTodo(
                "Branch only makes a temporary copy of this message, shown as dots beside it. It is not saved and replies do not continue from it. Needed: save branches with the chat and send the selected one as context.",
              );
              const siblingId = createChatId();
              setBranches((current) => ({
                ...current,
                [messageId]: branchFromMessage(
                  { id: messageId, text },
                  { id: siblingId, text },
                  current[messageId],
                ),
              }));
            }}
            onSelectSibling={(messageId, siblingId) => {
              setBranches((current) => {
                const state = current[messageId];
                if (!state) return current;
                return {
                  ...current,
                  [messageId]: selectSibling(state, siblingId),
                };
              });
            }}
            {...(sourceMessageId ? { focusMessageId: sourceMessageId } : {})}
            {...(activeStop ? { onStop: () => void activeStop() } : {})}
          />
        </>
      )}
      {!panel && speechState.phase === "error" && !error ? (
        <View style={{ padding: 12 }}>
          <ErrorNotice message={speechState.message} maxTextHeight={160} />
        </View>
      ) : null}
      {!panel && !["idle", "error"].includes(speechState.phase) ? (
        <View>
          <Text accessibilityLiveRegion="polite">{speechState.message}</Text>
          <Tappable
            accessibilityRole="button"
            accessibilityLabel="Stop reading aloud"
            onPress={() => void mobileSpeech.stop()}
          >
            <Text style={styles.link}>Stop reading aloud</Text>
          </Tappable>
        </View>
      ) : null}
      <View
        style={[
          { backgroundColor: theme.colors.background },
          panel || (!registration && showSetup && mode === "openai")
            ? { display: "none" }
            : undefined,
        ]}
      >
        <ContextBar
          used={
            contextUsed ||
            [
              ...users.map((user) => user.text),
              ...assistants.map((message) => assistantPlainText(message)),
            ].reduce((sum, text) => sum + Math.ceil(text.length / 4), 0)
          }
          budget={activeServerContext?.tokens || contextBudget || 4096}
          onCompact={() => {
            const budget = Math.max(
              2,
              activeServerContext?.tokens || contextBudget || 4096,
            );
            const messages = [
              ...users.map((user) => ({
                id: user.id,
                role: "user" as const,
                parts: [{ type: "text" as const, text: user.text }],
              })),
              ...assistants.map((message) => ({
                id: message.id,
                role: "assistant" as const,
                parts: [
                  {
                    type: "text" as const,
                    text: assistantPlainText(message),
                  },
                ],
              })),
            ];
            void compactHistory({
              messages,
              tokenBudget: budget,
              summarize: (omitted) => localCompactSummary(omitted),
            })
              .then((result) => {
                compactSaved.current = { visible: result.visible };
                setContinuationText(result.visible);
              })
              .catch((cause: unknown) => {
                setError(
                  describeError(cause, {
                    operation: "Compact this chat",
                    recovery:
                      "The conversation is unchanged. Try Compact again when the bar is over full.",
                  }),
                );
              });
          }}
        />
        <AdvancedComposer
          chatEmpty={users.length === 0 && assistants.length === 0}
          {...(sendBlockedText
            ? { sendUnavailableReason: sendBlockedText }
            : {})}
          key={runtime.conversationId}
          initialDraft={drafts.get(runtime.conversationId)}
          {...(promptRevision?.conversationId === runtime.conversationId
            ? { promptRevision }
            : {})}
          onDraftChange={(draft) => drafts.put(runtime.conversationId, draft)}
          {...(dictationAvailability === "unavailable"
            ? {
                dictationUnavailableReason:
                  "Dictation uses the iPhone's system speech recognizer, which this platform does not expose.",
              }
            : {
                onDictate: startDictation,
                onDictateStop: () => dictation.stop(),
                onDictateCancel: () => dictation.cancel(),
              })}
          dictationAutosend={dictationPrefs.autosend}
          onSend={send}
          onSendError={setError}
          toolsCollapsed={workspace.layout.composerCollapsed}
          onToolsCollapsedChange={(collapsed) => {
            void workspace
              .setLayoutPreferences({ composerCollapsed: collapsed })
              .catch((cause) =>
                setError(
                  describeError(cause, {
                    operation: "Save composer layout",
                    recovery:
                      "Try the layout option again. It may reset after reopening the app.",
                  }),
                ),
              );
          }}
          starters={[
            {
              id: "explain",
              title: "Explain a concept",
              prompt:
                "Explain a useful programming concept with a short example.",
            },
            {
              id: "code",
              title: "Help with code",
              prompt:
                "Help me write a small function. Ask me what it should do.",
            },
          ]}
          tools={[
            {
              id: WORKSPACE_FILES_TOOL,
              label: "Write files",
              description: "Save Markdown and text in this chat",
            },
            {
              id: WEB_FETCH_TOOL,
              label: layout.phone ? "Read linked pages" : "Fetch pages",
              description: "Include content from links in your message",
            },
          ]}
          onOpenWebSettings={() => setPanel("research")}
          onRemoveAttachment={(item) =>
            runtime.intake.attachments.release(
              `draft:${runtime.conversationId}`,
              item.id,
            )
          }
          isWorking={working}
          {...(activeStop ? { onStop: activeStop } : {})}
          preferences={runtime.preferences}
          toolPills={buildToolPills(toolFacts)}
          onPickPhoto={() =>
            acceptAttachment(() =>
              runtime.intake.pickImage(`draft:${runtime.conversationId}`),
            )
          }
          onTakePhoto={() =>
            acceptAttachment(() =>
              runtime.intake.takePhoto(`draft:${runtime.conversationId}`),
            )
          }
          onPickImageFile={() =>
            acceptAttachment(() =>
              runtime.intake.pickFile(`draft:${runtime.conversationId}`),
            )
          }
          onPickDocument={() =>
            acceptAttachment(() =>
              runtime.intake.pickFile(`draft:${runtime.conversationId}`),
            )
          }
          onTranscribe={async ({ file }) => {
            const modelId = selectedTranscriptionModel();
            const snap = whisperTranscription.snapshot();
            if (
              modelId &&
              snap.installedModelIds.includes(modelId) &&
              snap.modelId !== modelId
            )
              await whisperTranscription.setModel(modelId);
            return {
              text: await whisperTranscription.transcribeFile(file.uri),
            };
          }}
          onPickAttachment={() =>
            acceptAttachment(() =>
              runtime.intake.pickFile(`draft:${runtime.conversationId}`),
            )
          }
        />
      </View>
    </View>
  );
}

function ChatControlsShell({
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
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  if (!phone) return visible ? <>{children}</> : null;
  return (
    <Portal>
      <Modal
        testID="chat-menu"
        visible={visible}
        onDismiss={onClose}
        overlayAccessibilityLabel="Dismiss chat menu"
        style={{
          marginTop: 0,
          marginBottom: 0,
          marginLeft: insets.left,
          marginRight: insets.right,
          alignItems: "flex-start",
        }}
        contentContainerStyle={{
          height: "100%",
          width: "88%",
          maxWidth: 380,
          backgroundColor: theme.colors.surface,
          borderTopRightRadius: 28,
          borderBottomRightRadius: 28,
          overflow: "hidden",
        }}
      >
        <SafeAreaView
          testID="phone-navigation-safe-area"
          edges={["top", "bottom"]}
          style={{ flex: 1 }}
        >
          <View
            style={{
              paddingLeft: 24,
              paddingRight: 12,
              paddingVertical: 16,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Text
              variant="titleLarge"
              accessibilityRole="header"
              style={{ flex: 1, fontWeight: "600" }}
            >
              AI Chat on My Terms
            </Text>
            <IconButton
              icon="close"
              accessibilityLabel="Close chat menu"
              style={{ width: 44, height: 44, margin: 0 }}
              onPress={onClose}
            />
          </View>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 24 }}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </Portal>
  );
}

function HeaderButton(props: {
  glyph: string;
  label: string;
  accessibilityLabel: string;
  selected?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const theme = useTheme();
  const styles = useMemo(
    () => createStyles(theme.colors, theme.dark),
    [theme.colors, theme.dark],
  );
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      {...(props.selected !== undefined
        ? { accessibilityState: { selected: props.selected } }
        : {})}
      hitSlop={4}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.headerButton,
        (props.selected || pressed) && styles.headerButtonSelected,
      ]}
      {...(props.testID ? { testID: props.testID } : {})}
    >
      <Text importantForAccessibility="no" style={styles.headerButtonGlyph}>
        {props.glyph}
      </Text>
      <Text style={styles.headerButtonText}>{props.label}</Text>
    </Tappable>
  );
}

function ModeButton(props: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(
    () => createStyles(theme.colors, theme.dark),
    [theme.colors, theme.dark],
  );
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityState={{
        selected: props.selected,
        disabled: props.disabled ?? false,
      }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={[styles.mode, props.selected && styles.modeSelected]}
    >
      <Text style={props.selected ? styles.modeSelectedText : undefined}>
        {props.label}
      </Text>
    </Tappable>
  );
}

async function ensureModel(
  db: SQLiteDatabasePort,
  providerId: string,
  providerName: string,
  modelId: string,
  runtime: string,
  format: string,
) {
  await db.runAsync(
    "INSERT INTO providers(id,kind,name,config_json,created_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
    providerId,
    providerName,
    providerName,
    "{}",
    new Date().toISOString(),
  );
  const existing = await db.getFirstAsync<{ id: string }>(
    "SELECT id FROM models WHERE provider_id=? AND name=?",
    providerId,
    modelId,
  );
  if (existing) return existing.id;
  const id = createChatId();
  await db.runAsync(
    "INSERT INTO models(id,provider_id,name,runtime,format,capabilities_json,created_at) VALUES(?,?,?,?,?,?,?)",
    id,
    providerId,
    modelId,
    runtime,
    format,
    JSON.stringify({ streaming: true }),
    new Date().toISOString(),
  );
  return id;
}

function formatBytes(bytes: number) {
  return bytes >= 1024 ** 3
    ? `${(bytes / 1024 ** 3).toFixed(1)} GB`
    : `${Math.ceil(bytes / 1024 ** 2)} MB`;
}

function createStyles(colors: MD3Theme["colors"], dark = false) {
  const bevelLight = dark ? "#68737f" : "#ffffff";
  return StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.background },
    center: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 12,
      padding: 24,
    },
    header: {
      paddingTop: 8,
      paddingHorizontal: 16,
      paddingBottom: 8,
      gap: 6,
      borderBottomWidth: 2,
      borderBottomColor: colors.outlineVariant,
    },
    modes: { flexDirection: "row", gap: 8 },
    titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    title: { flex: 1 },
    headerDetails: { gap: 6 },
    headerBar: {
      gap: 6,
      padding: 10,
      borderWidth: 1,
      borderColor: colors.outline,
      backgroundColor: colors.secondaryContainer,
    },
    headerBarActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    headerButton: {
      minHeight: 44,
      minWidth: 44,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      paddingHorizontal: 10,
      borderWidth: 2,
      borderTopColor: bevelLight,
      borderLeftColor: bevelLight,
      borderRightColor: "#5c6672",
      borderBottomColor: "#5c6672",
      backgroundColor: colors.surface,
    },
    headerButtonSelected: {
      backgroundColor: colors.secondaryContainer,
      borderTopColor: "#5c6672",
      borderLeftColor: "#5c6672",
      borderRightColor: bevelLight,
      borderBottomColor: bevelLight,
    },
    headerButtonGlyph: {
      fontSize: 18,
      fontWeight: "700",
      color: colors.onSurface,
    },
    headerButtonText: { fontWeight: "700", color: colors.onSurface },
    mode: {
      borderRadius: 0,
      borderWidth: 1,
      borderColor: colors.outline,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    modeSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    modeSelectedText: { color: colors.onPrimary, fontWeight: "600" },
    link: {
      color: colors.primary,
      fontWeight: "600",
      fontSize: 12,
      lineHeight: 18,
      minHeight: 44,
      paddingVertical: 12,
      paddingHorizontal: 7,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: containerEdgeColor(colors),
    },
    setup: { flex: 1 },
    recovery: { gap: 4 },
    error: { color: colors.error, paddingHorizontal: 16, paddingVertical: 6 },
  });
}
