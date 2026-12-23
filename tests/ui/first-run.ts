import { expect, type Page } from "@playwright/test";

/**
 * Waits until a chat is open and ready to type in.
 *
 * Wide layouts land in the chat. A phone lands on the chat list, so the
 * first chat is opened from there. "Open" means the Message box is visible:
 * the header no longer carries an "AI Chat" / "Offline chat" heading.
 */
export async function expectChatOpen(
  page: Page,
  options: { timeout?: number } = {},
): Promise<void> {
  const message = page.getByRole("textbox", { name: "Message", exact: true });
  const chatRow = page
    .getByRole("button", { name: /^(AI Chat|Offline chat),/ })
    .first();
  await expect(message.or(chatRow).first()).toBeVisible(options);
  if (!(await message.isVisible())) await chatRow.click();
  await expect(message).toBeVisible(options);
}
