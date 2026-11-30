import { tracedFetch } from "../features/diagnostics/trace-fetch";
import { sharingFetch } from "./network-sharing-core";
import { networkSharingPermissions } from "./network-sharing-state";
import { hasLocalPreviewOrigin } from "./preview-relay";

const fetchBrave = tracedFetch((input, init) => {
  const target = new URL(String(input));
  const headers = {
    accept: "application/json",
    "x-subscription-token":
      new Headers(init?.headers).get("x-subscription-token") ?? "",
  };
  const local = hasLocalPreviewOrigin(window.location);
  const url = local
    ? new URL("/_locallab/search-api", window.location.origin)
    : target;
  if (local) url.searchParams.set("q", target.searchParams.get("q") ?? "");
  return fetch(url, {
    method: "GET",
    credentials: "omit",
    redirect: "error",
    headers: local ? { ...headers, "x-locallab-preview": "1" } : headers,
    ...(init?.signal ? { signal: init.signal } : {}),
  });
}, "Brave search HTTP request");

const approvedBraveFetch = sharingFetch(
  fetchBrave,
  networkSharingPermissions,
  "research",
  { prompt: false },
);

export const braveSearchFetch: typeof fetch = async (input, init) => {
  const target = new URL(String(input));
  if (
    target.origin !== "https://api.search.brave.com" ||
    target.pathname !== "/res/v1/web/search" ||
    target.username ||
    target.password
  )
    throw new Error("Only the configured Brave Search service is supported.");
  return approvedBraveFetch(input, init);
};
