import { createContext, useContext, type ReactNode } from "react";
import type { ChatPage } from "../navigation";

/** What the chat controller hands to the routes under `app/chat/`. */
export interface ChatSlots {
  /** The open chat: thread and composer inside the shared frame. */
  thread: ReactNode;
  /** The page open beside the chat, inside the shared frame. */
  page: ReactNode;
  /** Which page that is; null while the thread is in front. */
  current: ChatPage | null;
}

const ChatSlotsContext = createContext<ChatSlots | null>(null);

export const ChatSlotsProvider = ChatSlotsContext.Provider;

export function useChatSlots(): ChatSlots {
  const slots = useContext(ChatSlotsContext);
  if (!slots) throw new Error("This route must sit under the chat layout.");
  return slots;
}
