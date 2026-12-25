import { cva } from "@repo/ui/styled-system/css";

/** What the download came to, under the row; no space of its own while there is nothing to say. */
export const exportMessage = cva({
  base: { "&:not(:has(p))": { position: "absolute" } },
});

/**
 * The two downloads under their words, not beside them: a half-width card has no room for both. On
 * a phone each fills its line, so they end on one edge.
 */
export const exportButtons = cva({
  base: {
    display: { base: "grid", sm: "inline-flex" },
    flexWrap: "wrap",
    gap: "3",
  },
});
