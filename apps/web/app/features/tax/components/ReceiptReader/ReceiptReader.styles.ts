import { sva } from "@repo/ui/styled-system/css";

/** "Fill in from receipt" under a chosen receipt, and the consent step it opens in place. */
export const receiptReaderRecipe = sva({
  slots: ["root", "line", "heading", "list", "term", "text", "buttons"],
  base: {
    root: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "2" },
    line: { margin: 0, textStyle: "body.sm", color: "text.secondary", _empty: { display: "none" } },
    heading: { margin: 0, textStyle: "label.md", color: "text.primary" },
    list: { margin: 0, display: "flex", flexDirection: "column", gap: "2" },
    term: { textStyle: "label.sm", color: "text.primary" },
    text: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
    buttons: { display: "flex", flexWrap: "wrap", gap: "2" },
  },
});
