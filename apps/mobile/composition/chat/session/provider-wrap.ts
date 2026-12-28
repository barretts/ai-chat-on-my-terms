import type { CapabilityMap, ProviderPort } from "@locallab/contracts/ports";
import {
  ToolLoopEngine,
  ToolRegistry,
  type RegisteredTool,
  type ToolInvocationStore,
} from "@locallab/tools/engine";
import { withWebResearch, type createWebResearchClient } from "../web-research";
import { withWebResearchToolSources } from "../web-research-tool-sources";
import {
  withVerifiedWorkspaceFileSave,
  withWorkspaceFileOutput,
  type WorkspaceOutputStore,
} from "../workspace-file-output";

export interface TurnProviderInput {
  /** Every tool the model may call this turn, in the order they are offered. */
  loopTools: readonly RegisteredTool[];
  /** How many of those are the web research tools. */
  webToolCount: number;
  toolPolicy: { engaged: boolean; roundLimit: number | null };
  capabilities: CapabilityMap;
  /** The whole context window and the part kept for the reply. */
  budget: number;
  reservation: number;
  /** Tokens kept for web results the user asked for. */
  webReservation: number;
  /** A file the reply should be saved to. */
  fileIntent: { path: string } | undefined;
  /** That file as it is now, when it exists. */
  existingFile: { revision: number } | undefined;
  /** The message asks to read or list files. */
  wantsFiles: boolean;
  text: string;
  /** What the user asked the web for in this message. */
  webPlan: { search: boolean; fetchPages: boolean; searchQuery?: string };
}

export interface TurnProviderDeps {
  createId(): string;
  toolInvocations: ToolInvocationStore;
  fileStore: WorkspaceOutputStore;
  researchClient: ReturnType<typeof createWebResearchClient>;
}

/**
 * Wraps the model's provider for one turn: a tool loop when tools are
 * offered, saving the reply to a file when one was asked for, source
 * links for web tools, and web results the user asked for placed in
 * front of the prompt.
 */
export function wrapProviderForTurn<C>(
  port: ProviderPort<C>,
  deps: TurnProviderDeps,
  input: TurnProviderInput,
): ProviderPort<C> {
  let documentPort = port;
  if (input.loopTools.length) {
    const registry = new ToolRegistry();
    for (const tool of input.loopTools) registry.register(tool);
    documentPort = new ToolLoopEngine({
      registry,
      store: deps.toolInvocations,
      createId: deps.createId,
    }).wrap(port, () => ({
      globalEnabled: input.toolPolicy.engaged,
      capabilities: input.capabilities,
      roundLimit: input.toolPolicy.roundLimit,
      finishWithCollectedEvidence:
        input.webToolCount === input.loopTools.length,
      maxToolCalls: 12,
      deadlineMs: 300_000,
      maxArgumentBytes: 1_000_000,
      maxResultBytes: 256 * 1024,
      maxContextBytes: 8 * 1024 * 1024,
      maxEventBytes: 1024 * 1024,
      maxTotalEventBytes: 8 * 1024 * 1024,
      tokenBudget: input.budget,
      reservedOutputTokens: input.reservation,
    }));
    if (input.fileIntent)
      documentPort = withVerifiedWorkspaceFileSave(documentPort, {
        path: input.fileIntent.path,
      });
  } else if (input.fileIntent) {
    documentPort = withWorkspaceFileOutput(port, {
      store: deps.fileStore,
      path: input.fileIntent.path,
      ...(input.existingFile
        ? { expectedRevision: input.existingFile.revision }
        : {}),
      createId: deps.createId,
    });
  } else if (input.wantsFiles) {
    throw new Error(
      "This model has not reported support for reading or listing workspace files. Open Files to preview them, or select a model with file tool support. You can still ask this model to write a Markdown or text file.",
    );
  }
  if (input.webToolCount)
    documentPort = withWebResearchToolSources(documentPort);
  return withWebResearch(documentPort, {
    client: deps.researchClient,
    text: input.text,
    search: input.webPlan.search,
    fetchPages: input.webPlan.fetchPages,
    ...(input.webPlan.searchQuery !== undefined
      ? { searchQuery: input.webPlan.searchQuery }
      : {}),
    maxContextCharacters: Math.max(256, input.webReservation * 2),
    maxContextBytes: Math.max(0, input.webReservation * 4 - 64),
    createId: deps.createId,
  });
}
