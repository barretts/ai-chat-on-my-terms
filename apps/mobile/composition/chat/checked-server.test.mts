import { describe, expect, it } from "vitest";
import { applyMessageServer } from "./checked-server";

const HOME = "0195c000-0000-7000-8000-0000000000aa";
const OFFICE = "0195c000-0000-7000-8000-0000000000bb";

describe("checked server for a new message", () => {
  it("uses the checked server when that connection is a chat registration", () => {
    expect(
      applyMessageServer({
        connections: [{ id: HOME }, { id: OFFICE }],
        checkedTarget: OFFICE,
        storedTarget: OFFICE,
        linkedRegistrationIds: [HOME, OFFICE],
        conversationKind: "openai",
      }),
    ).toEqual({ registrationId: OFFICE, useOnDevicePath: false });
  });

  it("leaves the conversation provider when the checked server has no chat registration", () => {
    expect(
      applyMessageServer({
        connections: [{ id: HOME }],
        checkedTarget: HOME,
        storedTarget: HOME,
        linkedRegistrationIds: [],
        conversationKind: "openai",
      }),
    ).toEqual({ registrationId: null, useOnDevicePath: false });
  });

  it("does not clear an existing provider when on-device is only the unset default", () => {
    expect(
      applyMessageServer({
        connections: [{ id: HOME }],
        checkedTarget: "on-device",
        storedTarget: null,
        linkedRegistrationIds: [HOME],
        conversationKind: "openai",
      }),
    ).toEqual({ registrationId: null, useOnDevicePath: false });
  });

  it("uses the on-device path after they check that row", () => {
    expect(
      applyMessageServer({
        connections: [{ id: HOME }],
        checkedTarget: "on-device",
        storedTarget: "on-device",
        linkedRegistrationIds: [HOME],
        conversationKind: "openai",
      }),
    ).toEqual({ registrationId: null, useOnDevicePath: true });
    expect(
      applyMessageServer({
        connections: [{ id: HOME }],
        checkedTarget: "on-device",
        storedTarget: "on-device",
        linkedRegistrationIds: [HOME],
        conversationKind: "local-gguf",
      }),
    ).toEqual({ registrationId: null, useOnDevicePath: false });
  });
});
