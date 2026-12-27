import { describe, expect, it } from "vitest";
import { personaModelPatch } from "@locallab/personas-bindings";
import type { ChatProviderRegistration } from "../providers";
import { chooseChatConnection, type ChatConnectionSources } from "./connection";

const CHAT = "00000000-0000-7000-8000-000000000001";
const id = (n: number) => `00000000-0000-7000-8000-0000000001${n}0`;
const server = (
  n: number,
  kind: ChatProviderRegistration["kind"] = "lmstudio",
): ChatProviderRegistration => ({
  id: id(n),
  label: `Server ${n}`,
  kind,
  modelId: "some-model",
  endpoint: `https://server-${n}.test/v1`,
});

function sources(state: {
  registrations?: ChatProviderRegistration[];
  chatUses?: ChatProviderRegistration;
  saved?: string[];
  checked?: string;
  stored?: string | null;
}): ChatConnectionSources {
  const registrations = state.registrations ?? [];
  return {
    registry: {
      get: async (wanted) => registrations.find((item) => item.id === wanted),
      selected: async () => state.chatUses,
      list: async () => registrations,
    },
    servers: {
      list: async () => (state.saved ?? []).map((saved) => ({ id: saved })),
      readActiveTarget: async () => state.checked ?? "on-device",
    },
    readStoredTarget: async () =>
      state.stored === undefined ? null : state.stored,
  };
}
const ask = (
  state: Parameters<typeof sources>[0],
  personaProfile: unknown = {},
) =>
  chooseChatConnection(sources(state), {
    conversationId: CHAT,
    personaProfile,
  });

describe("which connection answers the next message", () => {
  it("uses the first-run path when nothing is saved or checked", async () => {
    expect(await ask({})).toEqual({
      status: "chosen",
      selected: undefined,
      sendOnDevice: false,
    });
  });

  it("keeps the chat's own connection when no server is checked", async () => {
    const own = server(1);
    expect(await ask({ registrations: [own], chatUses: own })).toEqual({
      status: "chosen",
      selected: own,
      sendOnDevice: false,
    });
  });

  it("switches to the server checked in Settings and shows it", async () => {
    const own = server(1);
    const checked = server(2);
    expect(
      await ask({
        registrations: [own, checked],
        chatUses: own,
        saved: [own.id, checked.id],
        checked: checked.id,
        stored: checked.id,
      }),
    ).toEqual({
      status: "chosen",
      selected: checked,
      sendOnDevice: false,
      shown: { registration: checked },
    });
  });

  it("ignores a checked server that is not a chat connection", async () => {
    const own = server(1);
    expect(
      await ask({
        registrations: [own],
        chatUses: own,
        saved: [own.id, id(9)],
        checked: id(9),
        stored: id(9),
      }),
    ).toEqual({ status: "chosen", selected: own, sendOnDevice: false });
  });

  it("leaves a server for this device only when on-device was checked by hand", async () => {
    const own = server(1);
    expect(
      await ask({
        registrations: [own],
        chatUses: own,
        saved: [own.id],
        checked: "on-device",
        stored: "on-device",
      }),
    ).toEqual({
      status: "chosen",
      selected: undefined,
      sendOnDevice: true,
      shown: { registration: undefined },
    });
    // Never checked: "on-device" is only the default, so the chat keeps its server.
    expect(
      await ask({
        registrations: [own],
        chatUses: own,
        saved: [own.id],
        checked: "on-device",
        stored: null,
      }),
    ).toEqual({ status: "chosen", selected: own, sendOnDevice: false });
  });

  it("does not re-route a chat that is already on this device", async () => {
    const local = server(3, "local-gguf");
    expect(
      await ask({
        registrations: [local],
        chatUses: local,
        checked: "on-device",
        stored: "on-device",
      }),
    ).toEqual({ status: "chosen", selected: local, sendOnDevice: false });
  });

  it("lets a model bound to the persona win over the checked server, without changing what is shown", async () => {
    const bound = server(4);
    const checked = server(2);
    expect(
      await ask(
        {
          registrations: [bound, checked],
          saved: [checked.id],
          checked: checked.id,
          stored: checked.id,
        },
        personaModelPatch(bound.id),
      ),
    ).toEqual({ status: "chosen", selected: bound, sendOnDevice: false });
  });

  it("refuses, rather than fall back, when the persona's model was removed", async () => {
    const result = await ask(
      { registrations: [server(1)] },
      personaModelPatch(id(8)),
    );
    expect(result.status).toBe("persona-model-missing");
    expect(result).toHaveProperty(
      "message",
      expect.stringContaining("removed from Connections"),
    );
  });
});
