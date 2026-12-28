import { describe, expect, it } from "vitest";
import { ContextBudgetError } from "@locallab/chat/context";
import { planContextBudget, type ContextBudgetInput } from "./budget";

const base: ContextBudgetInput = {
  tools: [],
  contextWindow: undefined,
  maxOutputTokens: undefined,
  reasoning: false,
  onDeviceRun: false,
  explicitResearch: false,
};
const tool = {
  name: "workspace_read_file",
  description: "Read a file from this chat's workspace.",
  parameters: { type: "object", properties: { path: { type: "string" } } },
};

describe("context budget for one send", () => {
  it("uses 4096 tokens and half of it, at most 2048, for the reply when nothing is set", () => {
    expect(planContextBudget(base)).toEqual({
      budget: 4096,
      toolReservation: 0,
      webReservation: 0,
      chatBudget: 4096,
      reservation: 2048,
    });
  });

  it("caps an on-device run at 8192 and a server run at two million, never below 256", () => {
    expect(
      planContextBudget({ ...base, contextWindow: 32_768, onDeviceRun: true })
        .budget,
    ).toBe(8192);
    expect(
      planContextBudget({ ...base, contextWindow: 9_000_000 }).budget,
    ).toBe(2_000_000);
    expect(planContextBudget({ ...base, contextWindow: 10 }).budget).toBe(256);
  });

  it("never exceeds what the server reports for the model", () => {
    const plan = planContextBudget({
      ...base,
      contextWindow: 32_768,
      detected: { contextWindowTokens: 8000, maxOutputTokens: 500 },
    });
    expect(plan.budget).toBe(8000);
    expect(plan.reservation).toBe(500);
  });

  it("lets a reasoning model keep up to 4096 tokens for its reply", () => {
    expect(
      planContextBudget({ ...base, contextWindow: 32_768, reasoning: true })
        .reservation,
    ).toBe(4096);
  });

  it("honours a set reply limit but always leaves one token of conversation", () => {
    expect(
      planContextBudget({ ...base, maxOutputTokens: 300 }).reservation,
    ).toBe(300);
    expect(planContextBudget({ ...base, maxOutputTokens: 0 }).reservation).toBe(
      1,
    );
    expect(
      planContextBudget({ ...base, maxOutputTokens: 100_000 }).reservation,
    ).toBe(4095);
  });

  it("keeps a third of the window, at most 2000 tokens, for a search the user asked for", () => {
    expect(
      planContextBudget({ ...base, explicitResearch: true }).webReservation,
    ).toBe(1365);
    expect(
      planContextBudget({
        ...base,
        contextWindow: 32_768,
        explicitResearch: true,
      }).webReservation,
    ).toBe(2000);
  });

  it("takes room for tool definitions out of the conversation", () => {
    const plan = planContextBudget({ ...base, tools: [tool] });
    expect(plan.toolReservation).toBeGreaterThan(64);
    expect(plan.chatBudget).toBe(4096 - plan.toolReservation);
  });

  it("refuses when tools and web results leave no room for the conversation", () => {
    const many = Array.from({ length: 40 }, (_, index) => ({
      ...tool,
      name: `${tool.name}_${index}`,
    }));
    expect(() =>
      planContextBudget({ ...base, contextWindow: 256, tools: many }),
    ).toThrow(ContextBudgetError);
  });
});
