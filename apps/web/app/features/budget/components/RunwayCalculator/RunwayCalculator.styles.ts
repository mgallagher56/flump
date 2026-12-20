import { cva } from "@repo/ui/styled-system/css";

/** The controls column: the lump sum and the spending reduction. Sits on the zone surface (no card). */
export const controlsStack = cva({
  // Amounts are short, so the inputs stop at 320px instead of filling the column (round 4).
  base: { display: "flex", flexDirection: "column", gap: "4", "& > *": { maxWidth: "320px" } },
});

/** The illustrated figure inside the zone's result card. */
export const resultFigure = cva({
  base: { fontVariantNumeric: "tabular-nums" },
});

/** The closed zone's one-line summary: its pound figures line up like every other figure. */
export const zoneSummary = cva({
  base: { fontVariantNumeric: "tabular-nums" },
});
