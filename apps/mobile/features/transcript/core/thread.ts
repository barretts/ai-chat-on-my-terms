import type {
  AssistantTranscriptMessage,
  UserTranscriptMessage,
} from "./index";
import { openVoiceControl } from "../../voice/call";

export const DELETE_MESSAGE_QUESTION =
  "Are you sure you want to delete this message?";

export const READ_ALOUD_ENTRY = "read-aloud" as const;

export function messageActionIds(
  role: "user" | "assistant",
): readonly string[] {
  return role === "user"
    ? ["edit", "branch", "delete"]
    : ["copy", "speak", "regenerate", "branch", "delete"];
}

export interface BranchSibling {
  id: string;
  text: string;
}

export interface BranchState {
  siblings: readonly BranchSibling[];
  selectedId: string;
}

/** Branch keeps the original sibling and adds another. Nothing is removed. */
export function branchFromMessage(
  original: { id: string; text: string },
  sibling: BranchSibling,
  current?: BranchState,
): BranchState {
  const siblings = current?.siblings.some((item) => item.id === original.id)
    ? current.siblings
    : [{ id: original.id, text: original.text }, ...(current?.siblings ?? [])];
  const next = siblings.some((item) => item.id === sibling.id)
    ? siblings
    : [...siblings, sibling];
  return { siblings: next, selectedId: sibling.id };
}

export function selectSibling(
  state: BranchState,
  siblingId: string,
): BranchState {
  if (!state.siblings.some((item) => item.id === siblingId)) return state;
  return { ...state, selectedId: siblingId };
}

export function visibleSibling(state: BranchState): BranchSibling {
  return (
    state.siblings.find((item) => item.id === state.selectedId) ??
    state.siblings[0]!
  );
}

export function siblingDots(
  state: BranchState,
): { id: string; selected: boolean }[] {
  return state.siblings.map((item) => ({
    id: item.id,
    selected: item.id === state.selectedId,
  }));
}

export function editReturnInsertsNewline(): true {
  return true;
}

export function saveMessageInPlace<T extends { id: string; text: string }>(
  messages: readonly T[],
  id: string,
  text: string,
): T[] {
  return messages.map((message) =>
    message.id === id ? { ...message, text } : message,
  );
}

export function deleteMessageIfConfirmed<T extends { id: string }>(
  messages: readonly T[],
  id: string,
  confirmed: boolean,
): T[] {
  if (!confirmed) return [...messages];
  return messages.filter((message) => message.id !== id);
}

export function copyPayload(text: string): string {
  return text;
}

export function speakRequest(text: string): {
  entry: typeof READ_ALOUD_ENTRY;
  text: string;
} {
  return { entry: READ_ALOUD_ENTRY, text };
}

export function replaceAssistantText(
  message: AssistantTranscriptMessage,
  next: string,
): AssistantTranscriptMessage {
  const kept = message.parts.filter((part) => part.type !== "text");
  return { ...message, parts: [...kept, { type: "text", text: next }] };
}

export function truncateModelLabel(label: string, max = 18): string {
  const trimmed = label.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, Math.max(1, max - 1))}…`;
}

export function visibleModelLabel(
  message: { role: "user" | "assistant"; modelId?: string; modelName?: string },
  fallback?: { modelId?: string; modelName?: string },
): string | null {
  if (message.role !== "assistant") return null;
  const name = message.modelName || fallback?.modelName || "";
  const id = message.modelId || fallback?.modelId || "";
  const label = name || id;
  return label ? truncateModelLabel(label) : null;
}

export function formatMessageTimestamp(iso: string | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day}/${month}/${date.getFullYear()} ${hours % 12 || 12}:${minutes} ${hours < 12 ? "AM" : "PM"}`;
}

export interface ConnectionFailure {
  host: string;
  port: string;
  path: string;
  detail: string;
  localNetwork: boolean;
}

export function isLocalNetworkDenial(message: string): boolean {
  return /local network|localnetwork|nslocalnetwork|permission.*denied/i.test(
    message,
  );
}

export function shouldShowConnectionBanner(
  message: string,
  endpoint: string | undefined,
): boolean {
  if (!endpoint || !message.trim()) return false;
  return /timeout|timed out|connection|socket|econn|network|unreachable|failed to fetch/i.test(
    message,
  );
}

export function connectionFailureFromEndpoint(
  endpoint: string,
  message: string,
): ConnectionFailure | null {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (!url.hostname) return null;
  const port = url.port || (url.protocol === "https:" ? "443" : "80");
  const path = `${url.pathname}${url.search}` || "/";
  const detail = `${message.trim()} host: ${url.hostname}, port: ${port}, path: ${path}`;
  return {
    host: url.hostname,
    port,
    path,
    detail,
    localNetwork: isLocalNetworkDenial(message),
  };
}

export function connectionCopyText(failure: ConnectionFailure): string {
  return failure.detail;
}

export function dismissConnectionDialog(view: {
  banner: boolean;
  dialog: boolean;
}): { banner: boolean; dialog: boolean } {
  return { banner: view.banner, dialog: false };
}

export const LOCAL_NETWORK_COPY =
  "Local Network access may be blocked. Go to Settings → this app → Local Network and enable it.";

export function localNetworkBannerCopy(): string {
  return LOCAL_NETWORK_COPY;
}

export function localNetworkSettingsTarget(): "system-app-settings" {
  return "system-app-settings";
}

/** Voice opens the call when a speaking voice is ready, and the setup sheet until then. */
export function voiceEntry(speakingReady: boolean): {
  step: "setup" | "call";
  mountsCall: boolean;
} {
  const step = openVoiceControl(speakingReady);
  return { step, mountsCall: step === "call" };
}

export interface TitleCardContent {
  title: string;
  personaName: string;
  modelName: string;
  modelId: string;
  closesOnTapAway: true;
}

export function titleCardContent(input: {
  title: string;
  personaName: string;
  modelName: string;
  modelId: string;
}): TitleCardContent {
  return { ...input, closesOnTapAway: true };
}

export const THREAD_OVERFLOW = [
  { id: "chat-settings", label: "Chat Settings", panel: "settings" },
  { id: "appearance", label: "Customize Chat", panel: "settings" },
  { id: "settings", label: "Settings", panel: "settings" },
  { id: "quick-support", label: "Quick Support", panel: "settings" },
  { id: "export", label: "Export & Share", panel: null },
] as const;

export function threadOverflowItems(): readonly {
  id: string;
  label: string;
  panel: "settings" | null;
}[] {
  return THREAD_OVERFLOW;
}

export function threadOverflowShowsDot(hasChatOverride: boolean): boolean {
  return hasChatOverride;
}

/** Settings already owns support. Quick Support uses that same destination. */
export function settingsSupportDestination(): {
  panel: "settings";
  section: "support";
} {
  return { panel: "settings", section: "support" };
}

export function quickSupportDestination(): {
  panel: "settings";
  section: "support";
} {
  return settingsSupportDestination();
}

export interface ToolPillModel {
  id: "think" | "search" | "code";
  label: string;
  active: boolean;
  sendsSearch: boolean;
  runsCode: boolean;
  explanation?: string;
}

export function searchToolPill(input: {
  webSearch: boolean;
  searxng: boolean;
}): ToolPillModel {
  const active = input.webSearch || input.searxng;
  return active
    ? {
        id: "search",
        label: "Search",
        active: true,
        sendsSearch: true,
        runsCode: false,
      }
    : {
        id: "search",
        label: "Search",
        active: false,
        sendsSearch: false,
        runsCode: false,
        explanation:
          "Turn on web search or SearXNG before this turn can search.",
      };
}

export function codeToolPill(input: { sandbox: boolean }): ToolPillModel {
  return input.sandbox
    ? {
        id: "code",
        label: "Code",
        active: true,
        sendsSearch: false,
        runsCode: true,
      }
    : {
        id: "code",
        label: "Code",
        active: false,
        sendsSearch: false,
        runsCode: false,
        explanation: "Turn on the code sandbox before this turn can run code.",
      };
}

export function thinkToolPill(input: { think: boolean }): ToolPillModel {
  return input.think
    ? {
        id: "think",
        label: "Think",
        active: true,
        sendsSearch: false,
        runsCode: false,
      }
    : {
        id: "think",
        label: "Think",
        active: false,
        sendsSearch: false,
        runsCode: false,
        explanation: "Thinking is off for this turn.",
      };
}

export function buildToolPills(input: {
  webSearch: boolean;
  searxng: boolean;
  sandbox: boolean;
  think: boolean;
}): ToolPillModel[] {
  return [thinkToolPill(input), searchToolPill(input), codeToolPill(input)];
}

export async function annotateTranscriptFacts(
  db: {
    getAllAsync<T>(sql: string, ...params: unknown[]): Promise<T[]>;
  },
  conversationId: string,
  transcript: {
    users: UserTranscriptMessage[];
    assistants: AssistantTranscriptMessage[];
  },
): Promise<{
  users: UserTranscriptMessage[];
  assistants: AssistantTranscriptMessage[];
}> {
  try {
    const rows = await db.getAllAsync<{
      id: string;
      created_at: string | null;
      model_id: string | null;
    }>(
      `SELECT m.id AS id, m.created_at AS created_at, v.model_id AS model_id
       FROM messages m
       LEFT JOIN response_variants v ON v.message_id = m.id AND v.selected = 1
       WHERE m.conversation_id = ?`,
      conversationId,
    );
    const byId = new Map(rows.map((row) => [row.id, row]));
    return {
      users: transcript.users.map((user) => {
        const fact = byId.get(user.id);
        return fact?.created_at
          ? { ...user, createdAt: fact.created_at }
          : user;
      }),
      assistants: transcript.assistants.map((assistant) => {
        const fact = byId.get(assistant.id);
        if (!fact) return assistant;
        return {
          ...assistant,
          ...(fact.created_at ? { createdAt: fact.created_at } : {}),
          ...(fact.model_id ? { modelId: fact.model_id } : {}),
        };
      }),
    };
  } catch {
    return transcript;
  }
}
