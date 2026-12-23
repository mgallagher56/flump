import { css } from "@repo/ui/styled-system/css";

/**
 * The band's intro line. At the heading's 48rem it sat on the edge of wrapping: 759.5px of text, or
 * 772px where the browser rounds each letter's width (CI's Chromium), in 768px. So some visitors got
 * a line fewer than the band reserves (`HomePage.styles.ts`) and the page shrank as they read. It
 * now has clear room for one line from 52rem and clearly wraps below that, however widths are rounded.
 */
export const startSubtitle = css({
  display: "block",
  maxWidth: "46rem",
  "@media (min-width: 52rem)": { width: "49rem", maxWidth: "none" },
});

export const steps = css({ position: "relative" });

/** The faint track behind the nodes, from the first node's centre to the last. */
export const stepsTrack = css({
  position: "absolute",
  left: "21px",
  top: "22px",
  bottom: "22px",
  width: "2px",
  borderRadius: "full",
  backgroundColor: "border",
});

/** The line that draws down the track once, by time. Drawn complete without script (MK1). */
export const stepsLine = css({
  position: "absolute",
  inset: 0,
  borderRadius: "inherit",
  backgroundColor: "chart.primary",
  transformOrigin: "top center",
});

export const stepList = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "7",
});

export const step = css({
  position: "relative",
  display: "grid",
  gridTemplateColumns: "44px 1fr",
  columnGap: "4",
  rowGap: "1",
});

/**
 * The step's number on a circle that fills as the line reaches it (`--lit` from 0 to 1, tied to
 * scroll); at rest and in the server HTML it is filled: words on `primary.solid` take
 * `primary.foreground`. The second and third circles wear a soft violet or rose halo, the orb
 * colours on round objects only (prototype 11; MC1 allow-list).
 */
export const stepNode = css({
  "--lit": "1",
  gridRow: "span 2",
  display: "grid",
  placeItems: "center",
  width: "44px",
  height: "44px",
  borderRadius: "full",
  borderWidth: "2px",
  borderStyle: "solid",
  borderColor: "primary",
  backgroundColor:
    "color-mix(in oklab, token(colors.primary.solid) calc(var(--lit) * 100%), token(colors.surface.canvas))",
  color:
    "color-mix(in oklab, token(colors.primary.foreground) calc(var(--lit) * 100%), token(colors.primary))",
  fontSize: "lg",
  fontWeight: "bold",
  fontVariantNumeric: "tabular-nums",
  "li:nth-child(2) > &": {
    boxShadow: "0 0 0 5px color-mix(in oklab, token(colors.orb.violetRose.core) 18%, transparent)",
  },
  "li:nth-child(3) > &": {
    boxShadow: "0 0 0 5px color-mix(in oklab, token(colors.orb.violetRose.shade) 16%, transparent)",
  },
});

/** Step titles and bodies grow a little with the screen, as prototype 11's. */
export const stepTitle = css({
  textStyle: "heading.md",
  fontSize: { base: "lg", md: "xl", xl: "2xl" },
  fontWeight: "bold",
  color: "text.primary",
  margin: 0,
  mt: "2",
});

export const stepBody = css({
  textStyle: "body.md",
  fontSize: { base: "md", "2xl": "lg" },
  lineHeight: "prose",
  color: "text.secondary",
  margin: 0,
  maxWidth: "2xl",
});

/**
 * A step's hands-on part (16 Dec 2026): the fields under the first step's words, the three figures
 * under the second's, in the step's text column so the line and the circles stay beside them.
 */
export const stepTry = css({ gridColumn: "2", minWidth: 0, mt: { base: "4", md: "5" } });

/** An empty anchor at the band's top edge, so an old link scrolls to the band like `#start`. */
export const legacyAnchor = css({
  position: "absolute",
  top: "0",
  insetInlineStart: "0",
  width: "0",
  height: "0",
});
