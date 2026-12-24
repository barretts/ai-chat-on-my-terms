import { describe, expect, it } from "vitest";
import { decodeExport, EXPORT_FORMATS, exportChat } from "./export";
import {
  assistantPlainText,
  assistantStatusLabel,
  mergeTranscriptRows,
} from "./index";
import {
  buildToolPills,
  codeToolPill,
  connectionCopyText,
  connectionFailureFromEndpoint,
  copyPayload,
  deleteMessageIfConfirmed,
  DELETE_MESSAGE_QUESTION,
  dismissConnectionDialog,
  editReturnInsertsNewline,
  localNetworkBannerCopy,
  localNetworkSettingsTarget,
  branchFromMessage,
  messageActionIds,
  quickSupportDestination,
  selectSibling,
  siblingDots,
  visibleSibling,
  replaceAssistantText,
  saveMessageInPlace,
  searchToolPill,
  settingsSupportDestination,
  speakRequest,
  titleCardContent,
  formatMessageTimestamp,
  visibleModelLabel,
  voiceEntry,
} from "./thread";

describe("native transcript rows", () => {
  it("distinguishes an exhausted output budget from a finished answer", () => {
    const message = {
      id: "run-limit",
      runId: "run-limit",
      role: "assistant" as const,
      status: "completed" as const,
      parts: [],
    };
    expect(
      assistantStatusLabel({ ...message, finishReason: "length" }),
    ).toContain("Output limit reached");
    expect(
      assistantStatusLabel({ ...message, finishReason: "max_tokens" }),
    ).toContain("Output limit reached");
    expect(
      assistantStatusLabel({ ...message, finishReason: "max_output_tokens" }),
    ).toContain("Output limit reached");
    expect(assistantStatusLabel({ ...message, finishReason: "stop" })).toBe(
      "Response complete",
    );
    expect(
      assistantStatusLabel({
        ...message,
        status: "canceled",
        finishReason: "length",
      }),
    ).toBe("Response stopped");
  });
  it("keeps conversation order and stable IDs as assistant text streams", () => {
    const users = [
      { id: "user-2", role: "user" as const, text: "Hi", order: 1 },
    ];
    const first = {
      id: "run-9",
      runId: "run-9",
      role: "assistant" as const,
      order: 2,
      status: "running" as const,
      parts: [{ type: "text" as const, text: "Hel" }],
    };
    const later = {
      ...first,
      parts: [{ type: "text" as const, text: "Hello" }],
    };

    expect(mergeTranscriptRows(users, [first]).map(({ id }) => id)).toEqual([
      "user-2",
      "run-9",
    ]);
    expect(mergeTranscriptRows(users, [later])[1]?.id).toBe("run-9");
    expect(assistantPlainText(later)).toBe("Hello");
  });

  it("retains reasoning and tool parts while exposing only plain assistant text", () => {
    const message = {
      id: "run-1",
      runId: "run-1",
      role: "assistant" as const,
      order: 0,
      status: "completed" as const,
      parts: [
        { type: "reasoning" as const, text: "checking" },
        {
          type: "tool-call" as const,
          invocationId: "t1",
          name: "search",
          input: {},
        },
        { type: "text" as const, text: "Done." },
      ],
    };
    expect(assistantPlainText(message)).toBe("Done.");
    expect(mergeTranscriptRows([], [message])[0]?.status).toBe("completed");
  });
});

describe("thread chrome", () => {
  const assistant = {
    id: "run-1",
    runId: "run-1",
    role: "assistant" as const,
    status: "completed" as const,
    modelId: "fixture-model",
    parts: [{ type: "text" as const, text: "First answer" }],
  };

  it("writes message times in the given locale and time zone", () => {
    const at = "2026-09-28T15:05:00Z";
    // Some ICU versions put a narrow no-break space before AM/PM.
    const format = (locale: string, timeZone: string) =>
      formatMessageTimestamp(at, { locale, timeZone }).replace(/\u202f/g, " ");
    expect(format("en-US", "UTC")).toBe("9/28/26, 3:05 PM");
    expect(format("en-GB", "UTC")).toBe("28/09/2026, 15:05");
    expect(format("de-DE", "Europe/Berlin")).toBe("28.09.26, 17:05");
    expect(format("en-US", "Asia/Tokyo")).toBe("9/29/26, 12:05 AM");
    expect(formatMessageTimestamp(undefined)).toBe("");
    expect(formatMessageTimestamp("not a date")).toBe("");
    // Without a locale the machine's own is used, so only the year's last
    // two digits are certain (en-US writes "26", en-GB "2026").
    expect(formatMessageTimestamp(at)).toMatch(/26/);
  });

  it("shows the fixture model id on the assistant row only", () => {
    expect(visibleModelLabel(assistant)).toBe("fixture-model");
    // The label is not cut by a character count; the row truncates by width.
    const long = "qwen3.8-flash-next-iq3_s-128k";
    expect(visibleModelLabel({ role: "assistant", modelId: long })).toBe(long);
    expect(
      visibleModelLabel(
        { role: "assistant" },
        { modelName: "  Qwen 3.8 Flash Next 128k  " },
      ),
    ).toBe("Qwen 3.8 Flash Next 128k");
    expect(visibleModelLabel({ role: "assistant", modelId: "  " })).toBeNull();
    expect(
      visibleModelLabel({ role: "user", modelId: "fixture-model" }),
    ).toBeNull();
    expect(messageActionIds("assistant")).toEqual([
      "copy",
      "speak",
      "regenerate",
      "branch",
      "delete",
    ]);
    expect(messageActionIds("user")).toEqual(["edit", "branch", "delete"]);
    expect(messageActionIds("assistant")).toContain("branch");
    expect(messageActionIds("user")).not.toContain("copy");
    expect(messageActionIds("user")).not.toContain("speak");
  });

  it("saves an edit in place and leaves a message when delete is canceled", () => {
    const users = [{ id: "u1", text: "Old line" }];
    expect(saveMessageInPlace(users, "u1", "New line")).toEqual([
      { id: "u1", text: "New line" },
    ]);
    expect(editReturnInsertsNewline()).toBe(true);
    expect(DELETE_MESSAGE_QUESTION).toBe(
      "Are you sure you want to delete this message?",
    );
    expect(deleteMessageIfConfirmed(users, "u1", false)).toEqual(users);
    expect(deleteMessageIfConfirmed(users, "u1", true)).toEqual([]);
  });

  it("copies assistant text and speaks through the existing read-aloud entry", () => {
    expect(copyPayload("Hello")).toBe("Hello");
    expect(speakRequest("Hello")).toEqual({
      entry: "read-aloud",
      text: "Hello",
    });
  });

  it("replaces assistant text when regenerating", () => {
    expect(
      assistantPlainText(replaceAssistantText(assistant, "Second answer")),
    ).toBe("Second answer");
    expect(replaceAssistantText(assistant, "Second answer").id).toBe("run-1");
  });

  it("shows persona and model on the title card and opens Voice through setup", () => {
    expect(
      titleCardContent({
        title: "Owl survey",
        personaName: "Mina",
        modelName: "Fixture model",
        modelId: "fixture-model",
      }),
    ).toMatchObject({
      personaName: "Mina",
      modelName: "Fixture model",
      modelId: "fixture-model",
      closesOnTapAway: true,
    });
    expect(voiceEntry(false)).toEqual({ step: "setup", mountsCall: false });
    expect(voiceEntry(true)).toEqual({ step: "call", mountsCall: true });
  });

  it("keeps the connection banner after details close and copies the host and port", () => {
    const failure = connectionFailureFromEndpoint(
      "http://192.168.1.213:1234/api/v1/models",
      "HTTP connection timed out",
    );
    expect(failure?.host).toBe("192.168.1.213");
    expect(failure?.port).toBe("1234");
    expect(failure?.path).toBe("/api/v1/models");
    expect(connectionCopyText(failure!)).toContain("192.168.1.213");
    expect(connectionCopyText(failure!)).toContain("1234");
    expect(dismissConnectionDialog({ banner: true, dialog: true })).toEqual({
      banner: true,
      dialog: false,
    });
  });

  it("offers this app's settings when local network permission is denied", () => {
    const failure = connectionFailureFromEndpoint(
      "http://192.168.1.213:1234/v1/chat/completions",
      "The local network permission was denied",
    );
    expect(failure?.localNetwork).toBe(true);
    expect(localNetworkBannerCopy()).not.toMatch(/LM Mini/);
    expect(localNetworkBannerCopy()).toMatch(/Local Network/);
    expect(localNetworkSettingsTarget()).toBe("system-app-settings");
  });

  it("points Quick Support at the settings support destination", () => {
    expect(quickSupportDestination()).toEqual(settingsSupportDestination());
  });

  it("explains a disabled Search pill and does not send a search", () => {
    const off = searchToolPill({ webSearch: false, searxng: false });
    expect(off.sendsSearch).toBe(false);
    expect(off.explanation).toMatch(/web search/i);
    expect(off.explanation).toMatch(/SearXNG/);
    expect(
      searchToolPill({ webSearch: true, searxng: false }).sendsSearch,
    ).toBe(true);
    const code = codeToolPill({ sandbox: false });
    expect(code.runsCode).toBe(false);
    expect(code.explanation).toMatch(/sandbox/i);
    expect(
      buildToolPills({
        webSearch: false,
        searxng: false,
        sandbox: false,
        think: false,
      }).map((pill) => pill.id),
    ).toEqual(["think", "search", "code"]);
  });

  it("exports one chat to each of the five formats and reads markdown and JSON back", () => {
    const chat = {
      id: "c1",
      title: "Owl survey",
      folder: "Birds",
      messages: [
        { id: "u", role: "user", text: "Who cooks for you" },
        {
          id: "a",
          role: "assistant",
          text: "You do",
          modelId: "fixture-model",
        },
      ],
    };
    expect(EXPORT_FORMATS.map((format) => format.id)).toEqual([
      "pdf",
      "txt",
      "markdown",
      "json",
      "obsidian",
    ]);
    const files = EXPORT_FORMATS.map((format) => exportChat(chat, format.id));
    expect(files.map((file) => file.format)).toEqual([
      "pdf",
      "txt",
      "markdown",
      "json",
      "obsidian",
    ]);
    expect(decodeExport(files[0]!.bytes).startsWith("%PDF")).toBe(true);
    expect(decodeExport(files[1]!.bytes)).toContain("Who cooks for you");
    const markdown = decodeExport(files[2]!.bytes);
    expect(markdown).toContain("# Owl survey");
    expect(markdown).toContain("You do");
    const json = JSON.parse(decodeExport(files[3]!.bytes)) as {
      messages: { text: string }[];
    };
    expect(json.messages[1]?.text).toBe("You do");
    const obsidian = decodeExport(files[4]!.bytes);
    expect(obsidian).toContain("title: Owl survey");
    expect(obsidian).toContain("folder: Birds");
    expect(obsidian).toContain("---");
    expect(obsidian).toContain("Who cooks for you");
  });

  it("branches one message, keeps the original, and switches the visible sibling", () => {
    const original = { id: "m1", text: "Original answer" };
    const branched = branchFromMessage(original, {
      id: "m2",
      text: "Other answer",
    });
    expect(branched.siblings.map((item) => item.text)).toEqual([
      "Original answer",
      "Other answer",
    ]);
    expect(branched.siblings.some((item) => item.id === "m1")).toBe(true);
    expect(visibleSibling(branched).text).toBe("Other answer");
    const back = selectSibling(branched, "m1");
    expect(visibleSibling(back).text).toBe("Original answer");
    expect(siblingDots(back).find((dot) => dot.selected)?.id).toBe("m1");
    expect(back.siblings).toHaveLength(2);
  });
});
