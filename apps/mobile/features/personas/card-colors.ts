import { DEFAULT_PERSONA_APPEARANCE } from "@locallab/personas-library";

const HEX = /^#[\da-f]{6}$/i;

/**
 * The card colour a person picked for a persona, or null when the persona
 * still has the stock default (or something unreadable). A null card follows
 * the app theme; a chosen colour is kept exactly.
 */
export function chosenCardColor(color: string): string | null {
  if (!HEX.test(color)) return null;
  return color.toLowerCase() ===
    DEFAULT_PERSONA_APPEARANCE.backgroundColor.toLowerCase()
    ? null
    : color;
}

/**
 * The avatar colour a person picked, or null for the stock default accent,
 * which follows the app theme's accent instead.
 */
export function chosenAccentColor(color: string): string | null {
  if (!HEX.test(color)) return null;
  return color.toLowerCase() ===
    DEFAULT_PERSONA_APPEARANCE.accentColor.toLowerCase()
    ? null
    : color;
}

/** Near-black or white, whichever reads better on the given colour. */
export function contrastText(color: string): string {
  const valid = HEX.test(color)
    ? color
    : DEFAULT_PERSONA_APPEARANCE.backgroundColor;
  const components = [1, 3, 5].map((offset) => {
    const value = Number.parseInt(valid.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance =
    0.2126 * components[0]! + 0.7152 * components[1]! + 0.0722 * components[2]!;
  return luminance > 0.179 ? "#171717" : "#FFFFFF";
}
