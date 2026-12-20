import { sva } from "@repo/ui/styled-system/css";

/** An answer inside the page help: Flump's blocks, then quiet footers and what was sent. */
export const askAnswerRecipe = sva({
  slots: [
    "root",
    "blocks",
    "heading",
    "paragraph",
    "list",
    "figure",
    "footer",
    "sent",
    "sentSummary",
    "sentList",
    "sentRow",
    "sentValue",
  ],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "3", minWidth: 0 },
    blocks: { display: "flex", flexDirection: "column", gap: "2", color: "text.primary" },
    heading: { margin: 0, textStyle: "heading.sm", color: "text.primary" },
    paragraph: { margin: 0, textStyle: "body.md" },
    list: {
      margin: 0,
      paddingInlineStart: "5",
      listStyleType: "disc",
      textStyle: "body.md",
      display: "flex",
      flexDirection: "column",
      gap: "1",
    },
    figure: { fontVariantNumeric: "tabular-nums" },
    footer: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
    sent: { display: "flex", flexDirection: "column", gap: "2" },
    sentSummary: {
      cursor: "pointer",
      textStyle: "label.md",
      color: "text.primary",
      borderRadius: "sm",
      _focusVisible: {
        outline: "2px solid",
        outlineColor: "border.focusRing",
        outlineOffset: "2px",
      },
    },
    sentList: {
      margin: 0,
      display: "flex",
      flexDirection: "column",
      gap: "1",
      textStyle: "body.sm",
    },
    sentRow: {
      display: "flex",
      justifyContent: "space-between",
      gap: "4",
      color: "text.secondary",
    },
    sentValue: { margin: 0, color: "text.primary", fontVariantNumeric: "tabular-nums" },
  },
});
