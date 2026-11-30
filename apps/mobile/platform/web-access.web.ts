/** The desktop preview relays two fixed public services to avoid browser CORS. */
import { tracedFetch } from "../features/diagnostics/trace-fetch";
import { sharingFetch } from "./network-sharing-core";
import { networkSharingPermissions } from "./network-sharing-state";
import { hasLocalPreviewOrigin } from "./preview-relay";

const fetchPublicWeb = tracedFetch((input, init) => {
  const target = String(input);
  if (hasLocalPreviewOrigin(window.location)) {
    const url = new URL("/_locallab/web", window.location.origin);
    url.searchParams.set("url", target);
    return fetch(url, {
      method: "GET",
      headers: { "x-locallab-preview": "1" },
      credentials: "omit",
      redirect: "error",
      ...(init?.signal ? { signal: init.signal } : {}),
    });
  }
  return fetch(input, {
    method: "GET",
    headers: {
      accept: target.startsWith("https://r.jina.ai/")
        ? "application/json"
        : "text/html",
    },
    credentials: "omit",
    redirect: "error",
    ...(init?.signal ? { signal: init.signal } : {}),
  });
}, "Public web HTTP request");

export const webAccessFetch = sharingFetch(
  fetchPublicWeb,
  networkSharingPermissions,
  "research",
  { prompt: false },
);
