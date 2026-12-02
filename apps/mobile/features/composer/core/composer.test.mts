import { describe, expect, it, vi } from "vitest";
import {
  attachSheetRows,
  enterKeyAction,
  formatTranscriptText,
  insertTranscriptIntoDraft,
  normalizeComposerDraft,
  submitComposerDraft,
  transcribeCanStart,
} from "./index";
import { searchPillCopy } from "../../tool-settings/tool-calling";

describe("basic composer send intent", () => {
  it("rejects blank drafts and trims text before sending", async () => {
    const send = vi.fn(async () => undefined);
    expect(normalizeComposerDraft("  \n ")).toBe("");
    expect(await submitComposerDraft("  hello  ", send)).toBe(true);
    expect(await submitComposerDraft(" \n", send)).toBe(false);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith("hello");
  });

  it("propagates a rejected attempt so the UI can preserve the draft", async () => {
    const failure = new Error("offline");
    const send = vi.fn(async () => {
      throw failure;
    });
    await expect(submitComposerDraft("retry me", send)).rejects.toBe(failure);
    expect(send).toHaveBeenCalledWith("retry me");
  });
});

describe("enter key", () => {
  it("sends from a hardware keyboard and inserts a newline on the phone in Auto", () => {
    expect(enterKeyAction("auto", true)).toBe("send");
    expect(enterKeyAction("auto", false)).toBe("newline");
  });

  it("sends on return even from the phone keyboard", () => {
    expect(enterKeyAction("send", false)).toBe("send");
    expect(enterKeyAction("send", true)).toBe("send");
  });

  it("inserts a newline even from a hardware keyboard", () => {
    expect(enterKeyAction("newline", true)).toBe("newline");
    expect(enterKeyAction("newline", false)).toBe("newline");
  });

  it("keeps the phone edit dialog on a newline", () => {
    expect(enterKeyAction("send", true, "phone-edit")).toBe("newline");
    expect(enterKeyAction("auto", true, "phone-edit")).toBe("newline");
  });
});

describe("search pill", () => {
  it("does not claim search will run when web search is off", () => {
    const off = searchPillCopy({ webSearch: false, searxng: false });
    expect(off.sendsSearch).toBe(false);
    expect(off.text).toMatch(/Turn on web search or SearXNG/);
    expect(off.text).not.toMatch(
      /will run|sends this message|find fresh|Pro search|premium/i,
    );
  });
});

describe("attach and transcribe", () => {
  it("lists the attach rows, keeps transcribe disabled until a file is chosen, and inserts text", () => {
    expect(attachSheetRows().map((row) => row.label)).toEqual([
      "Photo Library",
      "Take Photo",
      "Image from Files",
      "Documents",
      "Transcribe audio",
    ]);
    expect(
      attachSheetRows().find((row) => row.id === "image-files")?.caption,
    ).toMatch(/vision-capable model/);
    expect(
      attachSheetRows().find((row) => row.id === "documents")?.caption,
    ).toMatch(/PDF, Markdown, Excel \(\.xlsx\), CSV, text, code, and more/);
    expect(transcribeCanStart(null)).toBe(false);
    expect(transcribeCanStart({ name: "note.m4a" })).toBe(true);
    expect(insertTranscriptIntoDraft("Ask about this", "hello there")).toBe(
      "Ask about this\nhello there",
    );
    expect(
      formatTranscriptText({
        text: "hello",
        timestamps: true,
        granularity: "phrases",
        segments: [{ text: "hello", startMs: 1500 }],
      }),
    ).toBe("0:01 hello");
    expect(
      formatTranscriptText({
        text: "hello there",
        timestamps: true,
        granularity: "words",
        segments: [
          { text: "hello", startMs: 0 },
          { text: "there", startMs: 400 },
        ],
      }),
    ).toBe("0:00 hello 0:00 there");
    expect(
      formatTranscriptText({
        text: "plain",
        timestamps: false,
        granularity: "phrases",
        segments: [{ text: "plain", startMs: 0 }],
      }),
    ).toBe("plain");
  });
});
