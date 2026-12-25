import { cva } from "@repo/ui/styled-system/css";

/** What the dialog scrolls: the line under the title, the areas, then the footer, over the bubbles. */
export const featurePage = cva({
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "5",
    flex: "1",
    width: "100%",
    maxWidth: "1056px",
    marginInline: "auto",
  },
});

/** On a phone it stops short of the bubble at its end, at any text size. */
export const featureLead = cva({
  base: {
    margin: "0",
    paddingInlineEnd: { base: "60px", md: "0" },
    textStyle: "body.lg",
    color: "text.secondary",
  },
});

/**
 * The areas, as many to a row as the window gives room for, so on a laptop they show at once. The
 * last row's cards share its width, so no number of areas leaves a hole.
 */
export const featureGroupList = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "4",
  },
});

/**
 * One area on a card of its own. It asks for room for three pages side by side, or four when it has
 * more, so a fourth is not left on a line alone.
 */
export const featureGroupCard = cva({
  base: { position: "relative", minWidth: "0" },
  variants: {
    wide: {
      true: { flex: "1 1 min(100%, 25rem)" },
      false: { flex: "1 1 min(100%, 19.375rem)" },
    },
  },
});

export const featureGroupHeading = cva({
  base: {
    margin: "0",
    marginBottom: "3",
    textStyle: "heading.sm",
    color: "text.primary",
  },
});

/** How wide the dialog is where it is a window of its own (`Dialog`, `size="screen"`). */
const WINDOW = "1120px";

/**
 * Background bubbles, as on the marketing site's bands (owner, 24 December 2026): a few of different
 * sizes on both sides, some past the window's edge. The cards are solid and stand in front, and no
 * bubble is behind the title, the line under it or the footer, whose height they follow in rem. Still: nothing in a dialog can
 * pause them.
 */
export const featureBubbles = cva({
  base: {
    position: "absolute",
    insetBlock: "0",
    insetInline: "calc((100% - 100vw) / 2)",
    "@media screen and (min-width: 112.5rem)": { insetInline: `calc((100% - ${WINDOW}) / 2)` },
    overflow: "clip",
    pointerEvents: "none",
    "& ~ *": { position: "relative" },
    "& > *": { position: "absolute" },
    // Large, past the right edge.
    "& > :nth-child(1)": {
      "--orb-size": { base: "112px", md: "220px" },
      right: { base: "-36px", md: "-72px" },
      top: { base: "0", md: "34%" },
    },
    // Medium, showing above the last card of the first row.
    "& > :nth-child(2)": {
      "--orb-size": { base: "64px", md: "112px" },
      left: { base: "-28px", md: "auto" },
      right: { md: "22%" },
      top: { base: "38%", md: "4px" },
    },
    // The largest, past the left edge.
    "& > :nth-child(3)": {
      "--orb-size": { base: "128px", md: "256px" },
      left: { base: "-60px", md: "-120px" },
      bottom: { base: "4.5rem", md: "5.25rem" },
    },
    // Small, on the other side of the foot.
    "& > :nth-child(4)": {
      "--orb-size": { base: "40px", md: "64px" },
      right: { base: "12%", md: "30%" },
      bottom: { base: "4.25rem", md: "4.75rem" },
    },
  },
});

export const featureTiles = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(5.5rem, 1fr))",
    columnGap: "0.5",
    rowGap: "1",
    margin: "0",
    padding: "0",
    listStyle: "none",
  },
});

/** One page: its stamp over its name, like an app on a phone's home screen. */
export const featureTile = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "2",
    height: "100%",
    minHeight: "24",
    px: "0.5",
    py: "3",
    borderRadius: "lg",
    textAlign: "center",
    textStyle: "body.sm",
    textDecoration: "none",
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
});

/** At the foot of the window when the areas do not fill it. */
export const featureFooter = cva({
  // Doubled, to win over the footer's own padding: the dialog has padding already.
  base: { "&&": { marginTop: "auto", paddingInline: "0", paddingBottom: "0" } },
});

export const featureFooterBrand = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "2",
    textStyle: "label.lg",
    color: "text.primary",
  },
});

/** Leaving an example posts a form, so it is a button that looks like the links beside it. */
export const featureFooterButton = cva({
  base: {
    appearance: "none",
    backgroundColor: "transparent",
    borderWidth: "0",
    padding: "0",
    cursor: "pointer",
    fontFamily: "inherit",
  },
});
