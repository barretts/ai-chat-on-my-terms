import { Redirect, useLocalSearchParams, type Href } from "expo-router";
import { chatPageParam, readChatPage } from "../../composition/chat/navigation";
import { useChatSlots } from "../../composition/chat/pages/slots";

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

/**
 * /chat with no `panel` opens the chat list, as it always has. `panel=`
 * (empty) is the thread. `panel=<page>` is the older address of a page and
 * is sent on to /chat/<page>.
 */
export default function ChatThreadRoute() {
  const params = useLocalSearchParams<{
    panel?: string | string[];
    start?: string | string[];
  }>();
  const slots = useChatSlots();
  const name = first(params.panel);
  if (name === undefined) return <Redirect href={"/chat/history" as Href} />;
  const page = readChatPage(name);
  if (page) {
    const start = first(params.start);
    return (
      <Redirect
        href={
          {
            pathname: `/chat/${chatPageParam(page)}`,
            params: start ? { start } : {},
          } as Href
        }
      />
    );
  }
  return slots.thread;
}
