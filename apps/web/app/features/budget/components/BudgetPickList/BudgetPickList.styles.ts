import { cva } from "@repo/ui/styled-system/css";

/** Columns side by side where each has room for its longest name on one line. */
export const pickColumns = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", lg: "repeat(3, minmax(0, 1fr))" },
    gap: "16px",
  },
});

export const pickCount = cva({
  base: { textStyle: "body.sm", color: "text.secondary", fontVariantNumeric: "tabular-nums" },
});

export const pickColumn = cva({
  base: { display: "flex", flexDirection: "column", gap: "16px", minWidth: "0" },
});

export const pickItems = cva({
  base: { display: "flex", flexDirection: "column" },
});

export const pickOwn = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: "12px" },
});
