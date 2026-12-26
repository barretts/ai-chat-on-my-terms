import { expect, type Page } from "@playwright/test";
import { expectChatOpen } from "./first-run";

/**
 * Shared pieces for the specs that walk the whole app rather than one flow:
 * `dead-taps.spec.ts` and `control-edges.spec.ts`.
 */

/** Every page that can be opened by address. The thread is `panel=` (empty). */
export const PAGES: readonly { name: string; url: string }[] = [
  { name: "chat-list", url: "/chat" },
  { name: "thread", url: "/chat?panel=" },
  { name: "settings", url: "/chat?panel=connections" },
  { name: "add-server", url: "/chat?panel=connections&start=add-server" },
  { name: "chat-settings", url: "/chat?panel=settings" },
  { name: "personas", url: "/chat?panel=personas" },
  { name: "groups", url: "/chat?panel=groups" },
  { name: "library", url: "/chat?panel=library" },
  { name: "files", url: "/chat?panel=files" },
  { name: "search", url: "/chat?panel=search" },
  { name: "import-export", url: "/chat?panel=import-export" },
  { name: "memory", url: "/chat?panel=memory" },
  { name: "image-generation", url: "/chat?panel=media" },
  { name: "voice-settings", url: "/chat?panel=voice" },
  { name: "voices", url: "/chat?panel=voices" },
  { name: "web-research", url: "/chat?panel=research" },
  { name: "tools", url: "/chat?panel=tools" },
  { name: "trace-log", url: "/chat?panel=diagnostics" },
  { name: "models", url: "/models" },
  { name: "arena", url: "/arena" },
  { name: "shortcuts", url: "/shortcuts" },
  { name: "storage", url: "/data?section=storage" },
  { name: "about-you", url: "/data?section=about-you" },
  { name: "analytics", url: "/data?section=analytics" },
];

/** First run: power-user setup (every tool visible), no model, chat open. */
export async function startApp(page: Page): Promise<void> {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Welcome to AI Chat" }),
  ).toBeVisible();
  const powerUser = page.getByRole("button", {
    name: /^Choose power user setup/,
  });
  for (let attempt = 0; attempt < 3 && !(await powerUser.count()); attempt++) {
    const disclosure = page.getByRole("button", {
      name: "Show setup preferences",
    });
    if (await disclosure.count()) await disclosure.click();
    await powerUser
      .waitFor({ state: "visible", timeout: 3000 })
      .catch(() => undefined);
  }
  await powerUser.click();
  await page
    .getByRole("button", { name: "Continue without a model", exact: true })
    .click();
  await expectChatOpen(page);
}

/** Opens a page by address and waits for it to stop loading. */
export async function openPage(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.waitForTimeout(1200);
}

/** The themes a person can choose in the app today, through its own controls. */
export const CHOOSABLE_THEME_IDS = ["builtin", "messenger"] as const;

/**
 * The colour themes are defined but have no way in: the per-chat theme editor
 * that lists them is never opened. The walk selects them through a hook the
 * app publishes only when a walk asks for it (`__LOCALLAB_TAP_AUDIT__`), so
 * their controls are measured on screen and not only by arithmetic.
 */
export const HOOK_ONLY_THEME_IDS = [
  "teal",
  "amber",
  "forest",
  "rose",
  "slate",
] as const;

export const ALL_THEME_IDS = [
  ...CHOOSABLE_THEME_IDS,
  ...HOOK_ONLY_THEME_IDS,
] as const;
export type WalkThemeId = (typeof ALL_THEME_IDS)[number];

/** Asks the app, before it loads, to publish its walk-only hooks. */
export async function requestWalkHooks(page: Page): Promise<void> {
  await page.addInitScript(() => {
    (
      globalThis as unknown as { __LOCALLAB_TAP_AUDIT__: boolean }
    ).__LOCALLAB_TAP_AUDIT__ = true;
  });
}

/** Chooses light or dark and a theme. */
export async function chooseTheme(
  page: Page,
  themeId: WalkThemeId,
  scheme: "light" | "dark",
): Promise<void> {
  await openPage(page, "/chat?panel=settings");
  await page
    .getByRole("button", { name: `Use ${scheme} app theme` })
    .first()
    .click();
  if ((CHOOSABLE_THEME_IDS as readonly string[]).includes(themeId)) {
    await page.getByTestId("appearance-row-look-and-feel").click();
    await page.getByTestId(`my-theme-${themeId}`).click();
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: "Close themes" }).click();
    return;
  }
  const applied = await page.evaluate(async (id) => {
    const hook = (
      globalThis as unknown as {
        __locallabSetThemeId?: (id: string) => Promise<void>;
      }
    ).__locallabSetThemeId;
    if (!hook) return false;
    await hook(id);
    return true;
  }, themeId);
  expect(applied, "the app did not publish its theme hook").toBe(true);
  await page.waitForTimeout(600);
}
