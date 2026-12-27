import { expect, test, type Page, type Route } from "@playwright/test";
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

// All OpenRouter requests are answered by labeled fixtures. No real keys,
// cloud requests, account access, or paid generation are used by these
// rendered UI checks.
const apiBase = "https://openrouter.ai/api/v1";
const fixtureKey = "sk-or-ui-fixture-only";
const fixtureModel = "fixture-vendor/fixture-coder:free";
const fixtureModels = [
  fixtureModel,
  "fixture-vendor/fixture-general",
  "another-fixture/fixture-chat",
];
const cors = { "access-control-allow-origin": "*" };
type SeenRequest = {
  url: string;
  method: string;
  authorization?: string;
  body?: Record<string, unknown>;
};

async function fixtureOpenRouter(
  page: Page,
  handle: (route: Route, url: string) => Promise<void>,
) {
  await page.route("https://openrouter.ai/**", (route) =>
    handle(route, route.request().url()),
  );
  await page.route("**/_locallab/provider?*", (route) => {
    const target = new URL(route.request().url()).searchParams.get("url");
    return target?.startsWith("https://openrouter.ai/")
      ? handle(route, target)
      : route.continue();
  });
}

function recordRequest(route: Route, url: string): SeenRequest {
  const request = route.request();
  const authorization = request.headers().authorization;
  return {
    url,
    method: request.method(),
    ...(authorization ? { authorization } : {}),
    ...(request.method() === "POST" ? { body: request.postDataJSON() } : {}),
  };
}

const apiKey = (page: Page) =>
  page.getByRole("textbox", { name: "API key", exact: true });
const testButton = (page: Page) =>
  page.getByRole("button", { name: "Test selected connection", exact: true });

test("OpenRouter is added from Settings, tested, given a model and answers with fixture authentication", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  const requests: SeenRequest[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await fixtureOpenRouter(page, async (route, url) => {
    requests.push(recordRequest(route, url));
    if (url === `${apiBase}/models`) {
      await route.fulfill({
        headers: cors,
        json: { data: fixtureModels.map((id) => ({ id })) },
      });
    } else if (url === `${apiBase}/key`) {
      await route.fulfill({
        headers: cors,
        json: { data: { label: "fixture-key-check", limit_remaining: 1 } },
      });
    } else if (url === `${apiBase}/chat/completions`) {
      const frame = (value: unknown) => `data: ${JSON.stringify(value)}\n\n`;
      await route.fulfill({
        headers: cors,
        contentType: "text/event-stream",
        body:
          frame({
            id: "openrouter-ui-fixture",
            choices: [
              { delta: { content: "OpenRouter UI fixture response." } },
            ],
          }) +
          frame({ choices: [{ delta: {}, finish_reason: "stop" }] }) +
          "data: [DONE]\n\n",
      });
    } else {
      await route.abort();
    }
  });

  await openSettings(page);
  await startServer(page, "OpenRouter");
  await expect(
    page.getByRole("textbox", { name: "Connection name", exact: true }),
  ).toHaveValue("OpenRouter");
  await expect(
    page.getByRole("textbox", { name: "Server host", exact: true }),
  ).toHaveValue("https://openrouter.ai");
  // A cloud provider takes an API key, not a custom header.
  await expect(
    page.getByRole("textbox", { name: "Custom header value", exact: true }),
  ).toHaveCount(0);
  await apiKey(page).fill(fixtureKey);
  await saveServer(page);
  await expect(apiKey(page)).toHaveValue("");
  await expect(
    page.getByText("An API key is saved for this connection.", {
      exact: false,
    }),
  ).toBeVisible();

  await testButton(page).click();
  await expect(
    page.getByText("Connection succeeded.", { exact: true }).first(),
  ).toBeVisible();
  // Test checks the key itself, then the model list, both with the key.
  expect(requests.map((request) => request.url)).toEqual([
    `${apiBase}/key`,
    `${apiBase}/models`,
  ]);
  for (const request of requests)
    expect(request.authorization).toBe(`Bearer ${fixtureKey}`);

  await backToSettings(page);
  await checkServer(page, "OpenRouter");
  await expect(serverStatus(page)).toContainText(
    "Choose a model for OpenRouter in Model Selection.",
  );
  await chooseServerModel(page, fixtureModel);
  await openChat(page);
  await send(page, "OpenRouter fixture question");
  await expect(page.getByTestId("assistant-response-text")).toContainText(
    "OpenRouter UI fixture response.",
  );
  const chat = requests.find(
    (request) => request.url === `${apiBase}/chat/completions`,
  );
  expect(chat?.method).toBe("POST");
  expect(chat?.authorization).toBe(`Bearer ${fixtureKey}`);
  expect(chat?.body?.model).toBe(fixtureModel);
  // Cross-provider fallback stays off unless the connection opts in.
  expect(chat?.body?.provider).toEqual({ allow_fallbacks: false });
  expect(JSON.stringify(chat?.body)).toContain("OpenRouter fixture question");

  // The key is sent only to OpenRouter and is not kept in browser storage.
  for (const request of requests)
    expect(new URL(request.url).origin).toBe("https://openrouter.ai");
  const stored = await page.evaluate(() =>
    JSON.stringify([
      Object.entries(localStorage),
      Object.entries(sessionStorage),
    ]),
  );
  expect(stored).not.toContain(fixtureKey);

  // A browser tab forgets the key on reload; Settings says so and the model
  // choice is kept.
  await page.goto("/connections");
  await expect(serverStatus(page)).toContainText(
    "The API key for OpenRouter is not available. Tap Edit to enter it again.",
  );
  await page
    .getByRole("button", { name: "Edit OpenRouter", exact: true })
    .click();
  await expect(
    page.getByText("The API key is no longer in this tab. Enter it again.", {
      exact: true,
    }),
  ).toBeVisible();
  await apiKey(page).fill(fixtureKey);
  await saveServer(page);
  await backToSettings(page);
  await expect(serverStatus(page)).toContainText(
    "New messages use OpenRouter.",
  );
  await testInfo.attach("openrouter-fixture-requests.json", {
    body: JSON.stringify(requests, null, 2),
    contentType: "application/json",
  });
  expect(errors).toEqual([]);
});

test("OpenRouter missing key, rejected key, removed key and non-https address stay actionable", async ({
  page,
}) => {
  const requests: SeenRequest[] = [];
  let keyAccepted = false;
  await fixtureOpenRouter(page, async (route, url) => {
    requests.push(recordRequest(route, url));
    if (url === `${apiBase}/key` && !keyAccepted) {
      await route.fulfill({
        status: 401,
        headers: cors,
        json: { error: { message: "Fixture key rejected.", code: 401 } },
      });
    } else if (url === `${apiBase}/key`) {
      await route.fulfill({ headers: cors, json: { data: { label: "ok" } } });
    } else if (url === `${apiBase}/models`) {
      await route.fulfill({
        headers: cors,
        json: { data: fixtureModels.map((id) => ({ id })) },
      });
    } else {
      await route.abort();
    }
  });

  await openSettings(page);
  await startServer(page, "OpenRouter");
  // Saved without a key: nothing is sent, and Settings asks for the key.
  await saveServer(page);
  await expect(
    page.getByText(
      "Connection saved on this device. Enter an API key before chatting with it.",
      { exact: true },
    ),
  ).toBeVisible();
  await testButton(page).click();
  await expect(page.getByRole("alert").first()).toContainText(
    "Enter an API key for OpenRouter and save it.",
  );
  expect(requests).toEqual([]);
  await backToSettings(page);
  await checkServer(page, "OpenRouter");
  await expect(serverStatus(page)).toContainText(
    "OpenRouter needs an API key. Tap Edit to enter it.",
  );

  // A rejected key is reported with the provider's answer and without the key.
  await page
    .getByRole("button", { name: "Edit OpenRouter", exact: true })
    .click();
  await apiKey(page).fill(fixtureKey);
  await saveServer(page);
  await testButton(page).click();
  const alert = page.getByRole("alert").first();
  await expect(alert).toContainText(
    "OpenRouter rejected this API key (HTTP 401 from https://openrouter.ai/api/v1/key).",
  );
  await expect(alert).toContainText("Fixture key rejected.");
  await expect(alert).not.toContainText(fixtureKey);
  expect(requests.map((request) => request.url)).toEqual([`${apiBase}/key`]);

  // The same key then passes once the provider accepts it.
  keyAccepted = true;
  await testButton(page).click();
  await expect(
    page.getByText("Connection succeeded.", { exact: true }).first(),
  ).toBeVisible();

  // The provider cannot be pointed at another host or at http while it
  // holds a key, and a fixed-address provider not at all.
  const host = page.getByRole("textbox", { name: "Server host", exact: true });
  await host.fill("https://example.com");
  await page
    .getByRole("button", { name: "Save connection", exact: true })
    .click();
  await expect(page.getByRole("alert").first()).toContainText(
    "This provider is only reached at https://openrouter.ai.",
  );
  await host.fill("https://openrouter.ai");

  // Removing the key takes it off the device and Settings asks again.
  await page
    .getByRole("button", { name: "Remove saved API key", exact: true })
    .click();
  await expect(
    page
      .getByText("API key removed from this device.", { exact: true })
      .first(),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove saved API key", exact: true }),
  ).toHaveCount(0);
  await backToSettings(page);
  await expect(serverStatus(page)).toContainText(
    "OpenRouter needs an API key. Tap Edit to enter it.",
  );

  // A cloud provider over http is refused before any key is stored.
  await startServer(page, "OpenAI");
  await page
    .getByRole("textbox", { name: "Server host", exact: true })
    .fill("http://192.0.2.10:1234");
  await apiKey(page).fill(fixtureKey);
  await page
    .getByRole("button", { name: "Save connection", exact: true })
    .click();
  await expect(page.getByRole("alert").first()).toContainText(
    "A cloud provider needs an https:// address.",
  );
  await backToSettings(page);
  await expect(
    page.getByRole("radio", { name: "Use OpenAI", exact: true }),
  ).toHaveCount(0);
});
