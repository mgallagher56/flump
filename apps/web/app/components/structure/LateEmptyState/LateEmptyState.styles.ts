import { cva } from "@repo/ui/styled-system/css";

/** The picture's own size (its scene's grid, never under 280px wide), kept while it loads. */
export const emptyPicture = cva({
  base: { width: "300px", minWidth: "280px", maxWidth: "100%", flexShrink: 0 },
  variants: {
    scene: {
      "feature-budget": { aspectRatio: "300 / 200" },
      "empty-savings": { aspectRatio: "300 / 230" },
    },
  },
});
