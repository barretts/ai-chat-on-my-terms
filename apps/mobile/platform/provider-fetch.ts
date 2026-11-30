/** Native Fetch keeps the selected server URL and its transport policy intact. */
import { tracedFetch } from "../features/diagnostics/trace-fetch";
import { sharingFetch } from "./network-sharing-core";
import { networkSharingPermissions } from "./network-sharing";
export const providerFetch: typeof fetch = sharingFetch(
  tracedFetch((input, init) => fetch(input, init), "Model HTTP request"),
  networkSharingPermissions,
  "ai",
);
