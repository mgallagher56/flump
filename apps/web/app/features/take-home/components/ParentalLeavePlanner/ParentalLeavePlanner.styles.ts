import { cva } from "@repo/ui/styled-system/css";

/** The fields, and the result with what follows it: one column each. */
export const plannerColumn = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

/** Spacing only: the heading itself is the shared `Heading`. */
export const monthsHeading = cva({ base: { margin: 0, marginBottom: "2" } });

export const plannerNote = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});

export const assumptionList = cva({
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

export const plannerLink = cva({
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
