import { cva } from "@repo/ui/styled-system/css";

export const tabRoot = cva({
  base: { display: "flex", flexDirection: "column", gap: "6", minWidth: 0 },
});

/** The groups side by side from lg, one under another below it. */
export const groupGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "repeat(3, minmax(0, 1fr))" },
    alignItems: "start",
    gap: "6",
  },
});

export const groupTitle = cva({
  base: { margin: 0, marginBottom: "3", textStyle: "heading.md", color: "text.primary" },
});

export const alwaysLine = cva({
  base: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
});
