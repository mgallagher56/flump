import { cva } from "@repo/ui/styled-system/css";

export const toolsGrid = cva({
  base: {
    listStyle: "none",
    padding: 0,
    margin: 0,
    display: "grid",
    // 1 column, then 2 from md, so each name and line keeps a readable width.
    gridTemplateColumns: { base: "1fr", md: "repeat(2, 1fr)" },
    gap: "6",
  },
});
