import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  SessionSharingPermissions,
  sharingFetch,
} from "../../platform/network-sharing-core";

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
    await assert.rejects(fetcher(request), { name: "AbortError" });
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
    assert.equal(one, same);
    await Promise.resolve();
    assert.equal(pending.length, 1);
    pending[0]!(true);
    await one;
    await Promise.resolve();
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
    const rejected = assert.rejects(result, { name: "AbortError" });
    await Promise.resolve();
    permissions.reset();
    answer(true);
    await rejected;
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
    const rejected = assert.rejects(result, { name: "AbortError" });
    await Promise.resolve();
    controller.abort();
    answer(true);
    await rejected;
    assert.equal(calls, 0);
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
