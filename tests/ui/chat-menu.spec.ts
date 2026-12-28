import { test, expect } from "@playwright/test";
import { expectChatOpen } from "./first-run";

// The phone's chat menu (a drawer opened from the chat list) and the strip
// of links above the chat on wide layouts are one component,
// composition/chat/pages/chat-menu.tsx. This pins what each offers.

test("the chat menu lists its pages, opens one, and shows more tools on request", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue without a model", exact: true })
    .click();
  const phone = testInfo.project.name === "phone";
  const entry = (name: string) =>
    page.getByRole("button", { name, exact: true }).filter({ visible: true });
  if (phone) {
    await entry("Open chat menu").click();
    await expect(page.getByTestId("chat-menu")).toBeVisible();
    for (const row of ["Connections", "Models", "Voices", "Library", "Tools"])
      await expect(entry(row).first()).toBeVisible();
    await expect(entry("Memory")).toHaveCount(0);
    await entry("More tools").click();
    await expect(entry("Memory").first()).toBeVisible();
    await entry("Fewer tools").click();
    await expect(entry("Memory")).toHaveCount(0);
    await entry("Voices").first().click();
    await expect(page).toHaveURL(/\/chat\/voices/);
    await expect(page.getByTestId("chat-menu")).toBeHidden();
  } else {
    for (const row of ["Library", "Files", "Connections", "Voices", "Tools"])
      await expect(entry(row).first()).toBeVisible();
    await expect(entry("Memory")).toHaveCount(0);
    await entry("More tools").click();
    await expect(entry("Memory").first()).toBeVisible();
    await entry("Memory").first().click();
    await expect(page).toHaveURL(/\/chat\/memory/);
  }
});

test("a page opened from the thread is its own back step", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "phone",
    "the thread has Back on a phone",
  );
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue without a model", exact: true })
    .click();
  await expectChatOpen(page);
  const message = page.getByRole("textbox", { name: "Message", exact: true });
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/chat\/history/);
  await expect(message).toBeHidden();
  await page.goBack();
  await expect(message).toBeVisible();
  await expect(page).not.toHaveURL(/\/chat\/history/);
});
