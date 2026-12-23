import type { BubbleStyle, FontChoice, ThemeV1 } from "@locallab/themes-schema";

export const SEED_COLOR = "#673AB7";

export const THEME_FONTS = [
  "System",
  "Inter",
  "Poppins",
  "Sora",
  "Manrope",
] as const;
export type ThemeFontName = (typeof THEME_FONTS)[number];

export const CREATOR_BUBBLES = ["Rounded", "Tail", "Flat", "Pill"] as const;
export type CreatorBubble = (typeof CREATOR_BUBBLES)[number];

export const CREATOR_TABS = ["Colors", "Style", "Preview", "Save"] as const;

export const ICON_SLOTS = [
  { group: "Conversation list", id: "filter", label: "Filter" },
  { group: "Conversation list", id: "folders", label: "Folders" },
  { group: "Conversation list", id: "search", label: "Search" },
  { group: "Conversation list", id: "settings", label: "Settings" },
  { group: "Chat window", id: "voice", label: "Voice" },
  { group: "Chat window", id: "menu", label: "Menu" },
  { group: "Chat window", id: "chat-settings", label: "Settings" },
  { group: "Message input", id: "attach", label: "Attach" },
  { group: "Message input", id: "mic", label: "Mic" },
  { group: "Message input", id: "send", label: "Send" },
] as const;

export type IconSlotId = (typeof ICON_SLOTS)[number]["id"];

export const SAMPLE_LIST = [
  { title: "Weekend plans", time: "9:41 AM" },
  { title: "Flutter project", time: "Yesterday" },
  { title: "Recipe ideas", time: "Mon" },
] as const;

export const SAMPLE_EXCHANGE = [
  { role: "user" as const, text: "What should we cook tonight?" },
  {
    role: "assistant" as const,
    text: "A simple pasta dinner: olive oil, garlic, and parsley.",
  },
];

export const COMMUNITY_LATER_NOTE =
  "A shared gallery can be added later. This screen does not browse or download themes.";

export interface AutoColor {
  hex: string;
  source: "auto" | "custom";
}

export interface ThemeColors {
  userBubble: AutoColor;
  userText: AutoColor;
  assistantBubble: AutoColor;
  assistantText: AutoColor;
  scaffold: AutoColor;
  settingsTiles: AutoColor;
}

export interface ThemeDraft {
  name: string;
  description: string;
  author: string;
  dark: boolean;
  seed: string;
  colors: ThemeColors;
  bubbleStyle: CreatorBubble;
  font: ThemeFontName;
  showProfileImages: boolean;
  avatarSize: number;
  icons: Partial<Record<IconSlotId, string>>;
  gradient: { from: string; to: string; angleDegrees: number } | null;
  saved: boolean;
}

export interface MyThemeRow {
  id: string;
  name: string;
  builtIn: boolean;
  description: string;
}

const BUBBLE_TO_SCHEMA: Record<CreatorBubble, BubbleStyle> = {
  Rounded: "rounded",
  Tail: "tail",
  Flat: "flat",
  Pill: "pill",
};

const FONT_TO_SCHEMA: Record<ThemeFontName, FontChoice> = {
  System: "system",
  Inter: "inter",
  Poppins: "poppins",
  Sora: "sora",
  Manrope: "manrope",
};

function channel(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function hex(r: number, g: number, b: number): string {
  const byte = (part: number) =>
    Math.round(Math.min(255, Math.max(0, part)))
      .toString(16)
      .padStart(2, "0");
  return `#${byte(r)}${byte(g)}${byte(b)}`;
}

export function mixHex(from: string, toward: string, amount: number): string {
  const a = channel(from);
  const b = channel(toward);
  return hex(
    a[0] + (b[0] - a[0]) * amount,
    a[1] + (b[1] - a[1]) * amount,
    a[2] + (b[2] - a[2]) * amount,
  );
}

export function autoColorsFromSeed(seed: string, dark: boolean): ThemeColors {
  const toward = dark ? "#000000" : "#ffffff";
  const auto = (value: string): AutoColor => ({ hex: value, source: "auto" });
  if (dark) {
    return {
      userBubble: auto(mixHex(seed, toward, 0.45)),
      userText: auto(mixHex(seed, "#ffffff", 0.72)),
      assistantBubble: auto("#2c2c2c"),
      assistantText: auto("#e0e0e0"),
      scaffold: auto(mixHex(seed, toward, 0.82)),
      settingsTiles: auto(mixHex(seed, toward, 0.7)),
    };
  }
  return {
    userBubble: auto(mixHex(seed, toward, 0.78)),
    userText: auto(mixHex(seed, "#000000", 0.35)),
    assistantBubble: auto("#eeeeee"),
    assistantText: auto("#616161"),
    scaffold: auto(mixHex(seed, toward, 0.92)),
    settingsTiles: auto("#ffffff"),
  };
}

export function createThemeDraft(seed = SEED_COLOR): ThemeDraft {
  return {
    name: "",
    description: "",
    author: "",
    dark: false,
    seed,
    colors: autoColorsFromSeed(seed, false),
    bubbleStyle: "Rounded",
    font: "System",
    showProfileImages: true,
    avatarSize: 0.5,
    icons: {},
    gradient: null,
    saved: false,
  };
}

export function creatorPreview(draft: ThemeDraft) {
  return {
    scheme: draft.dark ? ("dark" as const) : ("light" as const),
    colors: draft.colors,
    bubbleStyle: draft.bubbleStyle,
    list: SAMPLE_LIST,
    exchange: SAMPLE_EXCHANGE,
    profileImages: draft.showProfileImages,
    saved: draft.saved,
  };
}

export function themeSlug(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug.length >= 2 ? slug.slice(0, 63) : "my-theme";
}

export function myThemeList(
  custom: readonly { id: string; name: string; description: string }[],
): MyThemeRow[] {
  return [
    {
      id: "builtin",
      name: "Default",
      builtIn: true,
      description: "Clean deep purple Material 3 theme.",
    },
    {
      id: "messenger",
      name: "Messenger",
      builtIn: true,
      description: "Soft pink gradient inspired by modern messengers.",
    },
    ...custom.map((theme) => ({
      id: theme.id,
      name: theme.name,
      builtIn: false,
      description: theme.description,
    })),
  ];
}

export function replaceIcon(
  draft: ThemeDraft,
  slot: IconSlotId,
  glyph: string,
): ThemeDraft {
  return { ...draft, icons: { ...draft.icons, [slot]: glyph } };
}

export function changedIconSlots(
  before: ThemeDraft,
  after: ThemeDraft,
): IconSlotId[] {
  return ICON_SLOTS.map((slot) => slot.id).filter(
    (id) => (before.icons[id] ?? "") !== (after.icons[id] ?? ""),
  );
}

const DEFAULT_SEND_GLYPH = "arrow-up";
let sendGlyph = DEFAULT_SEND_GLYPH;
const glyphListeners = new Set<() => void>();

export function composerSendGlyph(): string {
  return sendGlyph;
}

export function publishSendGlyph(next: string | null | undefined): void {
  sendGlyph = next && next.trim() ? next : DEFAULT_SEND_GLYPH;
  for (const listener of glyphListeners) listener();
}

export function subscribeSendGlyph(listener: () => void): () => void {
  glyphListeners.add(listener);
  return () => {
    glyphListeners.delete(listener);
  };
}

export function themeFromDraft(draft: ThemeDraft): ThemeV1 {
  const light = {
    background: draft.colors.scaffold.hex,
    surface: draft.colors.settingsTiles.hex,
    primary: draft.colors.userBubble.hex,
    text: draft.colors.userText.hex,
  };
  const darkColors = autoColorsFromSeed(draft.seed, true);
  const dark = {
    background: darkColors.scaffold.hex,
    surface: darkColors.settingsTiles.hex,
    primary: darkColors.userBubble.hex,
    text: darkColors.userText.hex,
  };
  const avatarSize =
    draft.avatarSize < 0.34
      ? "small"
      : draft.avatarSize > 0.66
        ? "large"
        : "medium";
  return {
    version: 1,
    id: themeSlug(draft.name),
    name: draft.name.trim() || "My Theme",
    kind: "custom",
    scheme: draft.dark ? "dark" : "light",
    palette: draft.dark ? dark : light,
    variants: { light, dark },
    controls: {
      fontScale: 1,
      bubbleStyle: BUBBLE_TO_SCHEMA[draft.bubbleStyle],
      gradient: draft.gradient,
      backgroundDim: 0,
      avatarSize,
      avatarPlacement: draft.showProfileImages ? "leading" : "hidden",
      fontChoice: FONT_TO_SCHEMA[draft.font],
    },
  };
}

export function saveDraftToLibrary(
  custom: readonly { id: string; name: string; description: string }[],
  draft: ThemeDraft,
): { themes: MyThemeRow[]; selectedId: string; theme: ThemeV1 } {
  const theme = themeFromDraft({ ...draft, saved: true });
  const next = [
    ...custom.filter((item) => item.id !== theme.id),
    {
      id: theme.id,
      name: theme.name,
      description: draft.description.trim(),
    },
  ];
  return { themes: myThemeList(next), selectedId: theme.id, theme };
}

export function selectMyTheme(
  themes: readonly MyThemeRow[],
  id: string,
): {
  selectedId: string;
  found: boolean;
} {
  return { selectedId: id, found: themes.some((theme) => theme.id === id) };
}
