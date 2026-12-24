import { css, cva } from "@repo/ui/styled-system/css";

/** One column for each way of working, side by side from 60rem. */
export const columns = css({
  display: "grid",
  gap: "clamp(16px, 2vw, 28px)",
  "@media (min-width: 60rem)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
});

export const column = css({
  display: "flex",
  flexDirection: "column",
  p: "clamp(18px, 2.2vw, 30px)",
  color: "text.primary",
  minWidth: 0,
});

export const head = css({
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  gap: "3",
  mb: "4",
});

export const titleText = css({ textStyle: "heading.md", margin: 0 });

export const quiet = css({ textStyle: "body.sm", color: "text.secondary", margin: 0 });

export const list = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gridAutoRows: "1fr",
  flex: "1",
});

/** The icon and words, then the picture at the end of the row, or under them on phones. */
export const row = css({
  display: "grid",
  gridTemplateColumns: "auto minmax(0, 1fr)",
  gap: "4",
  alignItems: "center",
  py: "4",
  borderTopWidth: "1px",
  borderTopStyle: "solid",
  borderTopColor: "border.subtle",
  "@media (min-width: 40rem)": { gridTemplateColumns: "auto minmax(0, 1fr) 11rem" },
});

export const disc = cva({
  base: {
    width: "12",
    height: "12",
    display: "grid",
    placeItems: "center",
    borderRadius: "full",
    color: "surface.card",
  },
  variants: { side: { employed: { bg: "chart.series1" }, own: { bg: "chart.series6" } } },
});

export const rowTitle = css({ textStyle: "heading.sm", margin: 0 });

export const picture = css({
  gridColumn: "1 / -1",
  textAlign: "center",
  "@media (min-width: 40rem)": { gridColumn: "auto" },
});

export const figure = css({
  fontSize: "xl",
  fontWeight: "bold",
  fontVariantNumeric: "tabular-nums",
  margin: 0,
});

/** The check-in's accounts: filled for each one done. */
export const ticks = css({ display: "flex", justifyContent: "center", gap: "1.5", mb: "2" });

export const tick = cva({
  base: {
    width: "5",
    height: "5",
    borderRadius: "full",
    borderWidth: "2px",
    borderStyle: "solid",
    borderColor: "chart.series1",
  },
  variants: { done: { true: { bg: "chart.series1" }, false: {} } },
});

/** Under the rows of a column whose figures are tax estimates. */
export const estimateLabel = css({
  display: "inline-flex",
  alignItems: "center",
  gap: "1",
  mt: "3",
  textStyle: "body.sm",
  color: "text.secondary",
});
