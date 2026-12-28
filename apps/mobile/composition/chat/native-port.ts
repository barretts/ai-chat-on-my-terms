import { createAppleModelChatPort } from "../../platform/apple-model";
import { createLocalChatPort } from "../../platform/local-chat-provider";
import { type ChatProviderRegistration } from "./providers";
import { type BlobStore } from "@locallab/storage/blobs";

/** The on-device runtime behind a saved registration, when it has one. */
export const nativeChatPort =
  (blobs: BlobStore) => (registration: ChatProviderRegistration) =>
    registration.kind === "local-gguf"
      ? createLocalChatPort(blobs)
      : registration.kind === "apple-fm"
        ? createAppleModelChatPort()
        : undefined;
