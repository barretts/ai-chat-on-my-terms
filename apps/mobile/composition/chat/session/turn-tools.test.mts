import { describe, expect, it } from "vitest";
import { WORKSPACE_FILES_TOOL } from "../workspace-file-intent";
import {
  planTurnTools,
  turnFileRequest,
  type TurnToolInput,
} from "./turn-tools";

const base: TurnToolInput = {
  text: "Tell me about tide pools.",
  wantsFiles: false,
  onDeviceGguf: false,
  serverReportsTools: true,
  webMode: "manual",
  webOverride: null,
  toolServerCount: 0,
};

describe("what a message asks of the workspace files", () => {
  it("asks for nothing in an ordinary message", () => {
    expect(turnFileRequest("Tell me about tide pools.", [])).toEqual({
      fileIntent: undefined,
      wantsFiles: false,
    });
  });

  it("saves to notes.md when Files is picked without naming a file", () => {
    expect(
      turnFileRequest("Tell me about tide pools.", [WORKSPACE_FILES_TOOL]),
    ).toEqual({ fileIntent: { path: "notes.md" }, wantsFiles: true });
  });
});

describe("whether a turn is built with tool calling", () => {
  it("stays off for an ordinary message", () => {
    expect(planTurnTools(base)).toEqual({
      wantsTime: false,
      toolsEnabled: false,
    });
  });

  it("turns on for the time, for files, for automatic web research and for tool servers", () => {
    expect(planTurnTools({ ...base, text: "What time is it?" })).toEqual({
      wantsTime: true,
      toolsEnabled: true,
    });
    expect(planTurnTools({ ...base, wantsFiles: true }).toolsEnabled).toBe(
      true,
    );
    expect(planTurnTools({ ...base, webMode: "auto" }).toolsEnabled).toBe(true);
    expect(planTurnTools({ ...base, toolServerCount: 1 }).toolsEnabled).toBe(
      true,
    );
  });

  it("never turns on for a server model that has not reported tool support", () => {
    expect(
      planTurnTools({
        ...base,
        serverReportsTools: false,
        text: "What time is it?",
        wantsFiles: true,
        webMode: "auto",
        toolServerCount: 2,
      }),
    ).toEqual({ wantsTime: true, toolsEnabled: false });
  });

  it("treats a GGUF on this device as able to call tools", () => {
    expect(
      planTurnTools({
        ...base,
        serverReportsTools: false,
        onDeviceGguf: true,
        wantsFiles: true,
      }).toolsEnabled,
    ).toBe(true);
  });

  it("lets this chat's override beat the saved web research mode", () => {
    expect(
      planTurnTools({ ...base, webMode: "auto", webOverride: "off" })
        .toolsEnabled,
    ).toBe(false);
    expect(
      planTurnTools({ ...base, webMode: "off", webOverride: "auto" })
        .toolsEnabled,
    ).toBe(true);
  });

  it("uses Manual when no web research mode was ever saved", () => {
    expect(planTurnTools({ ...base, webMode: undefined }).toolsEnabled).toBe(
      false,
    );
  });
});
