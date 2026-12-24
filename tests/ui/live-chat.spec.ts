import { expect, test } from "@playwright/test";
import {
  backToSettings,
  checkServer,
  chooseServerModel,
  openChat,
  openSettings,
  saveServer,
  send,
  serverStatus,
  startServer,
} from "./settings-servers";

// Runs against a real OpenAI-compatible server you start yourself, for
// example `node tools/fake-model-server.mjs`:
//   LOCALLAB_LIVE_API_BASE=http://127.0.0.1:8899 LOCALLAB_LIVE_MODEL=fake-fast
// The address may end in /v1; Settings saves the origin.
const apiBase = process.env.LOCALLAB_LIVE_API_BASE;
const model = process.env.LOCALLAB_LIVE_MODEL ?? "local-coder";
const name = "Live server";

test("real local server setup, streamed reply, reload and a second message", async ({
  page,
}, testInfo) => {
  test.skip(
    !apiBase,
    "Set LOCALLAB_LIVE_API_BASE to exercise a real local server.",
  );
  test.setTimeout(180_000);
  const origin = new URL(apiBase!).origin;
  const http = origin.startsWith("http://");
  const errors: string[] = [];
  const requests: Array<{ url: string; body: any }> = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    const raw = new URL(request.url());
    const target =
      raw.pathname === "/_locallab/provider"
        ? raw.searchParams.get("url")
        : request.url();
    if (target?.endsWith("/v1/chat/completions") && request.method() === "POST")
      requests.push({ url: target, body: request.postDataJSON() });
  });

  await openSettings(page);
  await startServer(page, "JAN AI");
  await page
    .getByRole("textbox", { name: "Connection name", exact: true })
    .fill(name);
  await page
    .getByRole("textbox", { name: "Server host", exact: true })
    .fill(origin);
  await saveServer(page);
  await page
    .getByRole("button", { name: "Test selected connection", exact: true })
    .click();
  await expect(
    page.getByText("Connection succeeded.", { exact: true }),
  ).toBeVisible();
  await backToSettings(page);
  await checkServer(page, name);
  // Saving the server does not let chat use it yet: it has no model, and an
  // http:// address is not allowed until Models is told so.
  await expect(serverStatus(page)).toContainText(
    `Choose a model for ${name} in Model Selection.`,
  );
  await chooseServerModel(page, model, { allowHttp: http });
  await openChat(page);

  const firstPrompt =
    "My preferred code editor is Helix. Acknowledge this preference in one brief sentence.";
  await send(page, firstPrompt);
  await expect(
    page.getByText("Response complete", { exact: true }),
  ).toBeVisible({ timeout: 90_000 });
  await expect(
    page.getByTestId("assistant-response-text").first(),
  ).toContainText(/Helix/i);
  expect(requests.length).toBeGreaterThanOrEqual(1);
  expect(requests[0].url).toBe(`${origin}/v1/chat/completions`);
  expect(requests[0].body.model).toBe(model);
  expect(JSON.stringify(requests[0].body.messages)).toContain(firstPrompt);
  await page.screenshot({
    path: `${testInfo.outputDir}/live-response.png`,
    fullPage: true,
  });

  // The reply, the server and its model survive a reload.
  await page.reload();
  await openChat(page);
  await expect(
    page.getByText("Response complete", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByTestId("assistant-response-text").first(),
  ).toContainText(/Helix/i);
  const before = requests.length;
  await send(page, "Name one colour in one word.");
  await expect(
    page.getByText("Response complete", { exact: true }),
  ).toHaveCount(2, { timeout: 90_000 });
  expect(requests.length).toBeGreaterThan(before);
  expect(requests.at(-1)?.body.model).toBe(model);

  await page.goto("/connections");
  await expect(serverStatus(page)).toContainText(`New messages use ${name}.`);
  expect(errors).toEqual([]);
  await testInfo.attach("live-requests", {
    body: JSON.stringify(requests, null, 2),
    contentType: "application/json",
  });
});
