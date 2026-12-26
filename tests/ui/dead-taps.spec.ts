import { expect, test, type Page } from "@playwright/test";
import { openPage, PAGES, startApp } from "./walk";

/**
 * Taps every control on every page and fails on a tap that nothing answers.
 *
 * The app does the judging (`packages/ui-native/primitives/src/tap-audit.ts`):
 * it watches each press and records one as dead when the page does not change
 * within its window. Playwright only does the tapping, and only taps what a
 * person could reach: it refuses to click an element that is covered.
 */

test.skip(
  ({ isMobile }) => !isMobile,
  "The walk runs on the phone layout; the wide layout shares the controls.",
);

const CONTROLS =
  '[role="button"], [role="switch"], [role="tab"], [role="radio"], [role="checkbox"], [role="link"], [role="menuitem"]';

/** Not tapped: these leave the app, open a system dialog, or destroy data. */
const NOT_TAPPED =
  /delete|remove|erase|discard|clear|reset|sign (in|out)|purchase|restore|export|import|share|download|attach|photo|dictat|record|choose an audio|load character pack|documentation|privacy|support|open shortcuts|pick|browse/i;

/**
 * Taps that are quiet on purpose. Each needs a reason; an entry here is a
 * claim that a person would not expect anything to happen.
 */
const QUIET_ON_PURPOSE: readonly { label: RegExp; why: string }[] = [
  { label: /^Dismiss /, why: "scrim behind a sheet that is already closed" },
];

/**
 * Options that are already chosen when the page opens. The app does not
 * audit choosing what is already chosen, and Paper's segmented buttons do
 * not tell the browser which one is chosen, so the walk taps them and sees
 * nothing happen. Anything else that goes unjudged fails the walk.
 */
const ALREADY_CHOSEN: readonly { label: RegExp; why: string }[] = [
  { label: /^Chats$/, why: "the tab the chat list opens on" },
  { label: /^Use system app theme$/, why: "the default theme preference" },
  { label: /^Enter key Auto$/, why: "the default Enter key behaviour" },
  { label: /^All chats$/, why: "the default search scope" },
  { label: /^Filter voice packs by All$/, why: "the default voice filter" },
  { label: /^On this phone$/, why: "the tab the model list opens on" },
  { label: /^All$/, why: "the default model filter" },
  { label: /^All formats$/, why: "the default format filter" },
];

interface Tap {
  label: string;
  where: string;
}

async function auditOf(page: Page) {
  return page.evaluate(() => {
    const audit = (
      globalThis as unknown as {
        __tapAudit?: {
          dead: { label: string; where: string }[];
          presses: number;
          pending: number;
        };
      }
    ).__tapAudit;
    return audit
      ? {
          dead: audit.dead.splice(0),
          presses: audit.presses,
          pending: audit.pending,
        }
      : null;
  });
}

/**
 * What a person can see, as text. Used for controls that are not one of the
 * shared primitives, which the app's own detector cannot watch.
 */
async function fingerprint(page: Page): Promise<string> {
  return page.evaluate(() => {
    const states = [
      ...document.querySelectorAll(
        "[aria-checked], [aria-selected], [aria-expanded], [aria-pressed]",
      ),
    ]
      .map((element) =>
        ["checked", "selected", "expanded", "pressed"]
          .map((name) => element.getAttribute(`aria-${name}`) ?? "")
          .join(","),
      )
      .join(";");
    return `${location.pathname}${location.search}|${document.querySelectorAll("*").length}|${document.body.innerText}|${states}`;
  });
}

for (const target of PAGES) {
  test(`every control answers a tap: ${target.name}`, async ({ page }) => {
    test.setTimeout(12 * 60_000);
    await page.addInitScript(() => {
      (
        globalThis as unknown as { __LOCALLAB_TAP_AUDIT__: boolean }
      ).__LOCALLAB_TAP_AUDIT__ = true;
    });
    await startApp(page);
    await openPage(page, target.url);
    expect(
      await auditOf(page),
      "the app did not turn the tap audit on",
    ).not.toBeNull();

    const dead: Tap[] = [];
    const tapped: string[] = [];
    const unjudged: string[] = [];
    const seen = new Set<string>();
    // The list changes as taps open and close things, so it is re-read each
    // time and each label is tapped once.
    for (let round = 0; round < 80; round++) {
      const controls = page.locator(CONTROLS);
      const count = await controls.count();
      let next: { index: number; label: string } | null = null;
      for (let index = 0; index < count; index++) {
        const control = controls.nth(index);
        if (!(await control.isVisible().catch(() => false))) continue;
        const label = (
          (await control.getAttribute("aria-label")) ??
          (await control.innerText().catch(() => "")) ??
          ""
        )
          .replace(/\s+/g, " ")
          .trim();
        if (!label || seen.has(label)) continue;
        seen.add(label);
        if (NOT_TAPPED.test(label)) continue;
        // Choosing what is already chosen is not expected to do anything.
        const chosen =
          (await control.getAttribute("aria-selected")) === "true" ||
          (await control.getAttribute("aria-checked")) === "true" ||
          (await control.getAttribute("aria-pressed")) === "true";
        if (chosen && (await control.getAttribute("role")) !== "switch")
          continue;
        next = { index, label };
        break;
      }
      if (!next) break;

      const pressesBefore = (await auditOf(page))?.presses ?? 0;
      const before = await fingerprint(page);
      const clicked = await controls
        .nth(next.index)
        .click({ timeout: 4000 })
        .then(() => true)
        .catch(() => false);
      if (!clicked) continue; // covered or moved: a person could not tap it either
      tapped.push(next.label);
      // Wait out the app's own window for this press.
      await page.waitForTimeout(1900);
      const audit = await auditOf(page);
      for (const entry of audit?.dead ?? [])
        if (!QUIET_ON_PURPOSE.some((quiet) => quiet.label.test(entry.label)))
          dead.push({ label: entry.label || next.label, where: entry.where });
      // A control that is not one of the shared primitives cannot be judged
      // by the app. The same goes for choosing an option that is already
      // chosen, which the app deliberately does not audit. These must be
      // declared in ALREADY_CHOSEN, or the walk fails.
      if (
        (audit?.presses ?? 0) === pressesBefore &&
        (await fingerprint(page)) === before
      )
        unjudged.push(next.label);

      // Start each tap from the same page.
      await openPage(page, target.url);
    }

    await test.info().attach("tapped.json", {
      body: JSON.stringify(
        { page: target.name, tapped, dead, unjudged },
        null,
        2,
      ),
      contentType: "application/json",
    });
    expect(
      dead,
      `controls on ${target.name} that changed nothing when tapped`,
    ).toEqual([]);
    expect(
      unjudged.filter(
        (label) => !ALREADY_CHOSEN.some((entry) => entry.label.test(label)),
      ),
      `controls on ${target.name} that neither the app nor the page could judge`,
    ).toEqual([]);
  });
}
