import { css, cva } from "@repo/ui/styled-system/css";

export const card = css({
  p: "clamp(18px, 2.2vw, 30px)",
  display: "flex",
  flexDirection: "column",
  gap: "4",
  minWidth: 0,
  color: "text.primary",
});

export const head = css({ display: "flex", alignItems: "center", gap: "3.5" });

export const disc = cva({
  base: {
    width: "3.25rem",
    height: "3.25rem",
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    borderRadius: "full",
    color: "surface.card",
  },
  variants: { kind: { shown: { bg: "chart.series1" }, kept: { bg: "chart.accounts" } } },
});

export const titleText = css({ textStyle: "heading.sm", margin: 0 });

export const list = cva({
  base: { listStyle: "none", margin: 0, padding: 0 },
  variants: { kind: { shown: { "& svg": { color: "chart.series1" } }, kept: {} } },
});

export const item = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "3",
  py: "2.5",
  borderTopWidth: "1px",
  borderTopStyle: "solid",
  borderTopColor: "border.subtle",
  textStyle: "body.sm",
  "& svg": { flexShrink: 0 },
});
