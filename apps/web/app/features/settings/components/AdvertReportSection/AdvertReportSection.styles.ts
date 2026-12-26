import { cva } from "@repo/ui/styled-system/css";

/** Counts, so the figures line up. */
export const reportTable = cva({ base: { fontVariantNumeric: "tabular-nums" } });

export const reportNote = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});
