import { describe, expect, it } from "vitest";
import { parseThemeImport } from "@locallab/themes-schema";
import {
  COMMUNITY_LATER_NOTE,
  SAMPLE_EXCHANGE,
  SAMPLE_LIST,
  SEED_COLOR,
  THEME_FONTS,
  changedIconSlots,
  composerSendGlyph,
  createThemeDraft,
  creatorPreview,
  myThemeList,
  publishSendGlyph,
  replaceIcon,
  saveDraftToLibrary,
  selectMyTheme,
} from "./studio";

describe("theme creator", () => {
  it("previews auto colors, rounded bubbles, and the sample before save", () => {
    const draft = createThemeDraft();
    expect(draft.seed).toBe(SEED_COLOR);
    expect(draft.dark).toBe(false);
    expect(draft.bubbleStyle).toBe("Rounded");
    expect(draft.saved).toBe(false);
    for (const color of Object.values(draft.colors)) {
      expect(color.source).toBe("auto");
      expect(color.hex).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(draft.colors.userBubble.hex).not.toBe(SEED_COLOR);
    const preview = creatorPreview(draft);
    expect(preview.scheme).toBe("light");
    expect(preview.bubbleStyle).toBe("Rounded");
    expect(preview.list.map((row) => row.title)).toEqual(
      SAMPLE_LIST.map((row) => row.title),
    );
    expect(preview.exchange.map((line) => line.text)).toEqual(
      SAMPLE_EXCHANGE.map((line) => line.text),
    );
    expect(preview.exchange.map((line) => line.text).join(" ")).toMatch(
      /pasta/i,
    );
    expect(THEME_FONTS).toEqual([
      "System",
      "Inter",
      "Poppins",
      "Sora",
      "Manrope",
    ]);
    expect(COMMUNITY_LATER_NOTE).not.toMatch(/\bBrowse\b/);
  });

  it("saves into My Themes, selects it, and changes only the send glyph", () => {
    const draft = {
      ...createThemeDraft(),
      name: "Harbor Light",
      description: "A light purple theme",
    };
    const saved = saveDraftToLibrary([], draft);
    expect(saved.themes.map((theme) => theme.name)).toEqual([
      "Default",
      "Messenger",
      "Harbor Light",
    ]);
    expect(selectMyTheme(saved.themes, saved.selectedId)).toEqual({
      selectedId: "harbor-light",
      found: true,
    });
    expect(parseThemeImport(saved.theme).ok).toBe(true);
    expect(saved.theme.controls.bubbleStyle).toBe("rounded");
    const replaced = replaceIcon(draft, "send", "file:///send.png");
    expect(changedIconSlots(draft, replaced)).toEqual(["send"]);
    publishSendGlyph(replaced.icons.send);
    expect(composerSendGlyph()).toBe("file:///send.png");
    expect(replaced.icons.attach).toBeUndefined();
    expect(replaced.icons.mic).toBeUndefined();
    expect(myThemeList([]).map((theme) => theme.id)).toEqual([
      "builtin",
      "messenger",
    ]);
  });
});
