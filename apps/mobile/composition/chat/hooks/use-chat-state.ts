import {
  holdReplyWake,
  sharedReplyWakeLock,
} from "../../../features/appearance-behavior/look";
import { useAppearanceBehavior } from "../../../features/appearance-behavior/provider";
import { type ChatAppearance } from "../../../features/chat-settings";
import { type ComposerSendPayload } from "../../../features/composer/advanced";
import { type SettingsPage } from "../../../features/connections/screen";
import { useAnnouncedState } from "../../../features/feedback/notice";
import { DraftShelf } from "../../../features/history";
import { liveActivityEnabled } from "../../../features/live-activity/preference";
import { useAppTheme } from "../../../features/themes/provider";
import {
  type AssistantTranscriptMessage,
  type UserTranscriptMessage,
} from "../../../features/transcript/core";
import { type BranchState } from "../../../features/transcript/core/thread";
import { SQLiteWorkspaceFiles } from "../../../features/workspace-files";
import { mobileSpeech } from "../../../platform/speech";
import { type FirstRunMode } from "../../first-run-chat";
import { type ChatRuntime } from "../../runtime/create";
import { ForegroundRunAdmission } from "../foreground";
import {
  type ChatPage,
  chatPageParam,
  readChatPage,
  readSettingsStart,
} from "../navigation";
import { type ChatProviderRegistration } from "../providers";
import { ChatActivity } from "../session/activity";
import { createStyles } from "../styles";
import { type LocalModel, type PendingLeave } from "../types";
import { type ContextPolicy } from "@locallab/chat/context";
import {
  type CapabilityMap,
  type ProviderPort,
} from "@locallab/contracts/ports";
import { SQLiteGroupConfigStore } from "@locallab/groups/config";
import {
  type PersonaGroupIntent,
  type PersonaRecord,
} from "@locallab/personas/library";
import { useWorkspaceLayout } from "@locallab/ui-native-primitives";
import {
  useGlobalSearchParams,
  usePathname,
  useRouter,
  type Href,
} from "expo-router";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AccessibilityInfo,
  AppState,
  BackHandler,
  Keyboard,
  Platform,
} from "react-native";
import { useTheme } from "react-native-paper";

export interface UseChatStateInput {}

/** Everything the open chat remembers while it is on screen: which page is showing, the transcript, the chosen connection and model, context numbers, notices, and the handles a send in progress needs. */
export function useChatState(input: UseChatStateInput) {
  const {} = input;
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
  const params = useGlobalSearchParams<{ start?: string | string[] }>();
  // The page is the route under /chat: /chat is the thread, /chat/memory is
  // Memory. While another screen (Models, Data) lies over the chat, the
  // chat keeps the page it had.
  const pathname = usePathname();
  const lastPanel = useRef<ChatPage | null>(null);
  if (pathname === "/chat" || pathname.startsWith("/chat/")) {
    const segment = pathname.slice("/chat/".length).split("/")[0];
    lastPanel.current = segment
      ? readChatPage(decodeURIComponent(segment))
      : null;
  }
  const panel: ChatPage | null = lastPanel.current;
  const setPanel = useCallback(
    (
      next: ChatPage | null | ((current: ChatPage | null) => ChatPage | null),
    ) => {
      const target = typeof next === "function" ? next(panel) : next;
      if (target === panel) return;
      // Back to the thread pops to it when it is underneath, and otherwise
      // takes its place. Thread to a page is a new back step; page to page
      // swaps the page.
      if (target === null)
        router.dismissTo({ pathname: "/chat", params: { panel: "" } } as Href);
      else if (panel === null)
        router.push(`/chat/${chatPageParam(target)}` as Href);
      else router.replace(`/chat/${chatPageParam(target)}` as Href);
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
  const [pendingGroupSeat, setPendingGroupSeat] =
    useState<PersonaGroupIntent | null>(null);
  const groupConfigStore = useMemo(
    () => (runtime ? new SQLiteGroupConfigStore(runtime.db) : null),
    [runtime],
  );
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
  const activity = useRef(new ChatActivity()).current;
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
  return {
    persona,
    runtime,
    registration,
    panel,
    mode,
    selectedModel,
    configuredModel,
    models,
    serverContext,
    setServerContext,
    setClipboardResult,
    setAttachmentNotice,
    setContextProgress,
    setContextUsed,
    setContextBudget,
    setContinuationText,
    setOmissionNote,
    setBranches,
    compactSaved,
    omissionTold,
    screenMounted,
    activity,
    setError,
    publishAnswerReady,
    setSetupStyle,
    setMode,
    setRuntime,
    foregroundAdmission,
    providerCache,
    openAttempt,
    liveRuntime,
    setModels,
    setSelectedModel,
    setUsers,
    setAssistants,
    setRegistration,
    setPersona,
    setAppearance,
    setContextPolicy,
    setConfigured,
    setConfiguredModel,
    setToolFacts,
    setChatOverridesGlobal,
    setConversationTitle,
    users,
    assistants,
    setServerFacts,
    layout,
    configured,
    serverFacts,
    setCapabilities,
    setWorking,
    setShowSetup,
    lastPayload,
    lastUserMessageId,
    lastAssistantMessageId,
    setActiveStop,
    setAnswerReady,
    pendingSettingsWrites,
    workspaceFiles,
    contextPolicy,
    setSourceMessageId,
    appearanceLookRef,
    setGenerationStage,
    drafts,
    groupConfigStore,
    setPanel,
    setPendingLeave,
    router,
    setHeaderNotice,
    navigationPending,
    pendingLeave,
    appearance,
    error,
    setOpenAttempt,
    theme,
    styles,
    settingsPage,
    conversationTitle,
    appearanceBehavior,
    working,
    setPhoneMenuOpen,
    headerNotice,
    phoneMenuOpen,
    setupStyle,
    showAdvancedTools,
    setShowAdvancedTools,
    contextProgress,
    showSetup,
    sourceMessageId,
    generationStage,
    answerReady,
    clipboardResult,
    attachmentNotice,
    setSettingsPage,
    settingsStart,
    personaOpen,
    setPersonaOpen,
    setPendingGroupSeat,
    pendingGroupSeat,
    capabilities,
    trackSettingsWrites,
    setCustomizeOpen,
    chatOverridesGlobal,
    customizeOpen,
    speechState,
    setPromptRevision,
    setSettingsStart,
    continuationText,
    omissionNote,
    branches,
    activeStop,
    contextUsed,
    contextBudget,
    promptRevision,
    workspace,
    toolFacts,
  };
}
