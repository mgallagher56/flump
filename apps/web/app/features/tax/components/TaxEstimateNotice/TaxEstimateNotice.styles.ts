import { cva } from "@repo/ui/styled-system/css";

/** The badge at the head of the notice's text, sitting on the text line. */
export const badgeSlot = cva({
  base: { display: "inline-flex", verticalAlign: "middle" },
});
