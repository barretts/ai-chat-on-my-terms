import { useMemo } from "react";
import { View } from "react-native";
import { Text } from "react-native-paper";
import { Tappable } from "@locallab/ui-native-primitives";
import { ArchivesScreen } from "../../../features/archives/screen";
import { describeError } from "../../../features/diagnostics/errors";
import { DEFAULT_WORKFLOW as DEFAULT_MEDIA_WORKFLOW } from "../../../features/media";
import { MediaPanel } from "../../../features/media/screen";
import { MemoryScreen } from "../../../features/memory/screen";
import {
  personaImageWorkflow,
  readPersonaStage,
} from "../../../features/personas/stage";
import { ToolSettingsPanel } from "../../../features/tool-settings/screen";
import type { SQLiteWorkspaceFiles } from "../../../features/workspace-files";
import { WorkspaceFilesScreen } from "../../../features/workspace-files/screen";
import { createId as createChatId } from "../../../platform/crypto";
import {
  createNativeMobileArchivePorts,
  nativeArchiveFiles,
} from "../archives/native";
import { mobileArchiveZip } from "../archives/zip";
import { WebResearchSettingsPanel } from "../web-research-settings-panel";
import { useChatShell } from "./shell";

// The pages beside the chat that need nothing from it but its stores and a
// way back. Each reads the chat shell itself.

export function ResearchPage() {
  const { runtime } = useChatShell();
  return (
    <WebResearchSettingsPanel
      settings={runtime.webSettings}
      secrets={runtime.secrets}
      conversationId={runtime.conversationId}
    />
  );
}

export function ToolsPage() {
  const { runtime, phone, closePage } = useChatShell();
  return (
    <ToolSettingsPanel
      store={runtime.toolSettings}
      conversationId={runtime.conversationId}
      servers={runtime.mcpServers}
      lmStudio={runtime.lmStudioIntegrations}
      secrets={runtime.secrets}
      {...(!phone ? { onClose: closePage } : {})}
    />
  );
}

export function MemoryPage() {
  const { runtime, phone, closePage, openConversation, reportError } =
    useChatShell();
  return (
    <MemoryScreen
      store={runtime.identities.memory}
      {...(!phone ? { onClose: closePage } : {})}
      onOpenSource={(conversationId, messageId) => {
        void openConversation(conversationId, messageId).catch((cause) =>
          reportError(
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
              reportError(
                describeError(cause, {
                  operation: "Stop automatic memory",
                  recovery:
                    "Turn automatic memory off again in Memory to retry stopping it.",
                }),
              ),
            );
      }}
    />
  );
}

export function ImagePage() {
  const { runtime, persona, openConversation, reportError } = useChatShell();
  if (!runtime.media.service)
    return (
      <Text style={{ padding: 16 }}>
        {runtime.media.failure?.message ??
          "Image generation is not configured on this device."}
      </Text>
    );
  return (
    <MediaPanel
      service={runtime.media.service}
      scheduler={runtime.media.scheduler}
      settings={runtime.media.settings}
      imageForm={runtime.media.imageForm}
      reviews={runtime.media.reviews}
      workflows={[DEFAULT_MEDIA_WORKFLOW]}
      conversationId={runtime.conversationId}
      onOpenInChat={(target) => {
        void openConversation(target.conversationId, target.messageId).catch(
          (cause) =>
            reportError(
              describeError(cause, {
                operation: "Open image in chat",
                recovery:
                  "Open the chat from History. The message may have been removed.",
              }),
            ),
        );
      }}
      personaWorkflow={personaImageWorkflow(readPersonaStage(persona?.profile))}
    />
  );
}

export function ArchivesPage() {
  const { runtime, phone, openPage, closePage } = useChatShell();
  const ports = useMemo(
    () =>
      createNativeMobileArchivePorts({
        createId: createChatId,
        db: runtime.db,
        blobs: runtime.blobs,
        attachments: runtime.intake.attachments,
        selectedConversationId: () => runtime.conversationId,
      }),
    [runtime],
  );
  return (
    <View style={{ flex: 1, padding: 16, gap: 12 }}>
      <ArchivesScreen ports={ports} onOpenLibrary={() => openPage("library")} />
      {!phone ? (
        <Tappable accessibilityRole="button" onPress={closePage}>
          <Text>Back to chat</Text>
        </Tappable>
      ) : null}
    </View>
  );
}

export function FilesPage(props: {
  /** The open chat's workspace; the send path writes to the same store. */
  store: SQLiteWorkspaceFiles;
  /** Changes when a reply may have written a file. */
  refreshKey: number;
}) {
  const { phone } = useChatShell();
  return (
    <WorkspaceFilesScreen
      store={props.store}
      files={nativeArchiveFiles}
      zip={mobileArchiveZip}
      refreshKey={props.refreshKey}
      phoneLayout={phone}
    />
  );
}
