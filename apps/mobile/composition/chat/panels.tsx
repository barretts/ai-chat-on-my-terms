import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { Searchbar, Text, useTheme } from "react-native-paper";
import {
  VisibleButton as Button,
  Tappable,
  VisibleSegmentedButtons as SegmentedButtons,
} from "@locallab/ui/primitives";
import type { CapabilityMap } from "@locallab/contracts/ports";
import { ErrorNotice } from "../../features/diagnostics/error-notice";
import { describeError } from "../../features/diagnostics/errors";
import type { ContextPolicy } from "@locallab/chat/context";
import type { SQLiteDatabasePort } from "@locallab/storage/sqlite-core";
import { SQLiteConversationLibrary } from "@locallab/chat/conversation-library";
import { LibraryScreen } from "../../features/library/screen";
import type { LibraryFeatureProps } from "../../features/library";
import { ChatSettingsScreen } from "../../features/chat-settings/screen";
import {
  SQLitePersonaLibrary,
  type PersonaRecord,
} from "@locallab/personas/library";
import {
  activePromptId,
  profileWithPromptLibrary,
} from "../../features/personas/prompts";
import type { PersonaAvatarPort } from "../../features/personas";
import { isOutputLimitFinish } from "@locallab/contracts/run-events";
import {
  describeChatModelHistory,
  describeRecordedSampling,
  formatContextSummary,
  formatNativeContextReduction,
  formatNativePromptBudget,
  OUTPUT_LIMIT_NOTICE,
  type ChatSettingsStore,
} from "../../features/chat-settings";
import { SQLiteChatSettingsStore } from "./settings-store";
import {
  resolveSearchSource,
  searchLocalChat,
  searchResultSnippet,
  searchSemanticChat,
} from "./panels/search";
import type {
  ChatSearchResult,
  ChatSearchSource,
  ChatSemanticQueryPort,
} from "./panels/search";

import {
  DEFAULT_WEB_RESEARCH_MODE,
  describeWebResearchMode,
  type WebResearchSettingsStore,
} from "./web-research-settings";
import { useAnnouncedState } from "../../features/feedback/notice";

export type ChatPanel = "library" | "settings" | "search";
export type { ChatSearchSource, ChatSemanticQueryPort } from "./panels/search";

export interface ChatPanelsProps {
  panel: ChatPanel;
  /** Already initialized shared database. The caller owns and closes it. */
  db: SQLiteDatabasePort;
  conversationId: string;
  modelId?: string;
  modelLabel?: string;
  modelSource?: "This chat" | "Persona";
  modelConnectionId?: string;
  onOpenConnections?: () => void;
  onOpenWebSearch?: () => void;
  webSettings?: Pick<
    WebResearchSettingsStore,
    "read" | "readConversationOverride"
  >;
  /** Catalog id of the bound on-device model, for publisher sampling defaults. */
  catalogModelId?: string;
  personaId?: string;
  personaEnabled?: boolean;
  capabilities: CapabilityMap;
  serverContextWindow?: number;
  serverMaxOutputTokens?: number;
  serverContextStatus?: "checking" | "available" | "unavailable";
  createId: () => string;
  library?: LibraryFeatureProps["library"];
  settingsStore?: ChatSettingsStore;
  onOpenConversation: (
    conversationId: string,
    source?: ChatSearchSource,
  ) => Promise<void> | void;
  onClose?: () => void;
  hideBackButton?: boolean;
  onSelectCover?: LibraryFeatureProps["onSelectCover"];
  onContextReload?: () => Promise<void> | void;
  onCompact?: (policy: ContextPolicy) => Promise<void> | void;
  onRetry?: () => Promise<void> | void;
  retryUnavailableReason?: string;
  summaryUnavailableReason?: string;
  compactActionLabel?: string;
  onPendingSettingsWrites?: (completion: Promise<void>) => void;
  contextProgress?: string;
  contextPolicy?: ContextPolicy;
  /** Notify the host after a durable save so it can apply new settings. */
  onSettingsChanged?: (kind: "parameters" | "appearance") => void;
  onContextPolicyChange?: (
    policy: "stop" | "roll" | "cut-middle",
  ) => Promise<void> | void;
  /** Managed photo port for the conversation avatar (GR-13). */
  avatarPort?: PersonaAvatarPort;
  semanticSearch?: ChatSemanticQueryPort;
  /** Change this after transcript edits to discard stale displayed search hits. */
  refreshKey?: string | number;
}

interface SavedPersonaChoice {
  id: string;
  name: string;
  prompt: string;
  description: string;
  accentColor: string;
}

/** The personas a chat can pick from, with what the picker needs to name them. */
function savedPersonaChoices(
  records: readonly PersonaRecord[],
): SavedPersonaChoice[] {
  return records
    .filter((record) => !record.isDefault)
    .map((record) => ({
      id: record.id,
      name: record.name,
      prompt: record.prompt,
      description: record.description,
      accentColor: record.appearance.accentColor,
    }));
}

/** Library, settings and search use the same connection as the chat engine. */
export function ChatPanels(props: ChatPanelsProps) {
  const theme = useTheme();
  const [error, setError] = useAnnouncedState("", "error");
  const [webResearchStatus, setWebResearchStatus] = useState<string>();
  const [savedPersonas, setSavedPersonas] = useState<SavedPersonaChoice[]>([]);
  const [libraryActiveId, setLibraryActiveId] = useState<string | null>(null);
  useEffect(() => {
    if (props.panel !== "settings") return;
    let live = true;
    const library = new SQLitePersonaLibrary(props.db, {
      createId: props.createId,
    });
    void library
      .list()
      .then((records) => {
        if (!live) return;
        setLibraryActiveId(activePromptId(records));
        setSavedPersonas(savedPersonaChoices(records));
      })
      .catch(() => {
        if (!live) return;
        setSavedPersonas([]);
        setLibraryActiveId(null);
      });
    return () => {
      live = false;
    };
  }, [props.panel, props.db, props.createId]);
  useEffect(() => {
    const settings = props.webSettings;
    if (props.panel !== "settings" || !settings) return;
    let active = true;
    setWebResearchStatus(undefined);
    void Promise.all([
      settings.read(),
      settings.readConversationOverride(props.conversationId),
    ])
      .then(([saved, override]) => {
        if (active)
          setWebResearchStatus(
            describeWebResearchMode(
              saved.mode ?? DEFAULT_WEB_RESEARCH_MODE,
              override,
            ),
          );
      })
      .catch(() => {
        if (active)
          setWebResearchStatus("Web research settings could not be read.");
      });
    return () => {
      active = false;
    };
  }, [props.conversationId, props.panel, props.webSettings]);
  const [modelHistory, setModelHistory] = useState<{
    conversationId: string;
    lastModelId?: string;
    lastProviderId?: string;
    usedOtherModel?: boolean;
    context?: string;
    sampling?: string;
  }>();
  useEffect(() => {
    if (props.panel !== "settings") return;
    let active = true;
    const conversationId = props.conversationId;
    void props.db
      .getFirstAsync<{
        model_id: string;
        provider_id: string;
        used_other: number;
        context_summary: string | null;
        finish_reason: string | null;
        context_allocation: string | null;
        native_budget: string | null;
        sampling: string | null;
      }>(
        `SELECT m.name AS model_id, m.provider_id,
            CASE WHEN json_type(r.parameters_json, '$.contextSummary') = 'object'
              THEN json_extract(r.parameters_json, '$.contextSummary')
            END AS context_summary,
            CASE WHEN json_type(r.parameters_json, '$.parameters') = 'object'
              THEN json_object(
                'temperature', json_extract(r.parameters_json, '$.parameters.temperature'),
                'top_p', json_extract(r.parameters_json, '$.parameters.top_p'),
                'top_k', json_extract(r.parameters_json, '$.parameters.top_k'),
                'min_p', json_extract(r.parameters_json, '$.parameters.min_p'),
                'penalty_repeat', json_extract(r.parameters_json, '$.parameters.penalty_repeat'),
                'repeat_penalty', json_extract(r.parameters_json, '$.parameters.repeat_penalty'),
                'reasoning_effort', json_extract(r.parameters_json, '$.parameters.reasoning_effort')
              )
            END AS sampling,
            json_extract(r.parameters_json, '$.events[#-1].finishReason') AS finish_reason,
            (
              SELECT json_extract(native_event.value, '$.contextAllocation')
              FROM json_each(r.parameters_json, '$.events') native_event
              WHERE json_extract(native_event.value, '$.type') = 'LoadProgress'
                AND json_type(native_event.value, '$.contextAllocation') = 'object'
                AND json_extract(native_event.value, '$.contextAllocation.allocated')
                  < json_extract(native_event.value, '$.contextAllocation.requested')
              ORDER BY native_event.key DESC LIMIT 1
            ) AS context_allocation,
            (
              SELECT json_extract(native_event.value, '$.nativeBudget')
              FROM json_each(r.parameters_json, '$.events') native_event
              WHERE json_extract(native_event.value, '$.type') = 'PromptProgress'
                AND json_type(native_event.value, '$.nativeBudget') = 'object'
              ORDER BY native_event.key DESC LIMIT 1
            ) AS native_budget,
            EXISTS (
              SELECT 1 FROM runs earlier
              WHERE earlier.conversation_id = r.conversation_id
                AND earlier.model_id <> r.model_id
            ) AS used_other
          FROM runs r JOIN models m ON m.id = r.model_id
          WHERE r.conversation_id = ?
          ORDER BY r.created_at DESC, r.id DESC LIMIT 1`,
        conversationId,
      )
      .then((row) => {
        if (!active) return;
        const summary = row?.context_summary
          ? formatContextSummary(JSON.parse(row.context_summary))
          : undefined;
        const reduction = row?.context_allocation
          ? formatNativeContextReduction(JSON.parse(row.context_allocation))
          : undefined;
        const context = [
          summary,
          reduction,
          row?.native_budget
            ? formatNativePromptBudget(JSON.parse(row.native_budget))
            : undefined,
          isOutputLimitFinish(row?.finish_reason ?? undefined)
            ? OUTPUT_LIMIT_NOTICE
            : undefined,
        ]
          .filter(Boolean)
          .join(" ");
        const sampling = row?.sampling
          ? describeRecordedSampling(JSON.parse(row.sampling))
          : undefined;
        setModelHistory({
          conversationId,
          ...(context ? { context } : {}),
          ...(sampling ? { sampling } : {}),
          ...(row
            ? {
                lastModelId: row.model_id,
                lastProviderId: row.provider_id,
                usedOtherModel: row.used_other !== 0,
              }
            : {}),
        });
      })
      .catch(() => {
        if (active) setModelHistory(undefined);
      });
    return () => {
      active = false;
    };
  }, [props.db, props.panel, props.conversationId, props.refreshKey]);
  const history =
    modelHistory?.conversationId === props.conversationId
      ? modelHistory
      : undefined;
  const contextProgress = props.contextProgress || history?.context;
  const modelHistoryStatus = history
    ? describeChatModelHistory({
        ...history,
        currentModelId: props.modelId,
        currentConnectionId: props.modelConnectionId,
      })
    : undefined;
  const library = useMemo(
    () => props.library ?? new SQLiteConversationLibrary(props.db),
    [props.library, props.db],
  );
  const settingsStore = useMemo<ChatSettingsStore>(() => {
    const store =
      props.settingsStore ??
      new SQLiteChatSettingsStore(props.db, props.conversationId);
    return {
      loadPresets: (identity) => store.loadPresets(identity),
      loadAppearance: (conversationId) => store.loadAppearance(conversationId),
      async savePreset(scope, values, identity) {
        await store.savePreset(scope, values, identity);
        props.onSettingsChanged?.("parameters");
      },
      async saveAppearance(conversationId, appearance) {
        await store.saveAppearance(conversationId, appearance);
        props.onSettingsChanged?.("appearance");
      },
    };
  }, [
    props.settingsStore,
    props.db,
    props.conversationId,
    props.onSettingsChanged,
  ]);
  const settingsCapabilities = useMemo<CapabilityMap>(
    () => ({
      ...props.capabilities,
      // Binding selection belongs to the host's actual provider/model registry.
      "chat.provider": "no",
      "chat.model": "no",
    }),
    [props.capabilities],
  );
  useEffect(() => setError(""), [props.panel, props.conversationId]);

  const openConversation = async (
    conversationId: string,
    source?: ChatSearchSource,
  ) => {
    setError("");
    try {
      await props.onOpenConversation(conversationId, source);
    } catch (cause) {
      setError(
        describeError(cause, {
          operation: "Open saved conversation",
          recovery:
            "Choose the chat again. Check available storage space if this keeps failing.",
        }),
      );
    }
  };

  return (
    <View style={[styles.host, { backgroundColor: theme.colors.background }]}>
      {props.onClose && !props.hideBackButton ? (
        <View style={styles.topBar}>
          <Tappable
            accessibilityRole="button"
            accessibilityLabel="Back to conversation"
            onPress={props.onClose}
            style={styles.button}
          >
            <Text>Back to chat</Text>
          </Tappable>
        </View>
      ) : null}
      {error ? <ErrorNotice message={error} /> : null}
      {props.panel === "library" ? (
        <LibraryScreen
          key={String(props.refreshKey ?? "library")}
          library={library}
          createId={props.createId}
          onOpenConversation={openConversation}
          {...(props.onSelectCover
            ? { onSelectCover: props.onSelectCover }
            : {})}
        />
      ) : props.panel === "settings" ? (
        <ChatSettingsScreen
          key={`${props.conversationId}:${props.modelId ?? ""}:${props.personaId ?? ""}`}
          conversationId={props.conversationId}
          store={settingsStore}
          capabilities={settingsCapabilities}
          {...(props.serverContextWindow
            ? { serverContextWindow: props.serverContextWindow }
            : {})}
          {...(props.serverMaxOutputTokens
            ? { serverMaxOutputTokens: props.serverMaxOutputTokens }
            : {})}
          {...(props.serverContextStatus
            ? { serverContextStatus: props.serverContextStatus }
            : {})}
          personaEnabled={!!props.personaId && (props.personaEnabled ?? true)}
          {...(props.modelId ? { modelId: props.modelId } : {})}
          {...(props.modelLabel ? { modelLabel: props.modelLabel } : {})}
          {...(props.modelSource ? { modelSource: props.modelSource } : {})}
          {...(modelHistoryStatus ? { modelHistoryStatus } : {})}
          {...(history?.sampling ? { recordedSampling: history.sampling } : {})}
          {...(props.onOpenConnections
            ? { onOpenConnections: props.onOpenConnections }
            : {})}
          {...(props.onOpenWebSearch
            ? { onOpenWebSearch: props.onOpenWebSearch }
            : {})}
          {...(webResearchStatus ? { webResearchStatus } : {})}
          {...(props.catalogModelId
            ? { catalogModelId: props.catalogModelId }
            : {})}
          {...(props.personaId ? { personaId: props.personaId } : {})}
          {...(props.onContextReload
            ? { onContextReload: props.onContextReload }
            : {})}
          {...(props.onCompact ? { onCompact: props.onCompact } : {})}
          {...(props.onRetry ? { onRetry: props.onRetry } : {})}
          {...(props.retryUnavailableReason
            ? { retryUnavailableReason: props.retryUnavailableReason }
            : {})}
          {...(props.summaryUnavailableReason
            ? { summaryUnavailableReason: props.summaryUnavailableReason }
            : {})}
          {...(props.compactActionLabel
            ? { compactActionLabel: props.compactActionLabel }
            : {})}
          {...(props.onPendingSettingsWrites
            ? { onPendingWrites: props.onPendingSettingsWrites }
            : {})}
          {...(contextProgress ? { contextProgress } : {})}
          {...(props.contextPolicy
            ? { contextPolicy: props.contextPolicy }
            : {})}
          {...(props.avatarPort
            ? {
                avatarPort: props.avatarPort,
                avatarOwnerId: `chat-avatar:${props.conversationId}`,
              }
            : {})}
          savedPersonas={savedPersonas}
          libraryActiveId={libraryActiveId}
          onSelectChatPersona={async (personaId) => {
            const library = new SQLitePersonaLibrary(props.db, {
              createId: props.createId,
            });
            await library.select(props.conversationId, personaId);
          }}
          onSavePersonaToLibrary={async (text) => {
            const library = new SQLitePersonaLibrary(props.db, {
              createId: props.createId,
            });
            await library.create({
              name: text.trim().slice(0, 40) || "Custom",
              prompt: text,
              profile: profileWithPromptLibrary(undefined, { active: false }),
            });
            const records = await library.list();
            setLibraryActiveId(activePromptId(records));
            setSavedPersonas(savedPersonaChoices(records));
          }}
          {...(props.onContextPolicyChange
            ? { onContextPolicyChange: props.onContextPolicyChange }
            : {})}
        />
      ) : (
        <ChatSearchPanel
          db={props.db}
          conversationId={props.conversationId}
          onOpenConversation={openConversation}
          {...(props.semanticSearch
            ? { semanticSearch: props.semanticSearch }
            : {})}
          {...(props.refreshKey !== undefined
            ? { refreshKey: props.refreshKey }
            : {})}
        />
      )}
    </View>
  );
}

export interface ChatSearchPanelProps {
  db: SQLiteDatabasePort;
  conversationId: string;
  onOpenConversation: (
    conversationId: string,
    source?: ChatSearchSource,
  ) => Promise<void> | void;
  semanticSearch?: ChatSemanticQueryPort;
  refreshKey?: string | number;
}

export function ChatSearchPanel(props: ChatSearchPanelProps) {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"local" | "semantic">("local");
  const [currentChatOnly, setCurrentChatOnly] = useState(false);
  const [results, setResults] = useState<ChatSearchResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useAnnouncedState("", "error");
  const [retryKey, setRetryKey] = useState(0);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let canceled = false;
    setResults([]);
    setError("");
    if (!query.trim()) {
      setBusy(false);
      return () => controller.abort();
    }
    setBusy(true);
    const timer = setTimeout(() => {
      const options = {
        ...(currentChatOnly ? { conversationId: props.conversationId } : {}),
        signal: controller.signal,
      };
      const run =
        mode === "semantic"
          ? props.semanticSearch
            ? searchSemanticChat(props.db, props.semanticSearch, query, options)
            : Promise.reject(new Error("Semantic search unavailable"))
          : searchLocalChat(props.db, query, options);
      void run
        .then((found) => {
          if (!canceled) setResults(found);
        })
        .catch((cause) => {
          if (!canceled)
            setError(
              describeError(cause, {
                operation: "Search saved chats",
                recovery:
                  "Tap Retry search. For semantic search, check that the embedding model is installed.",
              }),
            );
        })
        .finally(() => {
          if (!canceled) setBusy(false);
        });
    }, 250);
    return () => {
      canceled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [
    props.db,
    props.conversationId,
    props.semanticSearch,
    props.refreshKey,
    query,
    mode,
    currentChatOnly,
    retryKey,
  ]);

  useEffect(() => {
    if (!props.semanticSearch && mode === "semantic") setMode("local");
  }, [props.semanticSearch, mode]);

  const openResult = async (result: ChatSearchResult) => {
    setOpening(true);
    setError("");
    try {
      if (result.source) {
        const current = await resolveSearchSource(
          props.db,
          result.source,
          result.text,
        );
        if (!current) {
          if (live.current) {
            setError(
              "This result changed. Search again to find its current text.",
            );
            setResults((previous) =>
              previous.filter((item) => item !== result),
            );
          }
          return;
        }
      } else {
        const exists = await props.db.getFirstAsync<{ id: string }>(
          "SELECT id FROM conversations WHERE id=?",
          result.conversationId,
        );
        if (!exists) {
          if (live.current)
            setError("This conversation is no longer available.");
          return;
        }
      }
      await props.onOpenConversation(result.conversationId, result.source);
    } catch (cause) {
      if (live.current)
        setError(
          describeError(cause, {
            operation: "Open search result",
            recovery: "Retry opening the result, or find the chat in Library.",
          }),
        );
    } finally {
      if (live.current) setOpening(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.search}
      keyboardShouldPersistTaps="handled"
    >
      <Text accessibilityRole="header" variant="headlineSmall">
        Search conversations
      </Text>
      <Searchbar
        role="searchbox"
        accessibilityLabel="Search saved conversations"
        placeholder="Find titles and message text"
        value={query}
        maxLength={500}
        onChangeText={setQuery}
      />
      {props.semanticSearch ? (
        <View style={styles.row}>
          <SearchChoice
            label="Text"
            selected={mode === "local"}
            onPress={() => setMode("local")}
          />
          <SearchChoice
            label="Semantic"
            selected={mode === "semantic"}
            onPress={() => {
              setCurrentChatOnly(false);
              setMode("semantic");
            }}
          />
        </View>
      ) : null}
      <SegmentedButtons
        value={currentChatOnly ? "current" : "all"}
        onValueChange={(value) => setCurrentChatOnly(value === "current")}
        buttons={[
          { value: "all", label: "All chats", style: { minHeight: 44 } },
          {
            value: "current",
            label: "This chat",
            disabled: mode === "semantic",
            style: { minHeight: 44 },
          },
        ]}
      />
      {mode === "semantic" ? (
        <Text variant="bodySmall">Semantic search covers all saved chats.</Text>
      ) : null}
      {busy ? (
        <View style={styles.row}>
          <ActivityIndicator />
          <Text accessibilityLiveRegion="polite">Searching saved text…</Text>
        </View>
      ) : null}
      {error ? (
        <View style={{ gap: 12 }}>
          <ErrorNotice message={error} />
          <Tappable
            accessibilityRole="button"
            onPress={() => setRetryKey((key) => key + 1)}
            style={styles.button}
          >
            <Text>Retry search</Text>
          </Tappable>
        </View>
      ) : null}
      {!busy && !error ? (
        <Text accessibilityLiveRegion="polite" variant="bodySmall">
          {!query.trim()
            ? "Enter a word or phrase to search your saved conversations."
            : results.length
              ? `${results.length} results${results.length === 30 ? " · first 30 shown" : ""}`
              : "No saved titles or messages match this search."}
        </Text>
      ) : null}
      {results.map((result, index) => (
        <Tappable
          key={`${result.conversationId}:${result.source?.messageId ?? "title"}:${result.source?.variantId ?? ""}:${index}`}
          accessibilityRole="button"
          accessibilityLabel={`Open ${result.title}${result.role === "title" ? "" : `, ${result.role} message`}`}
          disabled={opening}
          onPress={() => void openResult(result)}
          style={[styles.result, opening && styles.disabled]}
        >
          <Text variant="titleMedium">{result.title}</Text>
          <Text variant="labelSmall">
            {result.role === "title"
              ? "Title match"
              : `${result.role === "user" ? "You" : "Assistant"} · message ${(result.sequence ?? 0) + 1}`}
            {result.mode !== "local"
              ? ` · ${result.mode === "fts" ? "Indexed text" : "Semantic"}`
              : ""}
          </Text>
          <Text numberOfLines={4}>
            {searchResultSnippet(result.text, query)}
          </Text>
        </Tappable>
      ))}
    </ScrollView>
  );
}

function SearchChoice(props: {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      mode={props.selected ? "contained-tonal" : "outlined"}
      accessibilityState={{
        selected: props.selected,
        disabled: props.disabled ?? false,
      }}
      disabled={props.disabled ?? false}
      onPress={props.onPress}
      contentStyle={{ minHeight: 44 }}
    >
      {props.label}
    </Button>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1 },
  topBar: { paddingHorizontal: 16, paddingTop: 8, alignItems: "flex-start" },
  search: { padding: 16, gap: 12, paddingBottom: 32 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  button: {
    borderWidth: 1,
    borderColor: "#aaa79f",
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  selected: { backgroundColor: "#20201e", borderColor: "#20201e" },
  selectedText: { color: "white", fontWeight: "600" },
  disabled: { opacity: 0.45 },
  result: {
    borderWidth: 1,
    borderColor: "#e3e2dc",
    borderRadius: 12,
    backgroundColor: "white",
    padding: 14,
    gap: 7,
  },
  error: {
    color: "#8b302b",
    paddingHorizontal: 16,
    paddingVertical: 6,
    flexShrink: 1,
  },
});
