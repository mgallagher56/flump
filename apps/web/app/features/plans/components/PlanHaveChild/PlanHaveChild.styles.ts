import { cva } from "@repo/ui/styled-system/css";

export const childNote = cva({
  base: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
});

export const childFigure = cva({
  base: {
    margin: 0,
    textStyle: "label.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const childPart = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    minWidth: 0,
    margin: 0,
    padding: 0,
    border: "none",
  },
});

export const childWorking = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    margin: 0,
    paddingInlineStart: "5",
    listStyleType: "disc",
    textStyle: "body.sm",
    color: "text.secondary",
  },
});

export const childLink = cva({
  base: {
    textStyle: "body.sm",
    color: "primary",
    textDecoration: "underline",
    textUnderlineOffset: "3px",
    width: "fit-content",
    borderRadius: "sm",
    _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
  },
});
