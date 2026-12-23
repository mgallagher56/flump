import { cva } from "@repo/ui/styled-system/css";

/** Bounds the sticky bar: it stays inside this block. */
export const area = cva({ base: { display: "flow-root", minWidth: 0 } });

/**
 * On a wide screen the bar has a 96px top margin, and a sticky element keeps its margins inside its
 * block, so the bar never rises over the first 96px here: the heading. This negative margin takes
 * the same space back, so the bar still rests 24px under the last row.
 */
export const reviewed = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "page.section",
    minWidth: 0,
    marginBottom: { base: "24px", md: "-72px" },
  },
});

export const bar = cva({
  base: {
    display: "flex",
    flexDirection: { base: "column", md: "row" },
    alignItems: { base: "stretch", md: "center" },
    justifyContent: "space-between",
    gap: "12px",
    padding: "16px",
    borderRadius: "lg",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    backgroundColor: "surface.card",
    boxShadow: { md: "raised" },
    position: { md: "sticky" },
    bottom: { md: "16px" },
    marginTop: { md: "96px" },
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
