import { cva } from "@repo/ui/styled-system/css";

/** Below this height (a phone on its side, or the page enlarged) the bar would hide the rows. */
const TALL_ENOUGH = "@media screen and (min-height: 40em)";

/** Bounds the sticky bar: it stays inside this block. */
export const area = cva({ base: { display: "flow-root", minWidth: 0 } });

/**
 * The bar has a 96px top margin, and a sticky element keeps its margins inside its
 * block, so the bar never rises over the first 96px here: the heading. This negative margin takes
 * the same space back, so the bar still rests 24px under the last row.
 */
export const reviewed = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "page.section",
    minWidth: 0,
    marginBottom: "-72px",
    // A control reached by keyboard scrolls clear of the bar, an error above it included
    // (WCAG 2.4.11).
    "& :is(input, button, select, a)": { scrollMarginBottom: "360px" },
  },
});

export const bar = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "16px",
    borderRadius: "lg",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    backgroundColor: "surface.card",
    boxShadow: "raised",
    marginTop: "96px",
    [TALL_ENOUGH]: { position: "sticky" },
    // Above the phone's bottom bar and its quick actions button, so nothing covers it.
    bottom:
      "calc(token(spacing.4) + var(--app-bottom-bar-offset, 0px) + var(--app-quick-actions-offset, 0px) + env(safe-area-inset-bottom, 0px))",
    zIndex: "docked",
  },
});

export const barRow = cva({
  base: {
    display: "flex",
    flexDirection: { base: "column", md: "row" },
    alignItems: { base: "stretch", md: "center" },
    justifyContent: "space-between",
    gap: "12px",
  },
});

export const barSummary = cva({
  base: {
    margin: 0,
    textStyle: "body.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const barActions = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    gap: "8px",
  },
});
