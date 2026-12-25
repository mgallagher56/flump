import { cva, sva } from "@repo/ui/styled-system/css";

export const endingLayout = sva({
  slots: ["root", "beside", "label", "figure", "text"],
  base: {
    root: {
      display: "grid",
      gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "minmax(0, 3fr) minmax(0, 2fr)" },
      gap: "4",
    },
    beside: { display: "flex", flexDirection: "column", gap: "2" },
    label: { m: "0", textStyle: "label.md", color: "text.muted" },
    figure: {
      m: "0",
      textStyle: "numeric.kpi",
      color: "text.primary",
      fontVariantNumeric: "tabular-nums",
    },
    text: {
      m: "0",
      textStyle: "body.sm",
      color: "text.onCard.secondary",
      fontVariantNumeric: "tabular-nums",
    },
  },
});

export const noIncome = cva({ base: { m: "0", textStyle: "body.md", color: "text.secondary" } });

/** The picture's own size (a 300 by 200 grid, never under 280 wide), kept while it loads. */
export const emptyPicture = cva({
  base: {
    width: "300px",
    minWidth: "280px",
    maxWidth: "100%",
    flexShrink: 0,
    aspectRatio: "3 / 2",
  },
});
