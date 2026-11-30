import { afterEach, expect, it, vi } from "vitest";
vi.mock("expo/fetch", () => ({ fetch: vi.fn(async () => new Response("{}")) }));
import { fetch as expoFetch } from "expo/fetch";
import { braveSearchFetch as nativeFetch } from "./brave-search-fetch";
import { braveSearchFetch as webFetch } from "./brave-search-fetch.web";
import {
  currentSharingPrompt,
  requestResearchSharing,
  resetNetworkSharingPermissions,
} from "./network-sharing-state";

afterEach(() => {
  resetNetworkSharingPermissions();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

async function allowBrave() {
  const origin = "https://api.search.brave.com";
  const permission = requestResearchSharing(origin);
  await vi.waitFor(() =>
    expect(currentSharingPrompt()).toMatchObject({
      origin,
      purpose: "research",
    }),
  );
  currentSharingPrompt()?.complete(true);
  await permission;
}
const endpoint =
  "https://api.search.brave.com/res/v1/web/search?q=Expo&count=5&extra_snippets=true";
const init: RequestInit = {
  credentials: "include",
  redirect: "follow",
  headers: {
    "x-subscription-token": "fixture-brave-key",
    authorization: "must-not-leak",
    cookie: "must-not-leak",
    "x-api-key": "must-not-leak",
  },
};

it("native Brave transport forwards only the selected search token and fixed Accept header", async () => {
  await allowBrave();
  await nativeFetch(endpoint, init);
  expect(expoFetch).toHaveBeenCalledWith(endpoint, {
    method: "GET",
    credentials: "omit",
    redirect: "error",
    headers: {
      accept: "application/json",
      "x-subscription-token": "fixture-brave-key",
    },
  });
});
it("neither platform forwards a Brave token to a different host or endpoint", async () => {
  vi.stubGlobal("window", {
    location: { hostname: "localhost", origin: "http://localhost:8085" },
  });
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  for (const transport of [nativeFetch, webFetch]) {
    for (const url of [
      "https://example.com/",
      "https://api.search.brave.com/other",
      "https://user:password@api.search.brave.com/res/v1/web/search?q=Expo",
    ])
      await expect(transport(url, init)).rejects.toThrow(/Only the configured/);
  }
  expect(expoFetch).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});
it("local preview carries a token in a header to its dedicated fixed-service relay, never in a URL", async () => {
  vi.stubGlobal("window", {
    location: { hostname: "localhost", origin: "http://localhost:8085" },
  });
  const request = vi.fn(async () => new Response("{}"));
  vi.stubGlobal("fetch", request);
  await expect(webFetch(endpoint, init)).rejects.toMatchObject({
    reason: "reset",
  });
  expect(request).not.toHaveBeenCalled();
  expect(currentSharingPrompt()).toBeNull();
  await allowBrave();
  await webFetch(endpoint, init);
  const [url, options] = request.mock.calls[0] as unknown as [URL, RequestInit];
  expect(url.toString()).toBe(
    "http://localhost:8085/_locallab/search-api?q=Expo",
  );
  expect(options.headers).toEqual({
    accept: "application/json",
    "x-subscription-token": "fixture-brave-key",
    "x-locallab-preview": "1",
  });
  expect(options.credentials).toBe("omit");
  expect(options.redirect).toBe("error");
});

it("a desktop custom origin reaches Brave directly once approved", async () => {
  vi.stubGlobal("window", {
    location: { hostname: "localhost", origin: "null" },
  });
  const fetcher = vi.fn<typeof fetch>(async () => new Response("{}"));
  vi.stubGlobal("fetch", fetcher);
  await expect(webFetch(endpoint, init)).rejects.toMatchObject({
    reason: "reset",
  });
  expect(fetcher).not.toHaveBeenCalled();
  await allowBrave();
  expect(await webFetch(endpoint, init)).toBeInstanceOf(Response);
  expect(fetcher).toHaveBeenCalledExactlyOnceWith(new URL(endpoint), {
    method: "GET",
    credentials: "omit",
    redirect: "error",
    headers: {
      accept: "application/json",
      "x-subscription-token": "fixture-brave-key",
    },
  });
});
