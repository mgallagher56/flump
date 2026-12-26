import { css } from "@repo/ui/styled-system/css";

export const detailList = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "clamp(16px, 1.8vw, 28px)",
  "@media (min-width: 48rem)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
});

/**
 * One deeper tool: its chart over the words and the link. Two to a row from 48rem, where the chart
 * takes the spare height, so the words of a pair start on one line.
 */
export const detailItem = css({
  height: "full",
  display: "grid",
  gridTemplateRows: "1fr auto auto",
  rowGap: "2",
  p: "clamp(16px, 1.6vw, 28px)",
  "& > [data-depth-picture]": { mb: "2", minWidth: 0 },
  "& > a": { justifySelf: "start" },
});

export const detailText = css({
  textStyle: "body.md",
  fontSize: { base: "md", "2xl": "lg" },
  lineHeight: "1.45",
  color: "text.primary",
  "@media (min-width: 90rem)": { fontSize: "lg" },
});

export const detailLink = css({
  color: "primary",
  fontWeight: "semibold",
  textDecoration: "underline",
  textUnderlineOffset: "3px",
  "@media (min-width: 90rem)": { fontSize: "md" },
  _hover: { color: "primary.emphasis" },
  _focusVisible: {
    outlineWidth: "2px",
    outlineStyle: "solid",
    outlineColor: "border.focusRing",
    outlineOffset: "2px",
  },
});
