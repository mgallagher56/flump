import { css } from "@repo/ui/styled-system/css";

/** PageBody's short-viewport query (a phone in landscape), kept literal so Panda extracts it. */
const SHORT_VIEWPORT =
  "@media screen and (max-height: 479.98px) and (orientation: landscape) and (pointer: coarse)";

// KpiCard sets tabular-nums on its values; the stack sets it too so every figure here aligns.
// Hero and strip sit the page section gap apart, as on every page.
export const summaryStack = css({
  display: "flex",
  flexDirection: "column",
  gap: "page.section",
  fontVariantNumeric: "tabular-nums",
  // Closes up with PageBody's sections on a short landscape screen.
  [SHORT_VIEWPORT]: { gap: "4" },
});

/** The strip and its one assumption line, which belongs to the strip and sits close under it. */
export const stripGroup = css({ display: "flex", flexDirection: "column", gap: "4" });

/** The one quiet line under the strip when a rate after a 0% deal is assumed. */
export const assumptionLine = css({
  margin: 0,
  fontSize: "sm",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
});
