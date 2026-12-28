import { Redirect, useLocalSearchParams, type Href } from "expo-router";
import { readChatPage } from "../../composition/chat/navigation";
import { useChatSlots } from "../../composition/chat/pages/slots";

/** One page beside the chat: Settings, Personas, Memory and the rest. */
export default function ChatPageRoute() {
  const { page } = useLocalSearchParams<{ page?: string | string[] }>();
  const slots = useChatSlots();
  const name = Array.isArray(page) ? page[0] : page;
  const own = name ? readChatPage(name) : null;
  if (!own)
    return (
      <Redirect
        href={{ pathname: "/chat", params: { panel: "" } } as unknown as Href}
      />
    );
  // The controller draws the page that is in front. A page left underneath
  // in the stack draws nothing until it is in front again.
  return own === slots.current ? slots.page : null;
}
