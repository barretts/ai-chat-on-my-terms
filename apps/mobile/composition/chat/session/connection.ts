import { resolvePersonaModelBinding } from "@locallab/personas/bindings";
import { applyMessageServer } from "../checked-server";
import type { ChatProviderRegistration } from "../providers";

export interface ChatConnectionSources {
  /** The chat's saved connections: one by id, the one this chat uses, and all of them. */
  registry: {
    get(id: string): Promise<ChatProviderRegistration | undefined>;
    selected(
      conversationId: string,
    ): Promise<ChatProviderRegistration | undefined>;
    list(): Promise<readonly { id: string }[]>;
  };
  /** Servers saved in Settings and the row checked there. */
  servers: {
    list(): Promise<readonly { id: string }[]>;
    readActiveTarget(): Promise<string>;
  };
  /** The checked row as stored, or null when nothing was ever checked or it cannot be read. */
  readStoredTarget(): Promise<string | null>;
}

export type ChatConnectionChoice =
  | {
      status: "persona-model-missing";
      message: string;
    }
  | {
      status: "chosen";
      /** The saved connection that answers; undefined means the first-run path (on-device or the OpenAI endpoint). */
      selected: ChatProviderRegistration | undefined;
      /** The person checked "on this device" while the chat was on a server. */
      sendOnDevice: boolean;
      /** What the screen should now show as the chat's connection; absent when it does not change. */
      shown?: { registration: ChatProviderRegistration | undefined };
    };

/**
 * Which connection answers the next message. A model bound to the persona
 * wins. Otherwise the server checked in Settings, when it is a chat
 * connection; otherwise on-device when that row was checked; otherwise
 * whatever this chat already uses.
 */
export async function chooseChatConnection(
  sources: ChatConnectionSources,
  input: { conversationId: string; personaProfile: unknown },
): Promise<ChatConnectionChoice> {
  const personaBinding = await resolvePersonaModelBinding(
    input.personaProfile,
    (boundId) => sources.registry.get(boundId),
  );
  if (personaBinding.status === "missing")
    return {
      status: "persona-model-missing",
      message: personaBinding.message ?? "Persona model is unavailable.",
    };
  if (personaBinding.status === "bound")
    return {
      status: "chosen",
      selected: personaBinding.registration,
      sendOnDevice: false,
    };
  const conversationSelection = await sources.registry.selected(
    input.conversationId,
  );
  const storedTarget = await sources.readStoredTarget();
  const choice = applyMessageServer({
    connections: await sources.servers.list(),
    checkedTarget: await sources.servers.readActiveTarget(),
    storedTarget,
    linkedRegistrationIds: (await sources.registry.list()).map(
      (item) => item.id,
    ),
    conversationKind: conversationSelection?.kind,
  });
  if (choice.registrationId) {
    const checked = await sources.registry.get(choice.registrationId);
    if (checked)
      return {
        status: "chosen",
        selected: checked,
        sendOnDevice: false,
        shown: { registration: checked },
      };
    return {
      status: "chosen",
      selected: conversationSelection,
      sendOnDevice: false,
    };
  }
  if (choice.useOnDevicePath)
    return {
      status: "chosen",
      selected: undefined,
      sendOnDevice: true,
      shown: { registration: undefined },
    };
  return {
    status: "chosen",
    selected: conversationSelection,
    sendOnDevice: false,
  };
}
