import type { ReactNode } from "react";
import { useCallback } from "react";
import { ErrorNotice } from "../../features/diagnostics/error-notice";
import { describeError } from "../../features/diagnostics/errors";
import { DiagnosticsScreen } from "../../features/diagnostics/screen";
import { ActivityIndicator, Image, ScrollView, View } from "react-native";
import { chatPageLabels } from "./navigation";

import { retryMobileDatabaseOpen } from "../../platform/database-retry";

import { mobileSpeech } from "../../platform/speech";

import { Text } from "react-native-paper";
import { Tappable } from "@locallab/ui-native-primitives";

import { compactHistory, localCompactSummary } from "@locallab/chat/context";
import { ChatAttachmentIntakeError } from "@locallab/chat/integration";

import {
  moodArtUri,
  threadPictureLayout,
  visibleWallpaper,
} from "../../features/appearance-behavior/look";
import { ContextBar } from "../../features/transcript/context-bar";
import { OpenAIEndpointSetupScreen } from "../../features/openai-endpoint-setup/screen";
import { assistantPlainText } from "../../features/transcript/core";
import { readPersonaStage } from "../../features/personas/stage";
import { type MobileChatAttachmentIntake } from "./attachments";
import { answerReadiness } from "./checked-server";
import { historyDisplayTitle } from "../../features/history";
import { LinkButton } from "../../features/feedback/link-button";

import { ChatShellProvider, type ChatShell } from "./pages/shell";
import { ChatSlotsProvider } from "./pages/slots";
import { useDictationState } from "./pages/dictation-state";
import { HistoryPage } from "./pages/history";
import { ChatHeader } from "./pages/chat-header";
import { ChatMenu } from "./pages/chat-menu";
import { useChatState } from "./hooks/use-chat-state";
import { ChatStatusLines } from "./pages/chat-status-lines";
import { useChatStartup } from "./hooks/use-chat-startup";
import { useBackgrounding } from "./hooks/use-backgrounding";
import { useModeSwitch } from "./hooks/use-mode-switch";
import { useChatLook } from "./hooks/use-chat-look";
import { useChatLoading } from "./hooks/use-chat-loading";
import { useConversationActions } from "./hooks/use-conversation-actions";
import { useSend } from "./hooks/use-send";
import { ChatSettingsPages } from "./pages/chat-settings-pages";
import { presentTranscript } from "./present-transcript";
import { ChatThread } from "./pages/chat-thread";
import { ChatComposer } from "./pages/chat-composer";
import { VoiceCallPage } from "./pages/voice-call";
import { VoiceSettingsPage, VoicesPage } from "./pages/voice-pages";
import { PersonasPage } from "./pages/personas";
import { SettingsRootPage } from "./pages/settings";
import { useVoiceState } from "./pages/voice-state";
import { GroupsPage } from "./pages/groups";
import {
  ArchivesPage,
  FilesPage,
  ImagePage,
  MemoryPage,
  ResearchPage,
  ToolsPage,
} from "./pages/simple";

/**
 * Runs the open chat and hands its two views to the routes under
 * `app/chat/`: the thread, and whichever page is open beside it. The state
 * lives here, above the routes, so moving between them keeps it.
 */
export default function ChatController({ children }: { children: ReactNode }) {
  const chat = useChatState({});
  const {
    persona,
    runtime,
    registration,
    panel,
    mode,
    selectedModel,
    setContinuationText,
    compactSaved,
    activity,
    setError,
    setRuntime,
    foregroundAdmission,
    providerCache,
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
    setShowSetup,
    workspaceFiles,
    setPanel,
    setPendingLeave,
    setHeaderNotice,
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
    phoneMenuOpen,
    setShowAdvancedTools,
    showSetup,
    setSettingsPage,
    settingsStart,
    personaOpen,
    setPersonaOpen,
    setPendingGroupSeat,
    pendingGroupSeat,
    speechState,
    contextUsed,
    contextBudget,
  } = chat;
  const {
    activeRegistration,
    activeServerContext,
    personaConnectionId,
    currentContextKey,
    settingsModelId,
    personaModelLoaded,
    catalogModelId,
  } = useChatStartup({
    ...chat,
  });
  const dictationState = useDictationState(runtime, setError);
  const {
    dictation,
    dictationPrefs,
    dictationPrefsRef,
    dictationAvailability,
  } = dictationState;
  const voice = useVoiceState(runtime);
  const {
    voicePrefs,
    voicePrefsRef,
    voiceRoute,
    setVoiceRoute,
    callListening,
    saveVoicePrefs,
    openHeaderVoice,
  } = voice;
  const startDictation = useCallback(
    (handlers: { onPartial: (text: string) => void }) =>
      dictation.start(handlers, dictationPrefsRef.current.locale, {
        silenceTimeoutMs: voicePrefsRef.current.silenceTimeoutMs,
        maxListeningMs: voicePrefsRef.current.maxListeningMs,
      }),
    [dictation],
  );
  useBackgrounding({
    liveRuntime,
    dictation,
    foregroundAdmission,
    activity,
  });

  const { loadTranscript, refreshServerFacts, sendBlockedText } =
    useChatLoading({
      runtime,
      setModels,
      setSelectedModel,
      setError,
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
      panel,
      layout,
      registration,
      mode,
      selectedModel,
      configured,
      serverFacts,
      activeRegistration,
      activeServerContext,
      providerCache,
      personaConnectionId,
      setCapabilities,
    });

  const { selectMode } = useModeSwitch({
    ...chat,
  });
  const { send } = useSend({
    ...chat,
    currentContextKey,
    voicePrefsRef,
    callListening,
    loadTranscript,
  });

  const {
    openConversation,
    requestNewChat,
    confirmLeave,
    openFromHistory,
    deleteFromHistory,
  } = useConversationActions({
    ...chat,
  });
  const { headerFace, avatarPort, handleSettingsChanged } = useChatLook({
    ...chat,
  });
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
  const shell: ChatShell = {
    runtime,
    phone: layout.phone,
    persona,
    openPage: (page) => setPanel(page),
    closePage: () => setPanel(null),
    openConversation: (conversationId, messageId) =>
      openConversation(conversationId, messageId),
    reportError: setError,
  };
  // The frame every chat route shares: wallpaper, header, menu and status
  // lines. `focused` is false for the thread while a page lies over it, so
  // the menu is drawn once.
  const frame = (focused: boolean, content: ReactNode) => (
    <View
      style={[
        styles.page,
        { backgroundColor: theme.colors.background },
        appearance.background
          ? { backgroundColor: appearance.background }
          : undefined,
        // The thread stays mounted under a page so the composer keeps its
        // draft, but nothing of it is drawn or left for a reader to find.
        focused ? undefined : { display: "none" as const },
      ]}
    >
      {focused && wallpaper.uri ? (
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
      {focused ? (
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
          <ChatHeader
            {...chat}
            onPage={setPanel}
            chatTitle={chatTitle}
            phoneTitle={phoneTitle}
            settingsTitle={settingsTitle}
            threadFace={threadFace}
            avatar={appearance.avatar}
            onOpenMenu={() => setPhoneMenuOpen(true)}
            onNewChat={requestNewChat}
            onConfirmLeave={confirmLeave}
            onCancelLeave={() => setPendingLeave(null)}
            onDismissNotice={() => setHeaderNotice("")}
            reportError={setError}
          />
          <ChatMenu
            {...chat}
            open={phoneMenuOpen && focused}
            onClose={() => setPhoneMenuOpen(false)}
            onPage={setPanel}
            onToggleAdvancedTools={() =>
              setShowAdvancedTools((value) => !value)
            }
            selectMode={selectMode}
            onOpenSetup={() => setShowSetup(true)}
            onToggleSetup={() => setShowSetup((value) => !value)}
            onSelectModel={setSelectedModel}
            reportError={setError}
          />
        </View>
      ) : null}
      {focused ? <ChatStatusLines {...chat} /> : null}
      {content}
    </View>
  );
  const pageContent =
    panel === "files" && workspaceFiles ? (
      <FilesPage store={workspaceFiles} refreshKey={assistants.length} />
    ) : panel === "research" ? (
      <ResearchPage />
    ) : panel === "voices" ? (
      <VoicesPage voice={voice} dictation={dictationState} />
    ) : panel === "voice" ? (
      <VoiceSettingsPage voice={voice} dictation={dictationState} />
    ) : panel === "providers" ? (
      <SettingsRootPage
        onPage={setSettingsPage}
        startMode={settingsStart}
        readiness={
          serverFacts
            ? answerReadiness({
                ...serverFacts,
                conversation: registration,
                deviceModelReady:
                  mode === "local" ? !!selectedModel : configured,
              })
            : undefined
        }
        onServersChanged={refreshServerFacts}
        modelSelectionLabel={registration?.label}
      />
    ) : panel === "personas" ? (
      <PersonasPage
        openRequest={personaOpen}
        onOpenRequestHandled={() => setPersonaOpen(null)}
        avatarPort={avatarPort}
        registration={registration}
        onPersonaChanged={setPersona}
        onAddToGroup={setPendingGroupSeat}
      />
    ) : panel === "groups" ? (
      <GroupsPage
        pendingSeat={pendingGroupSeat}
        onPendingSeatConsumed={() => setPendingGroupSeat(null)}
      />
    ) : panel === "media" && runtime.media ? (
      <ImagePage />
    ) : panel === "memory" ? (
      <MemoryPage />
    ) : panel === "diagnostics" ? (
      <DiagnosticsScreen />
    ) : panel === "history" ? (
      <HistoryPage
        working={working}
        onOpenConversation={openFromHistory}
        onDeleteConversation={deleteFromHistory}
        onStartSoloChat={requestNewChat}
        onOpenPersona={setPersonaOpen}
        avatarPort={avatarPort}
      />
    ) : panel === "archives" ? (
      <ArchivesPage />
    ) : panel === "tools" ? (
      <ToolsPage />
    ) : panel && panel !== "files" && panel !== "media" ? (
      <ChatSettingsPages
        {...chat}
        panel={panel}
        runtime={runtime}
        settingsModelId={settingsModelId}
        activeRegistration={activeRegistration}
        personaConnectionId={personaConnectionId}
        personaModelLoaded={personaModelLoaded}
        activeServerContext={activeServerContext}
        catalogModelId={catalogModelId}
        openConversation={openConversation}
        handleSettingsChanged={handleSettingsChanged}
        avatarPort={avatarPort}
        send={send}
      />
    ) : null;
  const threadContent = (
    <>
      {panel ? null : !registration && showSetup && mode === "openai" ? (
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
        <VoiceCallPage
          voice={voice}
          dictation={dictation}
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
        />
      ) : (
        <ChatThread
          {...chat}
          runtime={runtime}
          threadFace={threadFace}
          activeRegistration={activeRegistration}
          settingsModelId={settingsModelId}
          openHeaderVoice={openHeaderVoice}
          voiceRoute={voiceRoute}
          setVoiceRoute={setVoiceRoute}
          saveVoicePrefs={saveVoicePrefs}
          chatLookFrame={chatLookFrame}
          send={send}
          voicePrefsRef={voicePrefsRef}
        />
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
        <ChatComposer
          {...chat}
          runtime={runtime}
          sendBlockedText={sendBlockedText}
          dictationAvailability={dictationAvailability}
          startDictation={startDictation}
          dictation={dictation}
          dictationPrefs={dictationPrefs}
          send={send}
          acceptAttachment={acceptAttachment}
        />
      </View>
    </>
  );
  return (
    <ChatShellProvider value={shell}>
      <ChatSlotsProvider
        value={{
          thread: frame(!panel, threadContent),
          page: frame(!!panel, pageContent),
          current: panel,
        }}
      >
        {children}
      </ChatSlotsProvider>
    </ChatShellProvider>
  );
}
