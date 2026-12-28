import { expect, test } from "@playwright/test";

test("settings text follows the dark theme", async ({ page }) => {
  await page.goto("/chat?panel=settings");
  // A section near the end of the page; once it shows, the rest have rendered.
  const settled = page.getByText("Community themes", { exact: true }).first();
  await expect(async () => {
    const skip = page.getByRole("button", {
      name: "Continue without a model",
      exact: true,
    });
    if (await skip.isVisible()) await skip.click();
    await expect(settled).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });

  const sections = [
    "Community themes",
    "Support",
    "Analytics",
    "No metrics endpoint is configured.",
  ];
  const contrast = () =>
    Promise.all(
      sections.map((label) =>
        page
          .getByText(label, { exact: true })
          .first()
          .evaluate((element) => {
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = 1;
            const context = canvas.getContext("2d")!;
            const luminance = (color: string) => {
              context.clearRect(0, 0, 1, 1);
              context.fillStyle = color;
              context.fillRect(0, 0, 1, 1);
              const [red, green, blue, alpha] = context.getImageData(
                0,
                0,
                1,
                1,
              ).data;
              if (alpha === 0) return undefined;
              const linear = (channel: number) => {
                const value = channel / 255;
                return value <= 0.04045
                  ? value / 12.92
                  : ((value + 0.055) / 1.055) ** 2.4;
              };
              return (
                0.2126 * linear(red!) +
                0.7152 * linear(green!) +
                0.0722 * linear(blue!)
              );
            };

            const foreground = luminance(getComputedStyle(element).color)!;
            let background: number | undefined;
            for (
              let node: Element | null = element;
              node && background === undefined;
              node = node.parentElement
            )
              background = luminance(getComputedStyle(node).backgroundColor);
            if (background === undefined)
              throw new Error("Settings surface has no background");
            return {
              ratio:
                (Math.max(background, foreground) + 0.05) /
                (Math.min(background, foreground) + 0.05),
              lightText: foreground > background,
            };
          }),
      ),
    );
  const check = (lightText: boolean) =>
    expect
      .poll(async () =>
        (await contrast()).every(
          (sample) => sample.lightText === lightText && sample.ratio >= 4.5,
        ),
      )
      .toBe(true);

  await page
    .getByRole("button", { name: "Use light app theme", exact: true })
    .click();
  await page.getByTestId("analytics-refresh").click();
  await check(false);
  await page
    .getByRole("button", { name: "Use dark app theme", exact: true })
    .click();
  await page.getByTestId("analytics-refresh").click();
  await check(true);
});
