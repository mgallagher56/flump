import { cva } from "@repo/ui/styled-system/css";

export const flagList = cva({
  base: { display: "flex", flexDirection: "column", gap: "3" },
});

/**
 * The bar for the ticked areas and the last result, in view at the foot of the screen: above the
 * phone's bottom bar and the quick actions button, so nothing covers it.
 */
export const flagFoot = cva({
  base: {
    position: "sticky",
    bottom:
      "calc(token(spacing.4) + var(--app-bottom-bar-offset, 0px) + var(--app-quick-actions-offset, 0px) + env(safe-area-inset-bottom, 0px))",
    zIndex: "docked",
    display: "flex",
    flexDirection: "column",
    gap: "2",
    _empty: { display: "none" },
  },
});

/** Takes the focus with the result. The card fill keeps the rows behind from showing through. */
export const flagResult = cva({
  base: {
    outline: "none",
    _focusVisible: {
      outlineWidth: "2px",
      outlineStyle: "solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
    borderRadius: "lg",
    backgroundColor: "surface.card",
    boxShadow: "raised",
  },
});

/**
 * The areas: a place for the focus to rest when the button that held it goes. While the foot
 * holds something, a control reached by keyboard scrolls clear of it (WCAG 2.4.11).
 */
export const flagAreas = cva({
  base: {
    outline: "none",
    _focusVisible: {
      outlineWidth: "2px",
      outlineStyle: "solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
    borderRadius: "lg",
  },
  variants: {
    /** What the foot holds: the bar or the result, or both, the result up to three lines. */
    foot: {
      none: {},
      one: {
        "& :is(input, button, select, a)": { scrollMarginBottom: { base: "160px", md: "120px" } },
      },
      both: {
        "& :is(input, button, select, a)": { scrollMarginBottom: { base: "260px", md: "200px" } },
      },
    },
  },
});

export const flagListHead = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3",
    paddingBlockEnd: "2",
  },
});

export const flagShownCount = cva({
  base: { textStyle: "body.sm", color: "text.secondary", fontVariantNumeric: "tabular-nums" },
});

export const flagRows = cva({
  base: { listStyle: "none", margin: "0", padding: "0" },
});

export const flagEmpty = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "3",
    textStyle: "body.md",
    color: "text.secondary",
  },
});
