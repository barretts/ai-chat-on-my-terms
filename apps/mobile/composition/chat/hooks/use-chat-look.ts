import { type ChatAppearance } from "../../../features/chat-settings";
import { describeError } from "../../../features/diagnostics/errors";
import {
  type FaceCrop,
  PersonaAvatarError,
  createManagedPersonaAvatarPort,
} from "../../../features/personas/avatar";
import { readPersonaStage } from "../../../features/personas/stage";
import { type ChatRuntime } from "../../runtime/create";
import { personaHeaderFace } from "../persona-thread";
import { EntityIdSchema } from "@locallab/contracts/identity";
import {
  DEFAULT_PERSONA_ID,
  type PersonaRecord,
} from "@locallab/personas-library";
import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

export interface UseChatLookInput {
  runtime: ChatRuntime | null;
  setAppearance: Dispatch<SetStateAction<ChatAppearance>>;
  setError: Dispatch<SetStateAction<string>>;
  persona: PersonaRecord | null;
  appearance: ChatAppearance;
}

/** The open chat's pictures: the avatar store, the face in the header, and what to refresh when chat settings change. */
export function useChatLook(input: UseChatLookInput) {
  const { runtime, setAppearance, setError, persona, appearance } = input;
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
  return {
    headerFace,
    avatarPort,
    handleSettingsChanged,
  };
}
