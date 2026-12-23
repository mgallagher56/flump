import { cva } from "@repo/ui/styled-system/css";

/** The lines under the question, with the counts in tabular figures. */
export const changeDetails = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    fontVariantNumeric: "tabular-nums",
    "& > p": { margin: "0" },
  },
});
