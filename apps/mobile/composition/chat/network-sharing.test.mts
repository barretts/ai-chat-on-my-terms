import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { describe, it, vi } from "vitest";
import {
  SessionSharingPermissions,
  sharingFetch,
} from "../../platform/network-sharing-core";
import {
  currentSharingPrompt,
  requestResearchSharing,
  resetNetworkSharingPermissions,
} from "../../platform/network-sharing-state";
import { researchProviderFetch } from "../../platform/provider-fetch.web";

describe("external service consent boundary", () => {
  it("declining never invokes the transport or consumes a request body", async () => {
    let calls = 0;
    const permissions = new SessionSharingPermissions(async () => false);
    const fetcher = sharingFetch(
      async () => {
        calls++;
        return new Response();
      },
      permissions,
      "ai",
    );
    const request = new Request("https://api.example.test/v1/chat", {
      method: "POST",
      body: "private draft",
    });
    await assert.rejects(fetcher(request), {
      name: "AbortError",
      reason: "declined",
    });
    assert.equal(calls, 0);
    assert.equal(request.bodyUsed, false);
    assert.equal(await request.text(), "private draft");
  });

  it("remembers only the approved origin and purpose for the current session", async () => {
    const prompts: string[] = [];
    const permissions = new SessionSharingPermissions(
      async ({ origin, purpose }) => {
        prompts.push(`${purpose}:${origin}`);
        return true;
      },
    );
    await permissions.request("https://one.example.test/v1/chat", "ai");
    await permissions.request("https://one.example.test/v1/audio", "ai");
    await permissions.request("https://two.example.test/v1/chat", "ai");
    await permissions.request(
      "https://one.example.test/search?q=private",
      "research",
    );
    assert.deepEqual(prompts, [
      "ai:https://one.example.test",
      "ai:https://two.example.test",
      "research:https://one.example.test",
    ]);
    permissions.reset();
    await permissions.request("https://one.example.test/v1/chat", "ai");
    assert.equal(prompts.length, 4);
  });

  it("coalesces concurrent requests and serializes different destination prompts", async () => {
    const pending: ((allow: boolean) => void)[] = [];
    const permissions = new SessionSharingPermissions(
      () => new Promise((resolve) => pending.push(resolve)),
    );
    const one = permissions.request("https://one.example.test/chat", "ai");
    const same = permissions.request("https://one.example.test/chat", "ai");
    const two = permissions.request("https://two.example.test/chat", "ai");
    await setImmediate();
    assert.equal(pending.length, 1);
    pending[0]!(true);
    await Promise.all([one, same]);
    await setImmediate();
    assert.equal(pending.length, 2);
    pending[1]!(true);
    await two;
  });

  it("permission reset invalidates an outstanding prompt", async () => {
    let answer!: (allow: boolean) => void;
    const permissions = new SessionSharingPermissions(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    const result = permissions.request("https://api.example.test/chat", "ai");
    const rejected = assert.rejects(result, {
      name: "AbortError",
      reason: "reset",
    });
    await Promise.resolve();
    permissions.reset();
    await rejected;
    answer(true);
    assert.throws(
      () => permissions.requireGranted("https://api.example.test", "ai"),
      { reason: "reset" },
    );
  });

  it("cancellation while permission is pending prevents transmission", async () => {
    let answer!: (allow: boolean) => void;
    let calls = 0;
    const permissions = new SessionSharingPermissions(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    const fetcher = sharingFetch(
      async () => {
        calls++;
        return new Response();
      },
      permissions,
      "ai",
    );
    const controller = new AbortController();
    const result = fetcher("https://api.example.test/chat", {
      method: "POST",
      body: "private",
      signal: controller.signal,
    });
    const rejected = assert.rejects(result, {
      name: "AbortError",
      reason: "aborted",
    });
    await Promise.resolve();
    controller.abort();
    await rejected;
    answer(true);
    assert.equal(calls, 0);
  });

  it("releases the last canceled prompt so the next origin can ask immediately", async () => {
    resetNetworkSharingPermissions();
    try {
      const controller = new AbortController();
      const first = requestResearchSharing(
        "https://first.example.test",
        controller.signal,
      );
      const next = requestResearchSharing("https://second.example.test");
      const canceled = assert.rejects(first, { reason: "aborted" });
      await setImmediate();
      const visible = currentSharingPrompt();
      assert.equal(visible?.origin, "https://first.example.test");
      controller.abort();
      assert.equal(currentSharingPrompt(), null);
      await canceled;
      await setImmediate();
      visible?.complete(true);
      assert.equal(
        currentSharingPrompt()?.origin,
        "https://second.example.test",
      );
      currentSharingPrompt()?.complete(true);
      await next;
    } finally {
      resetNetworkSharingPermissions();
    }
  });

  it("keeps a shared prompt open while another request still needs it", async () => {
    const controller = new AbortController();
    const answer = Promise.withResolvers<boolean>();
    let promptSignal!: AbortSignal;
    const permissions = new SessionSharingPermissions(
      (_destination, signal) => {
        promptSignal = signal;
        return answer.promise;
      },
    );
    const first = permissions.request(
      "https://one.example.test",
      "research",
      controller.signal,
    );
    const second = permissions.request(
      "https://one.example.test/search",
      "research",
    );
    const canceled = assert.rejects(first, { reason: "aborted" });
    await setImmediate();
    controller.abort();
    await canceled;
    assert.equal(promptSignal.aborted, false);
    answer.resolve(true);
    await second;
  });

  it("fails closed at dispatch after reset without asking again", async () => {
    const endpoint = "https://api.example.test/v1/search";
    let prompts = 0;
    let calls = 0;
    const permissions = new SessionSharingPermissions(async () => {
      prompts++;
      return true;
    });
    const fetcher = sharingFetch(
      async () => {
        calls++;
        return new Response();
      },
      permissions,
      "research",
      { prompt: false },
    );
    await assert.rejects(fetcher(endpoint), { reason: "reset" });
    await permissions.request(endpoint, "research");
    const previousApproval = permissions.requireGranted(endpoint, "research");
    await fetcher(endpoint);
    permissions.reset();
    await assert.rejects(fetcher(endpoint), { reason: "reset" });
    await permissions.request(endpoint, "research");
    assert.throws(previousApproval, { reason: "reset" });
    assert.deepEqual({ prompts, calls }, { prompts: 2, calls: 1 });
  });

  it("blocks the preview relay dispatch if permission is reset during configuration lookup", async () => {
    resetNetworkSharingPermissions();
    const config = Promise.withResolvers<Response>();
    const appOrigin = "http://localhost:8081";
    const upstream = "https://search.example.test";
    const fetcher = vi.fn(() => config.promise);
    vi.stubGlobal("window", { location: new URL(appOrigin) });
    vi.stubGlobal("fetch", fetcher);
    try {
      const allowed = requestResearchSharing(upstream);
      await setImmediate();
      currentSharingPrompt()?.complete(true);
      await allowed;
      const pending = researchProviderFetch(`${upstream}/search?q=fixture`);
      const rejected = assert.rejects(pending, { reason: "reset" });
      const controller = new AbortController();
      const canceled = assert.rejects(
        researchProviderFetch(`${upstream}/search?q=canceled`, {
          signal: controller.signal,
        }),
        { name: "AbortError" },
      );
      assert.equal(fetcher.mock.calls.length, 1);
      controller.abort();
      await canceled;
      resetNetworkSharingPermissions();
      config.resolve(Response.json({ providerOrigins: [upstream] }));
      await rejected;
      assert.equal(fetcher.mock.calls.length, 1);
      assert.equal(currentSharingPrompt(), null);
    } finally {
      vi.unstubAllGlobals();
      resetNetworkSharingPermissions();
    }
  });

  it("sends approved research directly from a packaged desktop origin", async () => {
    resetNetworkSharingPermissions();
    const upstream = "https://search.example.test/search?q=fixture";
    const fetcher = vi.fn(async () => new Response());
    vi.stubGlobal("window", { location: new URL("tauri://localhost") });
    vi.stubGlobal("fetch", fetcher);
    try {
      await assert.rejects(researchProviderFetch(upstream), {
        reason: "reset",
      });
      const allowed = requestResearchSharing(upstream);
      await setImmediate();
      currentSharingPrompt()?.complete(true);
      await allowed;
      await researchProviderFetch(upstream);
      assert.deepEqual(fetcher.mock.calls, [[upstream, undefined]]);
    } finally {
      vi.unstubAllGlobals();
      resetNetworkSharingPermissions();
    }
  });

  it("allows content-free catalog reads but requires consent for research queries", async () => {
    let prompts = 0;
    const permissions = new SessionSharingPermissions(async () => {
      prompts++;
      return false;
    });
    const fetcher = sharingFetch(
      async () => new Response("{}"),
      permissions,
      "ai",
    );
    await fetcher("https://api.example.test/v1/models");
    assert.equal(prompts, 0);
    await assert.rejects(
      fetcher("https://search.example.test/search?q=private"),
      { name: "AbortError" },
    );
    assert.equal(prompts, 1);
  });
});
