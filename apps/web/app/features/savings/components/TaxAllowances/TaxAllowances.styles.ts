import { cva } from "@repo/ui/styled-system/css";

/** The card's parts, stacked: the rows, what is counted, the working, the notice. */
export const allowancesBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

/** A group of quiet lines: the notes, and the sentences of the working. */
export const allowancesLines = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});

/** Quiet text whose amounts sit in the sentence, so numerals stay tabular. */
export const allowancesText = cva({
  base: {
    display: "block",
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const numericField = cva({
  base: { fontVariantNumeric: "tabular-nums" },
});
