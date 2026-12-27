// Builds everything a chat needs from an open database: stores, the chat
// engine, attachment intake, media, voice and the saved connection catalog.
// Plain TypeScript so that it can be called from outside a screen
// (plans/architecture-refactor.md, phase 1).
import { SQLiteComposerPreferenceStore } from "../../features/composer/advanced";
import { SQLiteConnectionRepository } from "../../features/connections";
import { loadAboutYou } from "../../features/data/about";
import {
  bindLiveActivityPersistence,
  generationHost,
  liveActivityEnabled,
  loadLiveActivity,
  rememberGenerationHost,
  saveLiveActivity,
  showGenerationActivity,
} from "../../features/live-activity/preference";
import { SQLiteOnboardingRepository } from "../../features/onboarding";
import { SQLiteOpenAIEndpointSetupRepository } from "../../features/openai-endpoint-setup";
import { SQLiteLmStudioIntegrationStore } from "../../features/tool-settings/lmstudio-integrations";
import { SQLiteMcpServerStore } from "../../features/tool-settings/mcp-servers";
import { SQLiteToolSettingsStore } from "../../features/tool-settings/settings";
import {
  SQLiteTranscriptionImportStore,
  SQLiteVoicePreferenceStore,
} from "../../features/voice";
import {
  type VoiceStudio,
  createVoiceStudio,
} from "../../features/voice/container";
import { republishStoredWidgets } from "../../features/widgets-ios/prompts";
import { createWidgetSnapshotPublisher } from "../../features/widgets-ios/snapshot-publisher";
import { SQLiteWorkspaceFiles } from "../../features/workspace-files";
import { createId as createChatId } from "../../platform/crypto";
import { isDesktopBridge } from "../../platform/desktop/bridge";
import { openMobileBlobStore } from "../../platform/files";
import {
  type GenerationSession,
  createGenerationSession,
} from "../../platform/generation-session";
import { providerFetch } from "../../platform/provider-fetch";
import { createNativeMobileSecretStore } from "../../platform/secrets";
import { mobileSpeech } from "../../platform/speech";
import { whisperTranscription } from "../../platform/whisper";
import { systemSpeechOutput } from "../audio/system-speech-output";
import {
  type MobileChatAttachmentIntake,
  createExpoChatAttachmentExtraction,
  createMobileChatAttachmentIntake,
} from "../chat/attachments";
import { openConnectionCatalog } from "../chat/connection-catalog";
import {
  type ConversationCleanupPorts,
  runConversationCleanups,
} from "../chat/conversation-lifecycle";
import { seedDefaultChatConnection } from "../chat/default-chat-connection";
import { SQLiteDictationPreferenceStore } from "../chat/dictation";
import {
  initializeMobileChatComposition,
  initializePersonaMemoryChat,
} from "../chat/index";
import { SQLiteChatProviderRegistry } from "../chat/providers";
import { recoverInterruptedChatRuns } from "../chat/recovery";
import {
  readActiveChat,
  readFallbackChatSelection,
  saveActiveChat,
} from "../chat/selection";
import { ensureStarterTropePack } from "../chat/starter-pack-boot";
import { SQLiteWebResearchSettings } from "../chat/web-research-settings";
import {
  allocateChatConversation,
  initializeFirstRunChat,
} from "../first-run-chat";
import { type MediaRuntime, createMediaRuntime } from "../media/providers";
import { AdvancedChatEngine } from "@locallab/chat-engine-advanced";
import { SQLiteChatHistory } from "@locallab/chat-history";
import { createSQLiteChatFeatureBindings } from "@locallab/chat-integration";
import { SQLiteGenerationLifecycle } from "@locallab/generation-lifecycle-ios";
import { type BlobStore } from "@locallab/storage-blobs";
import { type SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import { SQLiteToolInvocationStore } from "@locallab/tools-engine";
import { Platform } from "react-native";

/** Everything that lives as long as the app: one set of stores over one database. */
export type AppRuntime = {
  generationSession: GenerationSession;
  db: SQLiteDatabasePort;
  history: SQLiteChatHistory;
  engine: AdvancedChatEngine;
  blobs: BlobStore;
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

/** Which chat the screen has open, and what answers it when nothing is chosen. */
export type ChatSelection = {
  connectionId: string;
  fallbackModelId: string | null;
  conversationId: string;
};

export type ChatRuntime = AppRuntime & ChatSelection;

export function conversationCleanupPorts(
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

/** What startup reports while the app runs. */
export interface AppRuntimeHooks {
  onCleanupError(cause: unknown): void;
  notifyReady(message: string): void;
}

/** Runs once per app launch. A failed start releases what it opened and throws. */
export async function createAppRuntime(
  database: SQLiteDatabasePort,
  hooks: AppRuntimeHooks,
) {
  await loadAboutYou(database);
  const generationSession = await createGenerationSession();
  try {
    const history = await initializeFirstRunChat(database);
    const toolInvocations = new SQLiteToolInvocationStore(
      database,
      "00000000-0000-7000-8000-000000000076",
    );
    await toolInvocations.initialize();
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
    ).catch((cause) => hooks.onCleanupError(cause));
    await loadLiveActivity(database);
    bindLiveActivityPersistence((on) => saveLiveActivity(database, on));
    rememberGenerationHost(generationHost(Platform.OS, isDesktopBridge()));
    await republishStoredWidgets(database, createWidgetSnapshotPublisher({}));
    const lifecycle = new SQLiteGenerationLifecycle(database, {
      liveActivity: {
        enabled: () => liveActivityEnabled(),
        host: () => generationHost(Platform.OS, isDesktopBridge()),
        showLockScreen: (progress) => {
          showGenerationActivity(progress);
        },
        notifyReady: () => {
          hooks.notifyReady("Your reply is ready.");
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
    const recovery = await recoverInterruptedChatRuns(
      database,
      generationSession,
    );
    const runtime: AppRuntime = {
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
    };
    return { runtime, recovery };
  } catch (cause) {
    await generationSession.dispose();
    throw cause;
  }
}

/**
 * Runs each time the chat screen opens: the chat to show, the setup style
 * chosen in onboarding, and the model that answers when the chat has none.
 */
export async function openChatSelection(app: AppRuntime) {
  const database = app.db;
  const onboarding = await new SQLiteOnboardingRepository(database).get();
  const conversation = await allocateChatConversation(
    app.history,
    "local",
    createChatId,
  );
  const activeConversationId =
    (await readActiveChat(database)) ?? conversation.conversation.id;
  await saveActiveChat(database, activeConversationId);
  await new SQLiteWorkspaceFiles(database, activeConversationId).initialize();
  const fallback = await readFallbackChatSelection(
    database,
    activeConversationId,
  );
  const registry = app.registry;
  await database.execAsync(
    "CREATE TABLE IF NOT EXISTS phone_model_choice_local (singleton INTEGER PRIMARY KEY CHECK(singleton=1), provider_id TEXT NOT NULL)",
  );
  if (!(await registry.selected(activeConversationId))) {
    const phoneChoice = await database.getFirstAsync<{
      provider_id: string;
    }>("SELECT provider_id FROM phone_model_choice_local WHERE singleton=1");
    if (phoneChoice && (await registry.get(phoneChoice.provider_id)))
      await registry.select(activeConversationId, phoneChoice.provider_id);
  }
  const selection: ChatSelection = {
    connectionId:
      fallback?.connectionId ?? "00000000-0000-7000-8000-000000000158",
    fallbackModelId: fallback?.modelId ?? null,
    conversationId: activeConversationId,
  };
  return {
    selection,
    setupStyle: onboarding.mode,
    fallbackMode: fallback?.mode ?? null,
  };
}
