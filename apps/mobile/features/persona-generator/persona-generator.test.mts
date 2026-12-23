import { describe, expect, it } from "vitest";
import type { GeneratedPersona } from "@locallab/personas-generator";
import {
  BUNDLED_PERSONA_PALETTES,
  bundledAppearance,
} from "@locallab/personas-generator";
import {
  GENERATOR_PLACEHOLDER,
  cancelledGenerator,
  editGeneratedDescription,
  generationDraft,
  generationRequest,
  inactiveGeneratedDraft,
  surpriseDescription,
} from "./index";

const generated: GeneratedPersona = {
  name: "Harbor",
  description: "A friendly port guide.",
  prompt:
    "You are Harbor. Answer maritime questions warmly and keep replies practical.",
};

describe("generationDraft", () => {
  it("maps the validated reply to editable Persona fields", () => {
    const draft = generationDraft(generated);
    expect(draft.name).toBe("Harbor");
    expect(draft.description).toBe("A friendly port guide.");
    expect(draft.prompt).toContain("You are Harbor");
    expect(Object.keys(draft).sort().join(",")).toBe(
      "appearance,description,name,prompt",
    );
  });

  it("assigns owned bundled avatar art deterministically", () => {
    const first = generationDraft(generated).appearance;
    const second = generationDraft({ ...generated }).appearance;
    expect(first).toEqual(second);
    expect(BUNDLED_PERSONA_PALETTES).toContainEqual({
      accentColor: first.accentColor,
      backgroundColor: first.backgroundColor,
    });
    expect(["circle", "square"]).toContain(first.avatarShape);
  });

  it("never carries a memory-sharing switch into the draft", () => {
    const draft = generationDraft(generated);
    expect("profile" in draft).toBe(false);
    expect(JSON.stringify(draft)).not.toContain("memorySharing");
  });

  it("fills a description from Surprise me that can still be edited", () => {
    const filled = surpriseDescription();
    expect(filled.trim().length).toBeGreaterThan(0);
    expect(filled).not.toBe(GENERATOR_PLACEHOLDER);
    expect(editGeneratedDescription(filled, "A quieter archivist")).toBe(
      "A quieter archivist",
    );
  });

  it("cancels without a new row and leaves a finished draft inactive", () => {
    const rows = ["existing-prompt"];
    expect(cancelledGenerator(rows)).toEqual({ created: false, rowIds: rows });
    const draft = inactiveGeneratedDraft({
      activeId: "existing-prompt",
      prompt: "Draft instructions from the loaded model.",
    });
    expect(draft.saved).toBe(false);
    expect(draft.activeId).toBe("existing-prompt");
    expect(draft.editorPrompt).toBe(
      "Draft instructions from the loaded model.",
    );
    expect(generationRequest("a calm librarian", true)).toEqual({
      idea: "a calm librarian",
      thinking: true,
    });
  });

  it("keeps appearance tied to the generated name seed", () => {
    expect(bundledAppearance("Harbor")).toEqual(
      generationDraft(generated).appearance,
    );
    expect(bundledAppearance("Marina")).not.toEqual(
      generationDraft(generated).appearance,
    );
  });
});
