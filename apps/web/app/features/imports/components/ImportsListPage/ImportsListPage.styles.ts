import { cva } from "@repo/ui/styled-system/css";

export const tableCard = cva({
  base: { minWidth: 0, fontVariantNumeric: "tabular-nums" },
});

/** The accounts and months an import is about, under the date it arrived. */
export const holdsLine = cva({
  base: { display: "block", textStyle: "body.sm", color: "text.secondary" },
});
