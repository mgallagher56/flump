import { sva } from "@repo/ui/styled-system/css";

const paper = {
  flexShrink: 0,
  overflow: "hidden",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "material.paper.edge",
  backgroundColor: "material.paper.fill",
  boxShadow: "paper",
  color: "text.primary",
  fontVariantNumeric: "tabular-nums",
  textStyle: "label.sm",
} as const;

export const fileSheet = sva({
  slots: ["root", "row", "head", "name", "cell"],
  base: {
    root: { ...paper, display: "block", position: "relative", borderRadius: "sm", rotate: "-2deg" },
    row: {
      display: "flex",
      gap: "3",
      paddingBlock: "1.5",
      paddingInline: "2",
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "border",
    },
    head: { backgroundColor: "surface.tint.sage" },
    name: { flex: "1", textAlign: "start", whiteSpace: "nowrap" },
    cell: { minWidth: "36px", textAlign: "end" },
  },
});

export const note = sva({
  slots: ["root", "answer", "box", "line"],
  base: {
    root: {
      ...paper,
      position: "relative",
      display: "flex",
      flexDirection: "column",
      gap: "1.5",
      padding: "3",
      borderRadius: "md",
      rotate: "2deg",
    },
    answer: { display: "flex", flexDirection: "column", gap: "1", color: "text.secondary" },
    box: {
      paddingBlock: "1.5",
      paddingInline: "2",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border.input",
      borderRadius: "sm",
      textStyle: "numeric.sm",
      color: "text.primary",
    },
    line: {
      display: "flex",
      justifyContent: "space-between",
      gap: "3",
      paddingTop: "1.5",
      borderTopWidth: "1px",
      borderTopStyle: "dashed",
      borderTopColor: "border.strong",
    },
  },
});

export const filePath = sva({
  slots: ["root", "stop", "label", "picture", "arrow", "down", "across"],
  base: {
    root: {
      display: "flex",
      flexDirection: { base: "column", md: "row" },
      alignItems: "center",
      justifyContent: "space-between",
      gap: "2",
      margin: 0,
      padding: "5",
      listStyleType: "none",
      borderRadius: "tray",
      backgroundColor: "surface.tint.sky",
      backgroundImage: "var(--grain-standard, none)",
      _highContrast: { backgroundImage: "none", borderWidth: "1px", borderStyle: "solid" },
    },
    stop: {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      textAlign: "center",
      textStyle: "body.sm",
      color: "text.secondary",
    },
    label: { textStyle: "label.md", color: "text.primary" },
    picture: {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      minHeight: "6.5rem",
      marginBottom: "2",
    },
    arrow: { color: "primary" },
    down: { display: { base: "flex", md: "none" } },
    across: { display: { base: "none", md: "flex" } },
  },
});
