import { describe, expect, it } from "vitest";
import { factsOpenedByPersonaDoor } from "./index";

const PERSONA = "0195c000-0000-7000-8000-0000000000ab";
const OTHER = "0195c000-0000-7000-8000-0000000000ad";

describe("persona memory door", () => {
  it("opens the persona-scoped fact and leaves other pools closed", () => {
    const facts = [
      { entry: { scope: "global", scopeId: null, content: "shared" } },
      { entry: { scope: "persona", scopeId: OTHER, content: "someone else" } },
      {
        entry: {
          scope: "persona",
          scopeId: PERSONA,
          content: "Mini prefers tea",
        },
      },
      {
        entry: {
          scope: "conversation",
          scopeId: PERSONA,
          content: "this chat only",
        },
      },
    ];
    expect(
      factsOpenedByPersonaDoor(PERSONA, facts).map(
        (fact) => fact.entry.content,
      ),
    ).toEqual(["Mini prefers tea"]);
  });
});
