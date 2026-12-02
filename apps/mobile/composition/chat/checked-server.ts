import {
  ON_DEVICE_TARGET,
  serverForNewMessage,
} from "../../features/connections/servers";

const ON_DEVICE_KINDS = new Set([
  "local-gguf",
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
