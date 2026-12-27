import {
  creativeWritingRequested,
  offlineInstructionRequested,
} from "../web-research";
import {
  DEFAULT_WEB_RESEARCH_MODE,
  resolveEffectiveWebResearchMode,
} from "../web-research-settings";
import {
  WORKSPACE_FILES_TOOL,
  requestsWorkspaceTools,
  workspaceFileIntent,
} from "../workspace-file-intent";

type WebMode = Parameters<typeof resolveEffectiveWebResearchMode>[0];
type WebOverride = Parameters<typeof resolveEffectiveWebResearchMode>[1];

/** What the message asks of the chat's workspace files. */
export function turnFileRequest(text: string, toolIds: readonly string[]) {
  const filesPicked = toolIds.includes(WORKSPACE_FILES_TOOL);
  const fileIntent =
    workspaceFileIntent(text) ??
    (filesPicked ? { path: "notes.md" } : undefined);
  return {
    /** A file the reply should be saved to; "notes.md" when Files was picked without naming one. */
    fileIntent,
    wantsFiles: !!fileIntent || requestsWorkspaceTools(text) || filesPicked,
  };
}

export interface TurnToolInput {
  text: string;
  wantsFiles: boolean;
  /** The reply comes from a GGUF on this device, which always takes tool calls. */
  onDeviceGguf: boolean;
  /** The server said this model takes tool calls. */
  serverReportsTools: boolean;
  /** The saved Web research mode and this chat's override of it. */
  webMode: WebMode | undefined;
  webOverride: WebOverride;
  /** Saved tool servers that may be used this turn. */
  toolServerCount: number;
}

/**
 * Whether the provider must be built with tool calling for this turn. It is
 * decided before the provider exists, from what the message asks for and
 * what is switched on.
 */
export function planTurnTools(input: TurnToolInput) {
  const offlineRequested = offlineInstructionRequested(input.text);
  const modelToolsSupported = input.onDeviceGguf || input.serverReportsTools;
  const webAutoRequested =
    modelToolsSupported &&
    resolveEffectiveWebResearchMode(
      input.webMode ?? DEFAULT_WEB_RESEARCH_MODE,
      input.webOverride,
    ) === "auto" &&
    !offlineRequested &&
    !creativeWritingRequested(input.text);
  const wantsTime =
    /\b(?:what time is it|current time|local time|time right now)\b/i.test(
      input.text,
    );
  return {
    wantsTime,
    toolsEnabled:
      modelToolsSupported &&
      (wantsTime ||
        input.wantsFiles ||
        webAutoRequested ||
        input.toolServerCount > 0),
  };
}
