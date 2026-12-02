/** Shortcuts catalog for this app. Scheme is the one app.json registers. */

export const SHORTCUT_SCHEME = "locallab";

export const SHORTCUT_APP_NAME = "AI Chat on My Terms";

export const SHORTCUT_PATHS = [
  "/search",
  "/voice",
  "/ask",
  "/summarize",
  "/translate",
  "/news",
] as const;

export type ShortcutPath = (typeof SHORTCUT_PATHS)[number];

export type ShortcutActionName = ShortcutPath extends `/${infer Name}`
  ? Name
  : never;

export const SEARCH_OFF_MESSAGE =
  "Turn search on. Enable web search, or configure SearXNG, before Siri can search.";

export const SHORTCUT_INTRO = `Use Siri and Shortcuts.app with ${SHORTCUT_APP_NAME} — voice search, chat, and automations.`;

export const VOICE_COMMANDS = `Say “Hey Siri, ask ${SHORTCUT_APP_NAME}”. Siri asks what to send, then speaks the model’s answer. A model on the LAN or a cloud API can reply without opening the app. On-device models open the app briefly; Siri still reads the reply.`;

export const SEARCH_BY_VOICE = `Ask Siri to search. The app uses the search you configured and reads the answer. ${SEARCH_OFF_MESSAGE}`;

export const BUILD_IN_SHORTCUTS =
  "In any Shortcut, add an Open URLs action with one of these templates. The result is copied to the clipboard so the next step can use Get Clipboard.";

export const BUILD_YOUR_OWN = [
  "Ask",
  "Start Voice Chat",
  "Search",
  "Summarize",
  "Translate",
  "Generate News Brief",
] as const;

export const SHORTCUTS_DOCUMENTATION_LABEL = "Full Shortcuts documentation";
export const SHORTCUTS_DOCUMENTATION_URL = "https://aichat.sosuke.com/support/";
export const SHORTCUTS_APP_LABEL = "Open Shortcuts app";
export const SHORTCUTS_APP_URL = "shortcuts://";

/** Tweet style is a short length. It does not call a network. */
export const TWEET_LENGTH = 280;

export interface ShortcutSample {
  action: ShortcutActionName;
  path: ShortcutPath;
  title: string;
  detail: string;
  url: string;
  blurb: string;
}

function template(action: ShortcutActionName, query: string): string {
  return `${SHORTCUT_SCHEME}://shortcut/${action}?${query}`;
}

export const SHORTCUT_SAMPLES: readonly ShortcutSample[] = [
  {
    action: "search",
    path: "/search",
    title: `Search with ${SHORTCUT_APP_NAME}`,
    detail:
      "Siri dictation → web search → spoken answer via your provider.",
    url: template("search", "query=YOUR_QUERY&speak=1"),
    blurb:
      "Web search through the search you configured, such as SearXNG. speak=1 reads aloud (default).",
  },
  {
    action: "voice",
    path: "/voice",
    title: `Voice chat with ${SHORTCUT_APP_NAME}`,
    detail: "Opens hands-free voice mode — mic ready, AI speaks back.",
    url: template("voice", "onDevice=0&prompt=YOUR_PROMPT"),
    blurb: "Open voice chat. persona= and conversationId= optional.",
  },
  {
    action: "ask",
    path: "/ask",
    title: `Ask ${SHORTCUT_APP_NAME} (on-device)`,
    detail:
      "Voice → local model → spoken answer. Action Button friendly.",
    url: template("ask", "prompt=YOUR_PROMPT&onDevice=1&speak=1"),
    blurb:
      "One-shot prompt. onDevice=1 forces local. speak=1 reads aloud.",
  },
  {
    action: "summarize",
    path: "/summarize",
    title: "Summarize Safari article",
    detail: "Share Sheet from Safari → 3 bullet summary.",
    url: template("summarize", "text=TEXT&style=bullets"),
    blurb: "style: bullets | paragraph | tweet.",
  },
  {
    action: "translate",
    path: "/translate",
    title: "Translate clipboard",
    detail: "Lock-screen widget tap → translate + replace clipboard.",
    url: template("translate", "text=TEXT&to=Spanish"),
    blurb: "Free-form target language.",
  },
  {
    action: "news",
    path: "/news",
    title: "Morning news brief",
    detail: "Daily 7AM automation → spoken news brief in your TTS voice.",
    url: template("news", "topics=ai,science"),
    blurb: "Refreshes the News widget.",
  },
];

const ALLOWED_QUERY: Record<ShortcutActionName, readonly string[]> = {
  search: ["query", "speak"],
  voice: ["onDevice", "prompt", "persona", "conversationId"],
  ask: ["prompt", "onDevice", "speak"],
  summarize: ["text", "style"],
  translate: ["text", "to"],
  news: ["topics"],
};

export function allowedShortcutQuery(
  action: ShortcutActionName,
): readonly string[] {
  return ALLOWED_QUERY[action];
}
