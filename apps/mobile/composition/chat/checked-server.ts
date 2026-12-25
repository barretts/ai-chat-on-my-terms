import {
  ON_DEVICE_TARGET,
  serverForNewMessage,
  type AnswerReadiness,
} from "../../features/connections/servers";

const ON_DEVICE_KINDS = new Set([
  "local-gguf",
  "apple-fm",
  "mlx-ios",
  "mac-gguf",
  "mac-mlx",
]);

export interface MessageServerChoice {
  /** Linked chat registration for the checked server, when one exists. */
  registrationId: string | null;
  /** An explicit on-device check should leave the remote conversation selection. */
  useOnDevicePath: boolean;
}

/**
 * A new message uses serverForNewMessage.
 * A checked server is used when that id is already a chat registration.
 * On-device replaces a remote selection only after the person checks that row.
 */
export function applyMessageServer(input: {
  connections: readonly { id: string }[];
  checkedTarget: string;
  storedTarget: string | null;
  linkedRegistrationIds: readonly string[];
  conversationKind: string | undefined;
}): MessageServerChoice {
  const decision = serverForNewMessage(input.connections, input.checkedTarget);
  if (
    decision.route === "server" &&
    input.linkedRegistrationIds.includes(decision.id)
  )
    return { registrationId: decision.id, useOnDevicePath: false };
  const explicitOnDevice =
    decision.route === "on-device" && input.storedTarget === ON_DEVICE_TARGET;
  if (!explicitOnDevice)
    return { registrationId: null, useOnDevicePath: false };
  const alreadyOnDevice =
    input.conversationKind !== undefined &&
    ON_DEVICE_KINDS.has(input.conversationKind);
  return { registrationId: null, useOnDevicePath: !alreadyOnDevice };
}

/**
 * Which saved server Model Selection opens on. A server asked for by name
 * (the editor's "Choose a model") comes first; then the server checked in
 * Settings, because its status line is what sends people here; then the
 * open chat's server, the one opened last time, and the first saved.
 */
export function modelsOpeningServer(input: {
  saved: readonly { id: string }[];
  requested?: string | null | undefined;
  checkedTarget: string | null;
  chatServerId?: string | undefined;
  lastOpenedId?: string | undefined;
}): string | undefined {
  const has = (id: string | null | undefined): id is string =>
    !!id && input.saved.some((item) => item.id === id);
  if (has(input.requested)) return input.requested;
  if (input.checkedTarget !== null) {
    const checked = serverForNewMessage(input.saved, input.checkedTarget);
    if (checked.route === "server") return checked.id;
  }
  if (has(input.chatServerId)) return input.chatServerId;
  if (has(input.lastOpenedId)) return input.lastOpenedId;
  return input.saved[0]?.id;
}

/** A saved server is listed before any model has been chosen for it. */
const NO_MODEL_CHOSEN = "model-discovery";

/**
 * What Settings may say can answer the next message. It follows the send
 * path: a checked server needs a chosen model; otherwise the open chat keeps
 * its own model until the person checks "Run AI on this device".
 */
export function answerReadiness(input: {
  storedTarget: string | null;
  registrations: readonly { id: string; modelId: string }[];
  /** The registration the open chat is bound to, when there is one. */
  conversation: { label: string; kind: string; modelId: string } | undefined;
  /** The chat can answer with no registration: a downloaded model is selected. */
  deviceModelReady: boolean;
}): AnswerReadiness {
  const serverModels: Record<string, string> = {};
  for (const item of input.registrations)
    if (item.modelId.trim() && item.modelId !== NO_MODEL_CHOSEN)
      serverModels[item.id] = item.modelId;
  const chat = input.conversation;
  if (chat && ON_DEVICE_KINDS.has(chat.kind))
    return { withoutServer: "device", serverModels };
  if (chat && input.storedTarget !== ON_DEVICE_TARGET)
    return chat.modelId.trim() && chat.modelId !== NO_MODEL_CHOSEN
      ? { withoutServer: "chat", chatModelName: chat.label, serverModels }
      : { withoutServer: "none", serverModels };
  return {
    withoutServer: input.deviceModelReady ? "device" : "none",
    serverModels,
  };
}
