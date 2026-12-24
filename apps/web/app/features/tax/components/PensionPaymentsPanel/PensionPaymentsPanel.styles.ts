import { cva } from "@repo/ui/styled-system/css";

/** The card's parts, stacked. */
export const body = cva({
  base: { display: "flex", flexDirection: "column", gap: "5", minWidth: 0 },
});

/** Lines that belong together: the heading and its line, the notes. */
export const group = cva({
  base: { display: "flex", flexDirection: "column", gap: "2", minWidth: 0 },
});

export const title = cva({
  base: { textStyle: "heading.md", color: "text.primary", margin: 0 },
});

/** Quiet lines with amounts in them, so numerals stay tabular. */
export const text = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const action = cva({ base: { alignSelf: "flex-start" } });
