import { useState } from "react";
import { Image, StyleSheet, useWindowDimensions, View } from "react-native";
import {
  Dialog,
  Menu,
  Portal,
  Text,
  TextInput,
  useTheme,
} from "react-native-paper";
import {
  VisibleButton as Button,
  Tappable,
} from "@locallab/ui-native-primitives";
import { setStringAsync } from "expo-clipboard";
import * as FileSystem from "expo-file-system/legacy";
import { shareAsync } from "expo-sharing";
import {
  EXPORT_FORMATS,
  decodeExport,
  exportChat,
  type ExportChat,
  type ExportFormatId,
} from "./core/export";
import { headerFaceFrame, type FaceCrop } from "../personas/avatar";
import {
  connectionCopyText,
  connectionFailureFromEndpoint,
  dismissConnectionDialog,
  localNetworkBannerCopy,
  localNetworkSettingsTarget,
  quickSupportDestination,
  shouldShowConnectionBanner,
  threadOverflowItems,
  threadOverflowShowsDot,
  titleCardContent,
} from "./core/thread";
import { notifyUnwired } from "../feedback/notice";

export interface ThreadChromeProps {
  title: string;
  personaName: string;
  personaFaceUri?: string;
  /** Stored circle. Absent means the full photo. */
  personaFaceCrop?: FaceCrop | null;
  modelName: string;
  modelId: string;
  hasOverride?: boolean;
  errorText?: string;
  endpoint?: string;
  preview?: string;
  folder?: string;
  messages: ExportChat["messages"];
  conversationId: string;
  onBack: () => void;
  onOpenPanel: (panel: "settings" | "voice") => void;
  onVoice: () => void;
  onOpenSupport: () => void;
  onRenameTitle: (title: string) => Promise<void> | void;
  onOpenSystemSettings: () => void;
  onOpenMenu?: () => void;
  onCustomizeChat?: () => void;
  frosted?: boolean;
}

/** The surface colour at 72% opacity, so the frosted bar follows the theme. */
function frostedSurface(surface: string): string {
  return /^#[0-9a-f]{6}$/i.test(surface) ? `${surface}B8` : surface;
}

export function ThreadChrome(props: ThreadChromeProps) {
  const theme = useTheme();
  // Phone widths: the bar has room for the title only if the rest is lean.
  const compact = useWindowDimensions().width < COMPACT_BAR_WIDTH;
  const chip = { backgroundColor: theme.colors.surfaceVariant };
  const link = { color: theme.colors.primary };
  const [menu, setMenu] = useState(false);
  const [card, setCard] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameText, setRenameText] = useState(props.title);
  const [exporting, setExporting] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [bannerHidden, setBannerHidden] = useState<string | null>(null);
  const [networkHidden, setNetworkHidden] = useState<string | null>(null);
  const failure =
    props.endpoint &&
    props.errorText &&
    shouldShowConnectionBanner(props.errorText, props.endpoint)
      ? connectionFailureFromEndpoint(props.endpoint, props.errorText)
      : null;
  const banner = failure && bannerHidden !== failure.detail ? failure : null;
  const cardLines = titleCardContent({
    title: props.title,
    personaName: props.personaName || "No persona",
    modelName: props.modelName || props.modelId || "No model",
    modelId: props.modelId,
  });
  const share = async (format: ExportFormatId) => {
    const file = exportChat(
      {
        id: props.conversationId,
        title: props.title,
        ...(props.folder ? { folder: props.folder } : {}),
        messages: props.messages,
      },
      format,
    );
    const path = `${FileSystem.cacheDirectory ?? ""}${file.filename}`;
    let binary = "";
    for (const byte of file.bytes) binary += String.fromCharCode(byte);
    await FileSystem.writeAsStringAsync(path, btoa(binary), {
      encoding: FileSystem.EncodingType.Base64,
    });
    await shareAsync(path, { mimeType: file.mediaType });
    if (format !== "pdf") await setStringAsync(decodeExport(file.bytes));
  };

  return (
    <View>
      <View
        style={[
          styles.bar,
          compact && styles.barCompact,
          props.frosted
            ? { backgroundColor: frostedSurface(theme.colors.surface) }
            : null,
        ]}
        testID={props.frosted ? "thread-header-frosted" : "thread-header-plain"}
      >
        <Tappable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={props.onBack}
          style={styles.hit}
        >
          <Text style={styles.hitText}>Back</Text>
        </Tappable>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={cardLines.title}
          onPress={() => {
            setPreviewing(false);
            setCard(true);
          }}
          style={styles.titleHit}
        >
          {props.personaFaceUri ? (
            props.personaFaceCrop ? (
              <View style={[styles.face, chip, styles.faceCrop]}>
                <Image
                  source={{ uri: props.personaFaceUri }}
                  resizeMode="stretch"
                  style={headerFaceFrame(props.personaFaceCrop, 36)}
                />
              </View>
            ) : (
              <Image
                source={{ uri: props.personaFaceUri }}
                style={[styles.face, chip]}
              />
            )
          ) : (
            <View style={[styles.face, chip]}>
              <Text>{(props.personaName || "C").slice(0, 1)}</Text>
            </View>
          )}
          <Text numberOfLines={1} style={styles.title}>
            {props.title}
          </Text>
        </Tappable>
        {compact ? (
          // On a phone the Chat half only marked the mode already on screen;
          // dropping it gives the title its width back. Voice stays.
          <Tappable
            accessibilityRole="button"
            accessibilityLabel="Voice"
            accessibilityHint="Switches this chat to voice"
            onPress={props.onVoice}
            hitSlop={pillSlop}
            style={[styles.pillSide, styles.voiceChip, chip]}
            testID="thread-voice-pill"
          >
            <Text>Voice</Text>
          </Tappable>
        ) : (
          <View style={styles.pill} accessibilityRole="tablist">
            <Tappable
              accessibilityRole="tab"
              accessibilityState={{ selected: true }}
              accessibilityLabel="Chat"
              hitSlop={pillSlop}
              style={[styles.pillSide, chip]}
            >
              <Text>Chat</Text>
            </Tappable>
            <Tappable
              accessibilityRole="tab"
              accessibilityState={{ selected: false }}
              accessibilityLabel="Voice"
              onPress={props.onVoice}
              hitSlop={pillSlop}
              style={styles.pillSide}
              testID="thread-voice-pill"
            >
              <Text>Voice</Text>
            </Tappable>
          </View>
        )}
        <Menu
          visible={menu}
          onDismiss={() => setMenu(false)}
          anchorPosition="bottom"
          testID="thread-overflow-menu"
          anchor={
            <Tappable
              accessibilityRole="button"
              accessibilityLabel="Thread menu"
              accessibilityState={{ expanded: menu }}
              onPress={() => setMenu((open) => !open)}
              style={styles.hit}
              testID="thread-overflow"
            >
              <Text style={styles.hitText}>…</Text>
              {threadOverflowShowsDot(!!props.hasOverride) ? (
                <View
                  style={styles.dot}
                  accessibilityLabel="This chat overrides a global setting"
                />
              ) : null}
            </Tappable>
          }
        >
          {threadOverflowItems().map((item) => (
            <Menu.Item
              key={item.id}
              accessibilityLabel={item.label}
              title={`${item.label}${
                item.id === "chat-settings" && props.hasOverride ? " ●" : ""
              }`}
              onPress={() => {
                setMenu(false);
                if (item.id === "appearance" && props.onCustomizeChat) {
                  props.onCustomizeChat();
                } else if (item.id === "export") setExporting(true);
                else if (item.id === "quick-support") {
                  const destination = quickSupportDestination();
                  if (destination.panel === "settings") props.onOpenSupport();
                } else if (item.panel) props.onOpenPanel(item.panel);
              }}
            />
          ))}
          {props.onOpenMenu ? (
            <Menu.Item
              accessibilityLabel="More tools"
              title="More tools"
              onPress={() => {
                setMenu(false);
                {
                  if (props.onOpenMenu) props.onOpenMenu();
                  else notifyUnwired("Chat menu");
                }
              }}
            />
          ) : null}
        </Menu>
      </View>
      {banner ? (
        <View
          accessibilityRole="alert"
          style={[styles.banner, { backgroundColor: "#8b302b" }]}
          testID="connection-failed-banner"
        >
          <Text style={styles.bannerText}>Connection failed</Text>
          <Tappable
            accessibilityRole="button"
            accessibilityLabel="Show details"
            onPress={() => setDialog(true)}
          >
            <Text style={styles.bannerText}>Show details</Text>
          </Tappable>
          <Tappable
            accessibilityRole="button"
            accessibilityLabel="Dismiss connection banner"
            onPress={() => setBannerHidden(banner.detail)}
          >
            <Text style={styles.bannerText}>✕</Text>
          </Tappable>
        </View>
      ) : null}
      {failure?.localNetwork && networkHidden !== failure.detail ? (
        <View
          accessibilityRole="alert"
          style={[styles.banner, { backgroundColor: "#9a5b12" }]}
          testID="local-network-banner"
        >
          <Text style={styles.bannerText}>{localNetworkBannerCopy()}</Text>
          <Tappable
            accessibilityRole="button"
            accessibilityLabel="Open App Settings"
            onPress={() => {
              if (localNetworkSettingsTarget() === "system-app-settings")
                props.onOpenSystemSettings();
            }}
          >
            <Text style={styles.bannerText}>Open App Settings</Text>
          </Tappable>
          <Tappable
            accessibilityRole="button"
            accessibilityLabel="Dismiss local network banner"
            onPress={() => setNetworkHidden(failure.detail)}
          >
            <Text style={styles.bannerText}>✕</Text>
          </Tappable>
        </View>
      ) : null}
      <Portal>
        <Dialog
          visible={dialog && banner !== null}
          onDismiss={() => {
            dismissConnectionDialog({ banner: true, dialog: true });
            setDialog(false);
          }}
        >
          <Dialog.Title>Connection failed.</Dialog.Title>
          <Dialog.Content>
            <Text>{banner ? connectionCopyText(banner) : ""}</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button
              onPress={() => {
                if (banner) void setStringAsync(connectionCopyText(banner));
              }}
            >
              Copy
            </Button>
            <Button
              onPress={() => {
                dismissConnectionDialog({ banner: true, dialog: true });
                setDialog(false);
              }}
            >
              Dismiss
            </Button>
          </Dialog.Actions>
        </Dialog>
        <Dialog visible={card} onDismiss={() => setCard(false)}>
          <View style={styles.card} testID="thread-title-card">
            <Text
              numberOfLines={previewing ? undefined : 1}
              style={styles.cardTitle}
            >
              {cardLines.title}
            </Text>
            <View style={styles.cardActions}>
              <Tappable
                accessibilityRole="button"
                accessibilityLabel="Preview title"
                onPress={() => setPreviewing(true)}
                style={styles.cardAction}
              >
                <Text style={[styles.cardActionText, link]}>Preview</Text>
              </Tappable>
              <Tappable
                accessibilityRole="button"
                accessibilityLabel="Rename chat"
                onPress={() => {
                  setRenameText(props.title);
                  setRenaming(true);
                }}
                style={styles.cardAction}
              >
                <Text style={[styles.cardActionText, link]}>Rename</Text>
              </Tappable>
            </View>
            {previewing && props.preview ? <Text>{props.preview}</Text> : null}
            <Text>Persona — {cardLines.personaName}</Text>
            <Text>Model — {cardLines.modelName}</Text>
            <Text>{cardLines.modelId}</Text>
          </View>
        </Dialog>
        <Dialog visible={renaming} onDismiss={() => setRenaming(false)}>
          <Dialog.Title>Rename</Dialog.Title>
          <Dialog.Content>
            <TextInput
              accessibilityLabel="Chat title"
              value={renameText}
              onChangeText={setRenameText}
              mode="outlined"
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setRenaming(false)}>Cancel</Button>
            <Button
              onPress={() => {
                void Promise.resolve(
                  props.onRenameTitle(renameText.trim()),
                ).then(() => {
                  setRenaming(false);
                  setCard(false);
                });
              }}
            >
              Save
            </Button>
          </Dialog.Actions>
        </Dialog>
        <Dialog visible={exporting} onDismiss={() => setExporting(false)}>
          <Dialog.Title>Export & Share</Dialog.Title>
          <Dialog.Content>
            {EXPORT_FORMATS.map((format) => (
              <Tappable
                key={format.id}
                accessibilityRole="button"
                accessibilityLabel={format.label}
                onPress={() => void share(format.id)}
                style={styles.menuItem}
              >
                <Text>{format.label}</Text>
              </Tappable>
            ))}
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setExporting(false)}>Close</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

/** Below this window width the header drops the Chat half of the mode pill. */
const COMPACT_BAR_WIDTH = 600;

/** The 36pt Chat/Voice pill reaches a 44pt touch height without growing. */
const pillSlop = { top: 4, bottom: 4 };

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    minHeight: 56,
  },
  barCompact: { gap: 4 },
  voiceChip: { borderRadius: 18, paddingHorizontal: 12 },
  hit: { minWidth: 44, minHeight: 44, justifyContent: "center" },
  hitText: { textAlign: "center" },
  titleHit: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: { flex: 1, fontWeight: "700" },
  face: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  faceCrop: { overflow: "hidden" },
  pill: { flexDirection: "row", borderRadius: 16, overflow: "hidden" },
  pillSide: { minHeight: 36, justifyContent: "center", paddingHorizontal: 10 },
  dot: {
    position: "absolute",
    top: 8,
    right: 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#6750a4",
  },
  menuItem: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    flexWrap: "wrap",
  },
  bannerText: { color: "white", flexShrink: 1 },
  card: { padding: 20, gap: 8 },
  cardTitle: { fontWeight: "700" },
  cardActions: { flexDirection: "row", gap: 16 },
  cardAction: { minWidth: 44, minHeight: 44, justifyContent: "center" },
  cardActionText: { fontWeight: "600" },
});
