import { css } from "@repo/ui/styled-system/css";

export const panel = css({
  height: "full",
  display: "flex",
  flexDirection: "column",
  gap: "2.5",
});

export const head = css({
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  gap: "3",
});

export const title = css({ textStyle: "body.md", fontWeight: "bold", margin: 0 });

export const sub = css({
  textStyle: "body.sm",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
  margin: 0,
});

export const drawing = css({
  flex: "1",
  minWidth: 0,
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
});

export const figureLine = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "baseline",
  justifyContent: "space-between",
  columnGap: "3",
  margin: 0,
  mb: "2.5",
  textStyle: "body.sm",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
});

export const figureText = css({ textStyle: "heading.lg", color: "text.primary" });

export const quiet = css({
  textStyle: "body.sm",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
  margin: 0,
});
