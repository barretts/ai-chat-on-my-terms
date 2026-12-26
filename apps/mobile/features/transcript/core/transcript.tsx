import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ErrorNotice } from "../../diagnostics/error-notice";
import { describeError } from "../../diagnostics/errors";
import {
  AccessibilityInfo,
  FlatList,
  Image,
  Linking,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import {
  Dialog,
  Icon,
  Portal,
  TextInput,
  useTheme,
  type MD3Theme,
} from "react-native-paper";
import {
  VisibleIconButton as IconButton,
  VisibleButton as Button,
  NativeActivity,
  useWorkspaceLayout,
  Tappable,
  containerEdgeColor,
} from "@locallab/ui-native-primitives";
import {
  mergeTranscriptRows,
  assistantStatusLabel,
  type AssistantTranscriptMessage,
  type TranscriptRow,
  type UserTranscriptMessage,
} from "./index";
import {
  DELETE_MESSAGE_QUESTION,
  editReturnInsertsNewline,
  formatMessageTimestamp,
  messageActionIds,
  siblingDots,
  speakRequest,
  visibleModelLabel,
  visibleSibling,
  type BranchState,
} from "./thread";
import { RichMarkdown } from "../rich/renderer";
import type { StudioPaperTheme } from "../../themes";
import { markdownCopyPayload } from "../rich/markdown";
import { notify, notifyFailure, notifyUnwired } from "../../feedback/notice";

export interface TranscriptProps {
  users: readonly UserTranscriptMessage[];
  assistants: readonly AssistantTranscriptMessage[];
  onStop?: () => void;
  /** Receives the exact source Markdown so the native clipboard adapter preserves formatting. */
  onCopyMarkdown?: (markdown: string, messageId: string) => void;
  onReadAloud?: (text: string, messageId: string) => void;
  onEditPrompt?: (message: UserTranscriptMessage) => void;
  onCommitEdit?: (messageId: string, text: string) => Promise<void> | void;
  onDeleteMessage?: (messageId: string) => Promise<void> | void;
  assistantModel?: { modelId?: string; modelName?: string };
  regenerateReply?: { messageId: string; onPress(): void };
  /** A provenance link opens and highlights the exact original message. */
  focusMessageId?: string;
  /** The screen can provide a welcome state without changing scroll geometry. */
  emptyContent?: ReactNode;
  /** This run already has a complete error displayed by the chat screen. */
  displayedErrorRunId?: string;
  branches?: Readonly<Record<string, BranchState>>;
  onBranch?: (messageId: string, text: string) => void;
  onSelectSibling?: (messageId: string, siblingId: string) => void;
  continuationText?: string;
  omissionNote?: string;
  lookFrame?: TranscriptLookFrame;
}

export interface TranscriptLookFrame {
  sprite: { uri: string; pixels: number; position: "left" | "right" } | null;
  messageAvatar: boolean;
  pictureAbove: boolean;
  hidePictures: boolean;
  assistantUsesRow: boolean;
  textSize: number;
  buttonSize: number;
  plainStream: boolean;
  followReplies: boolean;
  faceUri: string | null;
}

function TranscriptRowView({
  item,
  onCopyMarkdown,
  onReadAloud,
  onEditPrompt,
  onDelete,
  onRegenerate,
  assistantModel,
  highlighted,
  errorDisplayed = false,
  branch,
  onBranch,
  onSelectSibling,
  lookFrame,
}: {
  item: TranscriptRow;
  onCopyMarkdown?: TranscriptProps["onCopyMarkdown"];
  onReadAloud?: TranscriptProps["onReadAloud"];
  onEditPrompt?: TranscriptProps["onEditPrompt"];
  onDelete?: () => void;
  onRegenerate?: () => void;
  assistantModel?: TranscriptProps["assistantModel"];
  highlighted?: boolean;
  errorDisplayed?: boolean;
  branch?: BranchState;
  onBranch?: () => void;
  onSelectSibling?: (siblingId: string) => void;
  lookFrame?: TranscriptLookFrame;
}) {
  const theme = useTheme<StudioPaperTheme>();
  const { phone } = useWorkspaceLayout();
  const styles = useMemo(() => createStyles(theme.colors), [theme.colors]);
  const [expandedReasoning, setExpandedReasoning] = useState<
    Record<number, boolean>
  >({});
  const [activityExpanded, setActivityExpanded] = useState(false);
  const [sourcesExpanded, setSourcesExpanded] = useState(false);
  if (item.role === "user") {
    const bubble = (
      <View
        testID={highlighted ? "source-message" : undefined}
        style={[
          styles.bubble,
          styles.userBubble,
          theme.studio && { backgroundColor: theme.studio.userBubble },
          phone && {
            alignSelf: "stretch",
            maxWidth: "100%",
            borderRadius: 20,
            borderWidth: 0,
            padding: 14,
          },
          highlighted ? styles.sourceBubble : undefined,
        ]}
      >
        {highlighted ? (
          <Text accessibilityRole="header" style={styles.body}>
            Source message
          </Text>
        ) : null}
        <RichMarkdown
          markdown={branch ? visibleSibling(branch).text : item.text}
          accessibilityLabel={`Your message: ${branch ? visibleSibling(branch).text : item.text}`}
          phoneLayout={phone}
          showCopyAction={false}
        />
      </View>
    );
    const userActions = messageActionIds("user");
    return (
      <View style={styles.userRow}>
        <View style={styles.userColumn}>
          {bubble}
          {item.createdAt ? (
            <Text style={[styles.detail, styles.userDetail]}>
              {formatMessageTimestamp(item.createdAt)}
            </Text>
          ) : null}
          <View style={styles.userActions}>
            {userActions.includes("edit") && onEditPrompt ? (
              <IconButton
                icon="pencil-outline"
                size={18}
                iconColor={theme.colors.onSurfaceVariant}
                accessibilityLabel="Edit message"
                style={styles.phoneUserCopy}
                onPress={() => onEditPrompt(item)}
              />
            ) : null}
            {userActions.includes("branch") && onBranch ? (
              <IconButton
                icon="source-branch"
                size={18}
                iconColor={theme.colors.onSurfaceVariant}
                accessibilityLabel="Branch"
                style={styles.phoneUserCopy}
                onPress={onBranch}
              />
            ) : null}
            {branch && onSelectSibling ? (
              <SiblingDots
                dots={siblingDots(branch)}
                onSelect={onSelectSibling}
              />
            ) : null}
            {userActions.includes("delete") && onDelete ? (
              <IconButton
                icon="delete-outline"
                size={18}
                iconColor={theme.colors.onSurfaceVariant}
                accessibilityLabel="Delete message"
                style={styles.phoneUserCopy}
                onPress={onDelete}
              />
            ) : null}
          </View>
        </View>
        {lookFrame?.hidePictures ? null : (
          <View style={styles.personAvatar} accessible accessibilityLabel="You">
            <Icon source="account" size={18} color={theme.colors.onPrimary} />
          </View>
        )}
      </View>
    );
  }

  const responseText = branch
    ? visibleSibling(branch).text
    : item.parts
        .filter((part) => part.type === "text")
        .map((part) => (part.type === "text" ? part.text : ""))
        .join("\n");
  const hasResponseText = responseText.trim().length > 0;
  const status = assistantStatusLabel(item);
  const activity = item.parts.filter(
    (part) => part.type === "tool-call" || part.type === "tool-result",
  );
  const sources = item.parts.filter((part) => part.type === "source");
  const hasFileActivity = activity.some(
    (part) => part.type === "tool-call" && part.name.startsWith("workspace_"),
  );
  const researchCalls = new Set(
    activity.flatMap((part) =>
      part.type === "tool-call" &&
      (part.name === "web_search" || part.name === "web_fetch")
        ? [part.invocationId]
        : [],
    ),
  );
  const skippedResearch = new Map(
    activity.flatMap((part) => {
      if (
        part.type !== "tool-result" ||
        !researchCalls.has(part.invocationId) ||
        typeof part.output !== "object" ||
        !part.output ||
        !("webResearchSkipped" in part.output)
      )
        return [];
      const reason = part.output.webResearchSkipped;
      return reason === "declined" || reason === "canceled"
        ? [[part.invocationId, reason] as const]
        : [];
    }),
  );
  const researchSkipReason = skippedResearch.values().next().value;
  const activityErrors = activity.flatMap((part) =>
    part.type === "tool-result" &&
    typeof part.output === "object" &&
    part.output &&
    "error" in part.output
      ? [
          typeof part.output.error === "string"
            ? part.output.error
            : describeError(part.output.error, {
                operation: "Use chat tool",
                recovery: "Review the details and retry your request.",
              }),
        ]
      : [],
  );
  const assistantFull = lookFrame ? lookFrame.assistantUsesRow : phone;
  const assistantBody = (
    <View
      testID={highlighted ? "source-message" : undefined}
      style={[
        styles.bubble,
        styles.assistantBubble,
        assistantFull && {
          maxWidth: "100%",
          alignSelf: "stretch",
          borderWidth: 0,
          padding: 0,
          backgroundColor: "transparent",
        },
        highlighted ? styles.sourceBubble : undefined,
      ]}
    >
      {highlighted ? (
        <Text accessibilityRole="header" style={styles.body}>
          Source message
        </Text>
      ) : null}
      {activity.length ? (
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={
            hasFileActivity
              ? activityExpanded
                ? "Hide file details"
                : "Show file details"
              : activityExpanded
                ? "Hide research details"
                : "Show research details"
          }
          accessibilityState={{ expanded: activityExpanded }}
          onPress={() => setActivityExpanded(!activityExpanded)}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text style={styles.detail}>
            {activityExpanded ? "−" : "+"}{" "}
            {hasFileActivity ? "File activity" : "Research activity"}
            {item.status === "running" ? " · working" : ""}
          </Text>
        </Tappable>
      ) : null}
      {researchSkipReason ? (
        <Text accessibilityLiveRegion="polite" style={styles.detail}>
          {researchSkipReason === "declined"
            ? "Web research was skipped because sharing was declined."
            : "Web research was canceled."}
        </Text>
      ) : null}
      {!activityExpanded && !errorDisplayed && !item.error
        ? activityErrors.map((error, index) => (
            <ErrorNotice key={`error-${index}`} message={error} />
          ))
        : null}
      {item.parts
        .filter(
          (part) =>
            part.type !== "source" &&
            (activityExpanded ||
              (part.type !== "tool-call" && part.type !== "tool-result")),
        )
        .map((part, index) => {
          switch (part.type) {
            case "text":
              if (lookFrame?.plainStream && item.status === "running") {
                return (
                  <Text
                    key={`text-${index}`}
                    testID="assistant-response-text"
                    accessibilityLabel={part.text}
                    style={{ fontSize: lookFrame.textSize }}
                  >
                    {part.text}
                  </Text>
                );
              }
              return (
                <RichMarkdown
                  key={`text-${index}`}
                  testID="assistant-response-text"
                  markdown={part.text}
                  accessibilityLabel={part.text}
                  phoneLayout={phone}
                  showCopyAction={!phone}
                  {...(onCopyMarkdown
                    ? {
                        onCopyMarkdown: (markdown: string) =>
                          onCopyMarkdown(markdown, item.id),
                      }
                    : {})}
                />
              );
            case "reasoning":
              return (
                <View key={`reasoning-${index}`} style={styles.reasoning}>
                  <Tappable
                    accessibilityRole="button"
                    accessibilityLabel={
                      expandedReasoning[index]
                        ? "Hide model reasoning"
                        : "Show model reasoning"
                    }
                    accessibilityState={{
                      expanded: expandedReasoning[index] === true,
                    }}
                    onPress={() =>
                      setExpandedReasoning((current) => ({
                        ...current,
                        [index]: !current[index],
                      }))
                    }
                    style={{ minHeight: 44, justifyContent: "center" }}
                  >
                    <Text style={styles.reasoningLabel}>
                      {expandedReasoning[index] ? "▾" : "▸"} Model reasoning
                    </Text>
                  </Tappable>
                  {expandedReasoning[index] ? (
                    <RichMarkdown
                      markdown={part.text}
                      accessibilityLabel={`Reasoning: ${part.text}`}
                      phoneLayout={phone}
                      showCopyAction={!phone}
                      {...(onCopyMarkdown
                        ? {
                            onCopyMarkdown: (markdown: string) =>
                              onCopyMarkdown(markdown, item.id),
                          }
                        : {})}
                    />
                  ) : null}
                </View>
              );
            case "tool-call":
              return (
                <Text key={`tool-${part.invocationId}`} style={styles.detail}>
                  {part.name === "web_search"
                    ? "Searching the web"
                    : part.name === "web_fetch"
                      ? "Reading a web page"
                      : part.name === "workspace_write_file"
                        ? "Saving a chat file"
                        : part.name === "workspace_read_file"
                          ? "Reading a chat file"
                          : part.name === "workspace_list_files"
                            ? "Listing chat files"
                            : `Using ${part.name}`}
                </Text>
              );
            case "tool-result":
              if (skippedResearch.has(part.invocationId)) return null;
              return typeof part.output === "object" &&
                part.output &&
                "error" in part.output ? (
                <ErrorNotice
                  key={`result-${part.invocationId}`}
                  message={
                    typeof part.output.error === "string"
                      ? part.output.error
                      : describeError(part.output.error, {
                          operation: "Use chat tool",
                          recovery:
                            "Review the details and retry your request.",
                        })
                  }
                />
              ) : (
                <Text key={`result-${part.invocationId}`} style={styles.detail}>
                  {typeof part.output === "object" &&
                  part.output &&
                  "path" in part.output &&
                  typeof part.output.path === "string"
                    ? `File: ${part.output.path} · Open Files to preview or export`
                    : "Tool finished"}
                </Text>
              );
            case "source":
              return /^https?:\/\//i.test(part.url) ? (
                <Tappable
                  key={`source-${index}`}
                  accessibilityRole="link"
                  accessibilityLabel={`Open source: ${part.title || part.url}`}
                  onPress={() => {
                    void Linking.openURL(part.url).catch(() =>
                      notify(`Could not open this link: ${part.url}`, "error"),
                    );
                  }}
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <Text
                    style={{ color: theme.colors.primary }}
                    numberOfLines={2}
                  >
                    {part.title || part.url}
                  </Text>
                  <Text style={styles.detail} numberOfLines={1}>
                    {part.url}
                  </Text>
                </Tappable>
              ) : null;
            case "media":
              return (
                <Text key={`media-${part.mediaId}`} style={styles.detail}>
                  {part.mediaType}
                </Text>
              );
          }
        })}
      {sources.length ? (
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={sourcesExpanded ? "Hide sources" : "Show sources"}
          accessibilityState={{ expanded: sourcesExpanded }}
          onPress={() => setSourcesExpanded(!sourcesExpanded)}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text style={{ color: theme.colors.primary }}>
            {sourcesExpanded ? "−" : "+"} Sources ({sources.length})
          </Text>
        </Tappable>
      ) : null}
      {sourcesExpanded
        ? sources.map((part, index) =>
            /^https?:\/\//i.test(part.url) ? (
              <Tappable
                key={`source-${index}`}
                accessibilityRole="link"
                accessibilityLabel={`Open source: ${part.title || part.url}`}
                onPress={() => {
                  void Linking.openURL(part.url).catch(() =>
                    notify(`Could not open this link: ${part.url}`, "error"),
                  );
                }}
                style={{ minHeight: 44, justifyContent: "center" }}
              >
                <Text style={{ color: theme.colors.primary }} numberOfLines={2}>
                  {part.title || part.url}
                </Text>
                <Text style={styles.detail} numberOfLines={1}>
                  {part.url}
                </Text>
              </Tappable>
            ) : null,
          )
        : null}
      {item.status === "failed" && item.error && !errorDisplayed ? (
        <ErrorNotice message={item.error.message} />
      ) : status ? (
        <Text
          accessibilityLiveRegion="polite"
          accessibilityRole="text"
          style={styles.status}
        >
          {errorDisplayed && item.status === "failed"
            ? "Response failed. Your draft is preserved."
            : status}
        </Text>
      ) : null}
      {visibleModelLabel(item, assistantModel) ? (
        <Text
          numberOfLines={1}
          style={styles.detail}
          testID={`assistant-model-${item.id}`}
        >
          {visibleModelLabel(item, assistantModel)}
        </Text>
      ) : null}
      {item.createdAt ? (
        <Text style={styles.detail}>
          {formatMessageTimestamp(item.createdAt)}
        </Text>
      ) : null}
      <View
        style={[
          styles.phoneMessageActions,
          phone && styles.phoneMessageActionsRow,
        ]}
      >
        {messageActionIds("assistant").includes("copy") &&
        hasResponseText &&
        onCopyMarkdown ? (
          <MessageAction
            icon="content-copy"
            label="Copy"
            accessibilityLabel="Copy"
            iconOnly={phone}
            color={theme.colors.onSurfaceVariant}
            onPress={() =>
              onCopyMarkdown(markdownCopyPayload(responseText), item.id)
            }
          />
        ) : null}
        {messageActionIds("assistant").includes("speak") &&
        hasResponseText &&
        onReadAloud &&
        item.status !== "running" ? (
          <MessageAction
            icon="volume-high"
            label="Speak"
            accessibilityLabel="Speak"
            iconOnly={phone}
            color={theme.colors.onSurfaceVariant}
            onPress={() =>
              onReadAloud(speakRequest(responseText).text, item.id)
            }
          />
        ) : null}
        {messageActionIds("assistant").includes("regenerate") &&
        onRegenerate ? (
          <MessageAction
            icon="refresh"
            label="Regenerate"
            accessibilityLabel="Regenerate"
            iconOnly={phone}
            color={theme.colors.onSurfaceVariant}
            onPress={onRegenerate}
          />
        ) : null}
        {messageActionIds("assistant").includes("branch") && onBranch ? (
          <MessageAction
            icon="source-branch"
            label="Branch"
            accessibilityLabel="Branch"
            iconOnly={phone}
            color={theme.colors.onSurfaceVariant}
            onPress={onBranch}
          />
        ) : null}
        {branch && onSelectSibling ? (
          <SiblingDots dots={siblingDots(branch)} onSelect={onSelectSibling} />
        ) : null}
        {messageActionIds("assistant").includes("delete") && onDelete ? (
          <MessageAction
            icon="delete-outline"
            label="Delete"
            accessibilityLabel="Delete message"
            iconOnly={phone}
            color={theme.colors.onSurfaceVariant}
            onPress={onDelete}
          />
        ) : null}
      </View>
    </View>
  );
  const showMessageFace = Boolean(
    lookFrame?.messageAvatar && lookFrame.faceUri && !lookFrame.pictureAbove,
  );
  if (
    !lookFrame?.sprite &&
    !(lookFrame?.pictureAbove && lookFrame.faceUri) &&
    !showMessageFace
  ) {
    return assistantBody;
  }
  return (
    <View
      style={{
        flexDirection:
          lookFrame?.sprite?.position === "left" ? "row-reverse" : "row",
        alignItems: "flex-start",
        gap: 8,
      }}
    >
      <View style={{ flex: 1 }}>
        {lookFrame?.pictureAbove && lookFrame.faceUri ? (
          <Image
            source={{ uri: lookFrame.faceUri }}
            accessibilityLabel="Picture above the message"
            style={{ width: 36, height: 36, borderRadius: 18, marginBottom: 6 }}
          />
        ) : null}
        {showMessageFace && lookFrame?.faceUri ? (
          <Image
            source={{ uri: lookFrame.faceUri }}
            accessibilityLabel="Message avatar"
            style={{ width: 26, height: 26, borderRadius: 13, marginBottom: 6 }}
          />
        ) : null}
        {assistantBody}
      </View>
      {lookFrame?.sprite ? (
        <Image
          source={{ uri: lookFrame.sprite.uri }}
          accessibilityLabel="Character expression"
          testID="character-sprite"
          style={{
            width: lookFrame.sprite.pixels,
            height: lookFrame.sprite.pixels,
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * One action under a reply. A phone shows the icon alone in a 44pt target so
 * the five actions fit one row; wider layouts keep the word beside it. The
 * accessibility label is the same either way.
 */
function MessageAction(props: {
  icon: string;
  label: string;
  accessibilityLabel: string;
  iconOnly: boolean;
  color: string;
  onPress: () => void;
}) {
  return props.iconOnly ? (
    <IconButton
      icon={props.icon}
      size={20}
      iconColor={props.color}
      accessibilityLabel={props.accessibilityLabel}
      style={{ width: 44, height: 44, margin: 0 }}
      onPress={props.onPress}
    />
  ) : (
    <Button
      icon={props.icon}
      mode="text"
      compact
      textColor={props.color}
      contentStyle={{ minHeight: 44 }}
      accessibilityLabel={props.accessibilityLabel}
      onPress={props.onPress}
    >
      {props.label}
    </Button>
  );
}

function SiblingDots(props: {
  dots: readonly { id: string; selected: boolean }[];
  onSelect: (id: string) => void;
}) {
  return (
    <View
      accessibilityLabel="Message siblings"
      style={{ flexDirection: "row", gap: 6, alignItems: "center" }}
    >
      {props.dots.map((dot, index) => (
        <Tappable
          key={dot.id}
          accessibilityRole="button"
          accessibilityLabel={`Sibling ${index + 1}`}
          accessibilityState={{ selected: dot.selected }}
          onPress={() => props.onSelect(dot.id)}
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: dot.selected ? "#6750A4" : "#C4C4C4",
          }}
        />
      ))}
    </View>
  );
}

export function Transcript({
  users,
  assistants,
  onStop,
  onCopyMarkdown,
  onReadAloud,
  onEditPrompt,
  onCommitEdit,
  onDeleteMessage,
  assistantModel,
  regenerateReply,
  focusMessageId,
  emptyContent,
  displayedErrorRunId,
  branches,
  onBranch,
  onSelectSibling,
  continuationText,
  omissionNote,
  lookFrame,
}: TranscriptProps) {
  const theme = useTheme();
  const { phone, width } = useWorkspaceLayout();
  const styles = useMemo(() => createStyles(theme.colors), [theme.colors]);
  const list = useRef<FlatList<TranscriptRow>>(null);
  const followLatest = useRef(true);
  const geometry = useRef({ height: 0, viewport: 0, offset: 0 });
  const followFrame = useRef<number | undefined>(undefined);
  const pendingOffset = useRef<number | undefined>(undefined);
  const [showLatest, setShowLatest] = useState(false);
  const [editing, setEditing] = useState<UserTranscriptMessage | null>(null);
  const [editText, setEditText] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (enabled) => {
        if (mounted) setReduceMotion(enabled);
      },
      () => {},
    );
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion,
    );
    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, []);
  const rows = mergeTranscriptRows(users, assistants);
  const focusedIndex = rows.findIndex((row) => row.id === focusMessageId);
  const focusAttempts = useRef(0);
  const focusRetry = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const updateLatest = useCallback(() => {
    const { height, viewport, offset } = geometry.current;
    setShowLatest(viewport > 0 && height - viewport - offset > 4);
  }, []);
  const cancelFollow = useCallback(() => {
    if (followFrame.current !== undefined)
      cancelAnimationFrame(followFrame.current);
    followFrame.current = undefined;
    pendingOffset.current = undefined;
  }, []);
  const scheduleFollow = useCallback(
    (animated = false) => {
      updateLatest();
      if (
        !followLatest.current ||
        lookFrame?.followReplies === false ||
        geometry.current.viewport <= 0
      )
        return;
      // Content measurement can precede FlatList's cell/layout bookkeeping.
      // Use its measured extent on the next frame instead of an estimated final cell.
      pendingOffset.current = Math.max(
        0,
        geometry.current.height - geometry.current.viewport,
      );
      if (followFrame.current !== undefined)
        cancelAnimationFrame(followFrame.current);
      followFrame.current = requestAnimationFrame(() => {
        followFrame.current = undefined;
        if (!followLatest.current || lookFrame?.followReplies === false) return;
        const offset = Math.max(
          0,
          geometry.current.height - geometry.current.viewport,
        );
        pendingOffset.current = offset;
        list.current?.scrollToOffset({ offset, animated });
        // Keep Latest available until an actual scroll confirms that it reached the end.
        updateLatest();
      });
    },
    [lookFrame?.followReplies, updateLatest],
  );
  useEffect(() => () => cancelFollow(), [cancelFollow]);
  useEffect(() => {
    focusAttempts.current = 0;
    if (focusMessageId) {
      if (focusedIndex >= 0) {
        followLatest.current = false;
        cancelFollow();
        list.current?.scrollToIndex({
          index: focusedIndex,
          animated: false,
          viewPosition: 0.5,
        });
      }
    } else {
      followLatest.current = true;
      scheduleFollow();
    }
    return () => clearTimeout(focusRetry.current);
  }, [focusMessageId, focusedIndex, cancelFollow, scheduleFollow]);
  const streaming = assistants.some((message) => message.status === "running");

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } =
        event.nativeEvent;
      const previousOffset = geometry.current.offset;
      const expectedOffset = pendingOffset.current;
      geometry.current = {
        height: contentSize.height,
        viewport: layoutMeasurement.height,
        offset: contentOffset.y,
      };
      const remaining =
        contentSize.height - layoutMeasurement.height - contentOffset.y;
      // A layout clamp or our requested movement is not a user leaving the end.
      if (
        contentOffset.y < previousOffset - 1 &&
        (expectedOffset === undefined ||
          Math.abs(contentOffset.y - expectedOffset) > 2)
      ) {
        followLatest.current = false;
        cancelFollow();
      } else if (remaining <= 4) {
        if (!focusMessageId || followLatest.current)
          followLatest.current = true;
        pendingOffset.current = undefined;
      }
      updateLatest();
    },
    [cancelFollow, focusMessageId, updateLatest],
  );

  const scrollLatest = useCallback(() => {
    followLatest.current = true;
    scheduleFollow(!reduceMotion);
  }, [reduceMotion, scheduleFollow]);

  return (
    <View style={styles.container}>
      {streaming && !phone ? (
        <View style={styles.liveBar}>
          <NativeActivity label="Generating response" />
          {onStop ? (
            <Tappable
              accessibilityRole="button"
              accessibilityLabel="Stop response"
              onPress={onStop}
              style={styles.stopButton}
            >
              <Text style={styles.stopText}>Stop</Text>
            </Tappable>
          ) : null}
        </View>
      ) : null}
      {continuationText ? (
        <Text accessibilityLabel="Continuation marker">{continuationText}</Text>
      ) : null}
      {omissionNote ? (
        <Text accessibilityLabel="Omitted turns">{omissionNote}</Text>
      ) : null}
      <FlatList
        ref={list}
        testID="chat-transcript-scroll"
        style={styles.list}
        data={rows}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TranscriptRowView
            item={item}
            errorDisplayed={
              item.role === "assistant" && item.runId === displayedErrorRunId
            }
            onCopyMarkdown={onCopyMarkdown}
            onReadAloud={onReadAloud}
            {...(branches?.[item.id] ? { branch: branches[item.id] } : {})}
            {...(onBranch
              ? {
                  onBranch: () =>
                    onBranch(
                      item.id,
                      item.role === "user"
                        ? item.text
                        : item.parts
                            .filter((part) => part.type === "text")
                            .map((part) =>
                              part.type === "text" ? part.text : "",
                            )
                            .join("\n"),
                    ),
                }
              : {})}
            {...(onSelectSibling
              ? {
                  onSelectSibling: (siblingId: string) =>
                    onSelectSibling(item.id, siblingId),
                }
              : {})}
            {...(assistantModel ? { assistantModel } : {})}
            {...(lookFrame ? { lookFrame } : {})}
            {...(onCommitEdit || onEditPrompt
              ? {
                  onEditPrompt: (message: UserTranscriptMessage) => {
                    if (onCommitEdit) {
                      setEditing(message);
                      setEditText(message.text);
                    } else {
                      if (onEditPrompt) onEditPrompt(message);
                      else notifyUnwired("Edit message");
                    }
                  },
                }
              : {})}
            {...(onDeleteMessage
              ? { onDelete: () => setDeletingId(item.id) }
              : {})}
            {...(item.id === regenerateReply?.messageId
              ? { onRegenerate: regenerateReply.onPress }
              : {})}
            highlighted={item.id === focusMessageId}
          />
        )}
        onScrollToIndexFailed={(info) => {
          if (!focusMessageId || focusAttempts.current++ >= 2) return;
          list.current?.scrollToOffset({
            offset: info.averageItemLength * info.index,
            animated: false,
          });
          focusRetry.current = setTimeout(
            () =>
              list.current?.scrollToIndex({
                index: info.index,
                animated: false,
                viewPosition: 0.5,
              }),
            100,
          );
        }}
        onScroll={onScroll}
        onScrollBeginDrag={() => {
          followLatest.current = false;
          cancelFollow();
        }}
        onLayout={(event) => {
          geometry.current.viewport = event.nativeEvent.layout.height;
          scheduleFollow();
        }}
        onContentSizeChange={(_width, height) => {
          geometry.current.height = height;
          scheduleFollow();
        }}
        scrollEventThrottle={16}
        contentContainerStyle={[
          styles.listContent,
          phone && { paddingHorizontal: width <= 340 ? 12 : 16, gap: 20 },
        ]}
        initialNumToRender={12}
        windowSize={7}
        ListEmptyComponent={function TranscriptEmpty() {
          // Must be a component, not a raw element: VirtualizedList
          // cloneElement()s the empty cell with onLayout, which a Fragment
          // element rejects (React dev warning -> error-toast overlay).
          return (
            <>
              {emptyContent ?? (
                <Text style={styles.empty}>
                  Your conversation will appear here.
                </Text>
              )}
            </>
          );
        }}
      />
      {showLatest ? (
        phone ? (
          <IconButton
            icon="arrow-down"
            size={22}
            mode="outlined"
            iconColor={theme.colors.onSurfaceVariant}
            accessibilityLabel="Scroll to latest message"
            onPress={scrollLatest}
            style={[
              styles.phoneLatestButton,
              focusMessageId ? styles.sourceLatestButton : undefined,
            ]}
          />
        ) : (
          <Tappable
            accessibilityRole="button"
            accessibilityLabel="Scroll to latest message"
            onPress={scrollLatest}
            style={[
              styles.latestButton,
              focusMessageId ? styles.sourceLatestButton : undefined,
            ]}
          >
            <Text style={styles.latestText}>Latest message ↓</Text>
          </Tappable>
        )
      ) : null}
      <Portal>
        <Dialog visible={editing !== null} onDismiss={() => setEditing(null)}>
          <Dialog.Title>Edit message</Dialog.Title>
          <Dialog.Content>
            <TextInput
              accessibilityLabel="Message text"
              multiline
              value={editText}
              onChangeText={setEditText}
              blurOnSubmit={!editReturnInsertsNewline()}
              submitBehavior={editReturnInsertsNewline() ? "newline" : "submit"}
              mode="outlined"
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setEditing(null)}>Cancel</Button>
            <Button
              onPress={() => {
                const message = editing;
                if (!message || !onCommitEdit) return;
                void Promise.resolve(onCommitEdit(message.id, editText)).then(
                  () => setEditing(null),
                );
              }}
            >
              Save
            </Button>
          </Dialog.Actions>
        </Dialog>
        <Dialog
          visible={deletingId !== null}
          onDismiss={() => setDeletingId(null)}
        >
          <Dialog.Title>{DELETE_MESSAGE_QUESTION}</Dialog.Title>
          <Dialog.Actions>
            <Button onPress={() => setDeletingId(null)}>Cancel</Button>
            <Button
              tone="danger"
              textColor={theme.colors.error}
              onPress={() => {
                const id = deletingId;
                if (!id || !onDeleteMessage) return;
                void Promise.resolve(onDeleteMessage(id))
                  .then(() => setDeletingId(null))
                  .catch((cause: unknown) =>
                    notifyFailure("Deleting the message", cause),
                  );
              }}
            >
              Delete
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

const createStyles = (colors: MD3Theme["colors"]) =>
  StyleSheet.create({
    container: { flex: 1, minHeight: 0, minWidth: 0 },
    list: { flex: 1, minHeight: 0, minWidth: 0 },
    listContent: { flexGrow: 1, gap: 12, padding: 16 },
    bubble: {
      maxWidth: "92%",
      borderRadius: 0,
      padding: 14,
      gap: 8,
      borderWidth: 1,
      borderColor: containerEdgeColor(colors),
    },
    userBubble: {
      alignSelf: "flex-end",
      backgroundColor: colors.primaryContainer,
    },
    phoneUserMessage: { alignSelf: "flex-end", maxWidth: "92%", gap: 2 },
    // The copy action already supplies separation before the next reply.
    phoneUserMessageWithActions: { marginBottom: -12 },
    userRow: {
      alignSelf: "flex-end",
      maxWidth: "92%",
      flexDirection: "row",
      alignItems: "flex-end",
      gap: 8,
    },
    userColumn: { flexShrink: 1, gap: 2 },
    personAvatar: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primary,
    },
    userDetail: { textAlign: "right" },
    userActions: { flexDirection: "row", justifyContent: "flex-end" },
    phoneUserCopy: {
      alignSelf: "flex-end",
      width: 44,
      height: 44,
      margin: 0,
    },
    // Icon-only actions never need a second line on a phone.
    phoneMessageActionsRow: { flexWrap: "nowrap", gap: 0 },
    phoneMessageActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 4,
    },
    sourceBubble: { borderWidth: 2, borderColor: colors.primary },
    assistantBubble: {
      alignSelf: "flex-start",
      backgroundColor: colors.elevation.level1,
    },
    body: { color: colors.onSurface, fontSize: 16, lineHeight: 23 },
    reasoning: {
      borderLeftWidth: 2,
      borderLeftColor: colors.outline,
      paddingLeft: 8,
    },
    reasoningLabel: {
      color: colors.onSurfaceVariant,
      fontSize: 11,
      textTransform: "uppercase",
    },
    detail: { color: colors.onSurfaceVariant, fontSize: 14 },
    status: { color: colors.onSurfaceVariant, fontSize: 13, marginTop: 2 },
    liveBar: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
    },
    liveText: { color: colors.onSurfaceVariant, fontSize: 14 },
    stopButton: { paddingHorizontal: 12, paddingVertical: 7 },
    stopText: { color: colors.error, fontWeight: "600" },
    latestButton: {
      position: "absolute",
      alignSelf: "center",
      bottom: 16,
      borderRadius: 18,
      paddingHorizontal: 14,
      paddingVertical: 9,
      backgroundColor: colors.primary,
    },
    latestText: { color: colors.onPrimary, fontSize: 14 },
    phoneLatestButton: {
      position: "absolute",
      alignSelf: "center",
      bottom: 12,
      width: 44,
      height: 44,
      margin: 0,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: containerEdgeColor(colors),
      backgroundColor: colors.surface,
    },
    sourceLatestButton: { position: "relative", bottom: 0, marginVertical: 8 },
    empty: {
      alignSelf: "center",
      color: colors.onSurfaceVariant,
      backgroundColor: colors.surface,
      padding: 12,
      borderRadius: 8,
      marginTop: 32,
    },
  });
