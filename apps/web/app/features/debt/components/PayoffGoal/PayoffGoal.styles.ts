import { cva } from "@repo/ui/styled-system/css";

export const payoffForm = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
  },
});

export const payoffFields = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
    gap: "3",
  },
});

export const payoffTitle = cva({
  base: {
    margin: 0,
    textStyle: "heading.sm",
    color: "text.primary",
  },
});

export const payoffLine = cva({
  base: {
    margin: 0,
    marginTop: "2",
    textStyle: "body.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const payoffNote = cva({
  base: {
    margin: 0,
    marginTop: "2",
    textStyle: "body.sm",
    color: "text.secondary",
  },
});

export const payoffActions = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "2",
    marginTop: "3",
  },
});

export const payoffStatus = cva({
  base: {
    display: "block",
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
  },
});
