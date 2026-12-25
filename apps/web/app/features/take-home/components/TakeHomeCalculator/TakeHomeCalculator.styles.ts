import { cva } from "@repo/ui/styled-system/css";

export const calculatorRoot = cva({
  // The page section gap, as PageBody and every other page puts between hero, strip and sections.
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "page.section",
    minWidth: 0,
    // The zone's summary and announcement sentences carry pounds: tabular figures throughout.
    fontVariantNumeric: "tabular-nums",
    // Closes up with PageBody's sections on a short landscape screen.
    _shortViewport: { gap: "4" },
  },
});
