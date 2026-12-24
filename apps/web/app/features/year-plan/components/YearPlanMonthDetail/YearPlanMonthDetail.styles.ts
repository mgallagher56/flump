import { sva } from "@repo/ui/styled-system/css";

export const detailLayout = sva({
  slots: [
    "root",
    "header",
    "title",
    "text",
    "short",
    "sentences",
    "groups",
    "group",
    "groupTitle",
    "groupTotal",
  ],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
    header: { display: "flex", flexDirection: "column", gap: "1" },
    title: { m: "0", textStyle: "heading.sm", color: "text.primary" },
    text: {
      m: "0",
      textStyle: "body.sm",
      color: "text.onCard.secondary",
      fontVariantNumeric: "tabular-nums",
    },
    short: { display: "flex", flexDirection: "column", gap: "1" },
    sentences: {
      m: "0",
      ps: "5",
      listStyleType: "disc",
      textStyle: "body.sm",
      color: "text.primary",
      fontVariantNumeric: "tabular-nums",
    },
    groups: {
      display: "grid",
      gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "repeat(3, minmax(0, 1fr))" },
      columnGap: "8",
      rowGap: "5",
    },
    group: { minWidth: 0 },
    groupTitle: {
      display: "flex",
      justifyContent: "space-between",
      gap: "3",
      m: "0",
      textStyle: "label.md",
      color: "text.primary",
    },
    groupTotal: { fontVariantNumeric: "tabular-nums" },
  },
});
