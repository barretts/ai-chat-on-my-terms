import { describe, expect, it } from "vitest";
import { DEFAULT_PERSONA_APPEARANCE } from "@locallab/personas-library";
import {
  chosenAccentColor,
  chosenCardColor,
  contrastText,
} from "./card-colors";

describe("persona card colours", () => {
  it("treats the stock default as no choice, so the card follows the app theme", () => {
    expect(
      chosenCardColor(DEFAULT_PERSONA_APPEARANCE.backgroundColor),
    ).toBeNull();
    expect(chosenCardColor("#fffbfe")).toBeNull();
    expect(chosenCardColor("not a colour")).toBeNull();
    expect(chosenCardColor("")).toBeNull();
  });

  it("keeps a colour a person picked exactly as saved", () => {
    expect(chosenCardColor("#4A2C2A")).toBe("#4A2C2A");
    expect(chosenCardColor("#ffffff")).toBe("#ffffff");
  });

  it("treats the stock accent the same way and keeps a picked one", () => {
    expect(
      chosenAccentColor(DEFAULT_PERSONA_APPEARANCE.accentColor),
    ).toBeNull();
    expect(chosenAccentColor("#6750a4")).toBeNull();
    expect(chosenAccentColor("#006A6A")).toBe("#006A6A");
  });

  it("picks readable text for light and dark cards", () => {
    expect(contrastText("#4A2C2A")).toBe("#FFFFFF");
    expect(contrastText("#FFFBFE")).toBe("#171717");
    expect(contrastText("nonsense")).toBe("#171717");
  });
});
