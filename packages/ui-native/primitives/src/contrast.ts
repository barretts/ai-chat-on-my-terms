/** Colour contrast helpers, so control edges stay visible in every theme. */

function channels(color: string): [number, number, number] | null {
  const value = color.trim();
  const hex = /^#([0-9a-f]{3,8})$/i.exec(value)?.[1];
  if (hex) {
    const full =
      hex.length === 3 || hex.length === 4
        ? [...hex.slice(0, 3)].map((digit) => digit + digit).join("")
        : hex.slice(0, 6);
    if (full.length !== 6) return null;
    return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)) as [
      number,
      number,
      number,
    ];
  }
  const rgb = /^rgba?\(([^)]+)\)$/i.exec(value)?.[1];
  if (rgb) {
    const parts = rgb.split(/[\s,/]+/).map(Number);
    const [red, green, blue] = parts;
    if (
      red === undefined ||
      green === undefined ||
      blue === undefined ||
      [red, green, blue].some((part) => !Number.isFinite(part))
    )
      return null;
    return [red, green, blue];
  }
  return null;
}

function luminance(color: string): number | null {
  const rgb = channels(color);
  if (!rgb) return null;
  const [red, green, blue] = rgb.map((channel) => {
    const unit = Math.max(0, Math.min(255, channel)) / 255;
    return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** WCAG contrast ratio, or null when either colour cannot be read. */
export function contrastRatio(first: string, second: string): number | null {
  const one = luminance(first);
  const two = luminance(second);
  if (one === null || two === null) return null;
  const [light, dark] = one > two ? [one, two] : [two, one];
  return (light + 0.05) / (dark + 0.05);
}

/**
 * The first candidate that reaches 3:1 (the WCAG minimum for control edges)
 * against every backdrop; otherwise the candidate with the best worst case.
 */
export function visibleEdgeColor(
  candidates: readonly string[],
  backdrops: readonly string[],
): string {
  let best = candidates[0] ?? "#000000";
  let bestRatio = 0;
  for (const candidate of candidates) {
    const worst = Math.min(
      ...backdrops.map((backdrop) => contrastRatio(candidate, backdrop) ?? 0),
    );
    if (worst >= 3) return candidate;
    if (worst > bestRatio) {
      best = candidate;
      bestRatio = worst;
    }
  }
  return best;
}
