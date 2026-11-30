/** Native Fetch keeps the selected server URL and its transport policy intact. */
import { tracedFetch } from "../features/diagnostics/trace-fetch";
import { sharingFetch } from "./network-sharing-core";
import { networkSharingPermissions } from "./network-sharing-state";

const nativeFetch: typeof fetch = (input, init) => fetch(input, init);

export const providerFetch = sharingFetch(
  tracedFetch(nativeFetch, "Model HTTP request"),
  networkSharingPermissions,
  "ai",
);

export const researchProviderFetch = sharingFetch(
  tracedFetch(nativeFetch, "Web research HTTP request"),
  networkSharingPermissions,
  "research",
  { prompt: false },
);

export const mcpProviderFetch = sharingFetch(
  tracedFetch(nativeFetch, "Tool server HTTP request"),
  networkSharingPermissions,
  "ai",
  { allMethods: true, prompt: false },
);
