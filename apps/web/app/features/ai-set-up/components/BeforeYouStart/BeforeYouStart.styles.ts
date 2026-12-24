import { cva } from "@repo/ui/styled-system/css";

export const priceCard = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const cardTitle = cva({
  base: { margin: 0, textStyle: "heading.lg", color: "text.primary" },
});
