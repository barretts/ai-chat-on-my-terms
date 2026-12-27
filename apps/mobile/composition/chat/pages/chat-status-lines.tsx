import { ErrorNotice } from "../../../features/diagnostics/error-notice";
import { type ChatPage } from "../navigation";
import { type ChatProviderRegistration } from "../providers";
import { NativeButton } from "@locallab/ui-native-primitives";
import { View } from "react-native";
import { type MD3Theme, Text } from "react-native-paper";

/** The lines between the header and the chat: what the model is doing, a finished reply, an error with its way out, a copy result, and an attachment note. */
export interface ChatStatusLinesProps {
  generationStage: string;
  answerReady: string;
  error: string;
  theme: MD3Theme;
  panel:
    | "providers"
    | "voice"
    | "voices"
    | "library"
    | "files"
    | "settings"
    | "search"
    | "archives"
    | "personas"
    | "groups"
    | "media"
    | "memory"
    | "history"
    | "research"
    | "diagnostics"
    | "tools"
    | null;
  setPanel: (
    next: ChatPage | null | ((current: ChatPage | null) => ChatPage | null),
  ) => void;
  registration: ChatProviderRegistration | undefined;
  clipboardResult: { message: string; failed: boolean } | null;
  styles: {
    page: { flex: number; backgroundColor: string };
    center: {
      flex: number;
      alignItems: "center";
      justifyContent: "center";
      gap: number;
      padding: number;
    };
    header: {
      paddingTop: number;
      paddingHorizontal: number;
      paddingBottom: number;
      gap: number;
      borderBottomWidth: number;
      borderBottomColor: string;
    };
    modes: { flexDirection: "row"; gap: number };
    titleRow: { flexDirection: "row"; alignItems: "center"; gap: number };
    title: { flex: number };
    headerDetails: { gap: number };
    headerBar: {
      gap: number;
      padding: number;
      borderWidth: number;
      borderColor: string;
      backgroundColor: string;
    };
    headerBarActions: { flexDirection: "row"; flexWrap: "wrap"; gap: number };
    headerButton: {
      minHeight: number;
      minWidth: number;
      flexDirection: "row";
      alignItems: "center";
      justifyContent: "center";
      gap: number;
      paddingHorizontal: number;
      borderWidth: number;
      borderTopColor: string;
      borderLeftColor: string;
      borderRightColor: string;
      borderBottomColor: string;
      backgroundColor: string;
    };
    headerButtonSelected: {
      backgroundColor: string;
      borderTopColor: string;
      borderLeftColor: string;
      borderRightColor: string;
      borderBottomColor: string;
    };
    headerButtonGlyph: { fontSize: number; fontWeight: "700"; color: string };
    headerButtonText: { fontWeight: "700"; color: string };
    mode: {
      borderRadius: number;
      borderWidth: number;
      borderColor: string;
      paddingHorizontal: number;
      paddingVertical: number;
    };
    modeSelected: { backgroundColor: string; borderColor: string };
    modeSelectedText: { color: string; fontWeight: "600" };
    link: {
      color: string;
      fontWeight: "600";
      fontSize: number;
      lineHeight: number;
      minHeight: number;
      paddingVertical: number;
      paddingHorizontal: number;
      backgroundColor: string;
      borderWidth: number;
      borderColor: string;
    };
    setup: { flex: number };
    recovery: { gap: number };
    error: {
      color: string;
      paddingHorizontal: number;
      paddingVertical: number;
    };
  };
  attachmentNotice: string;
  sourceMessageId: string | undefined;
}

export function ChatStatusLines(props: ChatStatusLinesProps) {
  const {
    generationStage,
    answerReady,
    error,
    theme,
    panel,
    setPanel,
    registration,
    clipboardResult,
    styles,
    attachmentNotice,
    sourceMessageId,
  } = props;
  return (
    <>
      {generationStage ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ paddingHorizontal: 12 }}
        >
          {generationStage}
        </Text>
      ) : null}
      {answerReady ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ paddingHorizontal: 12 }}
        >
          {answerReady}
        </Text>
      ) : null}
      {error ? (
        <View style={{ backgroundColor: theme.colors.background }}>
          <View style={{ padding: 12 }}>
            <ErrorNotice message={error} maxTextHeight={160} />
          </View>
          {!panel && /\bcontext-full\b/.test(error) ? (
            <NativeButton
              accessibilityLabel="Adjust context settings"
              onPress={() => setPanel("settings")}
            >
              Open Settings
            </NativeButton>
          ) : !panel && /web|search|Reader|Brave|DuckDuckGo/i.test(error) ? (
            <NativeButton
              accessibilityLabel="Fix web research"
              onPress={() => setPanel("research")}
            >
              Web research settings
            </NativeButton>
          ) : !panel && registration?.endpoint ? (
            <NativeButton
              accessibilityLabel="Fix connection"
              onPress={() => setPanel("providers")}
            >
              Open Connections
            </NativeButton>
          ) : null}
        </View>
      ) : null}
      {clipboardResult ? (
        <View style={{ backgroundColor: theme.colors.background }}>
          <Text
            accessibilityLiveRegion="polite"
            accessibilityRole={clipboardResult.failed ? "alert" : "text"}
            style={clipboardResult.failed ? styles.error : { padding: 12 }}
          >
            {clipboardResult.message}
          </Text>
        </View>
      ) : null}
      {attachmentNotice && !sourceMessageId ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ paddingHorizontal: 12, paddingVertical: 6 }}
        >
          {attachmentNotice}
        </Text>
      ) : null}
    </>
  );
}
