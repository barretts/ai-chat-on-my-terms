import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "react-native-paper";
import {
  NativeButton,
  NativeDropdown,
  useWorkspaceLayout,
  VisibleSwitch as Switch,
} from "@locallab/ui-native-primitives";
import type { ReasoningMode } from "@locallab/chat/parameters";
import type { SecretStore } from "@locallab/security-secrets";
import { normalizeSearxngBaseUrl } from "@locallab/tools/searxng";
import { ErrorNotice } from "../diagnostics/error-notice";
import { describeError } from "../diagnostics/errors";
import type { SQLiteLmStudioIntegrationStore } from "./lmstudio-integrations";
import type { SQLiteMcpServerStore } from "./mcp-servers";
import type { SQLiteToolSettingsStore, ToolGlobalSettings } from "./settings";
import {
  TOOL_CALLING_TEXT,
  TOOL_CALLING_TITLE,
  addEphemeralServer,
  addIntegratedServer,
  importMcpJson,
  listEphemeralServers,
  listIntegratedServers,
  parseOptionalHeaders,
  readGlobalPreset,
  reasoningModeFromPreset,
  removeEphemeralServer,
  removeIntegratedServer,
  toolCallLimitChoice,
  toolCallingDocument,
  writeSharedReasoning,
  writeStructuredOutputFlag,
} from "./tool-calling";
import type { EphemeralHttpServer, IntegratedMcpServer } from "./tool-calling";
import { useAnnouncedState, notifyFailure } from "../feedback/notice";

/**
 * Tool calling. SearXNG, MCP servers, and the call limit live in the tool
 * settings database. Reasoning and structured output write the same parameter
 * preset the parameters screen uses.
 */
export function ToolSettingsPanel({
  store,
  conversationId: _conversationId,
  onClose,
  servers: _servers,
  secrets,
  lmStudio,
}: {
  store: SQLiteToolSettingsStore;
  conversationId: string;
  onClose?: () => void;
  servers?: SQLiteMcpServerStore;
  secrets?: SecretStore;
  lmStudio?: SQLiteLmStudioIntegrationStore;
}) {
  const { phone } = useWorkspaceLayout();
  const styles = phone ? phoneStyles : desktopStyles;
  const text = TOOL_CALLING_TEXT;
  const [settings, setSettings] = useState<ToolGlobalSettings | null>(null);
  const [integrated, setIntegrated] = useState<IntegratedMcpServer[]>([]);
  const [ephemeral, setEphemeral] = useState<EphemeralHttpServer[]>([]);
  const [reasoning, setReasoning] = useState<ReasoningMode>("off");
  const [structured, setStructured] = useState(false);
  const [error, setError] = useAnnouncedState("", "error");
  const [doc, setDoc] = useState<null | "examples" | "tools" | "searxng">(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [ephemeralOpen, setEphemeralOpen] = useState(false);
  const [askingLimit, setAskingLimit] = useState(false);
  const [limitDraft, setLimitDraft] = useState("");
  const [searxngDraft, setSearxngDraft] = useState("");
  const [manualName, setManualName] = useState("");
  const [manualUrl, setManualUrl] = useState("");
  const [importDraft, setImportDraft] = useState("");
  const [ephemeralName, setEphemeralName] = useState("");
  const [ephemeralUrl, setEphemeralUrl] = useState("");
  const [headerDraft, setHeaderDraft] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const nextSettings = await store.load();
        const db = store.database();
        const [preset, integratedRows, ephemeralRows] = await Promise.all([
          readGlobalPreset(db),
          listIntegratedServers(db),
          listEphemeralServers(db),
        ]);
        if (!active) return;
        setSettings(nextSettings);
        setSearxngDraft(nextSettings.searxngUrl);
        setLimitDraft(
          nextSettings.roundLimit === null
            ? ""
            : String(nextSettings.roundLimit),
        );
        setReasoning(reasoningModeFromPreset(preset));
        setStructured(preset.json_mode === true);
        setIntegrated(integratedRows);
        setEphemeral(ephemeralRows);
      } catch (cause) {
        if (active) {
          setError(
            describeError(cause, {
              operation: "Load tool settings",
              recovery:
                "Close this panel and open it again. Tool settings are stored on this device only.",
            }),
          );
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [store]);

  function saveSettings(next: ToolGlobalSettings) {
    const previous = settings;
    if (!previous) return;
    setSettings(next);
    setError("");
    void store.save(next).catch((cause: unknown) => {
      setError(
        describeError(cause, {
          operation: "Save tool settings",
          recovery:
            "Nothing was saved. Try again; settings stay on this device.",
        }),
      );
      setSettings(previous);
    });
  }

  function commitSearxng(enabled: boolean) {
    if (!settings) return;
    const raw = searxngDraft.trim();
    if (enabled && raw === "") {
      setError(text.searxngOff);
      return;
    }
    let url = "";
    if (raw !== "") {
      try {
        url = normalizeSearxngBaseUrl(raw);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : text.searxngOff);
        return;
      }
    }
    setSearxngDraft(url);
    saveSettings({ ...settings, searxngEnabled: enabled, searxngUrl: url });
  }

  function commitLimit(raw: string) {
    if (!settings) return;
    const choice = toolCallLimitChoice({ unlimited: false, raw });
    if ("ask" in choice) {
      setError(choice.ask);
      return;
    }
    setAskingLimit(false);
    setLimitDraft(String(choice.roundLimit));
    saveSettings({ ...settings, roundLimit: choice.roundLimit });
  }

  async function refreshServers() {
    const db = store.database();
    setIntegrated(await listIntegratedServers(db));
    setEphemeral(await listEphemeralServers(db));
  }

  async function addManual() {
    setError("");
    try {
      await addIntegratedServer(store.database(), {
        name: manualName,
        url: manualUrl,
      });
      setManualName("");
      setManualUrl("");
      setManualOpen(false);
      await refreshServers();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The server could not be added.",
      );
    }
  }

  async function importFile() {
    setError("");
    try {
      const added = await importMcpJson(store.database(), importDraft);
      if (lmStudio) {
        for (const row of added) {
          if (row.url !== "") continue;
          try {
            await lmStudio.add(row.name);
          } catch {
            // A command-only name that LM Studio cannot store still stays imported here.
          }
        }
      }
      setImportDraft("");
      setImportOpen(false);
      await refreshServers();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "mcp.json could not be imported.",
      );
    }
  }

  async function addEphemeral() {
    setError("");
    try {
      const headers = parseOptionalHeaders(headerDraft);
      const row = await addEphemeralServer(store.database(), {
        name: ephemeralName,
        url: ephemeralUrl,
        headers,
      });
      if (secrets) {
        const origin = new URL(row.url).origin;
        await Promise.all(
          Object.entries(headers).map(([name, value]) =>
            secrets
              .put(origin, name, value)
              .catch((cause: unknown) =>
                notifyFailure(`Saving the ${name} header`, cause),
              ),
          ),
        );
      }
      setEphemeralName("");
      setEphemeralUrl("");
      setHeaderDraft("");
      setEphemeralOpen(false);
      await refreshServers();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The server could not be added.",
      );
    }
  }

  async function removeIntegrated(id: string) {
    setError("");
    await removeIntegratedServer(store.database(), id);
    await refreshServers();
  }

  async function removeEphemeral(id: string) {
    setError("");
    await removeEphemeralServer(store.database(), id);
    await refreshServers();
  }

  async function changeReasoning(mode: ReasoningMode) {
    const previous = reasoning;
    setReasoning(mode);
    setError("");
    try {
      await writeSharedReasoning(store.database(), mode);
    } catch (cause) {
      setReasoning(previous);
      setError(
        cause instanceof Error
          ? cause.message
          : "Reasoning could not be saved.",
      );
    }
  }

  async function changeStructured(enabled: boolean) {
    const previous = structured;
    setStructured(enabled);
    setError("");
    try {
      await writeStructuredOutputFlag(store.database(), enabled);
    } catch (cause) {
      setStructured(previous);
      setError(
        cause instanceof Error
          ? cause.message
          : "Structured output could not be saved.",
      );
    }
  }

  const unlimitedOn = settings?.roundLimit === null && !askingLimit;
  const document = doc ? toolCallingDocument(doc) : null;

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={styles.content}
      testID="tool-settings-panel"
    >
      <Text style={styles.heading} accessibilityRole="header">
        {TOOL_CALLING_TITLE}
      </Text>
      {error ? <ErrorNotice message={error} /> : null}
      {document ? (
        <View style={styles.card} testID="tool-calling-doc">
          <Text style={styles.rowTitle}>{document.title}</Text>
          <Text style={styles.helper}>{document.body}</Text>
          <NativeButton
            accessibilityLabel="Back to tool calling"
            onPress={() => setDoc(null)}
          >
            Back to tool calling
          </NativeButton>
        </View>
      ) : !settings ? (
        <Text testID="tool-settings-loading">Loading tool settings…</Text>
      ) : (
        <>
          <View style={styles.card} testID="tool-calling-enable">
            <View style={styles.switchRow}>
              <Switch
                value={settings.globalEnabled}
                onValueChange={(value) =>
                  saveSettings({ ...settings, globalEnabled: value })
                }
                accessibilityLabel={text.enableTitle}
              />
              <Text style={styles.rowTitle}>{text.enableTitle}</Text>
            </View>
            <Text style={styles.helper}>{text.enableBody}</Text>
          </View>

          <View style={styles.card} testID="tool-calling-builtin">
            <Text style={styles.rowTitle}>{text.builtin}</Text>
            <View style={styles.switchRow} testID="tool-calling-web-search">
              <Switch
                value={settings.tools.web_search === true}
                onValueChange={(value) =>
                  saveSettings({
                    ...settings,
                    tools: { ...settings.tools, web_search: value },
                  })
                }
                accessibilityLabel={text.webSearch}
              />
              <View style={styles.stack}>
                <Text style={styles.rowTitle}>{text.webSearch}</Text>
                <Text style={styles.helper}>
                  {settings.tools.web_search === true
                    ? text.webSearchOn
                    : text.webSearchOff}
                </Text>
              </View>
            </View>
            <View style={styles.switchRow} testID="tool-calling-searxng">
              <Switch
                value={settings.searxngEnabled}
                onValueChange={(value) => commitSearxng(value)}
                accessibilityLabel={text.searxng}
              />
              <View style={styles.stack}>
                <Text style={styles.rowTitle}>{text.searxng}</Text>
                <Text style={styles.helper}>
                  {settings.searxngEnabled && settings.searxngUrl
                    ? text.searxngOn
                    : text.searxngOff}
                </Text>
              </View>
            </View>
            <TextInput
              mode="outlined"
              label="SearXNG URL"
              accessibilityLabel="SearXNG URL"
              value={searxngDraft}
              onChangeText={setSearxngDraft}
              onBlur={() => commitSearxng(settings.searxngEnabled)}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={styles.card} testID="tool-calling-integrated">
            <Text style={styles.rowTitle}>{text.integrated}</Text>
            {integrated.length === 0 ? (
              <Text style={styles.helper}>{text.integratedEmpty}</Text>
            ) : (
              integrated.map((row) => (
                <View key={row.id} style={styles.server}>
                  <Text style={styles.rowTitle}>{row.name}</Text>
                  {row.url ? (
                    <Text style={styles.helper}>{row.url}</Text>
                  ) : null}
                  <NativeButton
                    tone="danger"
                    mode="text"
                    accessibilityLabel={`Remove integrated MCP server ${row.name}`}
                    onPress={() => void removeIntegrated(row.id)}
                  >
                    Remove
                  </NativeButton>
                </View>
              ))
            )}
            <NativeButton
              mode="outlined"
              accessibilityLabel="Add integrated MCP manually"
              onPress={() => setManualOpen((open) => !open)}
            >
              {text.addManual}
            </NativeButton>
            {manualOpen ? (
              <View style={styles.stack}>
                <TextInput
                  mode="outlined"
                  label="Server name"
                  accessibilityLabel="Integrated MCP server name"
                  value={manualName}
                  onChangeText={setManualName}
                />
                <TextInput
                  mode="outlined"
                  label="Server URL"
                  accessibilityLabel="Integrated MCP server URL"
                  value={manualUrl}
                  onChangeText={setManualUrl}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <NativeButton
                  accessibilityLabel="Save integrated MCP server"
                  onPress={() => void addManual()}
                >
                  Add server
                </NativeButton>
              </View>
            ) : null}
            <NativeButton
              mode="outlined"
              accessibilityLabel="Import mcp.json"
              onPress={() => setImportOpen((open) => !open)}
            >
              {text.importJson}
            </NativeButton>
            {importOpen ? (
              <View style={styles.stack}>
                <TextInput
                  mode="outlined"
                  label="mcp.json"
                  accessibilityLabel="mcp.json contents"
                  value={importDraft}
                  onChangeText={setImportDraft}
                  multiline
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <NativeButton
                  accessibilityLabel="Add servers from mcp.json"
                  onPress={() => void importFile()}
                >
                  Add imported servers
                </NativeButton>
              </View>
            ) : null}
          </View>

          <View style={styles.card} testID="tool-calling-ephemeral">
            <Text style={styles.rowTitle}>{text.ephemeral}</Text>
            {ephemeral.length === 0 ? (
              <Text style={styles.helper}>{text.ephemeralEmpty}</Text>
            ) : (
              ephemeral.map((row) => (
                <View key={row.id} style={styles.server}>
                  <Text style={styles.rowTitle}>{row.name}</Text>
                  <Text style={styles.helper}>{row.url}</Text>
                  <NativeButton
                    tone="danger"
                    mode="text"
                    accessibilityLabel={`Remove ephemeral MCP server ${row.name}`}
                    onPress={() => void removeEphemeral(row.id)}
                  >
                    Remove
                  </NativeButton>
                </View>
              ))
            )}
            <NativeButton
              mode="outlined"
              accessibilityLabel="Add HTTP MCP server"
              onPress={() => setEphemeralOpen((open) => !open)}
            >
              {text.addHttp}
            </NativeButton>
            {ephemeralOpen ? (
              <View style={styles.stack}>
                <TextInput
                  mode="outlined"
                  label="Server name"
                  accessibilityLabel="Ephemeral MCP server name"
                  value={ephemeralName}
                  onChangeText={setEphemeralName}
                />
                <TextInput
                  mode="outlined"
                  label="Server URL"
                  accessibilityLabel="Ephemeral MCP server URL"
                  value={ephemeralUrl}
                  onChangeText={setEphemeralUrl}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <TextInput
                  mode="outlined"
                  label="Headers (optional)"
                  accessibilityLabel="Optional MCP headers"
                  value={headerDraft}
                  onChangeText={setHeaderDraft}
                  multiline
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <NativeButton
                  accessibilityLabel="Save ephemeral HTTP MCP server"
                  onPress={() => void addEphemeral()}
                >
                  Add server
                </NativeButton>
              </View>
            ) : null}
            <NativeButton
              mode="text"
              accessibilityLabel={text.browse}
              onPress={() => setDoc("examples")}
            >
              {text.browse}
            </NativeButton>
          </View>

          <View style={styles.card} testID="tool-calling-limit">
            <View style={styles.switchRow}>
              <Switch
                value={unlimitedOn}
                onValueChange={(value) => {
                  if (!settings) return;
                  if (value) {
                    setAskingLimit(false);
                    saveSettings({ ...settings, roundLimit: null });
                    return;
                  }
                  setAskingLimit(true);
                  if (settings.roundLimit !== null) {
                    setLimitDraft(String(settings.roundLimit));
                  }
                }}
                accessibilityLabel={text.unlimited}
              />
              <View style={styles.stack}>
                <Text style={styles.rowTitle}>{text.unlimited}</Text>
                <Text style={styles.helper}>{text.unlimitedBody}</Text>
              </View>
            </View>
            {!unlimitedOn ? (
              <TextInput
                mode="outlined"
                label={text.askLimit}
                accessibilityLabel={text.askLimit}
                value={limitDraft}
                onChangeText={setLimitDraft}
                onBlur={() => commitLimit(limitDraft)}
                onSubmitEditing={() => commitLimit(limitDraft)}
                keyboardType="number-pad"
              />
            ) : null}
            <Text style={styles.rowTitle} accessibilityRole="header">
              {text.stop}
            </Text>
            <Text style={styles.helper}>{text.stopBody}</Text>
          </View>

          <View style={styles.card} testID="tool-calling-structured">
            <View style={styles.switchRow}>
              <Switch
                value={structured}
                onValueChange={(value) => void changeStructured(value)}
                accessibilityLabel={text.structured}
              />
              <View style={styles.stack}>
                <Text style={styles.rowTitle}>{text.structured}</Text>
                <Text style={styles.helper}>{text.structuredBody}</Text>
              </View>
            </View>
          </View>

          <View style={styles.card} testID="tool-calling-reasoning">
            <Text style={styles.rowTitle}>{text.reasoning}</Text>
            <NativeDropdown
              label={text.reasoning}
              value={reasoning}
              options={[
                { value: "off", label: "Off" },
                { value: "low", label: "Low" },
                { value: "medium", label: "Medium" },
                { value: "high", label: "High" },
                { value: "on", label: "On" },
              ]}
              onChange={(value) => {
                if (
                  value === "off" ||
                  value === "low" ||
                  value === "medium" ||
                  value === "high" ||
                  value === "on"
                ) {
                  void changeReasoning(value);
                }
              }}
            />
            {reasoning === "off" ? (
              <Text style={styles.helper}>{text.reasoningOff}</Text>
            ) : null}
          </View>

          <NativeButton
            mode="text"
            accessibilityLabel={text.toolGuide}
            onPress={() => setDoc("tools")}
          >
            {text.toolGuide}
          </NativeButton>
          <NativeButton
            mode="text"
            accessibilityLabel={text.searxngGuide}
            onPress={() => setDoc("searxng")}
          >
            {text.searxngGuide}
          </NativeButton>
          {onClose ? (
            <NativeButton
              accessibilityLabel="Back to chat from tool settings"
              onPress={onClose}
            >
              Back to chat
            </NativeButton>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const phoneStyles = StyleSheet.create({
  content: { padding: 20, gap: 20, paddingBottom: 32 },
  heading: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  card: { padding: 20, gap: 16 },
  stack: { gap: 8, flex: 1 },
  server: { gap: 4 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowTitle: { fontSize: 16, fontWeight: "600" },
  helper: { fontSize: 14, lineHeight: 20 },
});

const desktopStyles = StyleSheet.create({
  content: { padding: 16, gap: 14 },
  heading: { fontSize: 20, fontWeight: "700" },
  card: { padding: 14, gap: 10 },
  stack: { gap: 8, flex: 1 },
  server: { gap: 4 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowTitle: { fontWeight: "600" },
  helper: {},
});
