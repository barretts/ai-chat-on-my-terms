import {
  conservativeTokenCount,
  ContextBudgetError,
} from "@locallab/chat/context";

export interface ContextBudgetInput {
  /** Tools the model may call this turn; their definitions take room in the prompt. */
  tools: readonly { name: string; description: unknown; parameters: unknown }[];
  /** The Context window setting; anything but a number means "not set". */
  contextWindow: unknown;
  /** The Max output tokens setting; anything but a number means "not set". */
  maxOutputTokens: unknown;
  reasoning: boolean;
  /** GGUF or Apple's model on this device, which are capped at 8192 tokens. */
  onDeviceRun: boolean;
  /** What the server reported for the selected model, when it reports anything. */
  detected?:
    | { contextWindowTokens?: number; maxOutputTokens?: number }
    | undefined;
  /** The user asked for a search or a page read in this message. */
  explicitResearch: boolean;
}

export interface ContextBudget {
  /** The whole window this run may use. */
  budget: number;
  toolReservation: number;
  webReservation: number;
  /** What is left for the conversation itself. */
  chatBudget: number;
  /** Tokens kept back for the reply. */
  reservation: number;
}

/**
 * Divides the model's context window for one send: room for tool
 * definitions, room for web results, room for the reply, and the rest for
 * the conversation.
 */
export function planContextBudget(input: ContextBudgetInput): ContextBudget {
  const toolReservation = input.tools.length
    ? conservativeTokenCount([
        {
          id: "workspace-tool-definitions",
          role: "system",
          parts: [
            {
              type: "text",
              text: JSON.stringify(
                input.tools.map(({ name, description, parameters }) => ({
                  name,
                  description,
                  parameters,
                })),
              ),
            },
          ],
        },
      ]) + 64
    : 0;
  const requestedBudget =
    typeof input.contextWindow === "number"
      ? Math.max(
          256,
          Math.min(input.onDeviceRun ? 8192 : 2_000_000, input.contextWindow),
        )
      : 4096;
  const budget = Math.min(
    requestedBudget,
    input.detected?.contextWindowTokens ?? requestedBudget,
  );
  const webReservation = input.explicitResearch
    ? Math.min(2000, Math.floor(budget / 3))
    : 0;
  const chatBudget = budget - webReservation - toolReservation;
  if (chatBudget < 2)
    throw new ContextBudgetError(
      `Web research and file tools need more room than this ${budget}-token context allows. Increase Context window to match your model or turn these options off. Your draft is preserved.`,
    );
  const configuredOutputTokens =
    typeof input.maxOutputTokens === "number"
      ? Math.max(1, input.maxOutputTokens)
      : Math.min(Math.floor(chatBudget / 2), input.reasoning ? 4096 : 2048);
  const reservation = Math.min(
    chatBudget - 1,
    configuredOutputTokens,
    input.detected?.maxOutputTokens ?? Number.MAX_SAFE_INTEGER,
  );
  return { budget, toolReservation, webReservation, chatBudget, reservation };
}
