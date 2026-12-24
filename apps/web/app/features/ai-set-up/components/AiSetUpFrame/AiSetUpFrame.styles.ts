import { cva, sva } from "@repo/ui/styled-system/css";

export const aiSetUpFrame = sva({
  slots: ["root", "bar", "progress", "segments", "heading", "title", "description", "actions"],
  base: {
    root: {
      width: "100%",
      maxWidth: "1056px",
      marginInline: "auto",
      display: "flex",
      flexDirection: "column",
      gap: "5",
      minWidth: 0,
      color: "text.primary",
      fontVariantNumeric: "tabular-nums",
    },
    bar: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "3",
      paddingBottom: "3",
      borderBottomWidth: "1px",
      borderBottomStyle: "solid",
      borderBottomColor: "border.subtle",
    },
    progress: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "3",
      margin: 0,
      textStyle: "label.md",
      color: "text.secondary",
    },
    segments: {
      display: "flex",
      width: "100%",
      maxWidth: "280px",
      gap: "1.5",
    },
    heading: { display: "flex", flexDirection: "column", gap: "2", maxWidth: "720px" },
    title: { margin: 0, textStyle: "pageTitle", overflowWrap: "break-word" },
    description: { margin: 0, textStyle: "body.lg", color: "text.secondary" },
    actions: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "3",
    },
  },
});

export const twoColumns = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "minmax(0, 3fr) minmax(0, 2fr)" },
    alignItems: "start",
    gap: "5",
  },
});

export const column = cva({
  base: { display: "flex", flexDirection: "column", gap: "5", minWidth: 0 },
});

export const tickList = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2.5",
    margin: 0,
    padding: 0,
    listStyleType: "none",
    textStyle: "body.md",
    color: "text.primary",
  },
});

export const smallPrint = cva({
  base: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
});

export const actionWithWhy = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: { base: "stretch", sm: "flex-end" },
    gap: "1.5",
    marginInlineStart: "auto",
  },
});

export const progressSegment = cva({
  base: {
    flex: "1",
    height: "2",
    borderRadius: "full",
    _highContrast: { borderWidth: "1px", borderStyle: "solid" },
  },
  variants: {
    isDone: {
      true: { backgroundColor: "primary.solid", _highContrast: { backgroundColor: "CanvasText" } },
      false: { backgroundColor: "surface.tint.teal" },
    },
  },
});
