import { cva } from "@repo/ui/styled-system/css";

/**
 * The tax figure with its "Unverified estimate" badge beside it; the badge wraps under at 320px.
 * The badge sits on the figure's baseline, not its middle: centred, it rose to 8px under the
 * working button in the label row above, and two bordered boxes need 12px between them.
 */
export const taxFigure = cva({
  base: { display: "inline-flex", alignItems: "baseline", flexWrap: "wrap", gap: "8px" },
});
