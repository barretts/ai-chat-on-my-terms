import type { PortResult } from "@locallab/contracts/ports";
import type {
  RegisteredTool,
  ToolExecutionContext,
} from "@locallab/tools-engine";
import {
  publicPageUrl,
  stopForResearchConsent,
  WEB_FETCH_TOOL,
  WebResearchError,
  type WebSource,
} from "./web-research";

export const WEB_SEARCH_TOOL = "web_search";
/** Stable identity for the built-in research server; it never changes per run. */
export const WEB_TOOL_SERVER_ID = "00000000-0000-7000-8000-000000000086";
export const WEB_TOOL_LIMITS = Object.freeze({
  searchesPerTurn: 2,
  fetchesPerTurn: 4,
  searchResultCharacters: 800,
  searchResults: 8,
  pageCharacters: 12_000,
});

function object(
  input: unknown,
  allowedKeys: readonly string[],
  toolName: string,
): Record<string, unknown> {
  if (
    typeof input !== "object" ||
    input === null ||
    Array.isArray(input) ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(input)) ||
    Object.keys(input).some((key) => !allowedKeys.includes(key))
  )
    throw new Error(
      `The ${toolName} arguments must be a complete JSON object with only the documented fields.`,
    );
  return input as Record<string, unknown>;
}

function searchInput(input: unknown): { query: string } {
  const value = object(input, ["query"], WEB_SEARCH_TOOL);
  if (typeof value.query !== "string")
    throw new Error(`${WEB_SEARCH_TOOL} requires query text.`);
  const query = value.query.replace(/\s+/g, " ").trim();
  if (!query || query.length > 500)
    throw new Error(
      `${WEB_SEARCH_TOOL} needs a search query of 1 to 500 characters.`,
    );
  return { query };
}

function fetchInput(input: unknown): { url: string } {
  const value = object(input, ["url"], WEB_FETCH_TOOL);
  if (typeof value.url !== "string" || !value.url || value.url.length > 2048)
    throw new Error(
      `${WEB_FETCH_TOOL} requires a public http(s) URL of at most 2048 characters.`,
    );
  return { url: value.url };
}

function compactSource(source: WebSource): {
  url: string;
  title: string;
  text: string;
  kind: WebSource["kind"];
} {
  return {
    url: source.url,
    title: source.title.slice(0, 200),
    text: source.text.slice(
      0,
      source.kind === "page-excerpt"
        ? WEB_TOOL_LIMITS.pageCharacters
        : WEB_TOOL_LIMITS.searchResultCharacters,
    ),
    kind: source.kind,
  };
}

function researchSkipped(cause: WebResearchError): PortResult<unknown> {
  return {
    ok: true,
    value: {
      webResearchSkipped:
        cause.reason === "sharing-declined" ? "declined" : "canceled",
      message: `${cause.message} Continue with the information you have.`,
    },
  };
}

function researchFailure(cause: unknown): PortResult<unknown> {
  const message =
    cause instanceof WebResearchError
      ? cause.message
      : "Web research could not finish. Try a different query or public link.";
  return {
    ok: false,
    error: { code: "offline", message, recoverable: true },
  };
}

function isDuplicateResearchResult(output: unknown): boolean {
  return (
    output !== null &&
    typeof output === "object" &&
    "duplicateResearch" in output &&
    output.duplicateResearch === true
  );
}

/** One client per turn so search/read counters are per answer, not per app. */
export function createWebResearchTools(
  client: {
    search(query: string, signal: AbortSignal): Promise<WebSource[]>;
    fetchPage(url: string, signal: AbortSignal): Promise<WebSource>;
  },
): readonly RegisteredTool[] {
  const searches = new Set<string>();
  const fetches = new Set<string>();
  let sharingStopped: WebResearchError | undefined;
  return [
    {
      name: WEB_SEARCH_TOOL,
      serverId: WEB_TOOL_SERVER_ID,
      isDuplicateResult: isDuplicateResearchResult,
      description:
        "Search the public web for current, changing, or uncertain facts. Returns up to " +
        `${WEB_TOOL_LIMITS.searchResults} results with url, title and a short snippet. Search at most ${WEB_TOOL_LIMITS.searchesPerTurn} times per answer; refine one question instead of repeating it.`,
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            minLength: 1,
            maxLength: 500,
            description: "A focused search question.",
          },
        },
        required: ["query"],
        additionalProperties: false,
      },
      enabled: true,
      parseInput: (input) => searchInput(input),
      execute: async (
        input,
        context,
      ): Promise<PortResult<unknown>> => {
        if (sharingStopped) return researchSkipped(sharingStopped);
        const { query } = input as { query: string };
        const normalizedQuery = query.trim().replace(/\s+/g, " ").toLowerCase();
        if (searches.has(normalizedQuery))
          return {
            ok: true,
            value: {
              duplicateResearch: true,
              message: "This query was already attempted for this answer. Use the previous result or answer with the evidence you have.",
            },
          };
        if (searches.size >= WEB_TOOL_LIMITS.searchesPerTurn)
          return {
            ok: true,
            value: {
              results: [],
              message: `This answer already used its ${WEB_TOOL_LIMITS.searchesPerTurn} searches. Answer with the evidence you have or read one of the listed URLs.`,
            },
          };
        searches.add(normalizedQuery);
        try {
          if (context.signal.aborted)
            throw new WebResearchError(
              "Web research was canceled.",
              "canceled",
            );
          const results = await client.search(query, context.signal);
          return {
            ok: true,
            value: {
              results: results
                .slice(0, WEB_TOOL_LIMITS.searchResults)
                .map(compactSource),
              ...(results.length
                ? {}
                : {
                    message:
                      "No search results found. Try a more specific question or read a public link.",
                  }),
            },
          };
        } catch (cause) {
          if (context.signal.aborted) throw cause;
          if (stopForResearchConsent(cause)) {
            sharingStopped = cause;
            return researchSkipped(cause);
          }
          return researchFailure(cause);
        }
      },
    },
    {
      name: WEB_FETCH_TOOL,
      serverId: WEB_TOOL_SERVER_ID,
      isDuplicateResult: isDuplicateResearchResult,
      description:
        "Read one public web page as text. Use it on a promising search result URL to confirm details before answering. Public articles only; sign-in, local and challenge pages fail. Read at most " +
        `${WEB_TOOL_LIMITS.fetchesPerTurn} pages per answer.`,
      parameters: {
        type: "object",
        properties: {
          url: {
            type: "string",
            minLength: 1,
            maxLength: 2048,
            description: "A public http(s) URL to read.",
          },
        },
        required: ["url"],
        additionalProperties: false,
      },
      enabled: true,
      parseInput: (input) => fetchInput(input),
      execute: async (
        input,
        context,
      ): Promise<PortResult<unknown>> => {
        if (sharingStopped) return researchSkipped(sharingStopped);
        const { url } = input as { url: string };
        let validatedUrl: string;
        try {
          validatedUrl = publicPageUrl(url);
        } catch (cause) {
          return cause instanceof WebResearchError
            ? {
                ok: false,
                error: {
                  code: "permission",
                  message: cause.message,
                  recoverable: true,
                },
              }
            : researchFailure(cause);
        }
        if (fetches.has(validatedUrl))
          return {
            ok: true,
            value: {
              duplicateResearch: true,
              message: "This page was already requested for this answer. Use the previous result or answer with the evidence you have.",
            },
          };
        if (fetches.size >= WEB_TOOL_LIMITS.fetchesPerTurn)
          return {
            ok: true,
            value: {
              message: `This answer already read its ${WEB_TOOL_LIMITS.fetchesPerTurn} pages. Answer with the evidence you have.`,
            },
          };
        fetches.add(validatedUrl);
        try {
          if (context.signal.aborted)
            throw new WebResearchError(
              "Web research was canceled.",
              "canceled",
            );
          const source = await client.fetchPage(validatedUrl, context.signal);
          return {
            ok: true,
            value: { source: compactSource(source) },
          };
        } catch (cause) {
          if (context.signal.aborted) throw cause;
          if (stopForResearchConsent(cause)) {
            sharingStopped = cause;
            return researchSkipped(cause);
          }
          return researchFailure(cause);
        }
      },
    },
  ];
}
