import { cva } from "@repo/ui/styled-system/css";

export const chartsRegion = cva({
  base: { display: "flex", flexDirection: "column", gap: { base: "3", md: "5" }, minWidth: 0 },
});

/** One chart across on a phone, two from `lg`. */
export const chartsGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" },
    alignItems: "stretch",
    gap: { base: "3", md: "5" },
    listStyle: "none",
    margin: 0,
    minWidth: 0,
    padding: 0,
  },
});

export const chartsFoot = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "3", justifyContent: "flex-end", minWidth: 0 },
});

export const chartsText = cva({
  base: { margin: 0, textStyle: "body.md", color: "text.secondary" },
});
