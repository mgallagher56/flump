import { cva } from "@repo/ui/styled-system/css";

export const rowRoot = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "12px",
    // Flat on the zone: the result block is the only card inside a modelling zone (E17 5A).
    paddingTop: "12px",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
  },
});

export const rowBody = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
});

export const rowText = cva({
  base: {
    display: "inline-flex",
    alignItems: "baseline",
    gap: "6px",
    flexWrap: "wrap",
    textStyle: "body.md",
    color: "text.primary",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

export const rowNote = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    margin: 0,
  },
});
