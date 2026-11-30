import { expect, test } from "@playwright/test";

const viewports = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 440, height: 956 },
  { width: 640, height: 360 },
  { width: 1280, height: 900 },
];

for (const viewport of viewports) {
  test.describe(`${viewport.width} × ${viewport.height}`, () => {
    test.use({
      viewport,
      deviceScaleFactor: viewport.width === 360 ? 2 : 1,
      colorScheme: "dark",
      reducedMotion: "reduce",
    });

    test("Charcoal chat fits the viewport", async ({ page }, testInfo) => {
      await page.goto("/chat");
      const workspace = page.getByTestId("app-safe-area");
      await expect(workspace).toHaveCSS("background-color", "rgb(17, 18, 20)");
      await expect(page.getByTestId("chat-transcript-scroll")).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      ).toBeLessThanOrEqual(0);
      if (viewport.width === 360) {
        const screenshot = await page.screenshot({
          animations: "disabled",
          scale: "device",
          path: testInfo.outputPath("locallab-dark-720x1280.png"),
        });
        expect(screenshot.readUInt32BE(16)).toBe(720);
        expect(screenshot.readUInt32BE(20)).toBe(1280);
      }
    });
  });
}

test("the real chat shell follows the light color preference", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/chat");
  await expect(page.getByTestId("app-safe-area")).toHaveCSS(
    "background-color",
    "rgb(247, 246, 243)",
  );
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
    "content",
    "#FFFFFF",
  );
  const draft = page.getByRole("textbox", { name: "Message", exact: true });
  await draft.fill("Keep this draft through a theme change");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.getByTestId("app-safe-area")).toHaveCSS(
    "background-color",
    "rgb(17, 18, 20)",
  );
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
    "content",
    "#181A1E",
  );
  await expect(draft).toHaveValue("Keep this draft through a theme change");
});

test("a visual viewport inset lifts the focused phone composer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/chat");
  const composer = page.getByRole("textbox", { name: "Message", exact: true });
  await composer.focus();
  const before = await composer.boundingBox();
  expect(before).not.toBeNull();
  await page.evaluate(() => {
    const viewport = window.visualViewport!;
    Object.defineProperty(viewport, "height", { value: innerHeight - 240 });
    Object.defineProperty(viewport, "offsetTop", { value: 0 });
    Object.defineProperty(viewport, "scale", { value: 1 });
    viewport.dispatchEvent(new Event("resize"));
  });
  await expect(page.getByTestId("app-safe-area")).toHaveCSS(
    "margin-bottom",
    "240px",
  );
  const after = await composer.boundingBox();
  expect(after!.y + after!.height).toBeLessThanOrEqual(400);
  await expect(composer).toBeFocused();
});
