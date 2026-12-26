import { expect, test, type Page } from "@playwright/test";
import {
  ALL_THEME_IDS,
  chooseTheme,
  openPage,
  PAGES,
  requestWalkHooks,
  startApp,
} from "./walk";

/**
 * "Looks tappable in every colour": on every page, in every built-in theme,
 * light and dark, each control must be set apart from the page behind it by
 * an edge of at least 3:1 (the WCAG minimum for a control's boundary) or by
 * a fill that is visibly different.
 *
 * With `LOCALLAB_UI_SNAPSHOTS=1` the default theme's pages are also compared
 * with stored screenshots, to catch a change nobody meant to make. That part
 * is opt-in because the stored images are specific to the machine that made
 * them; refresh them with `--update-snapshots`.
 */

test.skip(
  ({ isMobile }) => !isMobile,
  "The walk runs on the phone layout; the wide layout shares the controls.",
);

interface Faint {
  label: string;
  role: string;
  edge: number;
  fill: number;
}

/** Runs in the page. Returns the controls with neither a clear edge nor a clear fill. */
function findFaintControls(): Faint[] {
  type Rgba = [number, number, number, number];
  const parse = (value: string): Rgba | null => {
    const match = /rgba?\(([^)]+)\)/.exec(value);
    if (!match?.[1]) return null;
    const parts = match[1].split(/[\s,/]+/).map(Number);
    const [r, g, b, a] = parts;
    if (r === undefined || g === undefined || b === undefined) return null;
    return [r, g, b, a === undefined || Number.isNaN(a) ? 1 : a];
  };
  const over = (top: Rgba, under: Rgba): Rgba => {
    const a = top[3];
    return [
      top[0] * a + under[0] * (1 - a),
      top[1] * a + under[1] * (1 - a),
      top[2] * a + under[2] * (1 - a),
      1,
    ];
  };
  const luminance = (color: Rgba) => {
    const [r, g, b] = color.slice(0, 3).map((channel) => {
      const unit = channel / 255;
      return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (one: Rgba, two: Rgba) => {
    const [light, dark] = [luminance(one), luminance(two)].sort(
      (x, y) => y - x,
    ) as [number, number];
    return (light + 0.05) / (dark + 0.05);
  };
  /** What is painted behind an element: its ancestors' fills, root first. */
  const behind = (element: Element): Rgba => {
    const chain: Element[] = [];
    for (let node = element.parentElement; node; node = node.parentElement)
      chain.push(node);
    let color: Rgba = [255, 255, 255, 1];
    for (const node of chain.reverse()) {
      const fill = parse(getComputedStyle(node).backgroundColor);
      if (fill && fill[3] > 0) color = over(fill, color);
    }
    return color;
  };
  const measure = (element: Element) => {
    const style = getComputedStyle(element);
    const backdrop = behind(element);
    let edge = 0;
    for (const side of ["Top", "Right", "Bottom", "Left"] as const) {
      const width = parseFloat(style[`border${side}Width` as "borderTopWidth"]);
      const color = parse(style[`border${side}Color` as "borderTopColor"]);
      if (width > 0 && color && style.borderTopStyle !== "none")
        edge = Math.max(edge, contrast(over(color, backdrop), backdrop));
    }
    const own = parse(style.backgroundColor);
    const fill =
      own && own[3] > 0 ? contrast(over(own, backdrop), backdrop) : 1;
    return { edge, fill };
  };

  const faint: Faint[] = [];
  const view = { width: innerWidth, height: innerHeight };
  for (const element of document.querySelectorAll(
    '[role="button"], [role="tab"], [role="link"]',
  )) {
    const box = element.getBoundingClientRect();
    if (box.width < 4 || box.height < 4) continue;
    if (box.bottom < 0 || box.top > view.height) continue;
    const style = getComputedStyle(element);
    if (style.visibility === "hidden" || style.display === "none") continue;
    if (element.closest('[aria-hidden="true"], [role="menu"]')) continue;
    const label = (
      element.getAttribute("aria-label") ??
      (element as HTMLElement).innerText ??
      ""
    )
      .replace(/\s+/g, " ")
      .trim();
    // Disabled controls are faint on purpose (and say why when tapped).
    if (
      element.closest('[aria-disabled="true"], [data-blocked="true"]') ||
      element.querySelector('[aria-disabled="true"]')
    )
      continue;
    // A row inside a card that draws the edge for it (`Tappable bare`).
    if (element.closest('[data-bare="true"]')) continue;
    // The magnifier and the clear cross inside a bordered search field.
    if (/^(search|clear)$/.test(label)) continue;
    // A scrim behind a sheet is a button to assistive tech, not a drawn one.
    if (/^(Dismiss|Activate to dismiss)/.test(label)) continue;
    if (box.width * box.height > view.width * view.height * 0.6) continue;

    // The edge may be drawn by a wrapper of the same size, or by a child
    // that fills the control (Paper draws a button's border on its surface).
    const candidates: Element[] = [element];
    // Skip wrappers that take no part in layout (`display: contents`).
    let parent = element.parentElement;
    while (parent && getComputedStyle(parent).display === "contents")
      parent = parent.parentElement;
    if (parent) {
      const outer = parent.getBoundingClientRect();
      if (outer.width <= box.width + 8 && outer.height <= box.height + 8)
        candidates.push(parent);
    }
    for (const child of element.querySelectorAll("*")) {
      const inner = child.getBoundingClientRect();
      if (inner.width >= box.width * 0.8 && inner.height >= box.height * 0.8)
        candidates.push(child);
    }
    let edge = 0;
    let fill = 1;
    for (const candidate of candidates) {
      const measured = measure(candidate);
      edge = Math.max(edge, measured.edge);
      fill = Math.max(fill, measured.fill);
    }
    if (edge < 3 && fill < 1.5)
      faint.push({
        label: label.slice(0, 60),
        role: element.getAttribute("role") ?? "",
        edge: Math.round(edge * 100) / 100,
        fill: Math.round(fill * 100) / 100,
      });
  }
  return faint;
}

async function faintOn(page: Page, url: string): Promise<Faint[]> {
  await openPage(page, url);
  return page.evaluate(findFaintControls);
}

const snapshots = process.env.LOCALLAB_UI_SNAPSHOTS === "1";

for (const themeId of ALL_THEME_IDS) {
  for (const scheme of ["light", "dark"] as const) {
    test(`controls have a visible edge or fill: ${themeId} ${scheme}`, async ({
      page,
    }) => {
      test.setTimeout(10 * 60_000);
      await requestWalkHooks(page);
      await startApp(page);
      await chooseTheme(page, themeId, scheme);
      // Proof that the theme is the one on screen, kept with the results.
      await test.info().attach("theme.png", {
        body: await page.screenshot(),
        contentType: "image/png",
      });

      const problems: Record<string, Faint[]> = {};
      for (const target of PAGES) {
        const faint = await faintOn(page, target.url);
        if (faint.length) problems[target.name] = faint;
        if (snapshots && themeId === "builtin")
          await expect(page).toHaveScreenshot(`${target.name}-${scheme}.png`, {
            animations: "disabled",
            maxDiffPixelRatio: 0.02,
          });
      }
      await test.info().attach("faint-controls.json", {
        body: JSON.stringify(problems, null, 2),
        contentType: "application/json",
      });
      expect(
        problems,
        `controls in ${themeId} ${scheme} with neither a 3:1 edge nor a distinct fill`,
      ).toEqual({});
    });
  }
}
