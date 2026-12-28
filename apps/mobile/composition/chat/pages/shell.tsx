import { createContext, useContext } from "react";
import type { PersonaRecord } from "@locallab/personas/library";
import type { ChatRuntime } from "../../runtime/create";
import type { ChatPage } from "../navigation";

/**
 * What a page beside the chat needs from the chat it belongs to. Pages read
 * this instead of taking a dozen props from the chat screen, so that each
 * can be mounted on its own (plans/architecture-refactor.md, step 1.6).
 */
export interface ChatShell {
  runtime: ChatRuntime;
  /** The narrow layout, where the app bar carries Back and pages have no close button. */
  phone: boolean;
  /** The persona of the open chat. */
  persona: PersonaRecord | null;
  openPage(page: ChatPage): void;
  /** Returns to the chat. */
  closePage(): void;
  /** Opens another chat, optionally scrolled to one message. */
  openConversation(conversationId: string, messageId?: string): Promise<void>;
  /** Shows a message in the chat's error line. */
  reportError(message: string): void;
}

const ChatShellContext = createContext<ChatShell | null>(null);

export const ChatShellProvider = ChatShellContext.Provider;

export function useChatShell(): ChatShell {
  const shell = useContext(ChatShellContext);
  if (!shell) throw new Error("This page must be opened from a chat.");
  return shell;
}
