import { describeError } from "../../../features/diagnostics/errors";
import { LinkButton } from "../../../features/feedback/link-button";
import { personaOverrideLabel } from "../../../features/personas/prompts";
import { useAppTheme } from "../../../features/themes/provider";
import { isDesktopBridge } from "../../../platform/desktop/bridge";
import { type FirstRunMode } from "../../first-run-chat";
import { type ChatPage, chatPageLabels } from "../navigation";
import { type ChatProviderRegistration } from "../providers";
import { createStyles } from "../styles";
import { type PersonaRecord } from "@locallab/personas-library";
import {
  VisibleButton as Button,
  VisibleIconButton as IconButton,
  VisibleSegmentedButtons as SegmentedButtons,
  Tappable,
  VisibleListAccordion,
  VisibleListItem,
  useWorkspaceLayout,
} from "@locallab/ui-native-primitives";
import { useRouter } from "expo-router";
import { type ReactNode, useMemo } from "react";
import { Platform, ScrollView, View } from "react-native";
import {
  Divider,
  Icon,
  List,
  Modal,
  Portal,
  Text,
  useTheme,
} from "react-native-paper";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

function ChatControlsShell({
  phone,
  visible,
  onClose,
  children,
}: {
  phone: boolean;
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  if (!phone) return visible ? <>{children}</> : null;
  return (
    <Portal>
      <Modal
        testID="chat-menu"
        visible={visible}
        onDismiss={onClose}
        overlayAccessibilityLabel="Dismiss chat menu"
        style={{
          marginTop: 0,
          marginBottom: 0,
          marginLeft: insets.left,
          marginRight: insets.right,
          alignItems: "flex-start",
        }}
        contentContainerStyle={{
          height: "100%",
          width: "88%",
          maxWidth: 380,
          backgroundColor: theme.colors.surface,
          borderTopRightRadius: 28,
          borderBottomRightRadius: 28,
          overflow: "hidden",
        }}
      >
        <SafeAreaView
          testID="phone-navigation-safe-area"
          edges={["top", "bottom"]}
          style={{ flex: 1 }}
        >
          <View
            style={{
              paddingLeft: 24,
              paddingRight: 12,
              paddingVertical: 16,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Text
              variant="titleLarge"
              accessibilityRole="header"
              style={{ flex: 1, fontWeight: "600" }}
            >
              AI Chat on My Terms
            </Text>
            <IconButton
              icon="close"
              accessibilityLabel="Close chat menu"
              style={{ width: 44, height: 44, margin: 0 }}
              onPress={onClose}
            />
          </View>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 24 }}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </Portal>
  );
}

function ModeButton(props: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(
    () => createStyles(theme.colors, theme.dark),
    [theme.colors, theme.dark],
  );
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityState={{
        selected: props.selected,
        disabled: props.disabled ?? false,
      }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={[styles.mode, props.selected && styles.modeSelected]}
    >
      <Text style={props.selected ? styles.modeSelectedText : undefined}>
        {props.label}
      </Text>
    </Tappable>
  );
}

export interface ChatMenuProps {
  /** The phone menu is showing. Wide layouts follow the workspace's own collapse switch. */
  open: boolean;
  onClose(): void;
  /** The page beside the chat that is open, if any. */
  panel: ChatPage | null;
  onPage(page: ChatPage | null): void;
  /** The connection the open chat uses; without one the first-run modes are offered. */
  registration: ChatProviderRegistration | undefined;
  persona: PersonaRecord | null;
  /** Something is in progress, so rows that would leave the chat are disabled. */
  working: boolean;
  setupStyle: "beginner" | "power";
  showAdvancedTools: boolean;
  onToggleAdvancedTools(): void;
  /** The line under the context bar. */
  contextProgress: string;
  mode: FirstRunMode;
  selectMode(mode: FirstRunMode): Promise<void>;
  /** The OpenAI endpoint form is showing, and whether an endpoint is saved. */
  showSetup: boolean;
  configured: boolean;
  onOpenSetup(): void;
  onToggleSetup(): void;
  /** Set while an image's source message is being shown instead of the chat. */
  sourceMessageId: string | undefined;
  /** Installed on-device models and the chosen one. */
  models: readonly { id: string; label: string }[];
  selectedModel: string;
  onSelectModel(id: string): void;
  reportError(message: string): void;
}

/** The chat menu: a drawer on a phone, a strip of links and status above the chat on wide layouts. */
export function ChatMenu(props: ChatMenuProps) {
  const {
    panel,
    registration,
    persona,
    working,
    setupStyle,
    showAdvancedTools,
    contextProgress,
    mode,
    showSetup,
    configured,
    sourceMessageId,
    models,
    selectedModel,
  } = props;
  const theme = useTheme();
  const layout = useWorkspaceLayout();
  const workspace = useAppTheme();
  const router = useRouter();
  const styles = useMemo(
    () => createStyles(theme.colors, theme.dark),
    [theme.colors, theme.dark],
  );
  return (
    <ChatControlsShell
      phone={layout.phone}
      visible={layout.phone ? props.open : !workspace.layout.chatCollapsed}
      onClose={props.onClose}
    >
      {layout.phone ? (
        <View style={{ gap: 4 }}>
          <VisibleListItem
            title="Connections"
            description={
              registration
                ? `${registration.label} · ${registration.modelId}`
                : "Your PC, LM Studio, Ollama, and cloud providers"
            }
            descriptionNumberOfLines={2}
            left={(props) => <List.Icon {...props} icon="lan-connect" />}
            right={(props) => <List.Icon {...props} icon="chevron-right" />}
            accessibilityRole="button"
            accessibilityLabel="Connections"
            disabled={working}
            onPress={() => {
              props.onPage("providers");
              props.onClose();
            }}
          />
          <VisibleListItem
            title="Models"
            description="Download a model for your iPhone"
            left={(props) => <List.Icon {...props} icon="cellphone" />}
            accessibilityRole="button"
            accessibilityLabel="Models"
            onPress={() => {
              props.onClose();
              router.navigate("/models");
            }}
          />
          <VisibleListItem
            title="Voices"
            description="Offline voices and read aloud"
            left={(props) => <List.Icon {...props} icon="volume-high" />}
            accessibilityRole="button"
            accessibilityLabel="Voices"
            disabled={working}
            onPress={() => {
              props.onPage("voices");
              props.onClose();
            }}
          />
          <Divider style={{ marginVertical: 8, marginHorizontal: 16 }} />
          {(
            [
              "library",
              "files",
              "settings",
              "search",
              "research",
              "tools",
              "diagnostics",
              "archives",
              "personas",
              "groups",
              "media",
              "memory",
              "voice",
            ] as const
          )
            .filter(
              (value) =>
                setupStyle === "power" ||
                showAdvancedTools ||
                ["library", "files", "settings", "tools"].includes(value),
            )
            .map((value) => (
              <VisibleListItem
                key={value}
                title={chatPageLabels[value]}
                left={(props) => (
                  <List.Icon
                    {...props}
                    icon={
                      (
                        {
                          library: "bookshelf",
                          files: "file-document-outline",
                          settings: "tune",
                          search: "magnify",
                          research: "web",
                          diagnostics: "bug-outline",
                          archives: "archive-outline",
                          personas: "account-outline",
                          groups: "account-group-outline",
                          media: "image-outline",
                          tools: "wrench-outline",
                          memory: "bookmark-outline",
                          voice: "microphone-outline",
                        } as const
                      )[value]
                    }
                  />
                )}
                accessibilityRole="button"
                accessibilityLabel={chatPageLabels[value]}
                disabled={working}
                onPress={() => {
                  props.onPage(value);
                  props.onClose();
                }}
              />
            ))}
          {setupStyle === "beginner" ? (
            <VisibleListItem
              title={showAdvancedTools ? "Fewer tools" : "More tools"}
              right={() => null}
              left={(props) => (
                <List.Icon
                  {...props}
                  icon={showAdvancedTools ? "chevron-up" : "chevron-down"}
                />
              )}
              accessibilityRole="button"
              accessibilityLabel={
                showAdvancedTools ? "Fewer tools" : "More tools"
              }
              onPress={() => props.onToggleAdvancedTools()}
            />
          ) : null}
          <Divider style={{ marginVertical: 8, marginHorizontal: 16 }} />
          <View
            style={{
              paddingHorizontal: 16,
              paddingVertical: 12,
              gap: 12,
            }}
          >
            <Text variant="labelLarge">Appearance</Text>
            <SegmentedButtons
              value={workspace.themePreference}
              onValueChange={(value) =>
                void workspace
                  .setThemePreference(value as "system" | "light" | "dark")
                  .catch((cause) =>
                    props.reportError(
                      describeError(cause, {
                        operation: "Save app theme",
                        recovery:
                          "Choose the theme again in Settings to retry.",
                      }),
                    ),
                  )
              }
              buttons={[
                {
                  value: "system",
                  label: "System",
                  style: { minHeight: 44 },
                },
                {
                  value: "light",
                  label: "Light",
                  style: { minHeight: 44 },
                },
                {
                  value: "dark",
                  label: "Dark",
                  style: { minHeight: 44 },
                },
              ]}
            />
          </View>
          <VisibleListAccordion
            title="Conversation details"
            theme={{ colors: { background: theme.colors.surface } }}
            left={(props) => (
              <List.Icon {...props} icon="information-outline" />
            )}
          >
            <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 8 }}>
              {persona ? (
                <Text variant="bodySmall">Persona: {persona.name}</Text>
              ) : null}
              {persona && personaOverrideLabel(persona.prompt) ? (
                <Text accessibilityLabel="Persona override" variant="bodySmall">
                  {persona.prompt}
                </Text>
              ) : null}
              {contextProgress ? (
                <Text variant="bodySmall">{contextProgress}</Text>
              ) : null}
              {Platform.OS === "web" ? (
                <Text variant="bodySmall">
                  {isDesktopBridge()
                    ? "Provider keys stay in your PC's credential store. PC model servers and cloud providers work here; on-device models need the phone app."
                    : "Browser keys last for this tab. On-device models run in the iPhone app."}
                </Text>
              ) : null}
              {!registration ? (
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <Button
                    mode={mode === "local" ? "contained-tonal" : "text"}
                    disabled={working}
                    onPress={() =>
                      void props.selectMode("local").catch((cause) =>
                        props.reportError(
                          describeError(cause, {
                            operation: "Open offline chat",
                            recovery:
                              "Open Models and choose an installed phone model, then retry.",
                          }),
                        ),
                      )
                    }
                  >
                    Offline
                  </Button>
                  <Button
                    mode={mode === "openai" ? "contained-tonal" : "text"}
                    disabled={working}
                    onPress={() =>
                      void props.selectMode("openai").catch((cause) =>
                        props.reportError(
                          describeError(cause, {
                            operation: "Open OpenAI chat",
                            recovery:
                              "Check the key and selected model in Connections, then retry.",
                          }),
                        ),
                      )
                    }
                  >
                    OpenAI
                  </Button>
                  {mode === "openai" ? (
                    <Button
                      onPress={() => {
                        props.onClose();
                        props.onOpenSetup();
                      }}
                    >
                      Edit OpenAI setup
                    </Button>
                  ) : null}
                </View>
              ) : null}
            </View>
          </VisibleListAccordion>
        </View>
      ) : (
        <View
          style={[
            styles.headerDetails,
            !layout.phone && layout.keyboardVisible && !panel
              ? { display: "none" }
              : undefined,
          ]}
        >
          {Platform.OS === "web" ? (
            <Text variant="bodySmall">
              {isDesktopBridge()
                ? layout.compact
                  ? "Desktop · keys stay in the credential store"
                  : "Desktop app: provider keys stay in your credential store. Connect a PC model server or a cloud provider."
                : layout.compact
                  ? "Browser preview · Keys stay in this tab"
                  : "Browser preview: provider keys last for this tab. On-device models require the iPhone app."}
            </Text>
          ) : null}
          <ScrollView
            horizontal={!layout.phone}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[
              styles.modes,
              layout.phone && { flexWrap: "wrap" },
            ]}
            style={{ flexGrow: 0 }}
          >
            {(
              [
                "library",
                "files",
                "settings",
                "search",
                "research",
                "tools",
                "diagnostics",
                "archives",
                "providers",
                "voices",
                "voice",
                "personas",
                "groups",
                "media",
                "memory",
              ] as const
            )
              .filter(
                (value) =>
                  setupStyle === "power" ||
                  showAdvancedTools ||
                  [
                    "library",
                    "files",
                    "settings",
                    "providers",
                    "voices",
                    "voice",
                    "tools",
                  ].includes(value),
              )
              .map((value) =>
                layout.phone ? (
                  <Button
                    key={value}
                    mode="text"
                    contentStyle={{ minHeight: 44 }}
                    disabled={working}
                    onPress={() => {
                      props.onPage(panel === value ? null : value);
                      props.onClose();
                    }}
                  >
                    {chatPageLabels[value]}
                  </Button>
                ) : (
                  <Tappable
                    key={value}
                    accessibilityRole="button"
                    disabled={working}
                    onPress={() => props.onPage(panel === value ? null : value)}
                  >
                    <Text style={styles.link}>{chatPageLabels[value]}</Text>
                  </Tappable>
                ),
              )}
            {layout.phone ? (
              <Button
                contentStyle={{ minHeight: 44 }}
                onPress={() => {
                  props.onClose();
                  router.navigate("/models");
                }}
              >
                Models
              </Button>
            ) : (
              <LinkButton href="/models" label="Models">
                Models
              </LinkButton>
            )}
            {setupStyle === "beginner" ? (
              layout.phone ? (
                <Button
                  contentStyle={{ minHeight: 44 }}
                  onPress={() => props.onToggleAdvancedTools()}
                >
                  {showAdvancedTools ? "Fewer tools" : "More tools"}
                </Button>
              ) : (
                <Tappable
                  accessibilityRole="button"
                  onPress={() => props.onToggleAdvancedTools()}
                >
                  <Text style={styles.link}>
                    {showAdvancedTools ? "Fewer tools" : "More tools"}
                  </Text>
                </Tappable>
              )
            ) : null}
          </ScrollView>
          {layout.phone ? (
            <View style={{ gap: 8, paddingVertical: 8 }}>
              <Text variant="labelLarge">Appearance</Text>
              <SegmentedButtons
                value={workspace.themePreference}
                onValueChange={(value) => {
                  void workspace
                    .setThemePreference(value as "system" | "light" | "dark")
                    .catch((cause) =>
                      props.reportError(
                        describeError(cause, {
                          operation: "Save app theme",
                          recovery:
                            "Choose the theme again in Settings to retry.",
                        }),
                      ),
                    );
                }}
                buttons={[
                  { value: "system", label: "System" },
                  { value: "light", label: "Light" },
                  { value: "dark", label: "Dark" },
                ]}
              />
            </View>
          ) : null}
          {registration ? (
            <Text>
              {registration.kind === "local-gguf" ||
              registration.kind === "apple-fm"
                ? `On-device · ${registration.label}`
                : `${registration.label} - ${registration.modelId}`}
            </Text>
          ) : null}
          {persona ? (
            <Text variant="labelSmall">Persona: {persona.name}</Text>
          ) : null}
          {persona && personaOverrideLabel(persona.prompt) ? (
            <Text accessibilityLabel="Persona override" variant="labelSmall">
              {persona.prompt}
            </Text>
          ) : null}
          {contextProgress ? (
            <Text variant="labelSmall">{contextProgress}</Text>
          ) : null}
          {!panel && !registration ? (
            <View style={styles.modes}>
              <ModeButton
                label="Offline"
                disabled={working}
                selected={!registration && mode === "local"}
                onPress={() =>
                  void props.selectMode("local").catch((cause) =>
                    props.reportError(
                      describeError(cause, {
                        operation: "Open offline chat",
                        recovery:
                          "Choose an installed model in Models, then retry.",
                      }),
                    ),
                  )
                }
              />
              <ModeButton
                label="OpenAI"
                disabled={working}
                selected={!registration && mode === "openai"}
                onPress={() =>
                  void props.selectMode("openai").catch((cause) =>
                    props.reportError(
                      describeError(cause, {
                        operation: "Open OpenAI chat",
                        recovery:
                          "Check the key and model in Connections, then retry.",
                      }),
                    ),
                  )
                }
              />
            </View>
          ) : null}
          {panel || registration || sourceMessageId ? null : mode ===
            "local" ? (
            <Text variant="bodySmall">
              {selectedModel
                ? `On-device  -  ${models.find((model) => model.id === selectedModel)?.label ?? selectedModel.slice(0, 8)}`
                : "Offline model required"}
            </Text>
          ) : (
            <Text variant="bodySmall">
              {configured
                ? Platform.OS === "web"
                  ? "OpenAI Responses  -  key held in this tab"
                  : "OpenAI Responses  -  key stored securely"
                : "OpenAI endpoint needs setup"}
            </Text>
          )}
          {!panel &&
          !sourceMessageId &&
          !registration &&
          mode === "local" &&
          models.length > 1 ? (
            <View style={styles.modes}>
              {models.map((model) => (
                <ModeButton
                  key={model.id}
                  label={model.label}
                  disabled={working}
                  selected={model.id === selectedModel}
                  onPress={() => props.onSelectModel(model.id)}
                />
              ))}
            </View>
          ) : null}
          {!panel &&
          !sourceMessageId &&
          !registration &&
          mode === "local" &&
          !selectedModel ? (
            <View style={styles.recovery}>
              <LinkButton href="/models" label="Open Models">
                Open Models
              </LinkButton>
              <Text variant="bodySmall">
                Or choose a saved connection in Providers.
              </Text>
            </View>
          ) : null}
          {!panel &&
          !sourceMessageId &&
          !registration &&
          mode === "local" &&
          selectedModel ? (
            <Text selectable variant="labelSmall">
              Ready for offline chat.
            </Text>
          ) : null}
          {!sourceMessageId && !registration && mode === "openai" ? (
            <Tappable
              accessibilityRole="button"
              disabled={working}
              onPress={() => props.onToggleSetup()}
            >
              <Text style={styles.link}>
                {showSetup
                  ? "Back to chat"
                  : configured
                    ? "Edit OpenAI setup"
                    : "Set up OpenAI"}
              </Text>
            </Tappable>
          ) : null}
        </View>
      )}
    </ChatControlsShell>
  );
}
