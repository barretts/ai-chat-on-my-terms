import { describe, expect, it } from "vitest";
import { chatPageParam, readChatPage, readSettingsStart } from "./navigation";

describe("chat page parameters", () => {
  it("opens Settings on Add Server only when asked to", () => {
    expect(readSettingsStart("add-server")).toBe("add");
    expect(readSettingsStart(["add-server", "other"])).toBe("add");
    expect(readSettingsStart(undefined)).toBeNull();
    expect(readSettingsStart("more-servers")).toBeNull();
  });

  it("keeps the connections alias for the Settings page", () => {
    expect(readChatPage("connections")).toBe("providers");
    expect(chatPageParam("providers")).toBe("connections");
  });
});
