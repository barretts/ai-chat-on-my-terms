import { Stack } from "expo-router";
import { useTheme } from "react-native-paper";
import ChatController from "../../composition/chat/screen";

/**
 * The chat and the pages beside it are routes in one stack: /chat is the
 * thread, /chat/memory is Memory, and so on. The controller sits above the
 * stack so that moving between them keeps the chat's state, and each page
 * is its own back step.
 */
export default function ChatLayout() {
  const theme = useTheme();
  return (
    <ChatController>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      />
    </ChatController>
  );
}
