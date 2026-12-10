import { cva } from "@repo/ui/styled-system/css";

export const goalCard = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    padding: "4",
    listStyle: "none",
    borderRadius: "lg",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
    backgroundColor: "surface.card",
  },
});

export const goalHeader = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: "2",
  },
});

export const goalName = cva({
  base: {
    textStyle: "heading.xs",
    color: "text.primary",
    overflowWrap: "anywhere",
  },
});

export const goalMeta = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
  },
});

export const goalLines = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1",
  },
});

export const goalLine = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const goalActions = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "2",
  },
});
