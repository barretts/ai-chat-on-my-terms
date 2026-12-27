import { describe, expect, it } from "vitest";
import type { ProviderPort } from "@locallab/contracts/ports";
import { createCurrentTimeTool } from "@locallab/tools-builtins";
import {
  wrapProviderForTurn,
  type TurnProviderDeps,
  type TurnProviderInput,
} from "./provider-wrap";

const port: ProviderPort<unknown> = {
  listModels: async () => ({ ok: true, value: [] }),
  getCapabilities: async () => ({ ok: true, value: {} }),
  // eslint-disable-next-line require-yield
  async *startRun() {
    return;
  },
};
const deps = {
  createId: () => "00000000-0000-7000-8000-000000000301",
  toolInvocations: {},
  fileStore: {},
  researchClient: {},
} as unknown as TurnProviderDeps;
const base: TurnProviderInput = {
  loopTools: [],
  webToolCount: 0,
  toolPolicy: { engaged: true, roundLimit: 4 },
  capabilities: {},
  budget: 4096,
  reservation: 1024,
  webReservation: 0,
  fileIntent: undefined,
  existingFile: undefined,
  wantsFiles: false,
  text: "Tell me about tide pools.",
  webPlan: { search: false, fetchPages: false },
};
const tool = createCurrentTimeTool();

describe("the provider for one turn", () => {
  it("is the model's own provider when the turn asks for nothing extra", () => {
    expect(wrapProviderForTurn(port, deps, base)).toBe(port);
  });

  it("is wrapped when tools are offered, a file is to be saved, or the web was asked for", () => {
    expect(
      wrapProviderForTurn(port, deps, { ...base, loopTools: [tool] }),
    ).not.toBe(port);
    expect(
      wrapProviderForTurn(port, deps, {
        ...base,
        fileIntent: { path: "notes.md" },
      }),
    ).not.toBe(port);
    expect(
      wrapProviderForTurn(port, deps, {
        ...base,
        webReservation: 1000,
        webPlan: { search: true, fetchPages: false },
      }),
    ).not.toBe(port);
  });

  it("refuses to read or list files with a model that cannot call tools", () => {
    expect(() =>
      wrapProviderForTurn(port, deps, { ...base, wantsFiles: true }),
    ).toThrow(
      /has not reported support for reading or listing workspace files/,
    );
  });

  it("still saves a named file with such a model", () => {
    expect(() =>
      wrapProviderForTurn(port, deps, {
        ...base,
        wantsFiles: true,
        fileIntent: { path: "plan.md" },
      }),
    ).not.toThrow();
  });
});
