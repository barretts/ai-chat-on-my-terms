import { HistoryScreen } from "../../../features/history/screen";
import { useChatShell } from "./shell";
import { useRouter } from "expo-router";
import type { PersonaAvatarPort } from "../../../features/personas";

export function HistoryPage(props: {
  /** Something is in progress in the open chat, so the list does not let it be left silently. */
  working: boolean;
  onOpenConversation(conversationId: string): void;
  onDeleteConversation(conversationId: string): Promise<void>;
  onStartSoloChat(): void;
  /** Opens the Personas page on one persona, or on a new one. */
  onOpenPersona(request: { personaId: string } | { create: true }): void;
  avatarPort: PersonaAvatarPort | undefined;
}) {
  const { avatarPort } = props;
  const { runtime, phone, openPage, closePage } = useChatShell();
  const router = useRouter();
  return (
    <HistoryScreen
      hideBackButton={phone}
      history={runtime.composition.library}
      currentConversationId={runtime.conversationId}
      working={props.working}
      onOpenConversation={props.onOpenConversation}
      onDeleteConversation={props.onDeleteConversation}
      onOpenLibrary={() => openPage("library")}
      onOpenSettings={() => openPage("settings")}
      onStartSoloChat={props.onStartSoloChat}
      onStartGroup={() => openPage("groups")}
      onOpenArena={() =>
        router.push("/arena" as unknown as Parameters<typeof router.push>[0])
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
        props.onOpenPersona({ personaId });
        openPage("personas");
      }}
      onCreatePersona={() => {
        props.onOpenPersona({ create: true });
        openPage("personas");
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
      onClose={closePage}
    />
  );
}
