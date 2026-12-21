/**
 * Whether a computed CSS colour is fully transparent, however the browser writes it.
 *
 * Chromium used to serialise `transparent` as `rgba(0, 0, 0, 0)`; since the Playwright 1.66 browser
 * (21 Dec 2026) a colour from an oklch token comes back as `oklch(0 0 0 / 0)`. A story that compared
 * with the old string then saw every transparent fill as filled (or, with `.not.toBe`, passed
 * whatever the fill). Any colour function whose last (alpha) argument is 0 counts.
 */
export function isTransparentColour(colour: string): boolean {
  const value = colour.trim().toLowerCase();
  if (value === "transparent") {
    return true;
  }
  const args = /^[a-z-]+\((.*)\)$/.exec(value)?.[1];
  if (args === undefined) {
    return false;
  }
  // Alpha is after "/" in the space-separated syntax, or the fourth comma-separated argument.
  const alpha = args.includes("/")
    ? args.split("/").at(-1)
    : args.split(",").length === 4
      ? args.split(",").at(-1)
      : undefined;
  if (alpha === undefined) {
    return false;
  }
  const trimmed = alpha.trim();
  return trimmed.endsWith("%") ? Number.parseFloat(trimmed) === 0 : Number(trimmed) === 0;
}
