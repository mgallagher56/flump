import { cva } from "@repo/ui/styled-system/css";

export const plusCard = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const sectionHeading = cva({
  base: { textStyle: "heading.sm", color: "text.primary", margin: 0 },
});

/** The facts about Plus: they quote the free plan's limits, so the figures line up. */
export const factList = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    margin: 0,
    paddingInlineStart: "5",
    listStyleType: "disc",
    textStyle: "body.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const plusNote = cva({
  base: {
    textStyle: "body.md",
    color: "text.secondary",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});
