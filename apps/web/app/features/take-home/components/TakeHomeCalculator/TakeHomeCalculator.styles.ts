import { cva } from "@repo/ui/styled-system/css";

/** PageBody's short-viewport query (a phone in landscape), kept literal so Panda extracts it. */
const SHORT_VIEWPORT =
  "@media screen and (max-height: 479.98px) and (orientation: landscape) and (pointer: coarse)";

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
    [SHORT_VIEWPORT]: { gap: "4" },
  },
});
