import { cva } from "../../../styled-system/css";

/** Pixel sizes for the `size` prop. Mirrors the 16/20/24 icon grid. */
export const iconSizePx = { sm: 16, md: 20, lg: 24 } as const;

/** Default stroke width (design token for the Lucide set: slightly lighter than Lucide's 2). */
export const ICON_STROKE_WIDTH = 1.75;

/**
 * Stroke of a glyph in the small stamp (spec 3.4). The stamp itself is the web app's look only,
 * drawn by `@repo/ui/app-look.css` on `data-stamp="small"` (app redesign G11).
 */
export const STAMP_STROKE_WIDTH = 2.2;

export const iconRecipe = cva({
  base: {
    display: "inline-block",
    flexShrink: 0,
    color: "currentColor",
    verticalAlign: "middle",
  },
  variants: {
    size: {
      sm: { width: "16px", height: "16px" },
      md: { width: "20px", height: "20px" },
      lg: { width: "24px", height: "24px" },
    },
  },
  defaultVariants: { size: "md" },
});
