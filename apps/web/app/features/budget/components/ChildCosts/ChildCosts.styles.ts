import { cva } from "@repo/ui/styled-system/css";

export const childCosts = cva({
  base: { display: "flex", flexDirection: "column", gap: "3" },
});

export const childCostsText = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: "0" },
});

export const childCostsFailed = cva({
  base: { textStyle: "body.sm", color: "text.primary", margin: "0" },
});

export const childCostsItems = cva({
  base: {
    listStyle: "none",
    margin: "0",
    padding: "0",
    display: "flex",
    flexWrap: "wrap",
    gap: "2",
  },
});
