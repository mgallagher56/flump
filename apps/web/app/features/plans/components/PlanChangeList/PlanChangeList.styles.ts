import { sva } from "@repo/ui/styled-system/css";

export const changeList = sva({
  className: "plan-changes",
  slots: ["list", "item", "words", "note", "link", "actions"],
  base: {
    list: {
      display: "flex",
      flexDirection: "column",
      margin: 0,
      padding: 0,
      listStyle: "none",
    },
    item: {
      display: "flex",
      flexDirection: "column",
      gap: "2",
      paddingBlock: "3",
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "border.subtle",
      _first: { borderTopWidth: "0", paddingTop: "0" },
      _last: { paddingBottom: "0" },
    },
    words: {
      margin: 0,
      textStyle: "body.md",
      color: "text.primary",
      fontVariantNumeric: "tabular-nums",
      overflowWrap: "anywhere",
    },
    note: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
    link: { color: "primary", textDecoration: "underline", textUnderlineOffset: "2px" },
    actions: { display: "flex", flexWrap: "wrap", gap: "2" },
  },
});
