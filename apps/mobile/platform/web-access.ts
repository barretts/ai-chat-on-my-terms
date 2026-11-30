import { fetch as expoFetch } from "expo/fetch";
import { tracedFetch } from "../features/diagnostics/trace-fetch";
import { sharingFetch } from "./network-sharing-core";
import { networkSharingPermissions } from "./network-sharing-state";

/** Web research uses its own credential-free transport, never provider headers. */
export const webAccessFetch: typeof fetch = sharingFetch(
  tracedFetch(
    (input, init) =>
      expoFetch(input, {
        method: "GET",
        headers: {
          accept: String(input).startsWith("https://r.jina.ai/")
            ? "application/json"
            : "text/html",
        },
        credentials: "omit",
        redirect: "error",
        ...(init?.signal ? { signal: init.signal } : {}),
      }),
    "Public web HTTP request",
  ),
  networkSharingPermissions,
  "research",
  { prompt: false },
);
