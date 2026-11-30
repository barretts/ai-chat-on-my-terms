import { expect, test } from "@playwright/test";
import { answerSharingPrompt } from "./research-sharing-fixture";

test("phone follows natural web requests, reuses a follow-up topic, reads links and preserves failed drafts", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 440, height: 956 });
  const endpoint = "https://automatic-web-fixture.example/v1";
  const sourceUrl = "https://docs.expo.dev/";
  const sourceTitle = "Expo documentation";
  const sourceEvidence =
    "The current Expo documentation fixture confirms the SDK details.";
  const requests: Array<{
    model: string;
    messages: Array<{ role: string; content: string }>;
  }> = [];
  const webRequests: Array<{
    type: "search" | "fetch";
    query?: string;
    url: string;
  }> = [];
  const runtimeErrors: string[] = [];
  const blockedOrigins: string[] = [];
  let failSearch = false;
  page.on("pageerror", (cause) => runtimeErrors.push(cause.message));
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const localOrigin = new URL(testInfo.project.use.baseURL as string).origin;
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin === localOrigin) {
      if (url.pathname !== "/_locallab/web") return route.continue();
      expect(request.headers().authorization).toBeUndefined();
      expect(request.headers()["x-subscription-token"]).toBeUndefined();
      const target = new URL(url.searchParams.get("url")!);
      if (
        ["html.duckduckgo.com", "lite.duckduckgo.com"].includes(target.hostname)
      ) {
        webRequests.push({
          type: "search",
          query: target.searchParams.get("q")!,
          url: target.toString(),
        });
        if (failSearch)
          return route.fulfill({
            status: 429,
            contentType: "application/json",
            body: '{"error":"Search quota reached","requestId":"COMPLETE-WEB-FAILURE-TAIL"}',
          });
        return route.fulfill({
          contentType: "text/html",
          body: `<a class="result__a" href="${sourceUrl}">${sourceTitle}</a><a class="result__snippet">Useful current documentation snippet.</a>`,
        });
      }
      expect(target.hostname).toBe("r.jina.ai");
      expect(target.pathname).toBe(`/${sourceUrl}`);
      webRequests.push({ type: "fetch", url: target.toString() });
      return route.fulfill({
        contentType: "application/json",
        json: {
          code: 200,
          data: {
            url: sourceUrl,
            title: sourceTitle,
            content: sourceEvidence,
            httpStatus: 200,
          },
        },
      });
    }
    // The machine-seeded default provider (default-chat-connection.ts) is probed
    // by the app itself; that first-party local traffic is not third-party content.
    if (url.origin === "http://127.0.0.1:1234") return route.continue();
    if (url.origin !== new URL(endpoint).origin) {
      blockedOrigins.push(url.origin);
      return route.abort();
    }
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "content-type": "application/json",
    };
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    if (url.pathname === "/v1/models")
      return route.fulfill({
        headers,
        json: { data: [{ id: "automatic-web-model", max_model_len: 65_536 }] },
      });
    expect(url.pathname).toBe("/v1/chat/completions");
    expect(request.method()).toBe("POST");
    requests.push(request.postDataJSON());
    return route.fulfill({
      headers: { ...headers, "content-type": "text/event-stream" },
      body: 'data: {"choices":[{"delta":{"content":"The requested information arrived."},"finish_reason":null}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
    });
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await button("Continue without a model").click();
  await button("Open chat menu").click();
  await button("Connections").click();
  const add = page.getByRole("button", { name: "Add provider" });
  await expect(add.or(button("Other")).first()).toBeVisible();
  if (await add.isVisible()) await add.click();
  await expect(button("Other")).toBeVisible();
  await button("Other").click();
  await page
    .getByRole("textbox", { name: "Provider name", exact: true })
    .fill("Automatic web fixture");
  await page
    .getByRole("textbox", { name: "Provider endpoint URL", exact: true })
    .fill(endpoint);
  await button("Load endpoint models").click();
  await expect(page.getByText(/Found 1 models/)).toBeVisible();
  await button("Save and use provider").click();
  const message = page.getByRole("textbox", { name: "Message", exact: true });
  const send = page.getByTestId("advanced-composer-send");
  const search = page.getByRole("switch", { name: "Web search", exact: true });
  const fetchPages = page.getByRole("switch", {
    name: /^(Read linked pages|Fetch pages)$/,
    exact: true,
  });
  for (let attempt = 0; attempt < 4; attempt++) {
    if (await message.isVisible().catch(() => false)) break;
    const back = page
      .getByRole("button", {
        name: /^(Return to (conversation|chat)|Back to chat)$/,
      })
      .first();
    if (await back.isVisible().catch(() => false)) {
      await back.click({ timeout: 3000 }).catch(() => {});
      continue;
    }
    const rail = page
      .getByRole("button", { name: /^(Providers|Connections)$/ })
      .first();
    if (await rail.isVisible().catch(() => false)) {
      await rail.click({ timeout: 3000 }).catch(() => {});
      continue;
    }
    break;
  }
  const openTools = async () => {
    const open = page.getByRole("button", { name: "Show message tools" });
    if (await open.count()) await open.click();
    await expect(search.or(fetchPages).first()).toBeVisible();
  };
  const closeTools = async () => {
    const close = page
      .getByRole("button", { name: /^(Close|Hide) message tools$/ })
      .first();
    if (await close.count()) await close.click();
  };
  await openTools();
  await expect(search).not.toBeChecked();
  await expect(fetchPages).not.toBeChecked();
  await closeTools();

  const sendAndComplete = async (text: string, count: number) => {
    await message.fill(text);
    await send.click();
    if (count === 1) {
      await answerSharingPrompt(page, "https://html.duckduckgo.com");
      await answerSharingPrompt(page, "https://r.jina.ai");
    }
    await expect(page.getByTestId("assistant-response-text")).toHaveCount(
      count,
    );
    await expect(
      page.getByText("Response complete", { exact: true }).last(),
    ).toBeVisible();
    await expect(message).toHaveValue("");
    expect(requests).toHaveLength(count);
    expect(requests[count - 1].messages.at(-1)).toEqual({
      role: "user",
      content: text,
    });
  };
  const question = "What is Expo's current SDK? (check web)";
  const alert = page
    .getByRole("alert")
    .filter({ hasText: "Generate response failed." });
  await message.fill(question);
  await send.click();
  await answerSharingPrompt(page, new URL(endpoint).origin);
  await answerSharingPrompt(page, "https://html.duckduckgo.com", "decline");
  await expect(alert).toContainText(/sharing was declined/);
  await expect(message).toHaveValue(question);
  expect(webRequests).toHaveLength(0);
  expect(requests).toHaveLength(0);
  await expect(page.getByTestId("network-sharing-dialog")).toBeHidden();
  await page.screenshot({
    path: `${testInfo.outputDir}/phone-declined-web-research.png`,
    fullPage: true,
  });
  await sendAndComplete(question, 1);
  expect(webRequests.map((item) => item.type)).toEqual(["search", "fetch"]);
  expect(webRequests[0].query).toBe("What is Expo's current SDK?");
  expect(JSON.stringify(requests[0].messages)).toContain(sourceEvidence);
  await button("Show sources").click();
  await expect(
    page.getByRole("link", {
      name: `Open source: ${sourceTitle}`,
      exact: true,
    }),
  ).toBeVisible();
  await page.screenshot({
    path: `${testInfo.outputDir}/phone-natural-web-request.png`,
    fullPage: true,
  });

  await sendAndComplete("check the web", 2);
  expect(webRequests.map((item) => item.type)).toEqual([
    "search",
    "fetch",
    "search",
    "fetch",
  ]);
  expect(webRequests[2].query).toBe("What is Expo's current SDK?");
  expect(JSON.stringify(requests[1].messages)).toContain(sourceEvidence);
  await sendAndComplete(`Summarize ${sourceUrl}`, 3);
  expect(webRequests).toHaveLength(5);
  expect(webRequests[4].type).toBe("fetch");

  // A deliberate offline request applies even when the manual switch is on.
  await openTools();
  await expect(search).not.toBeChecked();
  await search.click();
  await closeTools();
  await sendAndComplete(
    "Answer offline. Explain web search without using the internet.",
    4,
  );
  expect(webRequests).toHaveLength(5);
  await openTools();
  await expect(search).toBeChecked();
  await closeTools();

  failSearch = true;
  const preservedDraft = "Find refreshed Expo documentation (check web)";
  await message.fill(preservedDraft);
  await send.click();
  await expect(alert).toContainText("HTTP 429");
  await expect(alert).toContainText("COMPLETE-WEB-FAILURE-TAIL");
  await expect(alert).toHaveCount(1);
  await expect(message).toHaveValue(preservedDraft);
  await expect(button("Copy error").first()).toBeVisible();
  await expect(button("Fix web research")).toBeVisible();
  expect(requests).toHaveLength(4);
  expect(webRequests).toHaveLength(6);
  expect(runtimeErrors).toEqual([]);
  expect(blockedOrigins).toEqual([]);
  await page.screenshot({
    path: `${testInfo.outputDir}/phone-requested-web-failure.png`,
    fullPage: true,
  });
});
