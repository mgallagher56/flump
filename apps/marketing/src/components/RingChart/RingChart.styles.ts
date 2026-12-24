import { css } from "@repo/ui/styled-system/css";

/** The ring beside its list from 30rem of screen, over it below. */
export const layout = css({
  display: "grid",
  gap: "5",
  alignItems: "center",
  "@media (min-width: 30rem)": { gridTemplateColumns: "minmax(0, 0.8fr) minmax(0, 1.2fr)" },
});

export const ring = css({
  position: "relative",
  width: "full",
  maxWidth: "12rem",
  aspectRatio: "1",
  mx: "auto",
});

export const drawing = css({ display: "block", width: "full", height: "full" });

export const stretch = css({ fill: "none", stroke: "currentColor", strokeWidth: "10" });

export const centre = css({
  position: "absolute",
  inset: "0",
  display: "grid",
  placeContent: "center",
  textAlign: "center",
  textStyle: "body.sm",
  color: "text.secondary",
  "& p": { margin: 0 },
});

export const totalText = css({
  textStyle: "heading.md",
  color: "text.primary",
  fontVariantNumeric: "tabular-nums",
});
