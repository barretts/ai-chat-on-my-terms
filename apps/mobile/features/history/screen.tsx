import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  Image,
  Keyboard,
  ScrollView,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
} from "react-native";
import {
  Dialog,
  Icon,
  Portal,
  Searchbar,
  Text,
  TextInput,
  useTheme,
  type MD3Theme,
} from "react-native-paper";
import {
  VisibleIconButton as IconButton,
  NativeButton,
  useWorkspaceLayout,
  Tappable,
  VisibleSegmentedButtons as SegmentedButtons,
  containerEdgeColor,
} from "@locallab/ui-native-primitives";
import { describeError } from "../diagnostics/errors";
import { ErrorNotice } from "../diagnostics/error-notice";
import {
  EMPTY_GROUPS,
  SEARCH_PLACEHOLDER,
  archiveStaysOutsideSelect,
  coldOpenHome,
  deleteConfirmationText,
  enterHomeMode,
  filterHomeQuery,
  formatHistoryDayMonthYear,
  groupRowMark,
  groupRowOpenPlan,
  historyDisplayTitle,
  historyRowDate,
  historyRowLabel,
  historyRowReducer,
  homeFab,
  homeOverflowItems,
  IDLE_ROW,
  personaStripTarget,
  planSelectionMove,
  rowMenuActions,
  rowsForPile,
  selectionCountLabel,
  selectionDeletePrompt,
  selectAllIds,
  toggleSelection,
  type HistoryConversation,
  type HistoryFeatureProps,
  type HistoryView,
  type HomeFolder,
  type HomeHeaderMode,
  type HomePersona,
  type HomePile,
} from "./index";
import { useAnnouncedState, notifyUnwired } from "../feedback/notice";

type Notice = { text: string; undo?: { id: string; title: string } } | null;

export function HistoryScreen(
  props: HistoryFeatureProps & { hideBackButton?: boolean },
) {
  const theme = useTheme();
  const { phone } = useWorkspaceLayout();
  const scroll = useRef<ScrollView>(null);
  const styles = useMemo(() => createStyles(theme, phone), [theme, phone]);
  const now = props.now ?? (() => new Date());
  const opened = coldOpenHome();
  const [pile, setPile] = useState<HomePile>(opened.pile);
  const [mode, setMode] = useState<HomeHeaderMode>(opened.mode);
  const [chatFilter, setChatFilter] = useState<HistoryView>("recent");
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<HistoryConversation[]>([]);
  const [archivedCount, setArchivedCount] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useAnnouncedState("", "error");
  const [busy, setBusy] = useState(false);
  const [avatarUris, setAvatarUris] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [row, dispatch] = useReducer(historyRowReducer, IDLE_ROW);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [personaStrip, setPersonaStrip] = useState(false);
  const [personas, setPersonas] = useState<readonly HomePersona[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [folders, setFolders] = useState<readonly HomeFolder[]>([]);
  const [moving, setMoving] = useState(false);
  const [renaming, setRenaming] = useState<HistoryConversation | null>(null);
  const [renameText, setRenameText] = useState("");
  const requestVersion = useRef(0);
  useEffect(() => {
    if (!props.resolveAvatarUri) return;
    const wanted = [
      ...new Set(
        rows
          .map(
            (conversation) =>
              conversation.avatarAttachmentId ??
              conversation.personaPhotoAttachmentId,
          )
          .filter((id): id is string => id !== null),
      ),
    ];
    if (!wanted.length) return;
    const resolve = props.resolveAvatarUri;
    let active = true;
    void Promise.all(
      wanted.map(
        async (id) => [id, await resolve(id).catch(() => undefined)] as const,
      ),
    ).then((entries) => {
      if (!active) return;
      setAvatarUris((current) => {
        const next = { ...current };
        for (const [id, uri] of entries) if (uri) next[id] = uri;
        return next;
      });
    });
    return () => {
      active = false;
    };
  }, [rows, props.resolveAvatarUri]);
  const mutationActive = useRef(false);
  useEffect(() => {
    if (phone && error) scroll.current?.scrollTo({ y: 0, animated: true });
  }, [phone, error]);
  useEffect(() => {
    if (mode === "select") Keyboard.dismiss();
  }, [mode]);

  const reload = useCallback(async () => {
    const version = ++requestVersion.current;
    const archived = pile === "chats" && chatFilter === "archived";
    try {
      const [next, count] = await Promise.all([
        props.history.listHistory({ archived }),
        props.history.countArchived(),
      ]);
      if (version !== requestVersion.current) return;
      setRows(next);
      setArchivedCount(count);
      setError("");
    } catch (cause) {
      if (version !== requestVersion.current) return;
      setError(
        describeError(cause, {
          operation: `Load ${archived ? "archived" : "recent"} chats`,
          recovery: "Tap Reload chats to read your saved conversations again.",
        }),
      );
    } finally {
      if (version === requestVersion.current) setLoaded(true);
    }
  }, [chatFilter, pile, props.history]);

  useEffect(() => {
    void reload();
    return () => {
      requestVersion.current++;
    };
  }, [reload]);

  const say = (text: string) =>
    AccessibilityInfo.announceForAccessibility(text);

  const mutate = async (
    work: () => Promise<void>,
    operation: string,
    recovery: string,
  ) => {
    if (mutationActive.current) return;
    mutationActive.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (cause) {
      const message = describeError(cause, { operation, recovery });
      setError(message);
      say(message);
    } finally {
      mutationActive.current = false;
      setBusy(false);
    }
  };

  const visibleRows = useMemo(() => {
    const piled = rowsForPile(rows, pile);
    return mode === "search" ? filterHomeQuery(piled, query) : piled;
  }, [mode, pile, query, rows]);

  const revealPersonas = () => {
    setPersonaStrip(true);
    const load = props.loadPersonas;
    if (!load) return;
    void load()
      .then(setPersonas)
      .catch((cause) => {
        setError(
          describeError(cause, {
            operation: "Load personas",
            recovery: "Open Personas from Settings and try again.",
          }),
        );
      });
  };

  const openPersona = (id: string) => {
    const target = personaStripTarget(id);
    if ("create" in target) {
      if (props.onCreatePersona) props.onCreatePersona();
      else notifyUnwired("New persona");
    } else {
      if (props.onOpenPersona) props.onOpenPersona(target.personaId);
      else notifyUnwired("Open persona");
    }
  };

  const beginMode = (next: HomeHeaderMode) => {
    const entered = enterHomeMode(next);
    if (entered.keyboard === "down") Keyboard.dismiss();
    setMode(entered.mode);
    setOverflowOpen(false);
    dispatch({ type: "dismiss" });
    if (next !== "search") setQuery("");
    if (next !== "select") setSelectedIds([]);
  };

  const archive = (conversation: HistoryConversation) =>
    mutate(
      async () => {
        const title = historyDisplayTitle(conversation);
        await props.history.archiveConversation(
          conversation.id,
          now().toISOString(),
        );
        dispatch({ type: "dismiss" });
        const text =
          conversation.id === props.currentConversationId
            ? `Archived "${title}". It stays open until you switch chats.`
            : `Archived "${title}". Find it under Archived.`;
        setNotice({ text, undo: { id: conversation.id, title } });
        say(text);
        await reload();
      },
      "Archive a chat",
      "Reload chats to check its current location, then try Archive again.",
    );

  const unarchive = (conversationId: string, title: string, fromUndo = false) =>
    mutate(
      async () => {
        await props.history.unarchiveConversation(conversationId);
        dispatch({ type: "dismiss" });
        const text = fromUndo
          ? `"${title}" is back in Recent.`
          : `Moved "${title}" back to Recent.`;
        setNotice({ text });
        say(text);
        await reload();
      },
      "Move an archived chat back to Recent",
      "Reload chats to check its current location, then try Move to Recent again.",
    );

  const remove = (conversation: HistoryConversation) =>
    mutate(
      async () => {
        const title = historyDisplayTitle(conversation);
        await props.onDeleteConversation(conversation.id);
        dispatch({ type: "dismiss" });
        const text = `Deleted "${title}".`;
        setNotice({ text });
        say(text);
        await reload();
      },
      "Delete a chat",
      "Reload chats to check whether it remains, then try Delete again if needed.",
    );

  const removeSelected = () =>
    mutate(
      async () => {
        const ids = [...selectedIds];
        for (const id of ids) await props.onDeleteConversation(id);
        setConfirmBulkDelete(false);
        beginMode("browse");
        const text = `Deleted ${ids.length} chats.`;
        setNotice({ text });
        say(text);
        await reload();
      },
      "Delete selected chats",
      "Reload chats to check which ones remain, then try Delete again if needed.",
    );

  const moveSelected = (folderId: string) => {
    const plan = planSelectionMove(selectedIds, folderId);
    const move = props.onMoveToFolder;
    if (!move) return;
    void mutate(
      async () => {
        await move(plan.ids, plan.folderId);
        setMoving(false);
        beginMode("browse");
        setNotice({ text: `Moved ${plan.ids.length} chats to a folder.` });
        await reload();
      },
      "Move chats to a folder",
      "Open Library and try the move again.",
    );
  };

  const saveRename = () => {
    if (!renaming) return;
    const title = renameText.trim();
    const conversation = renaming;
    const rename = props.onRenameConversation;
    if (!title || !rename) {
      setRenaming(null);
      return;
    }
    void mutate(
      async () => {
        await rename(conversation.id, title);
        setRenaming(null);
        dispatch({ type: "dismiss" });
        setNotice({ text: `Renamed to "${title}".` });
        await reload();
      },
      "Rename a chat",
      "Open the chat menu and try Rename again.",
    );
  };

  const openRow = (conversation: HistoryConversation) => {
    if (mode === "select") {
      setSelectedIds((current) => toggleSelection(current, conversation.id));
      return;
    }
    const plan = groupRowOpenPlan(conversation);
    props.onOpenConversation(plan.conversationId);
  };

  const startFromFab = () => {
    const fab = homeFab(pile);
    if (fab.action === "new-group") {
      if (props.onStartGroup) props.onStartGroup();
      else notifyUnwired("New group");
    } else {
      if (props.onStartSoloChat) props.onStartSoloChat();
      else notifyUnwired("New chat");
    }
  };

  const fab = homeFab(pile);
  const showFab = mode !== "select";
  const menuActions = rowMenuActions(mode);
  const archiveFromRow = archiveStaysOutsideSelect(mode);

  return (
    <View style={styles.root}>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        onScroll={(event) => {
          if (event.nativeEvent.contentOffset.y < -24) revealPersonas();
        }}
        scrollEventThrottle={32}
      >
        {mode === "search" ? (
          <View style={styles.titleRow}>
            <Searchbar
              autoFocus
              role="searchbox"
              accessibilityLabel={SEARCH_PLACEHOLDER}
              maxLength={500}
              placeholder={SEARCH_PLACEHOLDER}
              value={query}
              onChangeText={setQuery}
              style={[styles.search, styles.flex]}
              testID="history-search"
            />
            <NativeButton
              accessibilityLabel="Clear search"
              mode="text"
              onPress={() => beginMode("browse")}
            >
              Clear
            </NativeButton>
          </View>
        ) : mode === "select" ? (
          <View style={styles.titleRow}>
            <IconButton
              icon="close"
              accessibilityLabel="Close selection"
              onPress={() => beginMode("browse")}
            />
            <Text style={styles.flex} accessibilityRole="header">
              {selectionCountLabel(selectedIds.length)}
            </Text>
            <IconButton
              icon="select-all"
              accessibilityLabel="Select all"
              onPress={() =>
                setSelectedIds(selectAllIds(visibleRows.map((item) => item.id)))
              }
            />
            <IconButton
              icon="folder-move-outline"
              accessibilityLabel="Move to a folder"
              disabled={!selectedIds.length || busy}
              onPress={() => {
                const load = props.loadFolders;
                if (!load) return;
                void load()
                  .then((next) => {
                    setFolders(next);
                    setMoving(true);
                  })
                  .catch((cause) =>
                    setError(
                      describeError(cause, {
                        operation: "Load folders",
                        recovery: "Open Library and try the move again.",
                      }),
                    ),
                  );
              }}
            />
            <IconButton
              icon="delete-outline"
              accessibilityLabel="Delete selected chats"
              iconColor={theme.colors.error}
              disabled={!selectedIds.length || busy}
              onPress={() => setConfirmBulkDelete(true)}
            />
          </View>
        ) : (
          <View style={styles.titleRow}>
            <View style={styles.flex}>
              <SegmentedButtons
                value={pile}
                onValueChange={(value) => {
                  setPile(value as HomePile);
                  dispatch({ type: "dismiss" });
                  setNotice(null);
                }}
                buttons={[
                  {
                    value: "chats",
                    label: "Chats",
                    accessibilityLabel: "Chats",
                    testID: "history-pile-chats",
                    style: { minHeight: 44 },
                  },
                  {
                    value: "groups",
                    label: "Groups",
                    accessibilityLabel: "Groups",
                    testID: "history-pile-groups",
                    style: { minHeight: 44 },
                  },
                ]}
              />
            </View>
            <IconButton
              icon="folder-outline"
              accessibilityLabel="Library folders"
              style={styles.headerIcon}
              onPress={() =>
                props.onOpenLibrary
                  ? props.onOpenLibrary()
                  : notifyUnwired("Library folders")
              }
              testID="history-folders"
            />
            <IconButton
              icon="dots-horizontal"
              accessibilityLabel="Chat list menu"
              style={styles.headerIcon}
              onPress={() => setOverflowOpen((open) => !open)}
              testID="history-overflow"
            />
            <IconButton
              icon="cog-outline"
              accessibilityLabel="Settings"
              style={styles.headerIcon}
              onPress={() =>
                props.onOpenSettings
                  ? props.onOpenSettings()
                  : notifyUnwired("Settings")
              }
              testID="history-settings"
            />
          </View>
        )}

        {overflowOpen && mode === "browse" ? (
          <View
            accessibilityRole="menu"
            style={styles.menu}
            testID="history-overflow-menu"
          >
            {homeOverflowItems().map((item) => (
              <Tappable
                key={item.id}
                accessibilityRole="menuitem"
                accessibilityLabel={item.label}
                onPress={() => {
                  if (item.id === "search") beginMode("search");
                  else if (item.id === "select") beginMode("select");
                  else if (item.id === "arena") {
                    if (props.onOpenArena) props.onOpenArena();
                    else notifyUnwired("Arena");
                  } else if (item.id === "new-group") {
                    if (props.onStartGroup) props.onStartGroup();
                    else notifyUnwired("New group");
                  }
                  setOverflowOpen(false);
                }}
                style={styles.menuItem}
              >
                <Text>{item.label}</Text>
              </Tappable>
            ))}
          </View>
        ) : null}

        {!props.hideBackButton ? (
          <NativeButton
            accessibilityLabel="Back to chat"
            onPress={props.onClose}
          >
            Back to chat
          </NativeButton>
        ) : null}

        {pile === "chats" && mode === "browse" ? (
          <View accessibilityRole="tablist" style={styles.filterRow}>
            {(
              [
                ["recent", "Recent"],
                [
                  "archived",
                  `Archived${archivedCount ? ` (${archivedCount})` : ""}`,
                ],
              ] as const
            ).map(([key, label]) => {
              const selected = chatFilter === key;
              return (
                <Tappable
                  key={key}
                  accessibilityRole="tab"
                  accessibilityLabel={label}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    dispatch({ type: "dismiss" });
                    setNotice(null);
                    setChatFilter(key);
                  }}
                  style={[styles.filter, selected && styles.filterSelected]}
                  testID={`history-filter-${key}`}
                >
                  <Text style={selected && styles.filterSelectedText}>
                    {label}
                  </Text>
                </Tappable>
              );
            })}
          </View>
        ) : null}

        <Tappable
          accessibilityRole="button"
          accessibilityLabel={personaStrip ? "Hide personas" : "Show personas"}
          onPress={() => {
            if (personaStrip) setPersonaStrip(false);
            else revealPersonas();
          }}
          style={styles.personaHandle}
          testID="history-persona-handle"
        >
          <Text style={styles.hint}>
            {personaStrip ? "Hide personas" : "Personas"}
          </Text>
          <Icon
            source={personaStrip ? "chevron-up" : "chevron-down"}
            size={18}
            color={theme.colors.onSurfaceVariant}
          />
        </Tappable>

        {personaStrip ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.personaRow}
            testID="history-persona-strip"
          >
            {personas.map((persona) => (
              <Tappable
                key={persona.id}
                accessibilityRole="button"
                accessibilityLabel={persona.name}
                onPress={() => openPersona(persona.id)}
                style={styles.persona}
              >
                {persona.photoUri ? (
                  <Image
                    source={{ uri: persona.photoUri }}
                    style={styles.personaFace}
                  />
                ) : (
                  <View style={styles.personaFace}>
                    <Text>{persona.name.slice(0, 1).toUpperCase()}</Text>
                  </View>
                )}
                <Text numberOfLines={1}>{persona.name}</Text>
              </Tappable>
            ))}
            <Tappable
              accessibilityRole="button"
              accessibilityLabel="New Persona"
              onPress={() => openPersona("new")}
              style={styles.persona}
              testID="history-new-persona"
            >
              <View style={styles.personaFace}>
                <Icon source="account-plus" size={22} />
              </View>
              <Text>New Persona</Text>
            </Tappable>
          </ScrollView>
        ) : null}

        {notice ? (
          <View accessibilityRole="summary" style={styles.notice}>
            <Text style={styles.flex}>{notice.text}</Text>
            {notice.undo ? (
              <NativeButton
                accessibilityLabel={`Undo archive of ${notice.undo.title}`}
                disabled={busy}
                onPress={() => {
                  const undo = notice.undo!;
                  void unarchive(undo.id, undo.title, true);
                }}
              >
                Undo
              </NativeButton>
            ) : null}
            <NativeButton
              accessibilityLabel="Dismiss message"
              mode="text"
              disabled={busy}
              onPress={() => setNotice(null)}
            >
              OK
            </NativeButton>
          </View>
        ) : null}

        {error ? (
          <View style={{ gap: 8 }}>
            <ErrorNotice message={error} />
            <NativeButton
              accessibilityLabel="Reload chat history"
              mode="outlined"
              disabled={busy}
              onPress={() => void reload()}
            >
              Reload chats
            </NativeButton>
          </View>
        ) : null}

        {loaded && !error && visibleRows.length === 0 && pile === "groups" ? (
          <View style={styles.emptyGroup} testID="history-empty-groups">
            <Icon source="account-group" size={48} />
            <Text accessibilityRole="header" variant="titleMedium">
              {EMPTY_GROUPS.title}
            </Text>
            <Text style={[styles.hint, styles.centered]}>
              {EMPTY_GROUPS.explanation}
            </Text>
            <NativeButton
              accessibilityLabel="New Group Chat"
              onPress={() =>
                props.onStartGroup
                  ? props.onStartGroup()
                  : notifyUnwired("New group")
              }
            >
              {EMPTY_GROUPS.action}
            </NativeButton>
          </View>
        ) : null}

        {loaded && !error && visibleRows.length === 0 && pile === "chats" ? (
          <Text style={styles.empty}>
            {query.trim()
              ? `No chats match "${query.trim()}".`
              : chatFilter === "archived"
                ? "Nothing archived. Archived chats wait here until you move them back."
                : "No chats yet. Start one with Chat."}
          </Text>
        ) : null}

        <View style={styles.list}>
          {visibleRows.map((conversation) => {
            const title = historyDisplayTitle(conversation);
            const current = conversation.id === props.currentConversationId;
            const archived = conversation.archivedAt !== null;
            const expanded = row.kind !== "idle" && row.id === conversation.id;
            const confirming =
              row.kind === "confirm-delete" && row.id === conversation.id;
            const selected = selectedIds.includes(conversation.id);
            const mark = groupRowMark(conversation);
            const toggle = () => {
              dispatch({ type: "toggle-actions", id: conversation.id });
              if (!expanded) say(`Actions for ${title}`);
            };
            const onAction = (event: AccessibilityActionEvent) => {
              switch (event.nativeEvent.actionName) {
                case "activate":
                  openRow(conversation);
                  break;
                case "archive":
                  if (!archiveFromRow) return;
                  void (archived
                    ? unarchive(conversation.id, title)
                    : archive(conversation));
                  break;
                case "delete":
                  dispatch({ type: "request-delete", id: conversation.id });
                  break;
              }
            };
            return (
              <View
                key={conversation.id}
                style={[
                  styles.rowCard,
                  current && styles.rowCurrent,
                  selected && styles.rowSelected,
                ]}
              >
                <View style={styles.rowMain}>
                  {mode === "select" ? (
                    <Tappable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={`Select ${title}`}
                      onPress={() =>
                        setSelectedIds((currentIds) =>
                          toggleSelection(currentIds, conversation.id),
                        )
                      }
                      style={styles.checkbox}
                    >
                      <Icon
                        source={
                          selected
                            ? "checkbox-marked"
                            : "checkbox-blank-outline"
                        }
                        size={22}
                      />
                    </Tappable>
                  ) : null}
                  <Tappable
                    bare
                    accessibilityRole="button"
                    accessibilityLabel={historyRowLabel(conversation, {
                      current,
                      now: now(),
                    })}
                    accessibilityHint="Opens this chat"
                    accessibilityActions={[
                      { name: "activate" },
                      {
                        name: "archive",
                        label: archived ? "Move back to Recent" : "Archive",
                      },
                      { name: "delete", label: "Delete" },
                    ]}
                    onAccessibilityAction={onAction}
                    disabled={busy}
                    onPress={() => openRow(conversation)}
                    onLongPress={mode === "select" ? undefined : toggle}
                    style={({ pressed }) => [
                      styles.rowOpen,
                      pressed && styles.pressed,
                    ]}
                    testID={`history-open-${conversation.id}`}
                  >
                    <RowAvatar
                      conversation={conversation}
                      mark={mark}
                      uri={avatarUriFor(conversation, avatarUris)}
                      styles={styles}
                      theme={theme}
                    />
                    <View style={styles.rowContent}>
                      <View style={styles.rowHeading}>
                        <Text numberOfLines={1} style={styles.rowTitle}>
                          {title}
                        </Text>
                        <Text style={styles.rowDate}>
                          {formatHistoryDayMonthYear(
                            historyRowDate(conversation),
                          )}
                        </Text>
                      </View>
                      {current ? (
                        <Text style={styles.currentTag}>Open now</Text>
                      ) : null}
                      <Text
                        numberOfLines={1}
                        style={
                          conversation.preview
                            ? styles.preview
                            : styles.previewEmpty
                        }
                      >
                        {conversation.preview ?? "No messages yet"}
                      </Text>
                    </View>
                  </Tappable>
                  {mode !== "select" ? (
                    phone ? (
                      <IconButton
                        icon={expanded ? "chevron-up" : "dots-horizontal"}
                        accessibilityLabel={`More actions for ${title}`}
                        accessibilityState={{ expanded }}
                        disabled={busy}
                        onPress={toggle}
                        style={styles.phoneMore}
                        testID={`history-more-${conversation.id}`}
                      />
                    ) : (
                      <Tappable
                        accessibilityRole="button"
                        accessibilityLabel={`More actions for ${title}`}
                        accessibilityState={{ expanded }}
                        disabled={busy}
                        hitSlop={4}
                        onPress={toggle}
                        style={[styles.bevel, styles.more]}
                        testID={`history-more-${conversation.id}`}
                      >
                        <Text style={styles.moreText}>
                          {expanded ? "▴" : "⋯"}
                        </Text>
                      </Tappable>
                    )
                  ) : null}
                </View>

                {expanded && !confirming && menuActions.length ? (
                  <View style={styles.actions}>
                    <NativeButton
                      accessibilityLabel={`Rename ${title}`}
                      disabled={busy}
                      onPress={() => {
                        setRenaming(conversation);
                        setRenameText(title === "New chat" ? "" : title);
                      }}
                    >
                      Rename
                    </NativeButton>
                    {archived ? (
                      <NativeButton
                        accessibilityLabel={`Move ${title} back to Recent`}
                        disabled={busy}
                        onPress={() => void unarchive(conversation.id, title)}
                      >
                        Move to Recent
                      </NativeButton>
                    ) : (
                      <NativeButton
                        accessibilityLabel={`Archive ${title}`}
                        disabled={busy}
                        onPress={() => void archive(conversation)}
                      >
                        Archive
                      </NativeButton>
                    )}
                    <NativeButton
                      tone="danger"
                      accessibilityLabel={`Delete ${title}`}
                      disabled={busy}
                      textColor={theme.colors.error}
                      onPress={() => {
                        dispatch({
                          type: "request-delete",
                          id: conversation.id,
                        });
                        say(
                          deleteConfirmationText({
                            title,
                            current,
                            working: !!props.working,
                          }),
                        );
                      }}
                    >
                      Delete…
                    </NativeButton>
                  </View>
                ) : null}

                {confirming ? (
                  <View style={styles.confirm}>
                    <Text>
                      {deleteConfirmationText({
                        title,
                        current,
                        working: !!props.working,
                      })}
                    </Text>
                    {!archived ? (
                      <Text style={styles.hint}>
                        Only want it out of the way? Archive keeps it.
                      </Text>
                    ) : null}
                    <View style={[styles.actions, styles.confirmActions]}>
                      <NativeButton
                        accessibilityLabel="Keep this chat"
                        disabled={busy}
                        onPress={() => dispatch({ type: "dismiss" })}
                      >
                        Keep
                      </NativeButton>
                      {!archived ? (
                        <NativeButton
                          accessibilityLabel={`Archive ${title} instead`}
                          disabled={busy}
                          onPress={() => void archive(conversation)}
                        >
                          Archive instead
                        </NativeButton>
                      ) : null}
                      <NativeButton
                        accessibilityLabel={`Delete ${title} for good`}
                        disabled={busy}
                        mode="contained"
                        buttonColor={theme.colors.error}
                        textColor={theme.colors.onError}
                        onPress={() => void remove(conversation)}
                      >
                        {busy ? "Deleting…" : "Delete for good"}
                      </NativeButton>
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </ScrollView>

      {showFab ? (
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={fab.label}
          onPress={startFromFab}
          style={[styles.fab, { backgroundColor: theme.colors.primary }]}
          testID={pile === "groups" ? "history-fab-group" : "history-fab-chat"}
        >
          <Icon source={fab.icon} size={22} color={theme.colors.onPrimary} />
          <Text style={{ color: theme.colors.onPrimary, fontWeight: "700" }}>
            {fab.label}
          </Text>
        </Tappable>
      ) : null}

      <Portal>
        <Dialog
          visible={confirmBulkDelete}
          onDismiss={() => setConfirmBulkDelete(false)}
        >
          <Dialog.Title>Delete chats</Dialog.Title>
          <Dialog.Content>
            <Text>{selectionDeletePrompt(selectedIds.length)}</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <NativeButton
              accessibilityLabel="Cancel delete"
              onPress={() => setConfirmBulkDelete(false)}
            >
              Cancel
            </NativeButton>
            <NativeButton
              tone="danger"
              accessibilityLabel="Delete selected chats"
              onPress={() => void removeSelected()}
            >
              Delete
            </NativeButton>
          </Dialog.Actions>
        </Dialog>
        <Dialog visible={moving} onDismiss={() => setMoving(false)}>
          <Dialog.Title>Move to a folder</Dialog.Title>
          <Dialog.Content>
            {folders.length ? (
              folders.map((folder) => (
                <NativeButton
                  key={folder.id}
                  accessibilityLabel={`Move to ${folder.name}`}
                  onPress={() => moveSelected(folder.id)}
                >
                  {folder.name}
                </NativeButton>
              ))
            ) : (
              <Text>
                No folders yet. Create one from the folder icon, then move these
                chats.
              </Text>
            )}
          </Dialog.Content>
          <Dialog.Actions>
            <NativeButton
              accessibilityLabel="Cancel move"
              onPress={() => setMoving(false)}
            >
              Cancel
            </NativeButton>
          </Dialog.Actions>
        </Dialog>
        <Dialog visible={renaming !== null} onDismiss={() => setRenaming(null)}>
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
            <NativeButton
              accessibilityLabel="Cancel rename"
              onPress={() => setRenaming(null)}
            >
              Cancel
            </NativeButton>
            <NativeButton accessibilityLabel="Save name" onPress={saveRename}>
              Save
            </NativeButton>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

function avatarUriFor(
  conversation: HistoryConversation,
  uris: Record<string, string>,
): string | undefined {
  const wanted =
    conversation.avatarAttachmentId ??
    (conversation.kind === "solo"
      ? conversation.personaPhotoAttachmentId
      : null);
  return wanted ? uris[wanted] : undefined;
}

function RowAvatar({
  conversation,
  mark,
  uri,
  styles,
  theme,
}: {
  conversation: HistoryConversation;
  mark: "photo" | "group" | "initial";
  uri: string | undefined;
  styles: ReturnType<typeof createStyles>;
  theme: MD3Theme;
}) {
  if (mark === "photo" && uri)
    return (
      <Image source={{ uri }} style={styles.rowImage} accessible={false} />
    );
  if (mark === "group")
    return (
      <View style={styles.rowIcon} accessible={false}>
        <Icon
          source="account-group"
          size={20}
          color={theme.colors.onSurfaceVariant}
        />
      </View>
    );
  return (
    <View style={styles.rowIcon} accessible={false}>
      <Text style={styles.rowInitial}>
        {historyDisplayTitle(conversation).slice(0, 1).toUpperCase()}
      </Text>
    </View>
  );
}

const createStyles = (theme: MD3Theme, phone: boolean) =>
  StyleSheet.create({
    root: { flex: 1 },
    content: {
      padding: phone ? 20 : 12,
      gap: phone ? 16 : 10,
      paddingBottom: 96,
    },
    flex: { flex: 1 },
    titleRow: { flexDirection: "row", alignItems: "center", gap: 4 },
    headerIcon: { width: 44, height: 44, margin: 0 },
    centered: { textAlign: "center" },
    filterRow: { flexDirection: "row", gap: 8 },
    filter: {
      minHeight: 44,
      justifyContent: "center",
      paddingHorizontal: 16,
      borderRadius: 22,
      backgroundColor: theme.colors.surfaceVariant,
    },
    filterSelected: { backgroundColor: theme.colors.primaryContainer },
    filterSelectedText: {
      color: theme.colors.onPrimaryContainer,
      fontWeight: "700",
    },
    menu: {
      alignSelf: "flex-end",
      minWidth: 180,
      borderWidth: 1,
      borderColor: containerEdgeColor(theme.colors),
      backgroundColor: theme.colors.surface,
      borderRadius: 12,
      overflow: "hidden",
    },
    menuItem: {
      minHeight: 44,
      justifyContent: "center",
      paddingHorizontal: 16,
    },
    personaHandle: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: 4,
    },
    personaRow: { gap: 12, paddingVertical: 4 },
    persona: { width: 76, alignItems: "center", gap: 4 },
    personaFace: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.colors.surfaceVariant,
    },
    emptyGroup: { alignItems: "center", gap: 8, paddingVertical: 24 },
    fab: {
      position: "absolute",
      right: 16,
      bottom: 16,
      minHeight: 56,
      paddingHorizontal: 18,
      borderRadius: 28,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    checkbox: {
      width: 44,
      alignItems: "center",
      justifyContent: "center",
    },
    bevel: {
      borderWidth: 2,
      borderTopColor: theme.dark ? "#68737f" : "#ffffff",
      borderLeftColor: theme.dark ? "#68737f" : "#ffffff",
      borderRightColor: "#5c6672",
      borderBottomColor: "#5c6672",
      backgroundColor: theme.colors.surface,
    },
    search: { borderRadius: phone ? 18 : 0 },
    notice: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 8,
      padding: 10,
      borderWidth: 1,
      borderColor: theme.colors.outline,
      backgroundColor: theme.colors.secondaryContainer,
      borderRadius: phone ? 16 : 0,
    },
    empty: { opacity: 0.72, paddingVertical: 12 },
    list: { gap: 8 },
    rowCard: {
      borderWidth: 1,
      borderColor: containerEdgeColor(theme.colors),
      backgroundColor: theme.colors.surface,
      borderRadius: phone ? 18 : 0,
      overflow: "hidden",
    },
    rowCurrent: phone
      ? { borderColor: theme.colors.primary }
      : { borderLeftWidth: 4, borderLeftColor: theme.colors.primary },
    rowSelected: { backgroundColor: theme.colors.primaryContainer },
    rowMain: { flexDirection: "row", alignItems: "stretch" },
    rowOpen: {
      flex: 1,
      minHeight: phone ? 88 : 56,
      paddingHorizontal: phone ? 16 : 12,
      paddingVertical: phone ? 14 : 8,
      gap: phone ? 12 : 10,
      flexDirection: "row",
      alignItems: "center",
    },
    pressed: { backgroundColor: theme.colors.surfaceVariant },
    rowContent: { flex: 1, gap: phone ? 4 : 2 },
    rowImage: { width: 40, height: 40, borderRadius: 20 },
    rowIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.colors.surfaceVariant,
    },
    rowInitial: { fontWeight: "700", color: theme.colors.onSurfaceVariant },
    rowHeading: { flexDirection: "row", alignItems: "baseline", gap: 8 },
    rowTitle: {
      flex: 1,
      fontWeight: "700",
      fontSize: 16,
      color: theme.colors.onSurface,
    },
    rowDate: { fontSize: 12, color: theme.colors.onSurfaceVariant },
    currentTag: {
      fontSize: 12,
      fontWeight: "700",
      color: theme.colors.primary,
    },
    preview: { color: theme.colors.onSurfaceVariant },
    previewEmpty: { color: theme.colors.onSurfaceVariant, fontStyle: "italic" },
    more: {
      width: 48,
      minHeight: 48,
      alignSelf: "center",
      alignItems: "center",
      justifyContent: "center",
      margin: 4,
    },
    moreText: {
      fontSize: 20,
      fontWeight: "700",
      color: theme.colors.onSurface,
    },
    phoneMore: { width: 44, height: 44, margin: 8, alignSelf: "center" },
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      paddingHorizontal: 12,
      paddingBottom: 10,
    },
    confirm: {
      gap: 8,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: theme.colors.outlineVariant,
      paddingHorizontal: 12,
    },
    confirmActions: { paddingHorizontal: 0 },
    hint: { fontSize: 13, color: theme.colors.onSurfaceVariant },
  });
