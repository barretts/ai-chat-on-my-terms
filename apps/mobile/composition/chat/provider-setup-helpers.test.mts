import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { HostScopedSecretStore } from "@locallab/security-secrets";
import { HttpTransportError } from "@locallab/network-http";
import {
  putProviderCredential,
  verifyOpenRouterCredential,
} from "./provider-setup-helpers";

describe("provider setup credentials", () => {
  it("checks only the current OpenRouter key and retains full validation responses until the app boundary", async () => {
    const values = new Map<string, string>();
    const store = new HostScopedSecretStore(
      {
        get: async (key) => values.get(key) ?? null,
        set: async (key, value) => {
          values.set(key, value);
        },
        delete: async (key) => {
          values.delete(key);
        },
      },
      "openrouter-key-check-fixture",
    );
    const credential = await putProviderCredential(
      store,
      "openrouter",
      "https://openrouter.ai",
      "fixture-only-key",
    );
    const calls: string[] = [];
    await verifyOpenRouterCredential(
      store,
      credential.ref,
      async (url, init) => {
        calls.push(String(url));
        assert.equal(
          new Headers(init?.headers).get("authorization"),
          "Bearer fixture-only-key",
        );
        return Response.json({
          data: { label: "fixture-only", limit_remaining: 1 },
        });
      },
    );
    assert.deepEqual(calls, ["https://openrouter.ai/api/v1/key"]);
    for (const status of [401, 403, 429, 500]) {
      await assert.rejects(
        verifyOpenRouterCredential(store, credential.ref, async () =>
          Response.json(
            { error: { message: "fixture-only-key private-response" } },
            { status },
          ),
        ),
        (error: Error) => {
          assert.ok(error.cause instanceof HttpTransportError);
          assert.equal(error.cause.status, status);
          assert.match(error.message, /fixture-only-key private-response/);
          assert.match(error.message, /Response body/);
          assert.match(
            error.message,
            status === 401 || status === 403
              ? /rejected this API key/
              : status === 429
                ? /rate limiting/
                : /could not be completed/,
          );
          return true;
        },
      );
    }
    await assert.rejects(
      verifyOpenRouterCredential(store, credential.ref, async () =>
        Response.json({ data: [] }),
      ),
      (error: Error) => {
        assert.match(error.message, /could not be completed/);
        assert.ok(error.cause instanceof Error);
        assert.match(error.cause.message, /invalid key-check response/);
        return true;
      },
    );
  });

  it("retains text and structured validation responses without an error.message or a length cap", async () => {
    const values = new Map<string, string>();
    const store = new HostScopedSecretStore(
      {
        get: async (key) => values.get(key) ?? null,
        set: async (key, value) => {
          values.set(key, value);
        },
        delete: async (key) => {
          values.delete(key);
        },
      },
      "full-response-fixture",
    );
    const credential = await putProviderCredential(
      store,
      "openrouter",
      "https://openrouter.ai",
      "fixture-key",
    );
    const bodies = [
      "upstream reverse proxy failure\n" +
        "detail ".repeat(1500) +
        "last-line-fixture",
      JSON.stringify({
        detail: "bad request",
        request_id: "key-check-fixture",
        metadata: {
          explanation: "detail ".repeat(1500) + "last-field-fixture",
        },
      }),
    ];
    for (const body of bodies) {
      await assert.rejects(
        verifyOpenRouterCredential(
          store,
          credential.ref,
          async () =>
            new Response(body, {
              status: 502,
              statusText: "Bad Gateway",
              headers: { "content-type": "text/plain" },
            }),
        ),
        (error: Error) => {
          assert.ok(error.message.includes(body));
          assert.match(error.message, /502 Bad Gateway/);
          return true;
        },
      );
    }
  });

  it("keeps LAN authorization complete while rejecting empty or multiline keys before storage", async () => {
    const values = new Map<string, string>();
    const store = new HostScopedSecretStore(
      {
        get: async (key) => values.get(key) ?? null,
        set: async (key, value) => {
          values.set(key, value);
        },
        delete: async (key) => {
          values.delete(key);
        },
      },
      "setup-helper-fixture",
    );
    for (const kind of ["ollama", "lmstudio", "compatible"] as const) {
      const descriptor = await putProviderCredential(
        store,
        kind,
        "http://192.168.1.2:8080",
        " Bearer Bearer fixture-token ",
      );
      assert.deepEqual(
        { ...(await store.resolveHeaders(descriptor.host, [descriptor.ref])) },
        { authorization: "Bearer fixture-token" },
      );
    }
    const storedCount = values.size;
    for (const invalid of ["", " \t ", "Bearer ", "line\nbreak"]) {
      assert.throws(
        () =>
          putProviderCredential(
            store,
            "openai",
            "https://api.example",
            invalid,
          ),
        /valid provider API key/,
      );
    }
    assert.equal(values.size, storedCount);
  });
});
