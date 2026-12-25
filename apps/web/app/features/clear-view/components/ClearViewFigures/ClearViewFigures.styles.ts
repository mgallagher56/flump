import { cva } from "@repo/ui/styled-system/css";

export const figures = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(3, minmax(0, 1fr))" },
    gap: "6",
    margin: 0,
  },
});

export const figureLabel = cva({ base: { textStyle: "body.lg", color: "text.primary" } });

export const figureValue = cva({
  base: { margin: 0, overflowWrap: "anywhere" },
  variants: {
    known: {
      true: { textStyle: "numeric.lg", color: "text.primary" },
      false: { textStyle: "body.lg", color: "text.muted" },
    },
  },
});

export const figureHint = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});
