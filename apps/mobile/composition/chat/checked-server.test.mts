import { describe, expect, it } from "vitest";
import {
  answerReadiness,
  applyMessageServer,
  modelsOpeningServer,
} from "./checked-server";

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

describe("what can answer the next message", () => {
  const home = { id: HOME, label: "Home", kind: "lmstudio" };

  it("is nothing on a fresh install", () => {
    expect(
      answerReadiness({
        storedTarget: null,
        registrations: [],
        conversation: undefined,
        deviceModelReady: false,
      }),
    ).toEqual({ withoutServer: "none", serverModels: {} });
  });

  it("does not count a saved server until a model is chosen for it", () => {
    expect(
      answerReadiness({
        storedTarget: HOME,
        registrations: [{ ...home, modelId: "model-discovery" }],
        conversation: undefined,
        deviceModelReady: false,
      }),
    ).toEqual({ withoutServer: "none", serverModels: {} });
    expect(
      answerReadiness({
        storedTarget: HOME,
        registrations: [{ ...home, modelId: "fake-fast" }],
        conversation: undefined,
        deviceModelReady: false,
      }).serverModels,
    ).toEqual({ [HOME]: "fake-fast" });
  });

  it("uses the downloaded model on this device", () => {
    expect(
      answerReadiness({
        storedTarget: "on-device",
        registrations: [],
        conversation: undefined,
        deviceModelReady: true,
      }).withoutServer,
    ).toBe("device");
    expect(
      answerReadiness({
        storedTarget: null,
        registrations: [],
        conversation: {
          label: "Phone model",
          kind: "local-gguf",
          modelId: "x",
        },
        deviceModelReady: false,
      }).withoutServer,
    ).toBe("device");
  });

  it("keeps the model this chat already uses until this device is checked", () => {
    const registered = { ...home, modelId: "fake-fast" };
    expect(
      answerReadiness({
        storedTarget: null,
        registrations: [registered],
        conversation: registered,
        deviceModelReady: false,
      }),
    ).toEqual({
      withoutServer: "chat",
      chatModelName: "Home",
      serverModels: { [HOME]: "fake-fast" },
    });
    // Checking "Run AI on this device" moves the next message off the server.
    expect(
      answerReadiness({
        storedTarget: "on-device",
        registrations: [registered],
        conversation: registered,
        deviceModelReady: false,
      }).withoutServer,
    ).toBe("none");
    expect(
      applyMessageServer({
        connections: [{ id: HOME }],
        checkedTarget: "on-device",
        storedTarget: "on-device",
        linkedRegistrationIds: [HOME],
        conversationKind: registered.kind,
      }).useOnDevicePath,
    ).toBe(true);
  });

  it("does not count a chat bound to a server with no model", () => {
    expect(
      answerReadiness({
        storedTarget: null,
        registrations: [{ ...home, modelId: "model-discovery" }],
        conversation: { ...home, modelId: "model-discovery" },
        deviceModelReady: true,
      }).withoutServer,
    ).toBe("none");
  });
});

describe("the server Model Selection opens on", () => {
  const saved = [{ id: HOME }, { id: OFFICE }];

  it("opens on the server checked in Settings, not the last one opened", () => {
    expect(
      modelsOpeningServer({
        saved,
        checkedTarget: HOME,
        chatServerId: OFFICE,
        lastOpenedId: OFFICE,
      }),
    ).toBe(HOME);
  });

  it("lets a server asked for by name win over the checked one", () => {
    expect(
      modelsOpeningServer({ saved, requested: OFFICE, checkedTarget: HOME }),
    ).toBe(OFFICE);
    // A name that is no longer saved is ignored.
    expect(
      modelsOpeningServer({ saved, requested: "gone", checkedTarget: HOME }),
    ).toBe(HOME);
  });

  it("falls back to the chat's server, then the last opened, then the first", () => {
    const onDevice = { saved, checkedTarget: "on-device" };
    expect(
      modelsOpeningServer({
        ...onDevice,
        chatServerId: OFFICE,
        lastOpenedId: HOME,
      }),
    ).toBe(OFFICE);
    expect(modelsOpeningServer({ ...onDevice, lastOpenedId: OFFICE })).toBe(
      OFFICE,
    );
    expect(modelsOpeningServer(onDevice)).toBe(HOME);
    // A checked id that was deleted counts as this device.
    expect(
      modelsOpeningServer({
        saved,
        checkedTarget: "gone",
        lastOpenedId: OFFICE,
      }),
    ).toBe(OFFICE);
    expect(modelsOpeningServer({ saved, checkedTarget: null })).toBe(HOME);
  });

  it("opens on nothing when no server is saved", () => {
    expect(
      modelsOpeningServer({ saved: [], requested: HOME, checkedTarget: HOME }),
    ).toBeUndefined();
  });
});
