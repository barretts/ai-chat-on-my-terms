import { CLOUD_COMPATIBLE_PRESETS } from "@locallab/providers/cloud-compatible";
import { GEMINI_ORIGIN } from "@locallab/providers/gemini";
import { MISTRAL_ORIGIN } from "@locallab/providers/mistral";
import { DEFAULT_RESPONSES_ENDPOINT } from "@locallab/providers/openai-first-run";
import { chatConnectionKind, cloudConnectionKind } from "./index";
import { REMOTE_EXPLANATION } from "./remote-knobs";

export const ON_DEVICE_TARGET = "on-device";
export const ON_DEVICE_ENGINE_LABEL = "Engine: GGUF";

export type ServerStatus = "Ready" | "Action Required";

export type NewMessageServer =
  | { route: "on-device"; engine: "GGUF" }
  | { route: "server"; id: string };

export interface DeviceLink {
  cablePresent: boolean;
  relayPresent: boolean;
  active: "usb" | "relay" | null;
}

export const NO_DEVICE_LINK: DeviceLink = {
  cablePresent: false,
  relayPresent: false,
  active: null,
};

export const USB_EXPLANATION = "Cable to a Mac — no Wi-Fi needed.";

export interface AddServerRow {
  id: string;
  title: string;
  detail: string;
  kind: string;
  host: string;
  transport: "lan" | "usb" | "cloud";
}

export interface AddServerSheet {
  title: string;
  localHeading: string;
  local: readonly AddServerRow[];
  cloudHeading: string;
  cloud: readonly AddServerRow[];
  usbExplanation: string;
  remoteExplanation: string;
  activeLink: string | null;
}

const LOCAL_ROWS: readonly AddServerRow[] = [
  {
    id: "lm-studio",
    title: "LM Studio",
    detail: "Desktop app on this Wi-Fi.",
    kind: "lm-studio",
    host: "",
    transport: "lan",
  },
  {
    id: "lm-studio-usb",
    title: "LM Studio via USB",
    detail: USB_EXPLANATION,
    kind: "lm-studio",
    host: "",
    transport: "usb",
  },
  {
    id: "ollama",
    title: "Ollama",
    detail: "Local models, free to use.",
    kind: "ollama",
    host: "",
    transport: "lan",
  },
  {
    id: "omlx",
    title: "oMLX",
    detail: "Apple Silicon MLX server.",
    kind: "omlx",
    host: "",
    transport: "lan",
  },
  {
    id: "jan",
    title: "JAN AI",
    detail: "Local models from the JAN AI app.",
    kind: "jan",
    host: "",
    transport: "lan",
  },
  {
    id: "unsloth",
    title: "Unsloth",
    detail: "Unsloth Desktop on your computer.",
    kind: "unsloth",
    host: "",
    transport: "lan",
  },
];

const CLOUD_ENDPOINTS = [
  { id: "openai", title: "OpenAI", endpoint: DEFAULT_RESPONSES_ENDPOINT },
  {
    id: "anthropic",
    title: "Anthropic",
    endpoint: "https://api.anthropic.com",
  },
  { id: "gemini", title: "Gemini", endpoint: GEMINI_ORIGIN },
  { id: "mistral", title: "Mistral", endpoint: MISTRAL_ORIGIN },
  {
    id: "openrouter",
    title: "OpenRouter",
    endpoint: CLOUD_COMPATIBLE_PRESETS.openrouter,
  },
  {
    id: "deepseek",
    title: "DeepSeek",
    endpoint: CLOUD_COMPATIBLE_PRESETS.deepseek,
  },
  { id: "zai", title: "Z.ai", endpoint: CLOUD_COMPATIBLE_PRESETS.zai },
  {
    id: "vercel-gateway",
    title: "Vercel Gateway",
    endpoint: CLOUD_COMPATIBLE_PRESETS["vercel-gateway"],
  },
] as const;

/** Only kinds with a chat adapter can answer. */
export function canAnswerChats(kind: string): boolean {
  return chatConnectionKind(kind) !== undefined;
}

function originOf(endpoint: string): string {
  return new URL(endpoint).origin;
}

const CLOUD_ROWS: readonly AddServerRow[] = CLOUD_ENDPOINTS.map((row) => ({
  id: row.id,
  title: row.title,
  detail: "Your API key stays on this device.",
  kind: row.id,
  host: originOf(row.endpoint),
  transport: "cloud" as const,
}));

export function activeLinkNote(link: DeviceLink): string | null {
  if (!link.cablePresent || !link.relayPresent) return null;
  if (link.active === "usb")
    return "USB cable is active. The remote relay is not used while the cable is connected.";
  if (link.active === "relay")
    return "Remote relay is active. The USB cable is not used while the relay is connected.";
  return "A USB cable and a remote relay are both connected. Only one route is used at a time.";
}

export function addServerSheet(
  link: DeviceLink = NO_DEVICE_LINK,
): AddServerSheet {
  return {
    title: "Local Wi-Fi, USB, or a cloud provider.",
    localHeading: "On your network",
    local: LOCAL_ROWS,
    cloudHeading: "Your cloud accounts",
    cloud: CLOUD_ROWS,
    usbExplanation: USB_EXPLANATION,
    remoteExplanation: REMOTE_EXPLANATION,
    activeLink: activeLinkNote(link),
  };
}

export function draftForSheetRow(
  rowId: string,
  host?: string,
): {
  name: string;
  kind: string;
  host: string;
  transport: "lan" | "usb" | "cloud";
} {
  const sheet = addServerSheet();
  const row = [...sheet.local, ...sheet.cloud].find(
    (item) => item.id === rowId,
  );
  if (!row) throw new Error("That server kind is not on the add-server sheet.");
  if (row.transport === "cloud")
    return {
      name: row.title,
      kind: row.kind,
      host: row.host,
      transport: "cloud",
    };
  return {
    name: row.title,
    kind: row.kind,
    host: host?.trim() ?? "",
    transport: row.transport,
  };
}

export function serverForNewMessage(
  connections: readonly { id: string }[],
  checkedTarget: string,
): NewMessageServer {
  if (
    checkedTarget !== ON_DEVICE_TARGET &&
    connections.some((item) => item.id === checkedTarget)
  )
    return { route: "server", id: checkedTarget };
  return { route: "on-device", engine: "GGUF" };
}

export function newMessageTargetLabel(
  connections: readonly { id: string; name: string }[],
  checkedTarget: string,
): string {
  const target = serverForNewMessage(connections, checkedTarget);
  if (target.route === "on-device") return "New messages use this device.";
  const name =
    connections.find((item) => item.id === target.id)?.name ??
    "the checked server";
  return `New messages use ${name}.`;
}

/** What the chat can answer the next message with, as the chat itself decides it. */
export interface AnswerReadiness {
  /**
   * What answers when no saved server is checked: a model on this device, the
   * server model the open chat already uses, or nothing.
   */
  withoutServer: "device" | "chat" | "none";
  chatModelName?: string;
  /** Model chosen in Model Selection, by saved server id. */
  serverModels: Readonly<Record<string, string>>;
}

/**
 * The status line at the top of SERVER. Ready is claimed only when something
 * can answer; otherwise the line says what to do next.
 */
export function newMessageStatus(input: {
  tested: ServerStatus;
  /**
   * With a kind, a server that has no chat adapter is reported as unable to
   * answer. key says whether a cloud provider's API key is saved and readable.
   */
  connections: readonly {
    id: string;
    name: string;
    kind?: string;
    key?: "saved" | "none" | "unreadable";
  }[];
  checkedTarget: string;
  /** Left out by callers that cannot know; the line then only names the target. */
  readiness?: AnswerReadiness;
  /**
   * Where the line is shown. Settings has the server rows right under it;
   * the chat composer does not, so its wording names Settings instead.
   */
  place?: "settings" | "chat";
}): { status: ServerStatus; detail: string } {
  const inChat = input.place === "chat";
  const label = newMessageTargetLabel(input.connections, input.checkedTarget);
  const readiness = input.readiness;
  if (!readiness) return { status: input.tested, detail: label };
  const target = serverForNewMessage(input.connections, input.checkedTarget);
  if (target.route === "server") {
    const checked = input.connections.find((item) => item.id === target.id);
    const name = checked?.name ?? "the checked server";
    if (checked?.kind !== undefined && !canAnswerChats(checked.kind))
      return {
        status: "Action Required",
        detail: `${name} cannot answer chats in this version. Check another server or this device.`,
      };
    // A cloud provider answers nothing without its key, model or not.
    if (
      checked?.kind !== undefined &&
      cloudConnectionKind(checked.kind) &&
      checked.key !== undefined &&
      checked.key !== "saved"
    )
      return {
        status: "Action Required",
        detail:
          checked.key === "none"
            ? `${name} needs an API key. ${
                inChat ? "Enter it in Settings." : "Tap Edit to enter it."
              }`
            : `The API key for ${name} is not available. ${
                inChat
                  ? "Enter it again in Settings."
                  : "Tap Edit to enter it again."
              }`,
      };
    if (readiness.serverModels[target.id])
      return { status: input.tested, detail: label };
    return {
      status: "Action Required",
      detail: `Choose a model for ${name} in Model Selection.`,
    };
  }
  if (readiness.withoutServer === "device")
    return { status: input.tested, detail: label };
  if (readiness.withoutServer === "chat")
    return {
      status: input.tested,
      detail: `This chat uses ${readiness.chatModelName ?? "a saved server"}.`,
    };
  return {
    status: "Action Required",
    detail: `Nothing can answer yet. Download a model in Model Selection, or ${
      input.connections.length
        ? inChat
          ? "check a server in Settings"
          : "check a server below"
        : "add a server"
    }.`,
  };
}

/**
 * Why the composer cannot send, in the words Settings uses for the same
 * state, or null when something can answer.
 */
export function sendBlockedReason(
  input: Omit<Parameters<typeof newMessageStatus>[0], "tested" | "place">,
): string | null {
  const line = newMessageStatus({ ...input, tested: "Ready", place: "chat" });
  return line.status === "Action Required" ? line.detail : null;
}

/**
 * What the editor offers after a server is saved: the one step left before
 * it can answer. Nothing when a model is already chosen, when the server
 * cannot answer chats, or when a cloud provider still needs its key (the
 * save message already asks for that).
 */
export function savedServerNextStep(input: {
  connection: {
    id: string;
    name: string;
    kind: string;
    key: "saved" | "none" | "unreadable";
  };
  readiness: AnswerReadiness | undefined;
}): { sentence: string; action: string } | null {
  const { connection, readiness } = input;
  if (!readiness || !canAnswerChats(connection.kind)) return null;
  if (cloudConnectionKind(connection.kind) && connection.key !== "saved")
    return null;
  if (readiness.serverModels[connection.id]) return null;
  return {
    sentence: `One step left: choose a model for ${connection.name}.`,
    action: "Choose a model",
  };
}

/**
 * What the delete confirmation says: the server by name, and what goes with
 * it. Only what this server actually has saved is listed.
 */
export function deleteServerConfirmation(server: {
  name: string;
  hasKey: boolean;
  hasHeaders: boolean;
  modelId?: string | undefined;
}): { title: string; body: string } {
  const name = server.name.trim() || "this server";
  const lost = [
    ...(server.hasKey ? ["its saved API key"] : []),
    ...(server.hasHeaders ? ["its custom header values"] : []),
    server.modelId
      ? `the model chosen for it (${server.modelId})`
      : "any model chosen for it",
  ];
  const list =
    lost.length > 1
      ? `${lost.slice(0, -1).join(", ")} and ${lost.at(-1)}`
      : lost[0];
  return {
    title: `Delete ${name}?`,
    body: `This removes ${name} from this device, along with ${list}. Your chats are kept. This cannot be undone.`,
  };
}

export function applyServerTests(input: {
  checkedTarget: string;
  results: readonly { id: string; ok: boolean }[];
}): { checkedTarget: string; status: ServerStatus } {
  return {
    checkedTarget: input.checkedTarget,
    status: input.results.some((result) => !result.ok)
      ? "Action Required"
      : "Ready",
  };
}

export function visibleTarget(
  connections: readonly { id: string }[],
  stored: string,
): string {
  if (stored === ON_DEVICE_TARGET) return ON_DEVICE_TARGET;
  return connections.some((item) => item.id === stored)
    ? stored
    : ON_DEVICE_TARGET;
}

export function hostEditedByPencil(
  connections: readonly { id: string; host: string }[],
  id: string,
): string | null {
  return connections.find((item) => item.id === id)?.host ?? null;
}

export function targetForRow(rowId: string): string | null {
  if (rowId === "on-device") return ON_DEVICE_TARGET;
  if (rowId.startsWith("server:")) return rowId.slice("server:".length);
  return null;
}
