import { describe, expect, it } from "vitest";
import { BUILTIN_THEMES } from "@locallab/themes-schema";
import {
  contrastRatio,
  visibleEdgeColor,
} from "../../../../packages/ui-native/primitives/src/contrast";
import {
  blockedPressMessage,
  onBlockedPress,
  reportBlockedPress,
  unwiredPressMessage,
} from "../../../../packages/ui-native/primitives/src/blocked-press";
import { applyThemeV1, type MobilePaperTheme } from "../themes";
import { toneOf } from "./tone";

/** The colours a control edge is chosen from, copied from the phone themes. */
const bases = [
  {
    dark: false,
    colors: {
      background: "#f8f9fb",
      surface: "#ffffff",
      surfaceVariant: "#ecf0f6",
      primary: "#2f5fa8",
      onSurface: "#20232b",
      onSurfaceVariant: "#5f6772",
      outline: "#78818f",
      outlineVariant: "#d9e0ea",
    },
  },
  {
    dark: true,
    colors: {
      background: "#0f1c38",
      surface: "#16294c",
      surfaceVariant: "#203459",
      primary: "#a8c7fa",
      onSurface: "#edf1f8",
      onSurfaceVariant: "#aec2de",
      outline: "#7f95ba",
      outlineVariant: "#2c4370",
    },
  },
].map(
  (base) =>
    ({
      ...base,
      fonts: {
        bodyLarge: { fontFamily: "System", fontSize: 16, lineHeight: 24 },
        bodyMedium: { fontFamily: "System", fontSize: 14, lineHeight: 20 },
      },
    }) as unknown as MobilePaperTheme,
);

function edgeFor(colors: Record<string, string>) {
  const backdrops = [colors["surface"]!, colors["background"]!];
  const edge = visibleEdgeColor(
    [
      colors["outline"]!,
      colors["onSurfaceVariant"]!,
      colors["primary"]!,
      colors["onSurface"]!,
    ],
    backdrops,
  );
  return Math.min(
    ...backdrops.map((backdrop) => contrastRatio(edge, backdrop) ?? 0),
  );
}

describe("control edges", () => {
  it("reads hex, short hex and rgb colours", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#000", "rgb(255, 255, 255)")).toBeCloseTo(21, 0);
    expect(contrastRatio("rgba(0, 0, 0, 0.5)", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("not-a-colour", "#ffffff")).toBeNull();
  });

  it("skips a faint candidate for the first one that reaches 3:1", () => {
    expect(
      visibleEdgeColor(["#eeeeee", "#777777", "#000000"], ["#ffffff"]),
    ).toBe("#777777");
  });

  it("falls back to the strongest candidate when none reaches 3:1", () => {
    expect(visibleEdgeColor(["#fefefe", "#dddddd"], ["#ffffff"])).toBe(
      "#dddddd",
    );
  });

  it("is at least 3:1 against the page in every built-in theme, light and dark", () => {
    const faint: string[] = [];
    for (const base of bases) {
      for (const theme of BUILTIN_THEMES) {
        const applied = applyThemeV1(base, theme, {
          fontScale: 1,
        } as Parameters<typeof applyThemeV1>[2]);
        const ratio = edgeFor(
          applied.colors as unknown as Record<string, string>,
        );
        if (ratio < 3)
          faint.push(
            `${theme.id} ${base.dark ? "dark" : "light"}: ${ratio.toFixed(2)}`,
          );
      }
    }
    expect(faint).toEqual([]);
  });
});

describe("taps on controls that cannot act", () => {
  it("uses the caller's reason, else names the control", () => {
    expect(blockedPressMessage("Start", "Add two people first.")).toBe(
      "Add two people first.",
    );
    expect(blockedPressMessage("Start")).toContain("Start");
    expect(blockedPressMessage("")).toMatch(/can’t be used/);
  });

  it("labels a control with no action as TODO and says what is needed", () => {
    const message = unwiredPressMessage("Arena");
    expect(message.startsWith("TODO:")).toBe(true);
    expect(message).toContain("Arena");
    expect(message).toContain("Needed:");
  });

  it("delivers a blocked tap to the registered listener only", () => {
    const seen: [string, string | undefined][] = [];
    const remove = onBlockedPress((label, reason) =>
      seen.push([label, reason]),
    );
    reportBlockedPress(" Save ", " ");
    remove();
    reportBlockedPress("Save");
    expect(seen).toEqual([["Save", undefined]]);
  });
});

describe("notice tone", () => {
  it("reads failures, TODOs and plain results", () => {
    expect(toneOf("Could not open that link.")).toBe("error");
    expect(toneOf("Download failed.")).toBe("error");
    expect(toneOf("TODO: nothing to edit here yet.")).toBe("todo");
    expect(toneOf("Markdown copied.")).toBe("info");
    expect(toneOf("Saved.")).toBe("info");
  });
});
