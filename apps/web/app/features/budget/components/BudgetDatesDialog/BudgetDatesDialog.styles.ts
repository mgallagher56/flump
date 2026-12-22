import { cva, sva } from "@repo/ui/styled-system/css";

export const datesForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "5" },
});

/** The changes of amount: each a month, a new amount and a way to take it out again. */
export const changesPart = sva({
  slots: ["root", "heading", "list", "item", "foot", "note"],
  base: {
    root: {
      display: "flex",
      flexDirection: "column",
      gap: "3",
      pt: "5",
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "border.subtle",
    },
    heading: { margin: "0", textStyle: "label.md", color: "text.primary" },
    list: { display: "flex", flexDirection: "column", gap: "5", listStyle: "none", m: "0", p: "0" },
    item: {
      display: "flex",
      flexDirection: "column",
      gap: "3",
      minWidth: "0",
      m: "0",
      p: "0",
      border: "none",
    },
    foot: { display: "flex" },
    note: { margin: "0", textStyle: "body.sm", color: "text.secondary" },
  },
});
