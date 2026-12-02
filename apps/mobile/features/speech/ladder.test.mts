import { describe, expect, it } from "vitest";
import { insertTranscriptIntoDraft } from "../composer/core/index.ts";
import {
  ACCURACY_HELP,
  ACCURACY_ROWS,
  EMPTY_TRANSCRIPTS,
  playableTranscript,
  resetAccuracyRung,
  selectAccuracyRung,
  selectedTranscriptionModel,
  transcriptLibrary,
} from "./ladder.ts";

describe("transcription ladder", () => {
  it("lists the six friendly names and names the model sizes in one help text", () => {
    resetAccuracyRung();
    expect(ACCURACY_ROWS.map((row) => row.name)).toEqual([
      "Fastest",
      "Balanced",
      "Accurate",
      "Very accurate",
      "Best quality",
      "Maximum accuracy",
    ]);
    expect(ACCURACY_ROWS.map((row) => row.name).join(" ")).not.toMatch(
      /^tiny$/i,
    );
    expect(ACCURACY_HELP).toContain("Tiny");
    expect(ACCURACY_HELP).toContain("Base or Small");
    expect(ACCURACY_HELP).toContain("Large v3 Turbo");
    expect(ACCURACY_HELP).toContain("Full Large v3");
  });

  it("plays a fixture transcript and inserts text from the selected rung", () => {
    resetAccuracyRung();
    expect(transcriptLibrary([]).empty).toBe(EMPTY_TRANSCRIPTS);
    const fixture = {
      id: "fixture01",
      name: "fixture-memo",
      audioUri: "file:///fixture/memo.m4a",
      text: "clear words",
    };
    expect(transcriptLibrary([fixture]).rows).toEqual([fixture]);
    expect(playableTranscript(fixture)).toEqual({
      audioUri: "file:///fixture/memo.m4a",
    });
    const selected = selectAccuracyRung("accurate");
    expect(selected.name).toBe("Accurate");
    expect(selectedTranscriptionModel()).toBe("whisper-small");
    expect(insertTranscriptIntoDraft("Ask about this", fixture.text)).toBe(
      "Ask about this\nclear words",
    );
    expect(selectAccuracyRung("best").whisperId).toBeNull();
  });
});
