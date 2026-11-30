import { expect, type Page } from "@playwright/test";

export async function answerSharingPrompt(
  page: Page,
  origin: string,
  answer: "allow" | "decline" = "allow",
): Promise<void> {
  await expect(page.getByTestId("network-sharing-destination")).toHaveText(
    origin,
  );
  if (answer === "allow")
    await page.getByTestId("allow-network-sharing").click();
  else await page.getByRole("button", { name: "Not now", exact: true }).click();
}
