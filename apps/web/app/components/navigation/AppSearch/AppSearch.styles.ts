import { cva } from "@repo/ui/styled-system/css";

export const searchPanes = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
    gridTemplateRows: "minmax(0, 1fr)",
    height: "60dvh",
    minHeight: "32",
    gap: "5",
  },
});

export const searchPane = cva({
  base: { minWidth: "0", flexDirection: "column", gap: "4", overflowY: "auto", padding: "1" },
  variants: {
    onPhone: {
      true: { display: "flex" },
      false: { display: { base: "none", md: "flex" } },
    },
  },
});

export const searchList = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

export const searchGroup = cva({
  base: { display: "flex", flexDirection: "column", gap: "1" },
});

export const searchGroupHeading = cva({
  base: { margin: "0", textStyle: "label.md", color: "text.secondary" },
});

export const searchOptionText = cva({
  base: { display: "flex", flexDirection: "column", minWidth: "0" },
});

export const searchUnder = cva({
  base: { textStyle: "body.sm", fontWeight: "normal", color: "text.secondary" },
});

export const searchText = cva({ base: { margin: "0", color: "text.secondary" } });

export const searchKeys = cva({
  base: {
    display: { base: "none", md: "block" },
    margin: "0",
    textStyle: "body.sm",
    color: "text.secondary",
  },
});

export const searchSteps = cva({
  base: { margin: "0", paddingInlineStart: "5", listStyle: "decimal", color: "text.primary" },
});

export const searchPicture = cva({
  base: { display: "block", width: "100%", height: "auto", borderRadius: "lg" },
});

export const searchBack = cva({ base: { md: { display: "none" } } });
