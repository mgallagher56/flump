import { cva } from "@repo/ui/styled-system/css";

/** The card holds the switch alone, at the card's full width like every other setting. */
export const motionCard = cva({
  base: { display: "flex", flexDirection: "column", minWidth: 0 },
});
