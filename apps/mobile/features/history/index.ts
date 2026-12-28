import type {
  ConversationHistoryPort,
  HistoryConversation,
} from "@locallab/chat/conversation-library";

export type { ConversationHistoryPort, HistoryConversation };

export type HistoryView = "recent" | "archived";

export interface HomePersona {
  readonly id: string;
  readonly name: string;
  readonly photoUri?: string;
}

export interface HomeFolder {
  readonly id: string;
  readonly name: string;
}

export interface HistoryFeatureProps {
  readonly history: ConversationHistoryPort;
  readonly currentConversationId: string;
  /** True while a reply is streaming in the current conversation. */
  readonly working?: boolean;
  readonly onOpenConversation: (conversationId: string) => void;
  /** The chat screen owns deletion so it can stop a stream and replace the open chat. */
  readonly onDeleteConversation: (conversationId: string) => Promise<void>;
  readonly onClose: () => void;
  readonly onOpenLibrary?: () => void;
  readonly onOpenSettings?: () => void;
  readonly onStartSoloChat?: () => void;
  readonly onStartGroup?: () => void;
  readonly onOpenArena?: () => void;
  readonly loadPersonas?: () => Promise<readonly HomePersona[]>;
  readonly onOpenPersona?: (personaId: string) => void;
  readonly onCreatePersona?: () => void;
  readonly loadFolders?: () => Promise<readonly HomeFolder[]>;
  readonly onMoveToFolder?: (
    conversationIds: readonly string[],
    folderId: string,
  ) => Promise<void>;
  readonly onRenameConversation?: (
    conversationId: string,
    title: string,
  ) => Promise<void>;
  /** Resolves a stored avatar attachment id to a displayable local URI. */
  readonly resolveAvatarUri?: (
    attachmentId: string,
  ) => Promise<string | undefined>;
  readonly now?: () => Date;
}

export function historyDisplayTitle(conversation: {
  title: string | null;
}): string {
  return conversation.title?.trim() || "New chat";
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function startOfDay(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
}

/** Short, scannable list date in the device's local time: "9:05 AM", "Yesterday", "Mon", "Sep 27", "Sep 27, 2025". */
export function formatHistoryDate(
  iso: string | null | undefined,
  now: Date,
): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days <= 0) {
    const hours = date.getHours();
    const minutes = date.getMinutes().toString().padStart(2, "0");
    return `${hours % 12 || 12}:${minutes} ${hours < 12 ? "AM" : "PM"}`;
  }
  if (days === 1) return "Yesterday";
  if (days < 7) return WEEKDAYS[date.getDay()] ?? "";
  const monthDay = `${MONTHS[date.getMonth()]} ${date.getDate()}`;
  return date.getFullYear() === now.getFullYear()
    ? monthDay
    : `${monthDay}, ${date.getFullYear()}`;
}

export function historyRowDate(
  conversation: HistoryConversation,
): string | null {
  return (
    conversation.lastUsedAt ?? conversation.updatedAt ?? conversation.createdAt
  );
}

/** One sentence VoiceOver reads for a history row. */
export function historyRowLabel(
  conversation: HistoryConversation,
  options: { current: boolean; now: Date },
): string {
  const date = formatHistoryDate(historyRowDate(conversation), options.now);
  return [
    historyDisplayTitle(conversation),
    // The visible group icon is decorative; VoiceOver learns the kind here.
    conversation.kind === "group" ? "group chat" : null,
    options.current ? "open now" : null,
    date || null,
    conversation.preview ?? "no messages yet",
  ]
    .filter(Boolean)
    .join(", ");
}

export function deleteConfirmationText(input: {
  title: string;
  current: boolean;
  working: boolean;
}): string {
  return [
    `Delete "${input.title}" for good? Its messages and attachments will be removed from this phone.`,
    "Saved memories stay in Memory.",
    input.current
      ? input.working
        ? "The reply being written will stop, and a new empty chat will take its place."
        : "A new empty chat will take its place."
      : null,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Which row, if any, is showing its actions or the delete confirmation. */
export type HistoryRowState =
  | { readonly kind: "idle" }
  | { readonly kind: "actions"; readonly id: string }
  | { readonly kind: "confirm-delete"; readonly id: string };

export type HistoryRowEvent =
  | { readonly type: "toggle-actions"; readonly id: string }
  | { readonly type: "request-delete"; readonly id: string }
  | { readonly type: "dismiss" };

export const IDLE_ROW: HistoryRowState = { kind: "idle" };

export function historyRowReducer(
  state: HistoryRowState,
  event: HistoryRowEvent,
): HistoryRowState {
  switch (event.type) {
    case "toggle-actions":
      return state.kind !== "idle" && state.id === event.id
        ? IDLE_ROW
        : { kind: "actions", id: event.id };
    case "request-delete":
      return { kind: "confirm-delete", id: event.id };
    case "dismiss":
      return IDLE_ROW;
  }
}

/**
 * What "New chat" should do right now. Never silently ignore the tap: a streaming reply
 * asks first, and an already-empty chat just says so instead of stacking blank chats.
 */
export type NewChatPlan = "confirm-stop" | "already-new" | "create";

export function planNewChat(input: {
  working: boolean;
  messageCount: number;
}): NewChatPlan {
  if (input.working) return "confirm-stop";
  if (input.messageCount === 0) return "already-new";
  return "create";
}

/** Unsent drafts kept per conversation for this app session. */
export class DraftShelf {
  private readonly drafts = new Map<string, string>();

  put(conversationId: string, text: string): void {
    if (text.trim()) this.drafts.set(conversationId, text);
    else this.drafts.delete(conversationId);
  }

  get(conversationId: string): string {
    return this.drafts.get(conversationId) ?? "";
  }

  has(conversationId: string): boolean {
    return this.drafts.has(conversationId);
  }

  forget(conversationId: string): void {
    this.drafts.delete(conversationId);
  }
}

export type HomePile = "chats" | "groups";
export type HomeHeaderMode = "browse" | "search" | "select";

/** Cold open is the chat list. Settings is not on the way there. */
export function coldOpenHome(): {
  pile: "chats";
  mode: "browse";
  screenTitle: null;
  requiresSettings: false;
} {
  return {
    pile: "chats",
    mode: "browse",
    screenTitle: null,
    requiresSettings: false,
  };
}

export const HOME_OVERFLOW = [
  { id: "search", label: "Search" },
  { id: "select", label: "Select" },
  { id: "arena", label: "Arena mode" },
  { id: "new-group", label: "New Group Chat" },
] as const;

export function homeOverflowItems(): readonly {
  id: string;
  label: string;
}[] {
  return HOME_OVERFLOW;
}

export const SEARCH_PLACEHOLDER = "Search conversations…";

export const EMPTY_GROUPS = {
  title: "No group chats yet",
  explanation:
    "Start a multi-persona conversation to chat with several AIs together.",
  action: "+ New Group Chat",
} as const;

export function homeFab(pile: HomePile): {
  label: "Chat" | "Group";
  action: "solo-chat" | "new-group";
  icon: "message" | "account-plus";
} {
  return pile === "groups"
    ? { label: "Group", action: "new-group", icon: "account-plus" }
    : { label: "Chat", action: "solo-chat", icon: "message" };
}

export function rowsForPile<T extends { kind: "solo" | "group" }>(
  rows: readonly T[],
  pile: HomePile,
): T[] {
  return rows.filter((row) =>
    pile === "groups" ? row.kind === "group" : row.kind !== "group",
  );
}

export function filterHomeQuery<
  T extends { title: string | null; preview: string | null },
>(rows: readonly T[], query: string): T[] {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return [...rows];
  return rows.filter((row) => {
    const title = (row.title ?? "").toLocaleLowerCase();
    const preview = (row.preview ?? "").toLocaleLowerCase();
    return title.includes(needle) || preview.includes(needle);
  });
}

/** The date in the device's locale, for example 9/28/26 or 28/09/2026. */
export function formatHistoryDayMonthYear(
  iso: string | null | undefined,
  display: { locale?: string; timeZone?: string } = {},
): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(display.locale, {
    dateStyle: "short",
    ...(display.timeZone ? { timeZone: display.timeZone } : {}),
  });
}

export function enterHomeMode(mode: HomeHeaderMode): {
  mode: HomeHeaderMode;
  keyboard: "down" | "unchanged";
} {
  return { mode, keyboard: mode === "select" ? "down" : "unchanged" };
}

export function toggleSelection(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

export function selectAllIds(ids: readonly string[]): string[] {
  return [...ids];
}

export function selectionCountLabel(count: number): string {
  return `${count} selected`;
}

export function selectionDeletePrompt(count: number): string {
  return count === 1
    ? "Delete this chat for good? Its messages and attachments will be removed from this phone. Saved memories stay in Memory."
    : `Delete ${count} chats for good? Their messages and attachments will be removed from this phone. Saved memories stay in Memory.`;
}

export function deleteSelectedRows<T extends { id: string }>(
  rows: readonly T[],
  ids: readonly string[],
  confirmed: boolean,
): T[] {
  if (!confirmed) return [...rows];
  const drop = new Set(ids);
  return rows.filter((row) => !drop.has(row.id));
}

export function planSelectionMove(
  ids: readonly string[],
  folderId: string,
): { ids: string[]; folderId: string } {
  return { ids: [...ids], folderId };
}

export function rowMenuActions(
  mode: HomeHeaderMode,
): readonly ("Rename" | "Archive" | "Delete")[] {
  if (mode === "select") return [];
  return ["Rename", "Archive", "Delete"];
}

export function archiveStaysOutsideSelect(mode: HomeHeaderMode): boolean {
  return mode !== "select" && rowMenuActions(mode).includes("Archive");
}

export function personaStripTarget(
  id: string,
):
  | { screen: "personas"; personaId: string }
  | { screen: "personas"; create: true } {
  if (id === "new") return { screen: "personas", create: true };
  return { screen: "personas", personaId: id };
}

/** Group rows reopen through the existing group thread route. */
export function groupRowOpenPlan(conversation: {
  id: string;
  kind: "solo" | "group";
}):
  | { kind: "solo"; conversationId: string }
  | { kind: "group"; pathname: "/group-chat"; conversationId: string } {
  if (conversation.kind === "group") {
    return {
      kind: "group",
      pathname: "/group-chat",
      conversationId: conversation.id,
    };
  }
  return { kind: "solo", conversationId: conversation.id };
}

export function groupRowMark(conversation: {
  kind: "solo" | "group";
  avatarAttachmentId: string | null;
  personaPhotoAttachmentId: string | null;
}): "photo" | "group" | "initial" {
  const photo =
    conversation.avatarAttachmentId ??
    (conversation.kind === "solo"
      ? conversation.personaPhotoAttachmentId
      : null);
  if (photo) return "photo";
  if (conversation.kind === "group") return "group";
  return "initial";
}
