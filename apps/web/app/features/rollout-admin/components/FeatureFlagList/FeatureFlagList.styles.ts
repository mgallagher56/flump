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
    borderRadius: "lg",
    backgroundColor: "surface.card",
    boxShadow: "raised",
  },
});

export const flagListHead = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3",
    paddingBlockEnd: "2",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border",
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
