import { sva } from "@repo/ui/styled-system/css";

export const nextFewYears = sva({
  className: "next-few-years",
  slots: ["body", "year", "list", "link", "when", "date", "words", "notes", "note"],
  base: {
    body: { display: "flex", flexDirection: "column", gap: "6" },
    year: { display: "flex", flexDirection: "column", gap: "3" },
    list: {
      display: "flex",
      flexDirection: "column",
      gap: "2",
      margin: 0,
      padding: 0,
      listStyle: "none",
    },
    link: {
      display: "flex",
      flexDirection: "column",
      gap: "0.5",
      minHeight: "touch",
      paddingInline: "4",
      paddingBlock: "3",
      textDecoration: "none",
      backgroundColor: "surface.card",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border.subtle",
      borderRadius: "xl",
      _hover: { backgroundColor: "surface.hover" },
      _focusVisible: {
        outline: "2px solid",
        outlineColor: "border.focusRing",
        outlineOffset: "2px",
      },
    },
    when: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "2" },
    date: { textStyle: "label.md", color: "text.primary", fontVariantNumeric: "tabular-nums" },
    words: { textStyle: "body.sm", color: "text.secondary", overflowWrap: "anywhere" },
    notes: { display: "flex", flexDirection: "column", gap: "1" },
    note: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
  },
});
