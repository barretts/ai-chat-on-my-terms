/** Global appearance scroll, pictures, per-chat wallpaper, and low-battery presentation. */

import { fillTemplate } from "../media/image-generation";

export type EnterKeyMode = "auto" | "send" | "newline";
export type ExpressionMode = "both" | "large-sprite" | "message-avatar" | "off";
export type SpriteSize = "small" | "medium" | "large";
export type SpritePosition = "left" | "right";
export type OutfitChange = "ask-first" | "always" | "never";
export type ThemeFont = "System" | "Inter" | "Poppins" | "Sora" | "Manrope";
export type ChatFont = "System Default" | ThemeFont;

export interface FaceCircle {
  centerX: number;
  centerY: number;
  radius: number;
}

export interface GlobalLook {
  lowBattery: boolean;
  glass: boolean;
  wallpaperUri: string | null;
  wallpaperDim: number;
  followReplies: boolean;
  suggestions: boolean;
  legacyComposer: boolean;
  enterKey: EnterKeyMode;
  hidePictures: boolean;
  faceAtTop: boolean;
  pictureAboveMessages: boolean;
  pictureSize: number;
  userAvatarUri: string | null;
  aiAvatarUri: string | null;
  expressions: ExpressionMode;
  spriteSize: SpriteSize;
  spritePosition: SpritePosition;
  outfitChanges: OutfitChange;
  showCharacterItsLook: boolean;
  createMissingExpressions: boolean;
  fullWidthReplies: boolean;
  textSize: number;
  buttonSize: number;
}

export const DEFAULT_LOOK: GlobalLook = {
  lowBattery: false,
  glass: true,
  wallpaperUri: null,
  wallpaperDim: 0.15,
  followReplies: true,
  suggestions: false,
  legacyComposer: true,
  enterKey: "auto",
  hidePictures: false,
  faceAtTop: true,
  pictureAboveMessages: false,
  pictureSize: 26,
  userAvatarUri: null,
  aiAvatarUri: null,
  expressions: "both",
  spriteSize: "medium",
  spritePosition: "right",
  outfitChanges: "ask-first",
  showCharacterItsLook: true,
  createMissingExpressions: false,
  fullWidthReplies: false,
  textSize: 14,
  buttonSize: 14,
};

export const LOW_BATTERY_SUBTITLE =
  "Turns off glass, shows plain text while the reply streams, and syncs Home/iCloud only after the message finishes. The screen stays awake until the reply is done so the stream is not cut off.";

export const GLASS_SUBTITLE =
  "Frosted blur on headers and menus. Turn off to run cooler and use less battery.";

export const APPEARANCE_SCROLL_IDS = [
  "look-and-feel",
  "theme",
  "low-battery",
  "glass",
  "wallpaper",
  "pictures",
  "follow-replies",
  "suggestions",
  "legacy-composer",
  "enter-key",
] as const;

export const PICTURE_ROW_IDS = [
  "hide-pictures",
  "face-at-top",
  "picture-above",
  "picture-size",
  "you",
  "ai",
  "expressions",
  "sprite-size",
  "sprite-position",
  "outfit-changes",
  "show-look",
  "create-missing",
  "full-width",
  "text-size",
  "button-size",
] as const;

export const EXPRESSION_OPTIONS = [
  { value: "both", label: "Both" },
  { value: "large-sprite", label: "Large sprite" },
  { value: "message-avatar", label: "Message avatar" },
  { value: "off", label: "Off" },
] as const;

export const OUTFIT_OPTIONS = [
  { value: "ask-first", label: "Ask first" },
  { value: "always", label: "Always" },
  { value: "never", label: "Never" },
] as const;

export const SUGGESTION_PHRASES = [
  "Help me plan a weekend",
  "Summarize this note",
  "Draft a short email",
  "Explain this step by step",
] as const;

export interface WallpaperView {
  uri: string | null;
  dim: number;
  source: "global" | "chat";
}

export interface ChatCustomize {
  background: { kind: "global" } | { kind: "custom"; uri: string };
  dim: number;
  userAvatar: { kind: "global" } | { kind: "custom"; uri: string };
  assistantAvatar: { kind: "global" } | { kind: "custom"; uri: string };
  font: ChatFont;
  userBubble: string;
  userText: string;
  assistantBubble: string;
  assistantText: string;
}

export function defaultChatCustomize(): ChatCustomize {
  return {
    background: { kind: "global" },
    dim: 0.15,
    userAvatar: { kind: "global" },
    assistantAvatar: { kind: "global" },
    font: "System Default",
    userBubble: "#e1d5f5",
    userText: "#311b92",
    assistantBubble: "#eeeeee",
    assistantText: "#9e9e9e",
  };
}

export function setCustomWallpaper(
  chat: ChatCustomize,
  uri: string,
  dim = 0.15,
): ChatCustomize {
  return { ...chat, background: { kind: "custom", uri }, dim };
}

export function useGlobalWallpaper(chat: ChatCustomize): ChatCustomize {
  return { ...chat, background: { kind: "global" } };
}

export function visibleWallpaper(
  global: { uri: string | null; dim: number },
  chat: ChatCustomize | null,
): WallpaperView {
  if (chat && chat.background.kind === "custom") {
    return { uri: chat.background.uri, dim: chat.dim, source: "chat" };
  }
  return { uri: global.uri, dim: global.dim, source: "global" };
}

export function visibleSuggestions(
  enabled: boolean,
  chatEmpty: boolean,
): readonly string[] {
  return enabled && chatEmpty ? SUGGESTION_PHRASES : [];
}

export function lookAndFeelCopy(
  themeId: string,
  customName?: string,
): {
  value: string;
  subtitle: string;
} {
  if (themeId === "builtin") {
    return {
      value: "Default",
      subtitle: "Clean deep purple Material 3 theme.",
    };
  }
  if (themeId === "messenger") {
    return {
      value: "Messenger",
      subtitle: "Soft pink gradient inspired by modern messengers.",
    };
  }
  return {
    value: customName && customName.trim() ? customName : "Custom",
    subtitle: "Saved theme",
  };
}

function clamp(
  value: number,
  min: number,
  max: number,
  fallback: number,
): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return typeof value === "string" &&
    (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

export function normalizeLook(raw: unknown): GlobalLook {
  const row =
    typeof raw === "object" && raw !== null
      ? (raw as Record<string, unknown>)
      : {};
  const dim = clamp(
    Number(row.wallpaperDim),
    0,
    0.8,
    DEFAULT_LOOK.wallpaperDim,
  );
  return {
    lowBattery: row.lowBattery === true,
    glass: row.glass !== false,
    wallpaperUri:
      typeof row.wallpaperUri === "string" && row.wallpaperUri.trim()
        ? row.wallpaperUri
        : null,
    wallpaperDim: dim,
    followReplies: row.followReplies !== false,
    suggestions: row.suggestions === true,
    legacyComposer: row.legacyComposer !== false,
    enterKey: oneOf(row.enterKey, ["auto", "send", "newline"] as const, "auto"),
    hidePictures: row.hidePictures === true,
    faceAtTop: row.faceAtTop !== false,
    pictureAboveMessages: row.pictureAboveMessages === true,
    pictureSize: clamp(
      Number(row.pictureSize),
      16,
      72,
      DEFAULT_LOOK.pictureSize,
    ),
    userAvatarUri:
      typeof row.userAvatarUri === "string" && row.userAvatarUri.trim()
        ? row.userAvatarUri
        : null,
    aiAvatarUri:
      typeof row.aiAvatarUri === "string" && row.aiAvatarUri.trim()
        ? row.aiAvatarUri
        : null,
    expressions: oneOf(
      row.expressions,
      ["both", "large-sprite", "message-avatar", "off"] as const,
      "both",
    ),
    spriteSize: oneOf(
      row.spriteSize,
      ["small", "medium", "large"] as const,
      "medium",
    ),
    spritePosition: oneOf(
      row.spritePosition,
      ["left", "right"] as const,
      "right",
    ),
    outfitChanges: oneOf(
      row.outfitChanges,
      ["ask-first", "always", "never"] as const,
      "ask-first",
    ),
    showCharacterItsLook: row.showCharacterItsLook !== false,
    createMissingExpressions: row.createMissingExpressions === true,
    fullWidthReplies: row.fullWidthReplies === true,
    textSize: clamp(Number(row.textSize), 10, 28, DEFAULT_LOOK.textSize),
    buttonSize: clamp(Number(row.buttonSize), 10, 28, DEFAULT_LOOK.buttonSize),
  };
}

export function parseLookDoc(doc: string): GlobalLook {
  try {
    return normalizeLook(JSON.parse(doc));
  } catch {
    return { ...DEFAULT_LOOK };
  }
}

const HEX = /^#[0-9a-f]{6}$/;

export function parseChatCustomize(raw: unknown): ChatCustomize | null {
  if (typeof raw !== "object" || raw === null) return null;
  const row = raw as Record<string, unknown>;
  const base = defaultChatCustomize();
  const background =
    typeof row.background === "object" &&
    row.background !== null &&
    (row.background as { kind?: string }).kind === "custom" &&
    typeof (row.background as { uri?: string }).uri === "string"
      ? {
          kind: "custom" as const,
          uri: (row.background as { uri: string }).uri,
        }
      : { kind: "global" as const };
  const avatar = (
    value: unknown,
  ): { kind: "global" } | { kind: "custom"; uri: string } => {
    if (
      typeof value === "object" &&
      value !== null &&
      (value as { kind?: string }).kind === "custom" &&
      typeof (value as { uri?: string }).uri === "string"
    ) {
      return { kind: "custom", uri: (value as { uri: string }).uri };
    }
    return { kind: "global" };
  };
  const color = (value: unknown, fallback: string) =>
    typeof value === "string" && HEX.test(value) ? value : fallback;
  const fonts: readonly ChatFont[] = [
    "System Default",
    "System",
    "Inter",
    "Poppins",
    "Sora",
    "Manrope",
  ];
  return {
    background,
    dim: clamp(Number(row.dim), 0, 0.8, base.dim),
    userAvatar: avatar(row.userAvatar),
    assistantAvatar: avatar(row.assistantAvatar),
    font: oneOf(row.font, fonts, "System Default"),
    userBubble: color(row.userBubble, base.userBubble),
    userText: color(row.userText, base.userText),
    assistantBubble: color(row.assistantBubble, base.assistantBubble),
    assistantText: color(row.assistantText, base.assistantText),
  };
}

export interface ReplyWakeLock {
  acquire(reason: string): void;
  release(reason: string): void;
  readonly held: boolean;
  readonly reason: string | null;
}

export function createReplyWakeLock(): ReplyWakeLock {
  let reason: string | null = null;
  return {
    acquire(next) {
      reason = next;
    },
    release(next) {
      if (reason === next) reason = null;
    },
    get held() {
      return reason !== null;
    },
    get reason() {
      return reason;
    },
  };
}

const sharedWake = createReplyWakeLock();

export function sharedReplyWakeLock(): ReplyWakeLock {
  return sharedWake;
}

export function holdReplyWake(lock: ReplyWakeLock, hold: boolean): void {
  if (hold) lock.acquire("reply");
  else lock.release("reply");
}

export function headerFrosted(input: {
  lowBattery: boolean;
  glass: boolean;
}): boolean {
  return !input.lowBattery && input.glass;
}

export function presentReplyPower(input: {
  lowBattery: boolean;
  glass: boolean;
  streaming: boolean;
  tokens: readonly string[];
  lock: ReplyWakeLock;
}): { headerFrosted: boolean; plain: boolean; text: string } {
  holdReplyWake(input.lock, input.lowBattery && input.streaming);
  return {
    headerFrosted: headerFrosted(input),
    plain: input.lowBattery,
    text: input.tokens.join(""),
  };
}

/** No Home/iCloud send is mounted on the reply path. Callers must not treat this as a passing sync assertion. */
export function mountedSyncPort(): null {
  return null;
}

export const SPRITE_PIXELS: Record<SpriteSize, number> = {
  small: 64,
  medium: 96,
  large: 144,
};

export function moodArtUri(
  sprites: Record<string, string>,
  mood?: string | null,
): string | null {
  if (mood && sprites[mood]?.trim()) return sprites[mood];
  for (const uri of Object.values(sprites)) {
    if (typeof uri === "string" && uri.trim()) return uri;
  }
  return null;
}

export interface ThreadPictureLayout {
  header: { uri: string; crop: FaceCircle | null } | null;
  sprite: {
    uri: string;
    position: SpritePosition;
    size: SpriteSize;
    pixels: number;
  } | null;
  messageAvatar: boolean;
  pictureAbove: boolean;
  hidePictures: boolean;
  user: "bubble";
  assistant: "bubble" | "row";
  textSize: number;
  buttonSize: number;
}

export function threadPictureLayout(
  look: GlobalLook,
  input: {
    photoUri: string | null;
    crop: FaceCircle | null;
    moodArt: string | null;
  },
): ThreadPictureLayout {
  const showSprite =
    !look.hidePictures &&
    (look.expressions === "large-sprite" || look.expressions === "both");
  const messageAvatar =
    !look.hidePictures &&
    (look.expressions === "message-avatar" || look.expressions === "both");
  return {
    header:
      look.faceAtTop && !look.hidePictures && input.photoUri
        ? { uri: input.photoUri, crop: input.crop }
        : null,
    sprite:
      showSprite && input.moodArt
        ? {
            uri: input.moodArt,
            position: look.spritePosition,
            size: look.spriteSize,
            pixels: SPRITE_PIXELS[look.spriteSize],
          }
        : null,
    messageAvatar,
    pictureAbove: look.pictureAboveMessages && !look.hidePictures,
    hidePictures: look.hidePictures,
    user: "bubble",
    assistant: look.fullWidthReplies ? "row" : "bubble",
    textSize: look.textSize,
    buttonSize: look.buttonSize,
  };
}

export type OutfitReview =
  | { phase: "keep"; picture: string | null }
  | { phase: "apply"; picture: string | null }
  | { phase: "confirm"; picture: string | null };

/** Ask first confirms before the picture changes. Always applies. Never leaves the current picture. */
export function reviewOutfitChange(
  policy: OutfitChange,
  current: string | null,
  next: string | null,
): OutfitReview {
  if (next === current) return { phase: "keep", picture: current };
  if (policy === "never") return { phase: "keep", picture: current };
  if (policy === "always") return { phase: "apply", picture: next };
  return { phase: "confirm", picture: next };
}

export function applyOutfitReview(
  current: string | null,
  review: OutfitReview,
  accepted: boolean,
): string | null {
  if (review.phase === "keep") return current;
  if (review.phase === "apply") return review.picture;
  return accepted ? review.picture : current;
}

/**
 * Stays off until the person turns it on.
 * Then it may ask the image screen's backend for that mood.
 * A mood that already has a sprite is left alone.
 */
export function requestMissingExpression(
  enabled: boolean,
  mood: string,
  server: { create(input: { mood: string; prompt: string }): void },
  sprites: Record<string, string> = {},
): { called: boolean; prompt: string | null } {
  const name = mood.trim();
  if (!enabled || name === "" || !!sprites[name]?.trim())
    return { called: false, prompt: null };
  const prompt = fillTemplate("face-only", { expression: name });
  server.create({ mood: name, prompt });
  return { called: true, prompt };
}
