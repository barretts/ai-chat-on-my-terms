import { describe, expect, it, vi } from "vitest";
import { DEFAULT_TEMPLATES, fillTemplate } from "../media/image-generation";
import {
  APPEARANCE_SCROLL_IDS,
  DEFAULT_LOOK,
  PICTURE_ROW_IDS,
  SUGGESTION_PHRASES,
  applyOutfitReview,
  createReplyWakeLock,
  defaultChatCustomize,
  headerFrosted,
  lookAndFeelCopy,
  mountedSyncPort,
  presentReplyPower,
  requestMissingExpression,
  reviewOutfitChange,
  setCustomWallpaper,
  threadPictureLayout,
  useGlobalWallpaper,
  visibleSuggestions,
  visibleWallpaper,
} from "./look";

const crop = { centerX: 0.4, centerY: 0.35, radius: 0.2 };
const faces = {
  photoUri: "file:///face.png",
  crop,
  moodArt: "file:///mood.png",
};

describe("appearance scroll", () => {
  it("renders look, theme, battery, glass, wallpaper, pictures, and behavior in order", () => {
    expect([...APPEARANCE_SCROLL_IDS]).toEqual([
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
    ]);
    expect([...PICTURE_ROW_IDS]).toEqual([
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
    ]);
    expect(lookAndFeelCopy("builtin")).toEqual({
      value: "Default",
      subtitle: "Clean deep purple Material 3 theme.",
    });
    expect(DEFAULT_LOOK.lowBattery).toBe(false);
    expect(DEFAULT_LOOK.glass).toBe(true);
    expect(DEFAULT_LOOK.wallpaperDim).toBe(0.15);
    expect(DEFAULT_LOOK.followReplies).toBe(true);
    expect(DEFAULT_LOOK.suggestions).toBe(false);
    expect(DEFAULT_LOOK.legacyComposer).toBe(true);
    expect(DEFAULT_LOOK.enterKey).toBe("auto");
    expect(DEFAULT_LOOK.faceAtTop).toBe(true);
    expect(DEFAULT_LOOK.expressions).toBe("both");
    expect(DEFAULT_LOOK.outfitChanges).toBe("ask-first");
    expect(DEFAULT_LOOK.createMissingExpressions).toBe(false);
    expect(DEFAULT_LOOK.fullWidthReplies).toBe(false);
  });

  it("shows suggestion pills only when the flag is on for an empty chat", () => {
    expect(visibleSuggestions(false, true)).toEqual([]);
    expect(visibleSuggestions(true, false)).toEqual([]);
    expect(visibleSuggestions(true, true)).toEqual([...SUGGESTION_PHRASES]);
    expect(SUGGESTION_PHRASES.join(" ")).toBe(
      "Help me plan a weekend Summarize this note Draft a short email Explain this step by step",
    );
  });
});

describe("low battery presentation", () => {
  it("drops frost, shows plain streaming text, and holds a wake lock until the reply finishes", () => {
    const lock = createReplyWakeLock();
    const streaming = presentReplyPower({
      lowBattery: true,
      glass: true,
      streaming: true,
      tokens: ["Hello ", "there"],
      lock,
    });
    expect(streaming.headerFrosted).toBe(false);
    expect(headerFrosted({ lowBattery: true, glass: true })).toBe(false);
    expect(streaming.plain).toBe(true);
    expect(streaming.text).toBe("Hello there");
    expect(lock.held).toBe(true);
    presentReplyPower({
      lowBattery: true,
      glass: true,
      streaming: false,
      tokens: ["Hello ", "there"],
      lock,
    });
    expect(lock.held).toBe(false);
    expect(headerFrosted({ lowBattery: false, glass: true })).toBe(true);
  });

  it.todo(
    "defers Home sync until the reply finishes (pending: no sync port is mounted on the reply path)",
  );

  it("does not treat a missing sync port as a passing deferral", () => {
    expect(mountedSyncPort()).toBeNull();
  });
});

describe("thread appearance", () => {
  it("keeps a custom 15% wallpaper on this chat and the shared wallpaper on the next", () => {
    const shared = { uri: "file:///shared.jpg", dim: 0.15 };
    const custom = setCustomWallpaper(
      defaultChatCustomize(),
      "file:///only-this.jpg",
      0.15,
    );
    expect(visibleWallpaper(shared, custom)).toEqual({
      uri: "file:///only-this.jpg",
      dim: 0.15,
      source: "chat",
    });
    expect(visibleWallpaper(shared, null)).toEqual({
      uri: "file:///shared.jpg",
      dim: 0.15,
      source: "global",
    });
    expect(visibleWallpaper(shared, useGlobalWallpaper(custom))).toEqual({
      uri: "file:///shared.jpg",
      dim: 0.15,
      source: "global",
    });
  });

  it("shows the header crop, a medium sprite on the right, or neither", () => {
    const face = threadPictureLayout(
      { ...DEFAULT_LOOK, expressions: "off" },
      faces,
    );
    expect(face.header).toEqual({ uri: "file:///face.png", crop });
    expect(face.sprite).toBeNull();

    const sprite = threadPictureLayout(
      { ...DEFAULT_LOOK, faceAtTop: false, expressions: "large-sprite" },
      faces,
    );
    expect(sprite.header).toBeNull();
    expect(sprite.sprite).toEqual({
      uri: "file:///mood.png",
      position: "right",
      size: "medium",
      pixels: 96,
    });

    const off = threadPictureLayout(
      { ...DEFAULT_LOOK, faceAtTop: false, expressions: "off" },
      faces,
    );
    expect(off.header).toBeNull();
    expect(off.sprite).toBeNull();
    expect(off.messageAvatar).toBe(false);
  });

  it("keeps the person's message in a bubble and lets assistant text use the row", () => {
    const wide = threadPictureLayout(
      { ...DEFAULT_LOOK, fullWidthReplies: true },
      faces,
    );
    expect(wide.user).toBe("bubble");
    expect(wide.assistant).toBe("row");
    expect(threadPictureLayout(DEFAULT_LOOK, faces).assistant).toBe("bubble");
  });

  it("asks before an outfit picture change and does not call an image server while create-missing is off", () => {
    const review = reviewOutfitChange(
      "ask-first",
      "file:///old.png",
      "file:///new.png",
    );
    expect(review.phase).toBe("confirm");
    expect(applyOutfitReview("file:///old.png", review, false)).toBe(
      "file:///old.png",
    );
    expect(applyOutfitReview("file:///old.png", review, true)).toBe(
      "file:///new.png",
    );
    expect(
      reviewOutfitChange("always", "file:///old.png", "file:///new.png").phase,
    ).toBe("apply");
    expect(
      reviewOutfitChange("never", "file:///old.png", "file:///new.png").phase,
    ).toBe("keep");
    const server = { create: vi.fn() };
    expect(
      requestMissingExpression(
        DEFAULT_LOOK.createMissingExpressions,
        "amusement",
        server,
      ).called,
    ).toBe(false);
    expect(server.create).not.toHaveBeenCalled();
    const turnedOn = requestMissingExpression(true, "amusement", server);
    expect(turnedOn.called).toBe(true);
    expect(turnedOn.prompt).toBe(
      fillTemplate("face-only", { expression: "amusement" }),
    );
    expect(DEFAULT_TEMPLATES["face-and-pose"].endsWith("in the")).toBe(true);
    expect(turnedOn.prompt?.includes("in the same place in the")).toBe(false);
    expect(server.create).toHaveBeenCalledWith({
      mood: "amusement",
      prompt: turnedOn.prompt,
    });
    const kept = { create: vi.fn() };
    expect(
      requestMissingExpression(true, "amusement", kept, {
        amusement: "file:///have.png",
      }).called,
    ).toBe(false);
    expect(kept.create).not.toHaveBeenCalled();
    expect(requestMissingExpression(true, "  ", server).called).toBe(false);
  });
});
