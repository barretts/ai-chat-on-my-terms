import { describeError } from "../../../features/diagnostics/errors";
import { historyDisplayTitle } from "../../../features/history";
import {
  type FaceCrop,
  headerFaceFrame,
} from "../../../features/personas/avatar";
import { useAppTheme } from "../../../features/themes/provider";
import { type ChatPage } from "../navigation";
import { type ChatProviderRegistration } from "../providers";
import { createStyles } from "../styles";
import {
  NativeButton,
  Tappable,
  useWorkspaceLayout,
} from "@locallab/ui-native-primitives";
import { useMemo } from "react";
import { Image, Keyboard, View } from "react-native";
import { Appbar, Icon, Text, useTheme } from "react-native-paper";

function HeaderButton(props: {
  glyph: string;
  label: string;
  accessibilityLabel: string;
  selected?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const theme = useTheme();
  const styles = useMemo(
    () => createStyles(theme.colors, theme.dark),
    [theme.colors, theme.dark],
  );
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      {...(props.selected !== undefined
        ? { accessibilityState: { selected: props.selected } }
        : {})}
      hitSlop={4}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.headerButton,
        (props.selected || pressed) && styles.headerButtonSelected,
      ]}
      {...(props.testID ? { testID: props.testID } : {})}
    >
      <Text importantForAccessibility="no" style={styles.headerButtonGlyph}>
        {props.glyph}
      </Text>
      <Text style={styles.headerButtonText}>{props.label}</Text>
    </Tappable>
  );
}

export interface ChatHeaderProps {
  /** The page beside the chat that is open, if any. */
  panel: ChatPage | null;
  onPage(page: ChatPage | null): void;
  /** The settings page showing inside Settings, with its own way back. */
  settingsPage: { title?: string; back?: () => void } | null;
  /** Titles worked out by the chat: the page or chat name, and its short form for a phone. */
  chatTitle: string;
  phoneTitle: string;
  settingsTitle: string;
  conversationTitle: string | null;
  /** What answers the chat, for the line under the title. */
  registration: ChatProviderRegistration | undefined;
  selectedModel: string;
  configured: boolean;
  configuredModel: string;
  working: boolean;
  /** The picture and initials shown beside the title on wide layouts. */
  threadFace: { uri: string; crop: FaceCrop | null } | null;
  avatar: string | undefined;
  onOpenMenu(): void;
  onNewChat(): void;
  /** A request to leave the chat while it is busy, waiting for an answer. */
  pendingLeave:
    | { kind: "new" }
    | { kind: "open"; conversationId: string }
    | null;
  onConfirmLeave(): Promise<void>;
  onCancelLeave(): void;
  /** A one-line message under the title. */
  headerNotice: string;
  onDismissNotice(): void;
  reportError(message: string): void;
}

/** The top of the chat: the phone app bar or the wide title row, then anything waiting for an answer. */
export function ChatHeader(props: ChatHeaderProps) {
  const {
    panel,
    settingsPage,
    chatTitle,
    phoneTitle,
    settingsTitle,
    conversationTitle,
    registration,
    selectedModel,
    configured,
    configuredModel,
    working,
    threadFace,
    avatar,
    pendingLeave,
    headerNotice,
  } = props;
  const theme = useTheme();
  const layout = useWorkspaceLayout();
  const workspace = useAppTheme();
  const styles = useMemo(
    () => createStyles(theme.colors, theme.dark),
    [theme.colors, theme.dark],
  );
  return (
    <>
      {layout.phone ? (
        <Appbar
          mode="small"
          style={{
            backgroundColor: theme.colors.background,
            display: panel ? "flex" : "none",
          }}
        >
          {panel ? (
            <Appbar.BackAction
              mode="outlined"
              style={{ width: 44, height: 44, margin: 4 }}
              accessibilityLabel={
                panel === "providers" && settingsPage?.back
                  ? "Back to settings"
                  : "Return to conversation"
              }
              onPress={() => {
                if (panel === "providers" && settingsPage?.back)
                  settingsPage.back();
                else props.onPage(null);
              }}
            />
          ) : (
            <Appbar.Action
              mode="outlined"
              icon="menu"
              style={{ width: 44, height: 44, margin: 4 }}
              accessibilityLabel="Open chat menu"
              onPress={() => {
                Keyboard.dismiss();
                props.onOpenMenu();
              }}
            />
          )}
          <Appbar.Content
            accessibilityValue={{
              text:
                registration?.label ??
                (selectedModel
                  ? "On-device model"
                  : configured
                    ? configuredModel
                    : "No model connected"),
            }}
            disabled={working}
            style={{
              minHeight: 44,
              justifyContent: "center",
              paddingHorizontal: 4,
            }}
            {...(!panel
              ? {
                  accessibilityLabel: "Choose chat connection",
                  onPress: () => {
                    Keyboard.dismiss();
                    props.onPage("providers");
                  },
                }
              : {})}
            title={
              <View style={{ minWidth: 0 }}>
                <Text
                  numberOfLines={1}
                  variant="titleMedium"
                  style={{ fontSize: 18, fontWeight: "600" }}
                  {...(panel === "history"
                    ? { accessible: false }
                    : { accessibilityRole: "header" as const })}
                >
                  {panel === "history" ? "" : panel ? chatTitle : phoneTitle}
                </Text>
                {!panel ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      variant="bodySmall"
                      style={{
                        color: theme.colors.onSurfaceVariant,
                        flexShrink: 1,
                      }}
                    >
                      {registration?.label ??
                        (selectedModel
                          ? "On-device model"
                          : configured
                            ? configuredModel
                            : "Choose a model")}
                    </Text>
                    <Icon
                      source="chevron-down"
                      size={16}
                      color={theme.colors.onSurfaceVariant}
                    />
                  </View>
                ) : null}
              </View>
            }
          />
          {!panel ? (
            <>
              <Appbar.Action
                mode="outlined"
                icon="history"
                style={{ width: 44, height: 44, margin: 4 }}
                accessibilityLabel={
                  panel === "history"
                    ? "Close chat history"
                    : "Open chat history"
                }
                onPress={() =>
                  props.onPage(panel === "history" ? null : "history")
                }
                testID="header-history"
              />
              <Appbar.Action
                mode="outlined"
                icon="square-edit-outline"
                style={{ width: 44, height: 44, margin: 4 }}
                accessibilityLabel="Start a new chat"
                onPress={props.onNewChat}
                testID="header-new-chat"
              />
            </>
          ) : (
            <Appbar.Action
              mode="outlined"
              icon="menu"
              accessibilityLabel="Open chat menu"
              onPress={() => {
                Keyboard.dismiss();
                props.onOpenMenu();
              }}
            />
          )}
        </Appbar>
      ) : (
        <View style={[styles.titleRow, !panel ? { display: "none" } : null]}>
          <Tappable
            accessibilityRole="button"
            accessibilityLabel={
              workspace.layout.chatCollapsed
                ? "Show chat controls"
                : "Hide chat controls"
            }
            accessibilityState={{
              expanded: !workspace.layout.chatCollapsed,
            }}
            onPress={() => {
              void workspace
                .setLayoutPreferences({
                  chatCollapsed: !workspace.layout.chatCollapsed,
                })
                .catch((cause) =>
                  props.reportError(
                    describeError(cause, {
                      operation: "Save chat layout",
                      recovery:
                        "Try changing the layout again. Reopen Settings if this keeps failing.",
                    }),
                  ),
                );
            }}
            style={{
              minWidth: 44,
              minHeight: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: theme.colors.primary, fontSize: 18 }}>
              {workspace.layout.chatCollapsed ? "▸" : "▾"}
            </Text>
          </Tappable>
          {threadFace ? (
            threadFace.crop ? (
              <View
                accessibilityLabel={`Conversation avatar photo for ${chatTitle}`}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  overflow: "hidden",
                }}
              >
                <Image
                  source={{ uri: threadFace.uri }}
                  resizeMode="stretch"
                  style={headerFaceFrame(threadFace.crop, 36)}
                />
              </View>
            ) : (
              <Image
                source={{ uri: threadFace.uri }}
                accessibilityLabel={`Conversation avatar photo for ${chatTitle}`}
                style={{ width: 36, height: 36, borderRadius: 18 }}
              />
            )
          ) : avatar ? (
            <View
              accessible
              accessibilityLabel={`Conversation avatar ${avatar}`}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: theme.colors.primaryContainer,
              }}
            >
              <Text style={{ color: theme.colors.onPrimaryContainer }}>
                {avatar.slice(0, 2).toUpperCase()}
              </Text>
            </View>
          ) : null}
          <Text
            accessibilityRole="header"
            variant="titleMedium"
            numberOfLines={1}
            style={styles.title}
          >
            {panel === "history"
              ? ""
              : panel === "providers"
                ? settingsTitle
                : panel
                  ? `${panel[0]!.toUpperCase()}${panel.slice(1)}`
                  : historyDisplayTitle({ title: conversationTitle })}
          </Text>
          <HeaderButton
            glyph="☰"
            label="History"
            accessibilityLabel={
              panel === "history" ? "Close chat history" : "Open chat history"
            }
            selected={panel === "history"}
            onPress={() => props.onPage(panel === "history" ? null : "history")}
            testID="header-history"
          />
          <HeaderButton
            glyph="+"
            label="New"
            accessibilityLabel="Start a new chat"
            onPress={props.onNewChat}
            testID="header-new-chat"
          />
        </View>
      )}
      {pendingLeave ? (
        <View accessibilityRole="alert" style={styles.headerBar}>
          <Text>
            {working
              ? pendingLeave.kind === "new"
                ? "A reply is still being written. Stop it and start a new chat?"
                : "A reply is still being written. Stop it and open the other chat?"
              : "The reply finished."}
          </Text>
          <View style={styles.headerBarActions}>
            <NativeButton
              accessibilityLabel={
                pendingLeave.kind === "new"
                  ? working
                    ? "Stop reply and start new chat"
                    : "Start new chat"
                  : working
                    ? "Stop reply and open chat"
                    : "Open chat"
              }
              onPress={() =>
                void props.onConfirmLeave().catch((cause) =>
                  props.reportError(
                    describeError(cause, {
                      operation:
                        pendingLeave.kind === "new"
                          ? "Create new conversation"
                          : "Open saved conversation",
                      recovery:
                        "Retry the action. The saved chat remains available in Recent chats.",
                    }),
                  ),
                )
              }
            >
              {pendingLeave.kind === "new"
                ? working
                  ? "Stop reply and start new chat"
                  : "Start new chat"
                : working
                  ? "Stop reply and open chat"
                  : "Open chat"}
            </NativeButton>
            <NativeButton
              accessibilityLabel={working ? "Keep waiting" : "Stay here"}
              mode="text"
              onPress={() => props.onCancelLeave()}
            >
              {working ? "Keep waiting" : "Stay here"}
            </NativeButton>
          </View>
        </View>
      ) : null}
      {headerNotice && !pendingLeave ? (
        <View style={styles.headerBar}>
          <Text style={{ flex: 1 }}>{headerNotice}</Text>
          <NativeButton
            accessibilityLabel="Dismiss message"
            mode="text"
            onPress={() => props.onDismissNotice()}
          >
            OK
          </NativeButton>
        </View>
      ) : null}
    </>
  );
}
