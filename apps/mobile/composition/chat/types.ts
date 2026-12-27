/** An installed on-device model as the chat lists it. */
export type LocalModel = {
  id: string;
  label: string;
  sha256: string;
  catalogId?: string;
};

/** A request to leave the open chat while it is busy: for a new chat, or for another saved one. */
export type PendingLeave =
  | { kind: "new" }
  | { kind: "open"; conversationId: string };
