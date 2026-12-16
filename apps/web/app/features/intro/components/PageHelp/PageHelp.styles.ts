import { sva } from "@repo/ui/styled-system/css";

/**
 * "How this page works" (design canvas, 16 Dec 2026): the page's example beside its heading and
 * points from md, stacked on a phone, with Close and the note under the points.
 */
export const pageHelpRecipe = sva({
  slots: ["dialog", "body", "words", "note"],
  base: {
    dialog: { maxWidth: { md: "4xl" } },
    body: {
      display: "grid",
      gap: { base: "5", md: "8" },
      gridTemplateColumns: { base: "minmax(0, 1fr)", md: "minmax(0, 1fr) minmax(0, 1fr)" },
      alignItems: "center",
    },
    words: { display: "flex", flexDirection: "column", gap: "5", minWidth: 0 },
    note: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
  },
});
