import { expect, type Page } from "@playwright/test";

// Steps through the live server flow: Settings (the page behind
// "Connections"), Add Server, the connection editor, and Model Selection.
// Written for the phone project; the labels are the same on wide layouts,
// where "Back to settings" is a button in the page instead of the app bar.

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });

/**
 * Finishes onboarding without a model and opens Settings at its root.
 * powerUser picks the power user setup first, for specs that need its tools.
 */
export async function openSettings(
  page: Page,
  options: { powerUser?: boolean } = {},
): Promise<void> {
  await page.goto("/");
  const skip = button(page, "Continue without a model");
  const server = page.getByRole("region", { name: "server", exact: true });
  await expect(skip.or(server).first()).toBeVisible({ timeout: 120_000 });
  if (await skip.isVisible()) {
    if (options.powerUser) {
      const choice = button(page, /^Choose power user setup/);
      if (!(await choice.count()))
        await button(page, "Show setup preferences").click();
      await choice.click();
    }
    await skip.click();
    await expect(skip).toBeHidden();
  }
  await page.goto("/connections");
  await expect(server).toBeVisible();
}

/** Opens the editor for a new server of the kind named on the Add Server sheet. */
export async function startServer(page: Page, sheetRow: string): Promise<void> {
  await page.getByText("+ Add Server", { exact: true }).click();
  await button(page, `Add ${sheetRow}`).click();
  await expect(
    page.getByRole("textbox", { name: "Server host" }),
  ).toBeVisible();
}

export async function saveServer(page: Page): Promise<void> {
  await button(page, "Save connection").click();
  await expect(button(page, "Test selected connection")).toBeVisible();
}

export async function backToSettings(page: Page): Promise<void> {
  // A result shown at the top of a phone screen lies over the app bar until
  // it is tapped away.
  const notice = page.getByTestId("app-notice");
  if (await notice.isVisible()) await notice.click();
  await button(page, "Back to settings").click();
  await expect(
    page.getByRole("region", { name: "server", exact: true }),
  ).toBeVisible();
}

/** From More servers: deletes a saved server through its confirmation. */
export async function deleteServer(page: Page, name: string): Promise<void> {
  await button(page, `Delete ${name}`).click();
  await expect(
    page.getByRole("heading", { name: `Delete ${name}?`, exact: true }),
  ).toBeVisible();
  await button(page, "Confirm server deletion").click();
  await expect(
    page.getByText(`${name} deleted.`, { exact: true }).first(),
  ).toBeVisible();
}

/** The two lines under SERVER: "Ready" or "Action Required", and what to do. */
export function serverStatus(page: Page) {
  return page.getByRole("region", { name: "server", exact: true });
}

export async function checkServer(page: Page, name: string): Promise<void> {
  const radio = page.getByRole("radio", { name: `Use ${name}`, exact: true });
  await radio.click();
  await expect(radio).toHaveText("✓");
}

/** From Settings: opens Model Selection and picks a model the server lists. */
export async function chooseServerModel(
  page: Page,
  model: string,
  options: { allowHttp?: boolean; server?: string } = {},
): Promise<void> {
  await button(page, /^Model Selection/).click();
  // Models opens on the server checked in Settings, else the chat's own, the
  // last one opened, or the first saved. Name the server to pick another.
  if (options.server) {
    const shown = page.getByText(`Server: ${options.server}`, { exact: true });
    await expect(button(page, "Model connection")).toBeVisible();
    if (!(await shown.isVisible())) {
      await button(page, "Model connection").click();
      await button(page, `Choose ${options.server}`).click();
    }
    await expect(shown).toBeVisible();
  }
  if (options.allowHttp)
    await button(page, "Allow unencrypted HTTP for this server").click();
  const choice = button(page, `Select ${model}`);
  await expect(choice).toBeVisible();
  await choice.click();
  await button(page, "Return to chat with selected model").click();
}

/** A phone returns to the chat list; open the chat so the composer shows. */
export async function openChat(page: Page): Promise<void> {
  const message = page.getByRole("textbox", { name: "Message", exact: true });
  const row = page
    .getByRole("button", { name: /no messages yet|^Offline chat|^AI Chat/ })
    .first();
  await expect(message.or(row).first()).toBeVisible();
  if (!(await message.isVisible())) await row.click();
  await expect(message).toBeVisible();
}

/** Answers "Share with this service?" for this session when it is asked. */
export async function allowSharing(page: Page): Promise<void> {
  const allow = button(page, "Allow this session");
  try {
    await allow.waitFor({ state: "visible", timeout: 4000 });
    await allow.click();
  } catch {
    // Already allowed for this session.
  }
}

/** Sends a message, allowing this session to share with the server if asked. */
export async function send(page: Page, text: string): Promise<void> {
  await page.getByRole("textbox", { name: "Message", exact: true }).fill(text);
  // Some layouts keep a second, disabled Send in the tree.
  const sendButton = page
    .locator(
      '[aria-label="Send message"]:not([disabled]):not([data-blocked="true"])',
    )
    .first();
  await expect(sendButton).toBeVisible();
  await sendButton.click();
  await allowSharing(page);
}
