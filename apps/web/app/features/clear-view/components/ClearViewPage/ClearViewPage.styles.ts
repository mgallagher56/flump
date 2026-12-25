import { cva } from "@repo/ui/styled-system/css";

export const page = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    // The bar, notices and sheet fill the column; the contact link keeps its own width.
    "& > a": { alignSelf: "flex-start" },
    gap: "8",
    width: "100%",
    maxWidth: "1024px",
    marginInline: "auto",
  },
});

export const bar = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3",
  },
});

export const barActions = cva({ base: { display: "flex", flexWrap: "wrap", gap: "3" } });

export const sheet = cva({
  base: { display: "flex", flexDirection: "column", gap: "8" },
});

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

export const lists = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
    alignItems: "start",
    gap: "8",
  },
});

export const titleRow = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3",
  },
});

export const nothingSaved = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "4" },
});
