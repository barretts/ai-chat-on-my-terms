import {
  SEARCH_OFF_MESSAGE,
  SHORTCUT_PATHS,
  SHORTCUT_SCHEME,
  TWEET_LENGTH,
  allowedShortcutQuery,
  type ShortcutActionName,
  type ShortcutPath,
} from "./catalog";

export interface ShortcutModel {
  id: string;
  name: string;
  place: "local" | "lan" | "cloud";
  connectionId?: string;
}

export interface ShortcutCompletion {
  prompt: string;
  model: ShortcutModel;
  maxChars?: number;
}

export interface ShortcutVoiceOpen {
  onDevice: boolean;
  prompt: string;
  persona?: string;
  conversationId?: string;
}

export interface ShortcutPorts {
  pickModel(place: "local" | "remote"): Promise<ShortcutModel | null>;
  complete(input: ShortcutCompletion): Promise<string>;
  search(query: string): Promise<string>;
  searchConfigured(): Promise<boolean>;
  copy(text: string): Promise<void>;
  speak(text: string): Promise<void>;
  openApp(): Promise<void>;
  openVoice(input: ShortcutVoiceOpen): Promise<void>;
  publishNews(text: string): Promise<void>;
}

export type ShortcutOutcome =
  | {
      status: "done";
      action: ShortcutActionName;
      text: string;
      spoken: boolean;
      opensApp: boolean;
      modelId?: string;
      modelPlace?: ShortcutModel["place"];
    }
  | {
      status: "search-off";
      action: "search";
      text: string;
      spoken: boolean;
      opensApp: false;
    }
  | {
      status: "refused";
      reason: "malformed" | "no-model";
      text?: string;
    };

type SummaryStyle = "bullets" | "paragraph" | "tweet";

interface ParsedShortcut {
  action: ShortcutActionName;
  query?: string;
  prompt?: string;
  text?: string;
  speak: boolean;
  onDevice: boolean;
  persona?: string;
  conversationId?: string;
  style: SummaryStyle;
  to?: string;
  topics: readonly string[];
}

const PREFIX = `${SHORTCUT_SCHEME}://shortcut/`;
const MAX_PAIRS = 8;
const LIMIT = {
  query: 500,
  prompt: 4000,
  text: 8000,
  to: 80,
  topics: 200,
  persona: 80,
  conversationId: 80,
} as const;

const VOICE_OPEN_TEXT = "Voice chat is open.";
const LOCAL_MISSING =
  "Download a model on this phone before an on-device ask.";
const REMOTE_MISSING =
  "Connect a server on your network or a cloud API before this shortcut can answer.";

export function parseShortcutLink(url: string): ParsedShortcut | null {
  if (!url.startsWith(PREFIX) || url.includes("#") || url.includes(" "))
    return null;
  const rest = url.slice(PREFIX.length);
  const split = rest.indexOf("?");
  const segment = split === -1 ? rest : rest.slice(0, split);
  const rawQuery = split === -1 ? "" : rest.slice(split + 1);
  const path = `/${segment}` as ShortcutPath;
  if (!(SHORTCUT_PATHS as readonly string[]).includes(path)) return null;
  if (segment.includes("/")) return null;
  const params = readQuery(rawQuery);
  if (params === null) return null;
  const action = segment as ShortcutActionName;
  for (const key of Object.keys(params)) {
    if (!allowedShortcutQuery(action).includes(key)) return null;
  }
  const speakFlag = flag(params, "speak");
  const deviceFlag = flag(params, "onDevice");
  if (speakFlag === null || deviceFlag === null) return null;
  const parsed: ParsedShortcut = {
    action,
    speak: speakFlag ?? action === "search",
    onDevice: deviceFlag ?? false,
    style: "bullets",
    topics: [],
  };
  if (action === "search") {
    const query = bounded(params.query, LIMIT.query);
    if (query === null || params.query === undefined) return null;
    parsed.query = query;
  } else if (action === "voice" || action === "ask") {
    const prompt = bounded(params.prompt, LIMIT.prompt);
    if (prompt === null || params.prompt === undefined) return null;
    parsed.prompt = prompt;
    const persona = optional(params.persona, LIMIT.persona);
    const conversationId = optional(params.conversationId, LIMIT.conversationId);
    if (persona === null || conversationId === null) return null;
    if (persona !== undefined) parsed.persona = persona;
    if (conversationId !== undefined) parsed.conversationId = conversationId;
  } else if (action === "summarize") {
    const text = bounded(params.text, LIMIT.text);
    if (text === null || params.text === undefined) return null;
    const style = params.style ?? "bullets";
    if (style !== "bullets" && style !== "paragraph" && style !== "tweet")
      return null;
    parsed.text = text;
    parsed.style = style;
  } else if (action === "translate") {
    const text = bounded(params.text, LIMIT.text);
    const to = bounded(params.to, LIMIT.to);
    if (
      text === null ||
      to === null ||
      params.text === undefined ||
      params.to === undefined
    )
      return null;
    parsed.text = text;
    parsed.to = to;
  } else {
    const topics = bounded(params.topics, LIMIT.topics);
    if (topics === null || params.topics === undefined) return null;
    const parts = topics.split(",").map((part) => part.trim());
    if (
      parts.length === 0 ||
      parts.length > 8 ||
      parts.some((part) => part.length === 0 || part.length > 40)
    )
      return null;
    parsed.topics = parts;
  }
  return parsed;
}

export function shortcutUrlFromRoute(
  params: Record<string, string | string[] | undefined>,
): string {
  const action = first(params.action);
  const query = new URLSearchParams();
  const name = action as ShortcutActionName;
  const allowed = (SHORTCUT_PATHS as readonly string[]).includes(`/${name}`)
    ? allowedShortcutQuery(name)
    : [];
  for (const key of allowed) {
    const value = first(params[key]);
    if (value !== undefined) query.append(key, value);
  }
  const qs = query.toString();
  return `${PREFIX}${action ?? ""}${qs ? `?${qs}` : ""}`;
}

export function incomingShortcutUrl(
  incoming: string | null,
  params: Record<string, string | string[] | undefined>,
): string {
  if (incoming?.startsWith(PREFIX)) return incoming;
  return shortcutUrlFromRoute(params);
}

/** Route params may only carry the action and that action's query names. */
export function unexpectedShortcutParams(
  params: Record<string, string | string[] | undefined>,
): boolean {
  const name = first(params.action);
  if (
    name === undefined ||
    !(SHORTCUT_PATHS as readonly string[]).includes(`/${name}`)
  )
    return true;
  const allowed = new Set<string>([
    "action",
    ...allowedShortcutQuery(name as ShortcutActionName),
  ]);
  return Object.keys(params).some((key) => !allowed.has(key));
}

export async function handleShortcutUrl(
  url: string,
  ports: ShortcutPorts,
): Promise<ShortcutOutcome> {
  const parsed = parseShortcutLink(url);
  if (parsed === null) return { status: "refused", reason: "malformed" };
  switch (parsed.action) {
    case "search":
      return runSearch(parsed, ports);
    case "voice":
      return runVoice(parsed, ports);
    case "ask":
      return runAsk(parsed, ports);
    case "summarize":
      return runPrompt(
        parsed,
        summarizePrompt(parsed.text ?? "", parsed.style),
        parsed.style === "tweet" ? TWEET_LENGTH : undefined,
        ports,
      );
    case "translate":
      return runPrompt(
        parsed,
        translatePrompt(parsed.text ?? "", parsed.to ?? ""),
        undefined,
        ports,
      );
    case "news":
      return runNews(parsed, ports);
  }
}

async function runSearch(
  parsed: ParsedShortcut,
  ports: ShortcutPorts,
): Promise<ShortcutOutcome> {
  if (!(await ports.searchConfigured())) {
    await deliver(ports, SEARCH_OFF_MESSAGE, parsed.speak);
    return {
      status: "search-off",
      action: "search",
      text: SEARCH_OFF_MESSAGE,
      spoken: parsed.speak,
      opensApp: false,
    };
  }
  const text = (await ports.search(parsed.query ?? "")).trim();
  if (!text) throw new Error("Search returned an empty answer.");
  await deliver(ports, text, parsed.speak);
  return {
    status: "done",
    action: "search",
    text,
    spoken: parsed.speak,
    opensApp: false,
  };
}

async function runVoice(
  parsed: ParsedShortcut,
  ports: ShortcutPorts,
): Promise<ShortcutOutcome> {
  await ports.openApp();
  await ports.openVoice({
    onDevice: parsed.onDevice,
    prompt: parsed.prompt ?? "",
    ...(parsed.persona ? { persona: parsed.persona } : {}),
    ...(parsed.conversationId
      ? { conversationId: parsed.conversationId }
      : {}),
  });
  await ports.copy(VOICE_OPEN_TEXT);
  return {
    status: "done",
    action: "voice",
    text: VOICE_OPEN_TEXT,
    spoken: false,
    opensApp: true,
  };
}

async function runAsk(
  parsed: ParsedShortcut,
  ports: ShortcutPorts,
): Promise<ShortcutOutcome> {
  const model = parsed.onDevice
    ? localOnly(await ports.pickModel("local"))
    : remoteOnly(await ports.pickModel("remote"));
  if (model === null) {
    const text = parsed.onDevice ? LOCAL_MISSING : REMOTE_MISSING;
    if (parsed.onDevice) await ports.openApp();
    await deliver(ports, text, parsed.speak);
    return { status: "refused", reason: "no-model", text };
  }
  return finishModel(parsed, parsed.prompt ?? "", undefined, model, ports);
}

async function runNews(
  parsed: ParsedShortcut,
  ports: ShortcutPorts,
): Promise<ShortcutOutcome> {
  const outcome = await runPrompt(
    parsed,
    newsPrompt(parsed.topics),
    undefined,
    ports,
  );
  if (outcome.status === "done") await ports.publishNews(outcome.text);
  return outcome;
}

async function runPrompt(
  parsed: ParsedShortcut,
  prompt: string,
  maxChars: number | undefined,
  ports: ShortcutPorts,
): Promise<ShortcutOutcome> {
  const remote = remoteOnly(await ports.pickModel("remote"));
  const model = remote ?? localOnly(await ports.pickModel("local"));
  if (model === null) {
    await deliver(ports, REMOTE_MISSING, false);
    return { status: "refused", reason: "no-model", text: REMOTE_MISSING };
  }
  return finishModel(parsed, prompt, maxChars, model, ports);
}

async function finishModel(
  parsed: ParsedShortcut,
  prompt: string,
  maxChars: number | undefined,
  model: ShortcutModel,
  ports: ShortcutPorts,
): Promise<ShortcutOutcome> {
  const opensApp = model.place === "local";
  if (opensApp) await ports.openApp();
  const raw = (
    await ports.complete({
      prompt,
      model,
      ...(maxChars !== undefined ? { maxChars } : {}),
    })
  ).trim();
  if (!raw) throw new Error("The model returned an empty answer.");
  const text =
    maxChars !== undefined ? clampLength(raw, maxChars) : raw;
  if (!text) throw new Error("The model returned an empty answer.");
  await deliver(ports, text, parsed.speak);
  return {
    status: "done",
    action: parsed.action,
    text,
    spoken: parsed.speak,
    opensApp,
    modelId: model.id,
    modelPlace: model.place,
  };
}

async function deliver(
  ports: ShortcutPorts,
  text: string,
  speak: boolean,
): Promise<void> {
  await ports.copy(text);
  if (speak) await ports.speak(text);
}

function localOnly(model: ShortcutModel | null): ShortcutModel | null {
  return model?.place === "local" ? model : null;
}

function remoteOnly(model: ShortcutModel | null): ShortcutModel | null {
  return model?.place === "lan" || model?.place === "cloud" ? model : null;
}

function summarizePrompt(text: string, style: SummaryStyle): string {
  if (style === "tweet") {
    return `Summarize the following in at most ${TWEET_LENGTH} characters. This is a short length, not a post to a network.\n\n${text}`;
  }
  if (style === "paragraph") {
    return `Summarize the following as one paragraph.\n\n${text}`;
  }
  return `Summarize the following as three bullets.\n\n${text}`;
}

function translatePrompt(text: string, to: string): string {
  return `Translate the following into ${to}. Return only the translation.\n\n${text}`;
}

function newsPrompt(topics: readonly string[]): string {
  return `Write a short news brief about these topics: ${topics.join(", ")}.`;
}

function clampLength(text: string, maxChars: number): string {
  return [...text].slice(0, maxChars).join("").trim();
}

function readQuery(raw: string): Record<string, string> | null {
  if (raw === "") return {};
  const pairs = raw.split("&");
  if (pairs.length > MAX_PAIRS) return null;
  const params: Record<string, string> = {};
  for (const pair of pairs) {
    const eq = pair.indexOf("=");
    if (eq <= 0) return null;
    const key = pair.slice(0, eq);
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(key) || key in params) return null;
    try {
      params[key] = decodeURIComponent(
        pair.slice(eq + 1).replace(/\+/g, " "),
      );
    } catch {
      return null;
    }
  }
  return params;
}

function flag(
  params: Record<string, string>,
  key: string,
): boolean | null | undefined {
  if (!(key in params)) return undefined;
  if (params[key] === "1") return true;
  if (params[key] === "0") return false;
  return null;
}

function bounded(value: string | undefined, max: number): string | null {
  if (value === undefined) return null;
  if (value.length === 0 || [...value].length > max) return null;
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) return null;
  return value;
}

function optional(
  value: string | undefined,
  max: number,
): string | null | undefined {
  if (value === undefined) return undefined;
  return bounded(value, max);
}

function first(value: string | string[] | undefined): string | undefined {
  const text = Array.isArray(value) ? value[0] : value;
  return text === undefined || text === "" ? undefined : text;
}
