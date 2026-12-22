import { sva } from "@repo/ui/styled-system/css";

/** One month after another, each with its lines and what is left over then. */
export const changesAhead = sva({
  slots: ["list", "month", "heading"],
  base: {
    list: { display: "flex", flexDirection: "column", gap: "6", listStyle: "none", m: "0", p: "0" },
    month: {
      display: "flex",
      flexDirection: "column",
      gap: "1",
      "&:not(:first-child)": {
        pt: "6",
        borderTopWidth: "1px",
        borderTopStyle: "solid",
        borderTopColor: "border.subtle",
      },
    },
    heading: {
      margin: "0",
      textStyle: "label.md",
      color: "text.primary",
      fontVariantNumeric: "tabular-nums",
    },
  },
});
