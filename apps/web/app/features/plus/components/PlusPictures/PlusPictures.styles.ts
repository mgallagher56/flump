import { cva, sva } from "@repo/ui/styled-system/css";

/** The parts the pictures share. Every picture is hidden from screen readers: the words beside it say it. */
export const picture = sva({
  slots: ["card", "title", "note", "row", "stack", "pair", "item", "name"],
  base: {
    card: {
      display: "flex",
      flexDirection: "column",
      gap: "4",
      minWidth: 0,
      fontVariantNumeric: "tabular-nums",
    },
    title: { textStyle: "heading.sm", color: "text.primary" },
    note: { textStyle: "body.sm", color: "text.secondary" },
    row: { display: "flex", alignItems: "center", gap: "3", minWidth: 0 },
    stack: { display: "flex", flexDirection: "column", gap: "2", minWidth: 0 },
    pair: {
      display: "grid",
      gap: "4",
      gridTemplateColumns: { md: "repeat(2, minmax(0, 1fr))" },
    },
    item: {
      display: "flex",
      flexDirection: "column",
      p: "3",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border",
      borderRadius: "lg",
    },
    name: { textStyle: "label.md", color: "text.primary" },
  },
  variants: {
    picked: { true: { item: { backgroundColor: "primary.subtle", borderColor: "primary" } } },
  },
});

export const said = cva({
  base: { p: "3", borderRadius: "lg", textStyle: "body.md", color: "text.primary" },
  variants: {
    by: {
      person: { backgroundColor: "primary.subtle", marginInlineStart: "auto" },
      app: { backgroundColor: "surface.subtle" },
    },
  },
});

export const receipts = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "1.5", color: "text.muted" },
  variants: { plus: { true: { color: "primary" } } },
});

export const chips = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: "2",
    margin: 0,
    padding: 0,
    listStyleType: "none",
    "& li > span": { whiteSpace: "normal" },
  },
});

export const chipsBlock = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    textAlign: "center",
    textStyle: "label.md",
  },
});
