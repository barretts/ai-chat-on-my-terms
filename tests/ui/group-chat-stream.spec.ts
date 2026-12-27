import { expect, test, type Page, type TestInfo } from "@playwright/test";

/**
 * Hermetic group-streaming proof (dev harness lane): a room bound to the
 * dev-only "Dev harness" model (EXPO_PUBLIC_DEV_GROUP_HTTP pointing at
 * `tools/fake-model-server.mjs`) drives the real driver, lease, provider
 * adapter, SSE parsing, speaker-prefix strip, and transcript UI end to end.
 *
 * The harness is compiled out of store/`--no-dev` bundles and needs the env
 * var, so on servers without it the shared-model sheet has no harness row
 * and the test skips itself. Run locally with:
 *   node tools/fake-model-server.mjs                (default port 8899)
 *   EXPO_PUBLIC_DEV_GROUP_HTTP=http://127.0.0.1:8899 \
 *     pnpm --filter @locallab/mobile exec expo start --web --port 8081
 *   pnpm exec playwright test --config tests/ui/playwright.config.ts group-chat-stream
 */
/** Blocks outside traffic and gets a fresh install past onboarding. */
async function openApp(page: Page, testInfo: TestInfo): Promise<void> {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 440, height: 956 });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (
      ["data:", "blob:"].includes(url.protocol) ||
      url.origin === new URL(testInfo.project.use.baseURL as string).origin ||
      url.origin === "http://127.0.0.1:1234" ||
      url.origin === "http://127.0.0.1:8899"
    )
      return route.continue();
    return route.abort();
  });
  // A freshly launched server bundles on demand; cold first visits can take
  // minutes, so the first expect per route gets a generous window.
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Continue without a model" }),
  ).toBeVisible({ timeout: 150_000 });
  await page.getByRole("button", { name: "Continue without a model" }).click();
  // First run lands on the chat list on a phone and in a chat on wider
  // layouts; either one means onboarding is done.
  await expect(
    page
      .getByRole("button", { name: "Chats", exact: true })
      .or(page.getByRole("textbox", { name: "Message", exact: true }))
      .first(),
  ).toBeVisible({ timeout: 150_000 });
}

/**
 * Creates a two-seat room on the dev harness model and opens it. Returns
 * false (after closing the sheet) when the server has no harness model.
 */
async function openHarnessRoom(
  page: Page,
  options: { name: string; replyTogether: boolean },
): Promise<boolean> {
  await page.goto("/chat?panel=groups");
  await expect(
    page.getByRole("textbox", { name: "Group name", exact: true }),
  ).toBeVisible({ timeout: 150_000 });
  await page
    .getByRole("textbox", { name: "Group name", exact: true })
    .fill(options.name);
  await page
    .getByRole("textbox", { name: "Scene (optional)", exact: true })
    .fill("Hermetic streaming round-trip");
  await page
    .getByRole("textbox", { name: "Your name (optional)", exact: true })
    .fill("Owner");
  // Skip-probe: the harness row only exists on a __DEV__ bundle served with
  // EXPO_PUBLIC_DEV_GROUP_HTTP set (see the header comment).
  await page.getByRole("button", { name: "Shared model", exact: true }).click();
  const harnessRow = page.getByRole("button", { name: /Choose Dev harness/ });
  // The sheet mounts asynchronously after its open animation; a bare
  // count() can race it and skip a harness-enabled server, so give the
  // row a bounded settle window before deciding.
  const enabled = await harnessRow
    .first()
    .waitFor({ state: "visible", timeout: 10_000 })
    .then(() => true)
    .catch(() => false);
  if (!enabled) {
    await page.getByRole("button", { name: "Close Shared model" }).click();
    return false;
  }
  // Sheet rows can sit under the fixed setup surface once the window has
  // scrolled (RN-web scrolls the window, not the ScrollView); dispatch on
  // the resolved node like the persona rows below.
  await harnessRow.dispatchEvent("click");
  // Sheet closes dispatch like the persona rows: after a pick the window
  // re-scrolls mid-animation and the backdrop intermittently intercepts a
  // real click on the close button.
  // The picker now closes itself on a pick; close it only if it is still open.
  const closeSheet = page.getByRole("button", { name: "Close Shared model" });
  if (await closeSheet.count()) await closeSheet.first().dispatchEvent("click");
  await expect(closeSheet).toHaveCount(0);
  for (const persona of ["Aldric Vane", "Sable Nyx"])
    await page
      .getByRole("button", { name: `Invite ${persona}`, exact: true })
      .dispatchEvent("click");
  // "Reply at the same time" is offered only for a model that is not on this
  // device; the harness model is served over HTTP, so it must be here.
  const together = page.getByRole("switch", {
    name: "Reply at the same time",
    exact: true,
  });
  await expect(together).toBeVisible();
  if (options.replyTogether) await together.dispatchEvent("click");
  await page
    .getByRole("button", { name: "Start", exact: true })
    .dispatchEvent("click");
  await expect(page).toHaveURL(/\/group-chat\?roomId=/, { timeout: 150_000 });
  return true;
}

test("phone group rooms on the dev harness stream both seats, in turn and at the same time", async ({
  page,
}, testInfo) => {
  test.setTimeout(240_000);
  await openApp(page, testInfo);
  const enabled = await openHarnessRoom(page, {
    name: "Stream Lab",
    replyTogether: false,
  });
  test.skip(!enabled, "dev group harness not enabled on this server");
  // A bound room must never show the "no shared model" gate.
  await expect(
    page.getByRole("alert").filter({ hasText: "no shared model" }),
  ).toHaveCount(0);
  const composer = page.getByRole("textbox", {
    name: "Group message composer",
  });
  await composer.fill("ping the room from the stream spec");
  await page.getByRole("button", { name: "Send message to the room" }).click();
  await expect(page.getByText(/· Responding$/)).toBeVisible();
  await expect(page.getByText(/· Queued$/)).toBeVisible();
  const transcript = page.getByRole("region", {
    name: "Group transcript surface",
  });
  // Round-robin over two fresh seats: both fake beats must arrive over real
  // SSE through the OpenAI-compatible adapter.
  await expect
    .poll(() => transcript.textContent(), { timeout: 60_000 })
    .toMatch(
      /Fake beat \d+ for Aldric Vane\.[\s\S]*Fake beat \d+ for Sable Nyx\.|Fake beat \d+ for Sable Nyx\.[\s\S]*Fake beat \d+ for Aldric Vane\./,
    );
  // The fake server echoes "Name: reply" verbatim; the room strip must keep
  // that prefix out of the rendered transcript.
  const text = (await transcript.textContent()) ?? "";
  expect(text).not.toMatch(/(^|\n)(Aldric Vane|Sable Nyx): /);
  await expect(page.getByText(/· (Queued|Responding)$/)).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath("group-chat-stream.png"),
    fullPage: false,
  });

  // Second room, same install: both seats reply at the same time. One test
  // keeps the whole flow in a single page and install.
  expect(
    await openHarnessRoom(page, { name: "Together Lab", replyTogether: true }),
  ).toBe(true);
  await expect(
    page.getByText("Everyone replies at the same time."),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Group message composer" })
    .fill("ping the room together");
  await page.getByRole("button", { name: "Send message to the room" }).click();
  const togetherTranscript = page.getByRole("region", {
    name: "Group transcript surface",
  });
  // Both replies arrive, and in seat order however the streams interleaved.
  await expect
    .poll(() => togetherTranscript.textContent(), { timeout: 60_000 })
    .toMatch(
      /Fake beat \d+ for Aldric Vane\.[\s\S]*Fake beat \d+ for Sable Nyx\./,
    );
  expect((await togetherTranscript.textContent()) ?? "").not.toMatch(
    /(^|\n)(Aldric Vane|Sable Nyx): /,
  );
  await expect(page.getByText(/· (Queued|Responding)$/)).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath("group-chat-together.png"),
    fullPage: false,
  });
});
