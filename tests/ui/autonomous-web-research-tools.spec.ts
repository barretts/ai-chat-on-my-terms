import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { answerSharingPrompt } from "./research-sharing-fixture";

async function exerciseAutonomousResearch(
  page: Page,
  testInfo: TestInfo,
  sharing: "allow" | "decline" | "duplicate" | "creative",
) {
  await page.setViewportSize({ width: 440, height: 956 });
  const endpoint = "https://autonomous-web-fixture.example/v1";
  const sourceUrl = "https://docs.expo.dev/";
  const sourceTitle = "Expo documentation";
  const sourceEvidence =
    "The autonomous Expo documentation fixture confirms the current SDK.";
  const requests: Array<{
    model: string;
    tools?: Array<{ function?: { name?: string } }>;
    messages: Array<{ role: string; content?: string }>;
  }> = [];
  const webRequests: Array<{ type: "search" | "fetch"; url: string }> = [];
  const runtimeErrors: string[] = [];
  let round = 0;
  page.on("pageerror", (cause) => runtimeErrors.push(cause.message));
  const toolCallBody = (name: string, args: unknown) =>
    `data: ${JSON.stringify({
      choices: [
        {
          delta: {
            tool_calls: [
              {
                index: 0,
                id: `call-${name}-${++round}`,
                function: { name, arguments: JSON.stringify(args) },
              },
            ],
          },
          finish_reason: "tool_calls",
        },
      ],
    })}\n\ndata: [DONE]\n\n`;
  const textBody = (text: string) =>
    `data: ${JSON.stringify({
      choices: [{ delta: { content: text }, finish_reason: null }],
    })}\n\ndata: ${JSON.stringify({
      choices: [{ delta: {}, finish_reason: "stop" }],
    })}\n\ndata: [DONE]\n\n`;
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
        webRequests.push({ type: "search", url: target.toString() });
        return route.fulfill({
          contentType: "text/html",
          body: `<a class="result__a" href="${sourceUrl}">${sourceTitle}</a><a class="result__snippet">Current SDK documentation snippet.</a>`,
        });
      }
      expect(target.hostname).toBe("r.jina.ai");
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
    if (url.origin !== new URL(endpoint).origin) return route.abort();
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
        json: {
          data: [
            {
              id: "autonomous-web-model",
              max_model_len: 65_536,
              owned_by: "ninfer",
            },
          ],
        },
      });
    expect(url.pathname).toBe("/v1/chat/completions");
    const body = request.postDataJSON() as (typeof requests)[number];
    requests.push(body);
    let bodyText: string;
    if (sharing === "creative") {
      expect(body.tools ?? []).toEqual([]);
      bodyText = textBody("What would you like the story to be about?");
    } else if (requests.length === 1) {
      // The capable model decides to search on its own.
      bodyText = toolCallBody("web_search", { query: "current Expo SDK" });
    } else if (requests.length === 2) {
      expect(body.messages.some((message) => message.role === "tool")).toBe(
        true,
      );
      if (sharing === "decline")
        expect(JSON.stringify(body.messages)).toContain("sharing was declined");
      bodyText =
        sharing === "duplicate"
          ? toolCallBody("web_search", { query: "current Expo SDK" })
          : toolCallBody("web_fetch", { url: sourceUrl });
    } else {
      bodyText = textBody(
        sharing === "decline"
          ? "I can answer without fresh web research."
          : "The current Expo SDK is confirmed by the docs.",
      );
    }
    return route.fulfill({
      headers: { ...headers, "content-type": "text/event-stream" },
      body: bodyText,
    });
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await button("Continue without a model").click();
  await button("Open chat menu").click();
  await button("Connections").click();
  const add = page.getByRole("button", { name: "Add provider" });
  const other = page.getByRole("button", { name: "Other", exact: true });
  // The first "Add provider" tap can land while the Connections panel is
  // still animating; re-tap until the editor with the preset row opens.
  await expect
    .poll(
      async () => {
        if (await other.isVisible().catch(() => false)) return true;
        if (await add.isVisible().catch(() => false))
          await add.click({ timeout: 2_000 }).catch(() => {});
        return false;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  await other.click();
  await page
    .getByRole("textbox", { name: "Provider name", exact: true })
    .fill("Autonomous web fixture");
  await page
    .getByRole("textbox", { name: "Provider endpoint URL", exact: true })
    .fill(endpoint);
  await button("Load endpoint models").click();
  await expect(page.getByText(/Found 1 models/)).toBeVisible();
  await button("Save and use provider").click();
  // "Save and use provider" leaves the editor open on both platforms;
  // return to the chat explicitly (web-research.spec.ts pattern).
  await page
    .getByRole("textbox", { name: "Message", exact: true })
    .waitFor({ state: "visible", timeout: 10000 })
    .catch(() => {});
  for (let attempt = 0; attempt < 4; attempt++) {
    if (
      await page
        .getByRole("textbox", { name: "Message", exact: true })
        .isVisible()
        .catch(() => false)
    )
      break;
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
  await expect(
    page.getByRole("textbox", { name: "Message", exact: true }),
  ).toBeVisible();
  const showTools = button("Show message tools");
  if (await showTools.isVisible()) await showTools.click();
  await button("Web research settings").click();
  await button("Mode for this chat").click();
  await button("Choose Auto · with capable models").click();
  await expect(page.getByText(/auto \(set for this chat\)/i)).toBeVisible();
  await page
    .getByRole("button", {
      name: /^(Return to (conversation|chat)|Back to chat)$/,
    })
    .first()
    .click();
  const message = page.getByRole("textbox", { name: "Message", exact: true });
  const send = page.getByTestId("advanced-composer-send");

  // A plain current-information question, no chips and no web keywords.
  await message.fill(
    sharing === "creative"
      ? "write me a short story about "
      : "What is the current Expo SDK?",
  );
  await send.click();
  await answerSharingPrompt(page, new URL(endpoint).origin);
  if (sharing === "creative") {
    await expect(page.getByTestId("assistant-response-text")).toHaveAttribute(
      "aria-label",
      "What would you like the story to be about?",
    );
    await expect(page.getByTestId("network-sharing-dialog")).toBeHidden();
    expect(webRequests).toHaveLength(0);
    expect(requests).toHaveLength(1);
    return;
  }
  await answerSharingPrompt(
    page,
    "https://html.duckduckgo.com",
    sharing === "decline" ? "decline" : "allow",
  );
  if (sharing === "allow") await answerSharingPrompt(page, "https://r.jina.ai");
  await expect(page.getByTestId("assistant-response-text")).toHaveCount(1);
  await expect(
    page.getByText("Response complete", { exact: true }).last(),
  ).toBeVisible();
  expect(requests).toHaveLength(3);
  // Tools were advertised without requiring search words or chips.
  expect((requests[0].tools ?? []).map((tool) => tool.function?.name)).toEqual(
    expect.arrayContaining(["web_search", "web_fetch"]),
  );
  if (sharing === "decline") {
    expect(webRequests).toHaveLength(0);
    expect(JSON.stringify(requests[2].messages)).toContain(
      "sharing was declined",
    );
    await expect(
      page.getByText("Web research was skipped because sharing was declined.", {
        exact: true,
      }),
    ).toHaveCount(1);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByTestId("assistant-response-text")).toHaveAttribute(
      "aria-label",
      "I can answer without fresh web research.",
    );
    await expect(page.getByTestId("network-sharing-dialog")).toBeHidden();
    expect(runtimeErrors).toEqual([]);
    await page.screenshot({
      path: `${testInfo.outputDir}/phone-autonomous-research-declined.png`,
      fullPage: true,
    });
    return;
  }
  if (sharing === "duplicate") {
    expect(webRequests.map((item) => item.type)).toEqual(["search"]);
    expect(requests[2].tools ?? []).toEqual([]);
    expect(JSON.stringify(requests[2].messages)).toContain(sourceUrl);
    expect(JSON.stringify(requests[2].messages)).toContain(
      "repeated earlier requests",
    );
    expect(runtimeErrors).toEqual([]);
    return;
  }
  expect(webRequests.map((item) => item.type)).toEqual(["search", "fetch"]);
  // The search result reached the model as a tool message before the read.
  expect(JSON.stringify(requests[1].messages)).toContain(sourceUrl);
  expect(JSON.stringify(requests[2].messages)).toContain(sourceEvidence);
  await button("Show sources").click();
  await expect(
    page.getByRole("link", {
      name: `Open source: ${sourceTitle}`,
      exact: true,
    }),
  ).toBeVisible();
  await page.screenshot({
    path: `${testInfo.outputDir}/phone-autonomous-web-tools.png`,
    fullPage: true,
  });

  // A follow-up answer needs no fresh information: zero research requests.
  const webBefore = webRequests.length;
  await message.fill("What did the docs say about the SDK?");
  await send.click();
  await expect(page.getByTestId("assistant-response-text")).toHaveCount(2);
  await expect(
    page.getByText("Response complete", { exact: true }).last(),
  ).toBeVisible();
  expect(webRequests).toHaveLength(webBefore);
  expect(runtimeErrors).toEqual([]);
}

test("phone autonomous web tools search, read, answer and cite", async ({
  page,
}, testInfo) => {
  await exerciseAutonomousResearch(page, testInfo, "allow");
});

test("declining autonomous research lets the model answer without further web requests", async ({
  page,
}, testInfo) => {
  await exerciseAutonomousResearch(page, testInfo, "decline");
});

test("a duplicate autonomous search moves directly to the final answer", async ({
  page,
}, testInfo) => {
  await exerciseAutonomousResearch(page, testInfo, "duplicate");
});

test("the incomplete story prompt stays offline in Auto", async ({
  page,
}, testInfo) => {
  await exerciseAutonomousResearch(page, testInfo, "creative");
});
