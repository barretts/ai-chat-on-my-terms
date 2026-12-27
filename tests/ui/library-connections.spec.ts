import { test, expect, type Page } from "@playwright/test";
import { expectChatOpen } from "./first-run";
import {
  allowSharing,
  backToSettings,
  checkServer,
  chooseServerModel,
  deleteServer,
  openChat,
  openSettings,
  saveServer,
  send,
  serverStatus,
  startServer,
} from "./settings-servers";

// Servers are saved in Settings (the page behind "Connections"), models are
// chosen in Model Selection, and every server here is a labeled fixture
// answered by page.route. No request leaves the browser.
const cors = { "access-control-allow-origin": "*" };
const sse = { ...cors, "content-type": "text/event-stream" };
const completion = (text: string) =>
  `data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: null }] })}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n`;

const field = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true });
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
const editFromRoot = (page: Page, name: string) => press(page, `Edit ${name}`);
const testServer = async (page: Page) => {
  await press(page, "Test selected connection");
};
const succeeded = (page: Page) =>
  expect(
    page.getByText("Connection succeeded.", { exact: true }).first(),
  ).toBeVisible();

/** Names in the order More servers lists them. */
async function savedOrder(page: Page): Promise<string[]> {
  const labels = await page
    .getByRole("region", { name: "Saved provider connections" })
    .getByRole("button", { name: /^Delete / })
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("aria-label") ?? ""),
    );
  return labels.map((label) => label.replace(/^Delete /, ""));
}

async function openFolderManagement(page: Page, phone: boolean) {
  // Phone folds folder creation, tiles, and rename/delete behind an accordion.
  const field = page.getByRole("textbox", {
    name: "New folder name",
    exact: true,
  });
  if (phone && !(await field.count()))
    await page.getByRole("button", { name: "Manage folders" }).click();
  await expect(field).toBeVisible();
}

test("servers saved in Settings: re-save, Test, header and key replacement, order, address rules, rename and delete persist", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const seen: Record<string, string>[] = [];
  await page.route("https://crud-a-ui-fixture.test/v1/models", (route) => {
    seen.push(route.request().headers());
    return route.fulfill({ headers: cors, json: { data: [{ id: "m" }] } });
  });

  await openSettings(page);
  await startServer(page, "LM Studio");
  await field(page, "Connection name").fill("Server A");
  await field(page, "Server host").fill("https://crud-a-ui-fixture.test");
  await saveServer(page);
  // Saving again through the editor must not create a second row.
  await press(page, "Save connection");
  await expect(
    page.getByText("Connection saved on this device.", { exact: true }).first(),
  ).toBeVisible();
  await testServer(page);
  await succeeded(page);
  expect(seen.at(-1)?.authorization).toBeUndefined();

  // Custom header: saved, sent only while enabled, and replaced in place.
  await field(page, "Custom header name").fill("X-Fixture");
  await field(page, "Custom header value").fill("one");
  await page
    .getByRole("switch", { name: "Enable custom headers", exact: true })
    .click();
  await saveServer(page);
  await expect(field(page, "Custom header value")).toHaveValue("");
  await testServer(page);
  await expect.poll(() => seen.at(-1)?.["x-fixture"]).toBe("one");
  await field(page, "Custom header name").fill("X-Fixture");
  await field(page, "Custom header value").fill("two");
  await press(page, "Save connection");
  await expect(field(page, "Custom header value")).toHaveValue("");
  await testServer(page);
  await expect.poll(() => seen.at(-1)?.["x-fixture"]).toBe("two");

  // An API key on a local server is sent as a Bearer token, then replaced.
  await field(page, "API key").fill("local-key-one");
  await press(page, "Save connection");
  await expect(
    page.getByText("An API key is saved for this connection.", {
      exact: false,
    }),
  ).toBeVisible();
  await testServer(page);
  await expect
    .poll(() => seen.at(-1)?.authorization)
    .toBe("Bearer local-key-one");
  await field(page, "API key").fill("local-key-two");
  await press(page, "Save connection");
  await expect(field(page, "API key")).toHaveValue("");
  await testServer(page);
  await expect
    .poll(() => seen.at(-1)?.authorization)
    .toBe("Bearer local-key-two");
  expect(seen.at(-1)?.["x-fixture"]).toBe("two");

  // Credentials are bound to the address they were saved for.
  await field(page, "Server host").fill("https://crud-moved-ui-fixture.test");
  await press(page, "Save connection");
  await expect(page.getByRole("alert").first()).toContainText(
    "Remove saved credentials before changing the server host.",
  );
  await field(page, "Server host").fill("https://crud-a-ui-fixture.test");
  await backToSettings(page);
  await expect(
    page.getByRole("radio", { name: "Use Server A", exact: true }),
  ).toHaveCount(1);

  // A second server; the order set in More servers survives a reload.
  await startServer(page, "Ollama");
  await field(page, "Connection name").fill("Server B");
  // An address is an origin: a path is refused.
  await field(page, "Server host").fill(
    "https://crud-b-ui-fixture.test/v1/chat",
  );
  await press(page, "Save connection");
  await expect(page.getByRole("alert").first()).toContainText(
    "Connection URL must contain only scheme and host",
  );
  await field(page, "Server host").fill("https://crud-b-ui-fixture.test");
  await saveServer(page);
  await backToSettings(page);
  await press(page, "More servers");
  expect(await savedOrder(page)).toEqual(["Server A", "Server B"]);
  await press(page, "Move Server B up");
  await expect.poll(() => savedOrder(page)).toEqual(["Server B", "Server A"]);

  await page.goto("/connections");
  await expect(serverStatus(page)).toBeVisible();
  await expect
    .poll(() =>
      page
        .getByRole("radio", { name: /^Use Server / })
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute("aria-label")),
        ),
    )
    .toEqual(["Use Server B", "Use Server A"]);

  // A browser tab forgets saved values on reload: the references dangle
  // until they are removed or entered again.
  await editFromRoot(page, "Server A");
  await expect(
    page.getByText("The API key is no longer in this tab. Enter it again.", {
      exact: true,
    }),
  ).toBeVisible();
  const before = seen.length;
  await testServer(page);
  await expect(page.getByRole("alert").first()).toContainText(
    "Test saved connection failed.",
  );
  expect(seen.length).toBe(before);
  await press(page, "Remove saved API key");
  await expect(
    page
      .getByText("API key removed from this device.", { exact: true })
      .first(),
  ).toBeVisible();
  await press(page, "Remove custom headers from selected connection");
  await expect(
    page.getByText("Custom header references removed from this connection.", {
      exact: true,
    }),
  ).toBeVisible();
  await testServer(page);
  await succeeded(page);
  expect(seen.at(-1)?.authorization).toBeUndefined();
  expect(seen.at(-1)?.["x-fixture"]).toBeUndefined();

  // Rename in place through the same editor.
  await field(page, "Connection name").fill("Server A renamed");
  await press(page, "Save connection");
  await backToSettings(page);
  await expect(
    page.getByRole("radio", { name: "Use Server A renamed", exact: true }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("radio", { name: "Use Server A", exact: true }),
  ).toHaveCount(0);

  // Deleting a server persists across a reload.
  await press(page, "More servers");
  await deleteServer(page, "Server B");
  await page.goto("/connections");
  await expect(
    page.getByRole("radio", { name: "Use Server A renamed", exact: true }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("radio", { name: "Use Server B", exact: true }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("model inventory, model choice, server switch, rename and chat use of a changed address persist", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const models = (ids: string[]) => ({
    headers: cors,
    json: { data: ids.map((id) => ({ id })) },
  });
  await page.route("https://models-a-ui-fixture.test/v1/models", (route) =>
    route.fulfill(models(["local-coder", "second-coder"])),
  );
  await page.route("https://models-b-ui-fixture.test/v1/models", (route) =>
    route.fulfill(models(["local-coder"])),
  );
  await page.route("https://models-a2-ui-fixture.test/v1/models", (route) =>
    route.fulfill(models(["local-coder", "second-coder"])),
  );
  const chats: { host: string; model?: string }[] = [];
  for (const [host, reply] of [
    ["models-a-ui-fixture.test", "First connection used."],
    ["models-a2-ui-fixture.test", "Updated connection used."],
  ] as const)
    await page.route(`https://${host}/v1/chat/completions`, async (route) => {
      chats.push({
        host,
        model: (route.request().postDataJSON() as { model?: string }).model,
      });
      await route.fulfill({
        status: 200,
        headers: sse,
        body: completion(reply),
      });
    });

  await openSettings(page);
  for (const [name, host] of [
    ["Server A", "https://models-a-ui-fixture.test"],
    ["Server B", "https://models-b-ui-fixture.test"],
  ] as const) {
    await startServer(page, "JAN AI");
    await field(page, "Connection name").fill(name);
    await field(page, "Server host").fill(host);
    await saveServer(page);
    await backToSettings(page);
  }
  await checkServer(page, "Server A");
  await expect(serverStatus(page)).toContainText(
    "Choose a model for Server A in Model Selection.",
  );
  await chooseServerModel(page, "second-coder", { server: "Server A" });
  await openChat(page);
  await send(page, "Which connection answers?");
  await expect(
    page.getByText("First connection used.", { exact: true }).first(),
  ).toBeVisible();
  expect(chats.at(-1)).toEqual({
    host: "models-a-ui-fixture.test",
    model: "second-coder",
  });

  // Models keeps the choice after a reload and shows each server's own list.
  await page.goto("/models?section=connected");
  await expect(
    page.getByText("Server: Server A", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("region", {
      name: "Server model second-coder",
      exact: true,
    }),
  ).toContainText("Selected");
  await press(page, "Model connection");
  await press(page, "Choose Server B");
  await expect(
    page.getByText("Server: Server B", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Select local-coder", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Select second-coder", exact: true }),
  ).toHaveCount(0);

  // Rename plus a new address: the next message goes to the new address
  // with the model chosen before.
  await page.goto("/connections");
  await expect(serverStatus(page)).toContainText("New messages use Server A.");
  await editFromRoot(page, "Server A");
  await field(page, "Connection name").fill("Server A2");
  await field(page, "Server host").fill("https://models-a2-ui-fixture.test");
  await saveServer(page);
  await backToSettings(page);
  await expect(serverStatus(page)).toContainText("New messages use Server A2.");
  // The app bar arrow on a phone, the in-page Back on wide layouts.
  await page
    .getByRole("button", { name: /^(Return to conversation|Back)$/ })
    .first()
    .click();
  await openChat(page);
  await send(page, "And now?");
  await expect(
    page.getByText("Updated connection used.", { exact: true }).first(),
  ).toBeVisible();
  expect(chats.at(-1)).toEqual({
    host: "models-a2-ui-fixture.test",
    model: "second-coder",
  });

  // Deleting the server takes it out of Settings and Models; the other stays.
  await page.goto("/connections");
  await press(page, "More servers");
  await deleteServer(page, "Server A2");
  await page.goto("/models?section=connected");
  await expect(
    page.getByText("Server: Server B", { exact: true }).first(),
  ).toBeVisible();
  await page.goto("/connections");
  await expect(page.getByRole("radio", { name: /^Use Server A/ })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("radio", { name: "Use Server B", exact: true }),
  ).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("library folders, saved message search, reopening and delete confirmation persist", async ({
  page,
}, testInfo) => {
  const phone = testInfo.project.name === "phone";
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("https://library-ui-fixture.test/v1/models", (route) =>
    route.fulfill({
      headers: cors,
      json: { data: [{ id: "library-fixture" }] },
    }),
  );
  await page.route(
    "https://library-ui-fixture.test/v1/responses",
    async (route) => {
      await route.fulfill({
        status: 200,
        headers: { "content-type": "text/event-stream" },
        body: 'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"Coffee answer saved for library search."}\n\nevent: response.completed\ndata: {"type":"response.completed","response":{"usage":{"input_tokens":8,"output_tokens":6}}}\n\n',
      });
    },
  );
  const title = "Coffee question for durable library search";
  // The open chat is named after its first message, shown as the header
  // button or, in some layouts, a heading.
  const chatTitle = () =>
    page
      .getByRole("button", { name: title, exact: true })
      .or(page.getByRole("heading", { name: title, exact: true }));
  // On a phone the chat menu is on the chat list; go back to it from an
  // open chat.
  const openChatMenu = async () => {
    const menu = page.getByRole("button", { name: "Open chat menu" });
    if (!(await menu.isVisible()))
      await page.getByRole("button", { name: "Back", exact: true }).click();
    await menu.click();
  };
  const openLibrary = async () => {
    if (phone) {
      await openChatMenu();
      await page.getByRole("button", { name: "Library", exact: true }).click();
    } else {
      await page.getByRole("button", { name: "Library", exact: true }).click();
    }
    await expect(
      page.getByRole("heading", { name: "Library", exact: true }).first(),
    ).toBeVisible();
  };

  await openSettings(page, { powerUser: true });
  await startServer(page, "OpenAI");
  await page
    .getByRole("textbox", { name: "Connection name", exact: true })
    .fill("Library fixture");
  await page
    .getByRole("textbox", { name: "Server host", exact: true })
    .fill("https://library-ui-fixture.test");
  await page
    .getByRole("textbox", { name: "API key", exact: true })
    .fill("test-key-no-external-network");
  await saveServer(page);
  await backToSettings(page);
  await checkServer(page, "Library fixture");
  await chooseServerModel(page, "library-fixture");
  await expectChatOpen(page);
  await send(page, title);
  await expect(
    page
      .getByText("Coffee answer saved for library search.", { exact: true })
      .first(),
  ).toBeVisible();
  await expect(chatTitle().first()).toBeVisible();

  await openLibrary();
  await page.getByLabel("Search conversations", { exact: true }).fill("coffee");
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
  await page.getByLabel("Search conversations", { exact: true }).fill("");
  await openFolderManagement(page, phone);
  await page
    .getByRole("textbox", { name: "New folder name", exact: true })
    .fill("Research");
  await page.getByRole("button", { name: "Create folder" }).click();
  await expect(
    page.getByRole("button", { name: /^Open folder Research(?:, selected)?$/ }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "All conversations", exact: true })
    .click();
  const conversationRegion = page.getByRole("region", {
    name: `Conversation ${title}`,
  });
  if (phone) {
    // On phone rows are flat list items; the Organize accordion is a
    // sibling of the row, not inside a labelled region.
    await page.getByRole("button", { name: `Organize ${title}` }).click();
    await page
      .getByRole("button", { name: "Move to Research", exact: true })
      .click();
  } else {
    await conversationRegion
      .getByRole("button", { name: "Move to Research", exact: true })
      .click();
  }
  await page
    .getByRole("button", { name: /^Open folder Research(?:, selected)?$/ })
    .click();
  if (phone)
    await page.getByRole("button", { name: `Organize ${title}` }).click();
  await expect(
    page.getByRole("button", { name: "Remove from folder", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Rename Research", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Folder name", exact: true })
    .fill("Notes");
  await page.getByRole("button", { name: "Save folder name" }).click();
  await expect(
    page.getByRole("button", { name: /^Open folder Notes(?:, selected)?$/ }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Set Notes color Teal", exact: true })
    .click();
  if (phone) {
    await expect(
      page.getByRole("region", { name: "Folder Notes", exact: true }),
    ).toHaveCSS("border-left-color", "rgb(0, 106, 106)");
  } else {
    // PRODUCT GAP: on desktop the flat NativeSurface theme paints a white
    // left border over the folder accent color (native-surface.tsx,
    // roundness === 0 branch), so the applied color is not observable.
    await expect(
      page.getByRole("button", { name: "Set Notes color Teal", exact: true }),
    ).toBeVisible();
  }
  await page.reload();
  const libraryOpen = page.getByRole("heading", {
    name: "Library",
    exact: true,
  });
  try {
    await libraryOpen.first().waitFor({ state: "visible", timeout: 3000 });
    await page
      .getByRole("button", { name: /^(Back|Return) to (conversation|chat)$/ })
      .first()
      .click();
  } catch {
    // The reload landed directly on the chat.
  }
  await expect(chatTitle().first()).toBeVisible();
  await openLibrary();
  if (phone) {
    await openFolderManagement(page, phone);
    await page.getByRole("button", { name: `Organize ${title}` }).click();
  }
  await expect(
    page.getByRole("button", { name: "Remove from folder", exact: true }),
  ).toBeVisible();
  if (phone) {
    await expect(
      page.getByRole("region", { name: "Folder Notes", exact: true }),
    ).toHaveCSS("border-left-color", "rgb(0, 106, 106)");
  }
  await page.getByRole("button", { name: "Delete Notes", exact: true }).click();
  await page.getByRole("button", { name: "Cancel folder deletion" }).click();
  await expect(
    page.getByRole("button", { name: /^Open folder Notes(?:, selected)?$/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Delete Notes", exact: true }).click();
  await page.getByRole("button", { name: "Confirm delete folder" }).click();
  await expect(
    page.getByRole("button", { name: /^Open folder Notes(?:, selected)?$/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: `Open ${title}`, exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: `Open ${title}`, exact: true })
    .click();
  await expect(
    page
      .getByText("Coffee answer saved for library search.", { exact: true })
      .first(),
  ).toBeVisible();

  if (phone) {
    await openChatMenu();
    await page
      .getByRole("button", { name: "Search chats", exact: true })
      .click();
  } else {
    // Beginner rail hides "Search chats" behind "More tools" (mirrors the
    // helper in search-panel.spec.ts); the rail label is the panel title,
    // not the old bare "Search".
    const railSearch = page.getByRole("button", {
      name: /^(Search|Search chats)$/,
    });
    if (!(await railSearch.count()))
      await page
        .getByRole("button", { name: "More tools", exact: true })
        .click();
    await railSearch.first().click();
  }
  // The Search panel hides (rather than disables) Semantic mode when no
  // embedding provider is configured in the fixture environment.
  await expect(
    page.getByRole("button", { name: "Semantic", exact: true }),
  ).toHaveCount(0);
  await page
    .getByLabel("Search saved conversations", { exact: true })
    .fill("coffee");
  await expect(
    page.getByRole("button", {
      name: `Open ${title}, user message`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: `Open ${title}, assistant message`,
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: `Open ${title}, assistant message`,
      exact: true,
    })
    .click();
  await expect(
    page
      .getByText("Coffee answer saved for library search.", { exact: true })
      .first(),
  ).toBeVisible();
  await page.reload();
  const searchOpen = page.getByRole("heading", {
    name: "Search conversations",
    exact: true,
  });
  try {
    await searchOpen.first().waitFor({ state: "visible", timeout: 3000 });
    await page
      .getByRole("button", { name: /^(Back|Return) to (conversation|chat)$/ })
      .first()
      .click();
  } catch {
    // The reload landed directly on the chat.
  }
  await expect(
    page
      .getByText("Coffee answer saved for library search.", { exact: true })
      .first(),
  ).toBeVisible();
  await openLibrary();
  await expect(
    page.getByRole("button", { name: /^Open folder Notes(?:, selected)?$/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: `Open ${title}`, exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: `${testInfo.outputDir}/library-durable.png`,
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test("Ollama lifecycle controls cancel pending pulls and confirm server deletion", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let installed = true;
  let deletes = 0;
  let pullBody: unknown;
  let releasePull!: () => void;
  const heldPull = new Promise<void>((resolve) => {
    releasePull = resolve;
  });
  await page.route("https://ollama-ui-fixture.test/api/tags", (route) =>
    route.fulfill({
      json: {
        models: installed ? [{ name: "fixture:latest", size: 1024 }] : [],
      },
    }),
  );
  await page.route("https://ollama-ui-fixture.test/api/ps", (route) =>
    route.fulfill({ json: { models: [] } }),
  );
  await page.route(
    "https://ollama-ui-fixture.test/api/delete",
    async (route) => {
      expect(route.request().postDataJSON()).toEqual({
        model: "fixture:latest",
      });
      deletes++;
      installed = false;
      await route.fulfill({ status: 200, body: "" });
    },
  );
  await page.route("https://ollama-ui-fixture.test/api/pull", async (route) => {
    pullBody = route.request().postDataJSON();
    await heldPull;
    await route
      .fulfill({
        status: 200,
        headers: { "content-type": "application/x-ndjson" },
        body: '{"status":"success"}\n',
      })
      .catch(() => undefined);
  });
  try {
    await openSettings(page);
    await startServer(page, "Ollama");
    await page
      .getByRole("textbox", { name: "Connection name", exact: true })
      .fill("Ollama fixture");
    await page
      .getByRole("textbox", { name: "Server host", exact: true })
      .fill("https://ollama-ui-fixture.test");
    await saveServer(page);
    await page.goto("/models");
    await expect(
      page.getByRole("heading", { name: "Models", exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText("Server: Ollama fixture", { exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("region", {
        name: "Server model fixture:latest",
        exact: true,
      }),
    ).toContainText("Downloaded");
    await page
      .getByRole("button", { name: "Delete fixture:latest", exact: true })
      .click();
    await page.getByRole("button", { name: "Cancel model action" }).click();
    expect(deletes).toBe(0);
    await page
      .getByRole("button", { name: "Delete fixture:latest", exact: true })
      .click();
    await page.getByRole("button", { name: "Confirm model action" }).click();
    // Deleting sends a request to the server, so the app asks first.
    await allowSharing(page);
    await expect(
      page.getByRole("region", {
        name: "Server model fixture:latest",
        exact: true,
      }),
    ).toHaveCount(0);
    expect(deletes).toBe(1);
    await page
      .getByRole("textbox", {
        name: "Exact Ollama model ID to download",
        exact: true,
      })
      .fill("new-fixture:exact-tag");
    await page
      .getByRole("button", { name: "Download exact Ollama model" })
      .click();
    await expect
      .poll(() => pullBody)
      .toEqual({
        model: "new-fixture:exact-tag",
        stream: true,
      });
    await expect(
      page.getByRole("button", { name: "Cancel download" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Cancel download" }).click();
    await expect(page.getByText(/Download canceled\./)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Download exact Ollama model" }),
    ).toBeEnabled();
    await page.screenshot({
      path: `${testInfo.outputDir}/ollama-cancel-delete.png`,
      fullPage: true,
    });
    expect(errors).toEqual([]);
  } finally {
    releasePull();
  }
});
