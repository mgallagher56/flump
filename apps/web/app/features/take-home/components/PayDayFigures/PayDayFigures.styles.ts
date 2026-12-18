import { cva } from "@repo/ui/styled-system/css";

/** The pay day line and its note, stacked. */
export const payDayBlock = cva({
  base: { display: "flex", flexDirection: "column", gap: "1" },
});

/** The pay day figure; figures line up as numbers. */
export const payDayLine = cva({
  base: {
    textStyle: "body.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
    margin: 0,
  },
});

export const payDayNote = cva({
  base: { textStyle: "body.sm", color: "text.muted", margin: 0 },
});
