import { sva } from "@repo/ui/styled-system/css";

/**
 * "How this page works": one narrow column (Marc, 18 Dec 2026), an area's example picture above its
 * heading and points where it has one, with Close and the note under the points.
 */
export const pageHelpRecipe = sva({
  slots: ["dialog", "body", "words", "note"],
  base: {
    dialog: {},
    body: { display: "flex", flexDirection: "column", gap: "5", minWidth: 0 },
    words: { display: "flex", flexDirection: "column", gap: "5", minWidth: 0 },
    note: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
  },
});
