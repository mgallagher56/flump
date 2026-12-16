import { cva } from "@repo/ui/styled-system/css";

export const flagCard = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

/** The default and when the state was set: dates and counts in tabular figures. */
export const flagMeta = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    margin: "0",
  },
});

export const flagStateForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "3" },
});

export const flagStateRow = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: "3" },
});

export const flagSubheading = cva({
  base: { textStyle: "heading.sm", color: "text.primary", margin: "0" },
});

export const flagBlock = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});
